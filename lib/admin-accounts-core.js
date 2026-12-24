// 계정 관리 API 의 핵심 로직 (플랫폼과 무관) — Vercel 함수(api/admin-accounts.js)와 Cloudflare Worker(worker/index.js)가 같이 써요.
// firebase-admin 에 직접 기대지 않고, "admin 객체"(auth() · database())를 받아서 동작해요.
//   - Vercel: lib/firebase-admin-node.js (firebase-admin SDK)
//   - Cloudflare Workers: lib/firebase-rest.js (REST + WebCrypto)
// Vercel Serverless Function — 관리자 전용 계정 관리 (Firebase Authentication + Realtime Database 동기화)
//
// 브라우저(관리자 화면)에서는 다른 사람의 Firebase Auth 계정을 조회·수정·삭제할 수 없습니다.
// 그래서 관리자 화면이 이 API를 (로그인 ID 토큰과 함께) 호출하고, 이 API가 서비스 계정(Admin SDK)으로
// 대신 처리합니다. Auth가 "원본"이라서 별도 복사본 없이 항상 같은 값을 보게 되고,
// 계정을 지우면 Auth와 함께 이 계정의 DB 기록도 같이 정리합니다.
//
// 필요한 환경변수: api/download.js 와 같습니다 (Vercel > Settings > Environment Variables)
//   FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
//   (선택) FIREBASE_DATABASE_URL  — 비워 두면 아래 기본 주소를 씁니다.
//
// 호출 방법: POST /api/admin-accounts
//   헤더  Authorization: Bearer <로그인한 관리자의 Firebase ID 토큰>
//   본문  { "action": "list" | "get" | "create" | "update" | "delete" | "revoke" | "setAdmin" | "audit" | "cleanup" | "compare" | "merge", ... }
// 관리자 확인: ID 토큰 검증(폐기·비활성 계정 포함) + Realtime Database의 admins/{uid} === true

const DEFAULT_DB_URL = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_AUDIT_USERS = 20000;

// 계정 하나가 지워질 때 함께 지우는 DB 위치(사용자별로 uid 키를 쓰는 곳들)
function userDataPaths(uid) {
  return [
    `users/${uid}`,
    `admins/${uid}`,
    `adminRoles/${uid}`,
    `billing/${uid}`,
    `billingLedger/${uid}`,
    `pal_canva/meta/${uid}`,
    `pal_canva/data/${uid}`,
    `pal_canva/billing/${uid}`,
    `palBrowser/users/${uid}`,   // PALbrowser 이용자 요약과 계정별 이벤트 (무결성 경고 목록 palBrowser/alerts 는 uid 로만 남아요)
    `palBrowser/events/${uid}`,
  ];
}
const Roles = require('../js/pal-roles.js');
const Merge = require('./account-merge-core.js');
const ORPHAN_SCAN_NODES = ['users', 'admins', 'adminRoles', 'pal_canva/meta', 'pal_canva/data', 'pal_canva/billing'];

class HttpError extends Error {
  constructor(status, code, message) { super(message || code); this.status = status; this.code = code; }
}

function missingEnv(env) {
  return ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'].filter((k) => !env[k]);
}


const ms = (s) => { const t = s ? Date.parse(s) : NaN; return Number.isFinite(t) ? t : 0; };

function toUser(u, adminSet, roleMap) {
  const meta = u.metadata || {};
  return {
    uid: u.uid,
    email: u.email || '',
    displayName: u.displayName || '',
    photoURL: u.photoURL || '',
    emailVerified: !!u.emailVerified,
    disabled: !!u.disabled,
    providers: (u.providerData || []).map((p) => p.providerId),
    createdAt: ms(meta.creationTime),
    lastSignInAt: ms(meta.lastSignInTime),
    lastRefreshAt: ms(meta.lastRefreshTime),
    admin: !!(adminSet && adminSet[u.uid] === true),
    role: roleMap && adminSet && adminSet[u.uid] === true ? (roleMap[u.uid] || null) : undefined,
  };
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isUid = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);

function createHandler(getAdmin, getEnv) {
  const envOf = getEnv || (() => process.env);

  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const send = (status, body) => res.status(status).json(body);

    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');

      const env = envOf();
      const missing = missingEnv(env);
      if (missing.length) { send(500, { error: 'server_misconfigured', missing }); return; }

      const match = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
      if (!match) throw new HttpError(401, 'missing_token');

      const admin = getAdmin(env);
      const auth = admin.auth();
      const db = admin.database();

      let caller;
      try { caller = await auth.verifyIdToken(match[1], true); }
      catch (e) { throw new HttpError(401, 'invalid_token'); }
      const isAdmin = (await db.ref(`admins/${caller.uid}`).get()).val() === true;
      if (!isAdmin) throw new HttpError(403, 'not_admin');

      const myRole = (await db.ref(`adminRoles/${caller.uid}`).get()).val() || null;
      const me = Roles.resolve(myRole);
      const body = (req.body && typeof req.body === 'object') ? req.body : {};
      const action = String(body.action || '');
      const out = await run(action, body, { admin, auth, db, caller, env, me, HttpError });
      send(200, { ok: true, ...out });
    } catch (err) {
      if (err instanceof HttpError) { send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message }); return; }
      const code = (err && err.code) || '';
      const map = {
        'auth/email-already-exists': [409, 'email_exists'],
        'auth/invalid-email': [400, 'invalid_email'],
        'auth/invalid-password': [400, 'weak_password'],
        'auth/user-not-found': [404, 'user_not_found'],
        'auth/invalid-photo-url': [400, 'invalid_photo_url'],
      };
      if (map[code]) { send(map[code][0], { error: map[code][1] }); return; }
      console.error('admin-accounts error:', code || '', err && err.message);
      // 관리자 전용 API 라서, 실패 원인(짧게)을 화면에 보여 줘서 바로 고칠 수 있게 해요
      send(500, { error: 'server_error', detail: String((code ? code + ': ' : '') + (err && err.message || '')).slice(0, 300) });
    }
  };
}

async function adminUids(db) {
  const v = (await db.ref('admins').get()).val() || {};
  return Object.keys(v).filter((k) => v[k] === true);
}

// 활동 기록: 서버가 처리한 중요한 작업을 auditLog 에 남겨요. (실패해도 본 작업은 막지 않아요)
async function logAudit(db, caller, action, target, detail) {
  try { await db.ref('auditLog').push({ ts: Date.now(), by: caller.email || caller.uid, uid: caller.uid, action, target: String(target || '').slice(0, 120), detail: String(detail || '').slice(0, 200), src: 'server' }); }
  catch (e) { console.error('audit failed', e && e.message); }
}
const NEEDS = {
  list: 'accounts', get: 'accounts', create: 'accounts', update: 'accounts', revoke: 'accounts', delete: 'accounts',
  audit: 'accounts', cleanup: 'accounts', setAdmin: 'roles', setRole: 'roles', revokeAll: 'security', stats: 'accounts',
  compare: 'accounts', merge: 'accounts',
};
const adminRoleMap = async (db) => (await db.ref('adminRoles').get()).val() || {};
// 최고관리자 목록: admins 중 adminRoles 가 없거나 grade 가 owner
async function ownerUids(db) {
  const [admins, roles] = [await adminUids(db), await adminRoleMap(db)];
  return admins.filter((u) => !roles[u] || roles[u].grade === 'owner');
}

async function run(action, b, ctx) {
  const { auth, db, caller, me } = ctx;
  const need = NEEDS[action];
  if (!need) throw new HttpError(400, 'unknown_action');
  if (!me.perms[need]) throw new HttpError(403, 'forbidden', '이 작업을 할 권한(등급)이 없어요.');
  // 관리자 계정은 "등급 관리" 권한이 있는 사람만 고치거나 지울 수 있어요 (계정 관리 권한만으로 최고관리자 비밀번호를 바꾸는 우회를 막습니다).
  if (['update', 'revoke', 'delete'].includes(action) && isUid(b.uid) && b.uid !== caller.uid && !me.perms.roles) {
    if ((await db.ref(`admins/${b.uid}`).get()).val() === true) throw new HttpError(403, 'protected_admin', '관리자 계정은 최고관리자만 바꿀 수 있어요.');
  }

  switch (action) {
    case 'list': {
      const size = Math.min(Math.max(parseInt(b.pageSize, 10) || 50, 1), 100);
      const r = await auth.listUsers(size, b.pageToken ? String(b.pageToken) : undefined);
      const adminSet = (await db.ref('admins').get()).val() || {};
      const roleMap = await adminRoleMap(db);
      return { users: r.users.map((u) => toUser(u, adminSet, roleMap)), nextPageToken: r.pageToken || null };
    }

    case 'get': {
      if (!isUid(b.uid)) throw new HttpError(400, 'invalid_uid');
      const u = await auth.getUser(b.uid);
      const adminSet = (await db.ref('admins').get()).val() || {};
      const consent = (await db.ref(`users/${b.uid}/consent`).get()).val() || null;
      const hasAvatar = (await db.ref(`users/${b.uid}/adminAvatar`).get()).exists();
      return { user: { ...toUser(u, adminSet, await adminRoleMap(db)), consent, hasAvatar } };
    }

    case 'create': {
      const email = str(b.email, 200).toLowerCase();
      const password = typeof b.password === 'string' ? b.password : '';
      if (!EMAIL_RE.test(email)) throw new HttpError(400, 'invalid_email');
      if (password.length < 6) throw new HttpError(400, 'weak_password');
      const u = await auth.createUser({ email, password, displayName: str(b.displayName, 80) || undefined, emailVerified: !!b.emailVerified });
      if (b.admin === true) {
        if (!me.perms.roles) { await auth.deleteUser(u.uid).catch(() => {}); throw new HttpError(403, 'forbidden', '관리자 지정은 최고관리자만 할 수 있어요.'); }
        await db.ref(`admins/${u.uid}`).set(true);
        await db.ref(`adminRoles/${u.uid}`).set(Roles.sanitize(b.role || { grade: Roles.DEFAULT_NEW }));
      }
      return { user: toUser(u, b.admin === true ? { [u.uid]: true } : {}) };
    }

    case 'update': {
      if (!isUid(b.uid)) throw new HttpError(400, 'invalid_uid');
      const props = {};
      if ('displayName' in b) props.displayName = str(b.displayName, 80) || null;
      if ('email' in b) {
        const email = str(b.email, 200).toLowerCase();
        if (!EMAIL_RE.test(email)) throw new HttpError(400, 'invalid_email');
        props.email = email;
      }
      if ('password' in b && b.password !== '') {
        if (typeof b.password !== 'string' || b.password.length < 6) throw new HttpError(400, 'weak_password');
        props.password = b.password;
      }
      if ('emailVerified' in b) props.emailVerified = !!b.emailVerified;
      if ('disabled' in b) {
        props.disabled = !!b.disabled;
        if (props.disabled && b.uid === caller.uid) throw new HttpError(400, 'cannot_disable_self', '본인 계정은 비활성화할 수 없어요.');
      }
      if ('photoURL' in b) {
        const p = str(b.photoURL, 1000);
        if (p && !/^https?:\/\//i.test(p)) throw new HttpError(400, 'invalid_photo_url');
        props.photoURL = p || null;
      }
      if (!Object.keys(props).length) throw new HttpError(400, 'nothing_to_update');
      const u = await auth.updateUser(b.uid, props);
      await logAudit(db, caller, 'account.update', b.uid, Object.keys(props).map((k) => (k === 'password' ? '비밀번호' : k)).join(', '));
      const adminSet = (await db.ref('admins').get()).val() || {};
      return { user: toUser(u, adminSet, await adminRoleMap(db)) };
    }

    case 'stats': {
      // 대시보드용 회원 통계 (최대 2만 명까지만 세요)
      let token, total = 0, week = 0, disabled = 0, unverified = 0;
      const since = Date.now() - 7 * 86400000;
      do {
        const r = await auth.listUsers(1000, token);
        for (const u of r.users) {
          total++;
          if (u.disabled) disabled++;
          if (!u.emailVerified && (u.providerData || []).some((p) => p.providerId === 'password')) unverified++;
          if (ms((u.metadata || {}).creationTime) >= since) week++;
        }
        token = r.pageToken;
      } while (token && total < 20000);
      const admins = await adminUids(db);
      return { total, week, disabled, unverified, admins: admins.length, capped: total >= 20000 };
    }

    case 'revokeAll': {
      // 모든 회원을 로그아웃시킵니다(모든 기기의 로그인 토큰 폐기). 요청한 관리자 본인은 제외해 화면이 바로 잠기지 않게 해요.
      let token, count = 0, failed = 0;
      do {
        const r = await auth.listUsers(1000, token);
        for (const u of r.users) {
          if (u.uid === caller.uid && b.includeSelf !== true) continue;
          try { await auth.revokeRefreshTokens(u.uid); count++; } catch (e) { failed++; }
        }
        token = r.pageToken;
      } while (token && count + failed < 20000);
      await logAudit(db, caller, 'security.revokeAll', '*', `${count}명 로그아웃${failed ? ` (실패 ${failed})` : ''}`);
      return { count, failed };
    }

    case 'revoke': {
      if (!isUid(b.uid)) throw new HttpError(400, 'invalid_uid');
      await auth.revokeRefreshTokens(b.uid);
      await logAudit(db, caller, 'account.revoke', b.uid, '모든 기기 로그아웃');
      return {};
    }

    case 'setAdmin': {
      if (!isUid(b.uid)) throw new HttpError(400, 'invalid_uid');
      const on = b.admin === true;
      if (b.uid === caller.uid) throw new HttpError(400, 'cannot_change_self', '본인의 관리자 권한은 바꿀 수 없어요.');
      if (on) {
        await auth.getUser(b.uid); // Auth에 없는 UID에는 권한을 주지 않습니다.
        await db.ref(`admins/${b.uid}`).set(true);
        // 새 관리자는 가장 낮은 편집 등급으로 시작해요. (이미 등급이 있으면 그대로 둡니다)
        const ex = (await db.ref(`adminRoles/${b.uid}`).get()).val();
        if (!ex) await db.ref(`adminRoles/${b.uid}`).set(Roles.sanitize(b.role || { grade: Roles.DEFAULT_NEW }));
      } else {
        const admins = await adminUids(db);
        if (admins.length <= 1 && admins.includes(b.uid)) throw new HttpError(400, 'last_admin', '마지막 관리자는 해제할 수 없어요.');
        const owners = await ownerUids(db);
        if (owners.length <= 1 && owners.includes(b.uid)) throw new HttpError(400, 'last_owner', '마지막 최고관리자는 해제할 수 없어요.');
        await db.ref(`admins/${b.uid}`).remove();
        await db.ref(`adminRoles/${b.uid}`).remove();
      }
      await logAudit(db, caller, on ? 'admin.grant' : 'admin.revoke', b.uid, on ? '관리자 지정' : '관리자 해제');
      return { admin: on };
    }

    case 'setRole': {
      if (!isUid(b.uid)) throw new HttpError(400, 'invalid_uid');
      if ((await db.ref(`admins/${b.uid}`).get()).val() !== true) throw new HttpError(400, 'not_admin_target', '관리자로 지정된 계정만 등급을 정할 수 있어요.');
      const next = Roles.sanitize(b.role || {});
      if (next.grade !== 'owner' && b.uid === caller.uid) throw new HttpError(400, 'cannot_change_self', '본인의 등급은 바꿀 수 없어요.');
      if (next.grade !== 'owner') {
        const owners = await ownerUids(db);
        if (owners.length <= 1 && owners.includes(b.uid)) throw new HttpError(400, 'last_owner', '마지막 최고관리자의 등급은 낮출 수 없어요.');
      }
      await db.ref(`adminRoles/${b.uid}`).set(next);
      await logAudit(db, caller, 'admin.role', b.uid, `등급 ${next.grade}${next.perms ? ' · 개별 권한 조정' : ''}`);
      return { role: next };
    }

    case 'delete': {
      if (!isUid(b.uid)) throw new HttpError(400, 'invalid_uid');
      if (b.uid === caller.uid) throw new HttpError(400, 'cannot_delete_self', '본인 계정은 여기서 삭제할 수 없어요.');
      const admins = await adminUids(db);
      if (admins.includes(b.uid) && admins.length <= 1) throw new HttpError(400, 'last_admin', '마지막 관리자는 삭제할 수 없어요.');
      const owners = await ownerUids(db);
      if (owners.includes(b.uid) && owners.length <= 1) throw new HttpError(400, 'last_owner', '마지막 최고관리자는 삭제할 수 없어요.');

      let deletedAuth = true;
      try { await auth.deleteUser(b.uid); }
      catch (e) {
        if (e && e.code === 'auth/user-not-found') deletedAuth = false; // 이미 Auth에는 없음 → DB 찌꺼기만 정리
        else throw e;
      }
      const warnings = await removeUserData(db, b.uid, ctx.env);
      await logAudit(db, caller, 'account.delete', b.uid, deletedAuth ? 'Auth 삭제 + DB 정리' : 'DB 기록만 정리');
      return { deletedAuth, removed: userDataPaths(b.uid), warnings };
    }

    case 'compare': return Merge.compare(ctx, b);

    case 'merge': {
      const r = await Merge.merge(ctx, b);
      await logAudit(db, caller, 'account.merge', `${r.from} → ${r.keep}`, `구역 ${r.copied.length}개 이동${r.linked.length ? ' · 로그인 방법 ' + r.linked.join(',') + ' 연결' : ''}`);
      return r;
    }

    case 'audit': return audit(ctx);

    case 'cleanup': {
      const uids = Array.isArray(b.uids) ? b.uids.filter(isUid).slice(0, 200) : [];
      const cleaned = [], skipped = [];
      for (const uid of uids) {
        let exists = true;
        try { await auth.getUser(uid); } catch (e) { if (e && e.code === 'auth/user-not-found') exists = false; else throw e; }
        if (exists) { skipped.push(uid); continue; } // Auth에 있는 계정의 기록은 건드리지 않습니다.
        const w = await removeUserData(db, uid, ctx.env);
        cleaned.push({ uid, warnings: w });
      }
      return { cleaned, skipped };
    }

    default:
      throw new HttpError(400, 'unknown_action');
  }
}

async function removeUserData(db, uid, env) {
  const warnings = [];
  const updates = {};
  userDataPaths(uid).forEach((p) => { updates[p] = null; });
  try {
    // 이 계정이 만든 공유 디자인(pal_canva/shared)도 함께 정리합니다.
    const shared = await db.ref('pal_canva/shared').orderByChild('ownerUid').equalTo(uid).get();
    if (shared.exists()) Object.keys(shared.val()).forEach((k) => { updates[`pal_canva/shared/${k}`] = null; });
  } catch (e) { warnings.push('shared_lookup_failed'); }
  try { await require('./id-core.js').releaseId(db, uid); } catch (e) { warnings.push('username_cleanup_failed'); console.error('username cleanup failed', e && e.message); }
  try { await require('./palmail-core.js').closeMailbox(db, uid); } catch (e) { warnings.push('palmail_cleanup_failed'); console.error('palmail cleanup failed', e && e.message); }
  try { await require('./paldrive-core.js').closeDrive(db, env, uid); } catch (e) { warnings.push('paldrive_cleanup_failed'); console.error('paldrive cleanup failed', e && e.message); }
  try { await db.ref().update(updates); }
  catch (e) { warnings.push('db_cleanup_failed'); console.error('db cleanup failed', e && e.message); }
  return warnings;
}

// DB의 사용자별 기록 중, Auth에 더 이상 없는 계정의 것(고아 기록)을 찾습니다.
async function shallowKeys(ctx, path) {
  const dbUrl = (ctx.env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL).replace(/\/$/, '');
  const tok = await ctx.admin.app().options.credential.getAccessToken();
  const r = await fetch(`${dbUrl}/${path}.json?shallow=true&access_token=${encodeURIComponent(tok.access_token)}`);
  if (!r.ok) throw new Error(`shallow ${path} ${r.status}`);
  const v = await r.json();
  return v && typeof v === 'object' ? Object.keys(v) : [];
}

async function audit(ctx) {
  const { auth } = ctx;
  const authUids = new Set();
  let token;
  do {
    const r = await auth.listUsers(1000, token);
    r.users.forEach((u) => authUids.add(u.uid));
    token = r.pageToken;
  } while (token && authUids.size < MAX_AUDIT_USERS);

  const orphans = {};
  let usersKeys = [];
  for (const node of ORPHAN_SCAN_NODES) {
    const keys = await shallowKeys(ctx, node);
    if (node === 'users') usersKeys = keys;
    keys.forEach((uid) => { if (!authUids.has(uid)) (orphans[uid] = orphans[uid] || []).push(node); });
  }
  const have = new Set(usersKeys);
  const noProfile = [...authUids].filter((uid) => !have.has(uid)).slice(0, 500);
  return {
    authCount: authUids.size,
    orphans: Object.keys(orphans).map((uid) => ({ uid, nodes: orphans[uid] })),
    noProfile,
  };
}

module.exports = { createHandler, userDataPaths, missingEnv, logAudit };
