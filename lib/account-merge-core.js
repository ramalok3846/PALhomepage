// 계정 통합(관리자) — 같은 사람이 Google 과 이메일로 따로 가입해 계정이 둘이 됐을 때, 두 계정을 하나로 합쳐요.
//   compare: 두 계정과 "구역(섹션)"별 데이터를 나란히 보여 줘요 (읽기 전용)
//   merge:   남길 계정(keep)에 상대(from)의 구역을 골라 옮기고, from 의 로그인 방법(Google 등)을 keep 에 이어 붙인 뒤 from 을 정리해요
// firebase-admin 에 직접 기대지 않고 ctx.auth / ctx.db(Vercel SDK · Worker REST 공용)만 써요.
// 되돌리기: 바꾸기 전에 from 의 Auth 정보와 모든 구역 데이터, keep 의 덮어써지는 데이터를 accountMergeBackups/{id} 에 통째로 남겨요.
const Roles = require('../js/pal-roles.js');

const DEFAULT_DB_URL = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';
const NODE_LABELS = {
  profiles: '프로필(사진·생일)', minors: '만 14세 미만 정보(보호자 동의)', billing: '요금제·크레딧', billingLedger: '크레딧 내역',
};
const USER_CHILD_LABELS = {
  consent: '약관·개인정보 동의 기록', downloadConsent: '다운로드 약관 동의', adminAvatar: '관리자 아바타', benefits: '받은 혜택', claims: '혜택 받은 내역',
};
// 사용자별 기록이 있을 수 없는 큰 공용 노드는 훑지 않아요
const SKIP_NODES = new Set(['analytics', 'auditLog', 'accountMergeBackups', 'accountMerges', 'settings', 'legal', 'plans', 'coupons', 'homeState', 'admins', 'adminRoles', 'users', 'pal_canva', 'palmail']);
const isUid = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);

async function rootNodes(ctx) {
  try {
    const dbUrl = (ctx.env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL).replace(/\/$/, '');
    const tok = await ctx.admin.app().options.credential.getAccessToken();
    const r = await fetch(`${dbUrl}/.json?shallow=true&access_token=${encodeURIComponent(tok.access_token)}`);
    if (!r.ok) throw new Error('shallow ' + r.status);
    const v = await r.json();
    return v && typeof v === 'object' ? Object.keys(v) : [];
  } catch (e) { return ['profiles', 'minors', 'billing', 'billingLedger']; }
}

// 한 계정의 데이터를 구역별로 읽어요 → { id: { label, values: { 경로: 값 } } }
async function readSections(ctx, uid, nodes) {
  const out = {};
  const put = (id, label, path, v) => { if (v === null || v === undefined) return; (out[id] = out[id] || { label, values: {} }).values[path] = v; };
  const get = async (p) => (await ctx.db.ref(p).get()).val();
  const u = await get(`users/${uid}`);
  if (u && typeof u === 'object') Object.keys(u).forEach((k) => put(`users.${k}`, USER_CHILD_LABELS[k] || `계정 기록: ${k}`, `users/${uid}/${k}`, u[k]));
  else if (u !== null && u !== undefined) put('users.', '계정 기록', `users/${uid}`, u);
  const adm = await get(`admins/${uid}`), rol = await get(`adminRoles/${uid}`);
  if (adm !== null || rol !== null) { put('roles', '관리자 지정 · 등급(역할)', `admins/${uid}`, adm); put('roles', '관리자 지정 · 등급(역할)', `adminRoles/${uid}`, rol); }
  for (const p of ['meta', 'data', 'billing']) put('canva', 'PAL Design 디자인·요금', `pal_canva/${p}/${uid}`, await get(`pal_canva/${p}/${uid}`));
  const list = nodes.filter((n) => !SKIP_NODES.has(n) && /^[A-Za-z0-9_-]{1,64}$/.test(n));
  for (let i = 0; i < list.length; i += 8) {
    await Promise.all(list.slice(i, i + 8).map(async (n) => { try { put(`node.${n}`, NODE_LABELS[n] || `기록: ${n}`, `${n}/${uid}`, await get(`${n}/${uid}`)); } catch (e) { /* 읽지 못한 노드는 건너뛰어요 */ } }));
  }
  return out;
}
const preview = (v) => { let s; try { s = JSON.stringify(v); } catch (e) { s = ''; } return { bytes: s.length, text: s.length > 360 ? s.slice(0, 360) + '…' : s }; };
const same = (a, b) => { try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; } };
const pubUser = (u, admins, roles) => ({
  uid: u.uid, email: u.email || '', displayName: u.displayName || '', photoURL: u.photoURL || '', emailVerified: !!u.emailVerified, disabled: !!u.disabled,
  providers: (u.providerData || []).map((p) => p.providerId), createdAt: Date.parse((u.metadata || {}).creationTime) || 0, lastSignInAt: Date.parse((u.metadata || {}).lastSignInTime) || 0,
  admin: admins[u.uid] === true, role: admins[u.uid] === true ? (roles[u.uid] || null) : null,
});

async function compare(ctx, b) { // ctx.HttpError: admin-accounts-core 가 넘겨 주는 오류 클래스(상태 코드가 그대로 전달돼요)
  if (!isUid(b.a) || !isUid(b.b) || b.a === b.b) throw new ctx.HttpError(400, 'invalid_uid', '서로 다른 두 계정을 골라 주세요.');
  const [ua, ub] = [await ctx.auth.getUser(b.a), await ctx.auth.getUser(b.b)];
  const admins = (await ctx.db.ref('admins').get()).val() || {}, roles = (await ctx.db.ref('adminRoles').get()).val() || {};
  const nodes = await rootNodes(ctx);
  const [sa, sb] = [await readSections(ctx, b.a, nodes), await readSections(ctx, b.b, nodes)];
  const ids = [...new Set([...Object.keys(sa), ...Object.keys(sb)])].sort();
  const sections = ids.map((id) => {
    const A = sa[id], B = sb[id], label = (A || B).label;
    const sum = (S) => (S ? { exists: true, ...preview(S.values), paths: Object.keys(S.values) } : { exists: false, bytes: 0, text: '', paths: [] });
    // 두 계정의 값은 경로(uid)가 달라서, 경로 대신 "값"끼리 비교해요
    const va = A ? Object.values(A.values) : [], vb = B ? Object.values(B.values) : [];
    return { id, label, a: sum(A), b: sum(B), identical: !!A && !!B && same(va, vb) };
  });
  return { a: pubUser(ua, admins, roles), b: pubUser(ub, admins, roles), sections };
}

// 값 안의 from uid 문자열을 keep uid 로 바꿔요 (예: ownerUid)
function rewrite(v, from, keep) {
  if (v === from) return keep;
  if (Array.isArray(v)) return v.map((x) => rewrite(x, from, keep));
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach((k) => { o[k] = rewrite(v[k], from, keep); }); return o; }
  return v;
}

async function merge(ctx, b) {
  const { auth, db, caller, me } = ctx;
  if (!isUid(b.keep) || !isUid(b.from) || b.keep === b.from) throw new ctx.HttpError(400, 'invalid_uid', '남길 계정과 합칠 계정은 서로 달라야 해요.');
  if (b.confirm !== 'MERGE') throw new ctx.HttpError(400, 'confirm_required', '확인 문구가 필요해요.');
  if (b.from === caller.uid) throw new ctx.HttpError(400, 'cannot_merge_self', '지금 로그인한 본인 계정은 "합쳐서 없앨 계정"으로 고를 수 없어요. 반대로 골라 주세요.');
  const [uk, uf] = [await auth.getUser(b.keep), await auth.getUser(b.from)];
  const admins = (await db.ref('admins').get()).val() || {}, rolesMap = (await db.ref('adminRoles').get()).val() || {};
  const choices = b.choices && typeof b.choices === 'object' ? b.choices : {};
  const touchesAdmin = admins[b.keep] === true || admins[b.from] === true || choices.roles === 'from';
  if (touchesAdmin && !me.perms.roles) throw new ctx.HttpError(403, 'forbidden', '관리자 계정이 들어 있는 통합은 최고관리자만 할 수 있어요.');

  const nodes = await rootNodes(ctx);
  const [sk, sf] = [await readSections(ctx, b.keep, nodes), await readSections(ctx, b.from, nodes)];
  // 마지막 최고관리자 보호: 합친 뒤에도 최고관리자가 한 명 이상 남아야 해요
  const isOwner = (uid, role) => admins[uid] === true && (!role || role.grade === 'owner');
  const keepAdminAfter = choices.roles === 'from' ? admins[b.from] === true : admins[b.keep] === true;
  const keepRoleAfter = choices.roles === 'from' ? rolesMap[b.from] : rolesMap[b.keep];
  const owners = Object.keys(admins).filter((u) => admins[u] === true && u !== b.from && u !== b.keep && (!rolesMap[u] || rolesMap[u].grade === 'owner'));
  if (keepAdminAfter && (!keepRoleAfter || keepRoleAfter.grade === 'owner')) owners.push(b.keep);
  if ((isOwner(b.from, rolesMap[b.from]) || isOwner(b.keep, rolesMap[b.keep])) && !owners.length) throw new ctx.HttpError(400, 'last_owner', '합친 뒤 최고관리자가 한 명도 남지 않아요. 관리자 구역은 최고관리자 쪽을 가져와 주세요.');

  // 1) 되돌릴 수 있게 통째로 백업
  // 주의: Realtime Database 키에는 / . $ # [ ] 를 쓸 수 없어요. 경로·구역 이름(예: users.consent)을 키로 쓰면 저장이 거절돼 통합이 통째로 실패하므로 [{ path, value }] 목록으로 저장해요
  const backupVals = (S) => { const o = []; Object.keys(S).forEach((id) => Object.keys(S[id].values).forEach((p) => o.push({ path: p, value: S[id].values[p] }))); return o; };
  const bk = await db.ref('accountMergeBackups').push({
    ts: Date.now(), by: caller.email || caller.uid, keep: b.keep, from: b.from,
    keepAuth: { email: uk.email || '', displayName: uk.displayName || '', photoURL: uk.photoURL || '', providers: (uk.providerData || []).map((p) => ({ providerId: p.providerId, uid: p.uid || '' })) },
    fromAuth: { email: uf.email || '', displayName: uf.displayName || '', photoURL: uf.photoURL || '', emailVerified: !!uf.emailVerified, providers: (uf.providerData || []).map((p) => ({ providerId: p.providerId, uid: p.uid || '' })) },
    keepData: backupVals(sk), fromData: backupVals(sf), choices: Object.keys(choices).map((k) => ({ section: k, take: choices[k] })), // 구역 이름에 . 이 있어 키로 쓰지 못해요
  });

  // 2) 고른 구역을 from → keep 으로 옮겨요 (from 에 그 구역이 없으면 아무것도 바꾸지 않아요)
  const copied = [];
  for (const id of Object.keys(sf)) {
    if (choices[id] !== 'from') continue;
    const updates = {};
    // keep 쪽의 같은 구역은 통째로 바꿔요: from 값으로 덮어쓰고, from 에 없는 keep 경로는 지워요
    Object.keys(sk[id] ? sk[id].values : {}).forEach((p) => { updates[p] = null; });
    Object.keys(sf[id].values).forEach((p) => { updates[p.split(b.from).join(b.keep)] = rewrite(sf[id].values[p], b.from, b.keep); });
    await db.ref().update(updates);
    copied.push(id);
  }
  // PAL Design 공유 디자인의 주인(ownerUid)도 따라가요 (canva 구역을 가져왔거나, from 의 공유가 남아 있을 때)
  try {
    const shared = await db.ref('pal_canva/shared').orderByChild('ownerUid').equalTo(b.from).get();
    if (shared.exists() && choices.canva === 'from') { const u = {}; Object.keys(shared.val()).forEach((k) => { u[`pal_canva/shared/${k}/ownerUid`] = b.keep; }); await db.ref().update(u); }
  } catch (e) { /* 공유 디자인 조회 실패는 통합을 막지 않아요 */ }
  if (choices.authProfile === 'from') {
    const p = {}; if (uf.displayName) p.displayName = uf.displayName; if (uf.photoURL) p.photoURL = uf.photoURL;
    if (Object.keys(p).length) await auth.updateUser(b.keep, p);
  }

  // 3) from 계정을 Auth 에서 지우고(로그인 방법을 비워야 옮길 수 있어요), 그 로그인 방법(Google 등)을 keep 에 이어 붙여요
  const notes = [], linked = [];
  const keepHas = new Set((uk.providerData || []).map((p) => p.providerId));
  await auth.deleteUser(b.from);
  for (const p of (uf.providerData || [])) {
    if (p.providerId === 'password') { if (!keepHas.has('password')) notes.push('password_not_moved'); continue; } // 비밀번호는 옮길 수 없어요 → 남은 이메일로 "비밀번호 재설정"
    if (keepHas.has(p.providerId) || !p.uid) continue;
    try { await auth.updateUser(b.keep, { providerToLink: { providerId: p.providerId, uid: p.uid } }); linked.push(p.providerId); }
    catch (e) { notes.push('link_failed:' + p.providerId); console.error('provider link failed', e && (e.code || e.message)); }
  }

  // PAL Mail: from 의 메일과 주소는 고르지 않아도 keep 으로 모두 옮겨요 (지워지면 되돌릴 수 없어서)
  try { if (await require('./palmail-core.js').moveMailbox(db, b.from, b.keep)) copied.push('palmail'); } catch (e) { notes.push('palmail_move_failed'); console.error('palmail move failed', e && e.message); }
  try { if (await require('./paldrive-core.js').moveDrive(db, b.from, b.keep)) copied.push('paldrive'); } catch (e) { notes.push('paldrive_move_failed'); console.error('paldrive move failed', e && e.message); }

  // 4) from 의 기록 정리 + 흔적 남기기
  const rm = {};
  Object.keys(sf).forEach((id) => Object.keys(sf[id].values).forEach((p) => { rm[p] = null; }));
  try { await require('./id-core.js').releaseId(db, b.from, b.keep); } catch (e) { notes.push('username_move_failed'); console.error('username move failed', e && e.message); }
  rm[`users/${b.from}`] = null; rm[`admins/${b.from}`] = null; rm[`adminRoles/${b.from}`] = null;
  await db.ref().update(rm);
  await db.ref(`accountMerges/${b.from}`).set({ into: b.keep, at: Date.now(), by: caller.email || caller.uid, backup: bk.key });
  return { keep: b.keep, from: b.from, copied, linked, notes, backup: bk.key };
}

module.exports = { compare, merge };
