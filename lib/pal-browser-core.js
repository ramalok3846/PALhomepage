// PALbrowser 앱·설치 프로그램용 서버 API (Vercel Node 함수 · Cloudflare Worker 공용)   POST /api/download   { action, ... }
//
// 앱 로그인 (기기 연결 방식 — 설치 프로그램·앱이 브라우저 로그인 결과를 받아가요. 비밀번호는 앱이 보지 않아요)
//   link-start    (로그인 없이, { app:'paldrive' } 면 PAL Drive 연결 화면)   → { code, secret, verifyUrl, ttlSec }   앱이 연결 코드를 만들고 secret 은 앱만 가져요
//   link-approve  (Bearer ID 토큰, { code })  /pal_browser/link 화면에서 로그인한 사람이 "이 기기를 연결"을 눌렀을 때 → 커스텀 토큰을 보관
//   link-poll     (로그인 없이, { code, secret })  앱이 몇 초마다 물어봐요 → pending | approved(+customToken, 1회만) | expired
// 세션·기록
//   session       (Bearer)        → { ok, uid, name, email, plan, planName, planUntil, admin }   로그인 · 계정 상태 · 요금제 확인
//   event         (Bearer, { type, version, detail })   이용내역·무결성 이벤트 기록 (이용약관에 적은 항목만, 아래 TYPES)
//   icon          (로그인 없이, { id })  관리자가 올린 아이콘 그림(PNG, base64)
//   admin-icon-upload { name, png, apply } / admin-icon-delete { id }   (최고관리자)
//   config        (로그인 없이)   → { logoDefault, logos, notice }   관리자가 정한 앱 설정 (앱이 열 때마다 확인)
// 관리자 (최고관리자 전용)
//   admin-config-get / admin-config-set { logoDefault, notice }
//   admin-users   { limit }       → 앱 이용자 요약 (마지막 이용 · 버전 · 이벤트 수)
//   admin-events  { type, uid, limit }  → 최근 이벤트 (무결성 문제만 보려면 type: "alerts")
//
// 데이터(서버만 읽고 씀 — database.rules 의 기본 거부 규칙 "$other" 로 막혀 있어요, 규칙 변경 없음):
//   palBrowser/links/{CODE}  { h: secret 해시, t: 만든 시각, s: 'pending'|'approved', u, ct }   10분 안에 쓰이거나 버려져요
//   palBrowser/users/{uid}   { first, last, version, os, n: { 이벤트: 횟수 }, recent: [시각…] }
//   palBrowser/events/{uid}/{pushId} { type, version, detail, ts }   계정별 이용·무결성 기록 (탈퇴하면 지워져요)
//   palBrowser/alerts/{pushId}       { uid, type, version, detail, ts }   무결성 경고만 모은 목록 (관리자 화면용, uid 로만 남음)
//   palBrowser/config        { logoDefault, logoAllowed[], logoLocked, logoMode, notice }   앱 아이콘 정책: 기본값 · 고를 수 있는 목록(자동 변경 때는 순환 목록) · 잠금 · 자동 변경 방식
const minor = require('./minor.js');
const base = require('./admin-accounts-core.js');

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 헷갈리는 글자(0 O 1 I L) 제외
const LINK_TTL_SEC = 600;
const TYPES = ['launch', 'login', 'logout', 'update', 'repair', 'tamper', 'unknown_file', 'rollback', 'launcher_missing', 'offline_block', 'logo_change', 'terms_accept'];
const ALERT_TYPES = ['tamper', 'unknown_file', 'rollback', 'launcher_missing'];
const LOGO_IDS = ['pal', 'window', 'spark', 'night', 'xmas-pal', 'xmas-night', 'xmas-window', 'xmas-red'];
const LOGO_NAMES = { pal: '기본', window: '브라우저 창', spark: '스파크', night: '나이트', 'xmas-pal': '크리스마스', 'xmas-night': '크리스마스 밤', 'xmas-window': '크리스마스 눈 창', 'xmas-red': '크리스마스 레드' };
const LOGO_MODES = ['fixed', 'hour', 'day', 'weekday', 'week', 'month']; // 앱 아이콘 자동 변경: 고정 · 시간별 · 일별 · 요일별 · 주별 · 월별 (순환 목록은 logoAllowed, 비면 모든 아이콘)
const LOGO_ID = /^[a-z0-9_-]{1,20}$/; // 앱이 아는 아이콘(내장 4종 + 서명된 목록의 추가 아이콘)만 실제로 쓰여요. 서버는 안전한 이름인지만 확인해요.
const MAX_ICONS = 30, MAX_ICON_BYTES = 400 * 1024; // 관리자가 올리는 아이콘: 화면에서 256×256 PNG 로 바꿔 보내요
const SITE = 'https://www.ramalok.kr';
const MAX_EVENTS_PER_HOUR = 40;

class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const str = (v, n) => String(v == null ? '' : v).slice(0, n);

function createHandler(getAdmin, getEnv, now, deps) {
  const envOf = getEnv || (() => process.env);
  const clock = now || (() => Date.now());
  const d = deps || {};
  const cr = () => d.crypto || globalThis.crypto;

  function randomCode(n) { const b = new Uint8Array(n); cr().getRandomValues(b); let s = ''; for (let i = 0; i < n; i++) s += ALPHABET[b[i] % ALPHABET.length]; return s; }
  function randomSecret() { const b = new Uint8Array(24); cr().getRandomValues(b); return Buffer.from(b).toString('base64url'); }
  async function sha256Hex(s) { const h = await cr().subtle.digest('SHA-256', new TextEncoder().encode(s)); return Buffer.from(h).toString('hex'); }
  const sameHex = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
  const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  async function authOf(admin, req) {
    const m = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
    if (!m) throw new HttpError(401, 'missing_token');
    let decoded; try { decoded = await admin.auth().verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
    const rec = await admin.auth().getUser(decoded.uid);
    if (rec.disabled) throw new HttpError(403, 'user_disabled');
    return { uid: decoded.uid, rec };
  }
  async function guardian(db, uid) { const mi = await minor.minorInfo(db, uid); if (mi && mi.status !== 'approved') throw new HttpError(403, 'guardian_consent_required', '법정대리인 동의가 끝나야 쓸 수 있어요.'); }
  async function requireOwner(db, uid) {
    if ((await db.ref(`admins/${uid}`).get()).val() !== true) throw new HttpError(403, 'not_admin');
    const role = (await db.ref(`adminRoles/${uid}`).get()).val();
    if (role && role.grade !== 'owner') throw new HttpError(403, 'forbidden', '최고관리자만 볼 수 있어요.');
  }
  // 올린 아이콘 목록(이름·해시·크기만). 그림 데이터는 palBrowser/iconData 에 따로 두고 필요할 때만 읽어요.
  async function readIcons(db) {
    const m = (await db.ref('palBrowser/iconMeta').get()).val() || {};
    return Object.entries(m).filter(([id, v]) => LOGO_ID.test(id) && v && v.sha256).sort((a, z) => (a[1].t || 0) - (z[1].t || 0))
      .map(([id, v]) => ({ id, name: str(v.name, 30) || id, sha256: String(v.sha256), size: Number(v.size) || 0 }));
  }
  // PNG 만 받아요: 서명 8바이트 + IHDR 의 가로·세로가 256 인지 확인
  function parseIcon(b64) {
    if (typeof b64 !== 'string' || b64.length > Math.ceil(MAX_ICON_BYTES / 3) * 4 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw new HttpError(400, 'invalid_image');
    const bytes = Buffer.from(b64, 'base64');
    if (bytes.length < 33 || bytes.length > MAX_ICON_BYTES || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new HttpError(400, 'invalid_image');
    if (bytes.subarray(12, 16).toString('latin1') !== 'IHDR' || bytes.readUInt32BE(16) !== 256 || bytes.readUInt32BE(20) !== 256) throw new HttpError(400, 'invalid_size', '256×256 PNG 여야 해요.');
    return bytes;
  }
  async function sha256Bytes(b) { return Buffer.from(await cr().subtle.digest('SHA-256', b)).toString('hex'); }
  async function readConfig(db) {
    const c = (await db.ref('palBrowser/config').get()).val() || {};
    const okId = (v) => LOGO_ID.test(String(v || ''));
    const logoDefault = okId(c.logoDefault) ? String(c.logoDefault) : '';
    const logoAllowed = Array.isArray(c.logoAllowed) ? c.logoAllowed.filter(okId).map(String).slice(0, 40) : [];
    const logoMode = LOGO_MODES.includes(c.logoMode) ? c.logoMode : 'fixed';
    return { logoDefault, logoAllowed, logoLocked: c.logoLocked === true, logoMode, icons: await readIcons(db), notice: str(c.notice, 300), logos: LOGO_IDS.map((id) => ({ id, name: LOGO_NAMES[id], ...(id.startsWith('xmas-') ? { file: id + '.png' } : {}) })) };
  }

  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const send = (s, b) => res.status(s).json(b);
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      const env = envOf();
      if (base.missingEnv(env).length) return send(500, { error: 'server_misconfigured' });
      const b = req.body && typeof req.body === 'object' ? req.body : {};
      const action = String(b.action || '');
      const admin = getAdmin(env), db = admin.database(), t = clock();

      // ---------- 기기 연결 ----------
      if (action === 'link-start') {
        const code = randomCode(8), secret = randomSecret(), page = b.app === 'paldrive' ? 'paldrive' : 'pal_browser'; // PAL Drive 데스크톱 앱도 같은 방식으로 로그인해요
        await db.ref(`palBrowser/links/${code}`).set({ h: await sha256Hex(secret), t, s: 'pending' });
        return send(200, { ok: true, code, secret, ttlSec: LINK_TTL_SEC, verifyUrl: `${SITE}/${page}/link?code=${code}` });
      }
      if (action === 'link-approve') {
        const me = await authOf(admin, req); await guardian(db, me.uid);
        const code = cleanCode(b.code); if (code.length !== 8) throw new HttpError(400, 'invalid_code');
        const ref = db.ref(`palBrowser/links/${code}`); const rec = (await ref.get()).val();
        if (!rec || t - rec.t > LINK_TTL_SEC * 1000) { if (rec) await ref.remove(); throw new HttpError(404, 'code_not_found', '연결 코드가 없거나 시간이 지났어요. 앱에서 새 코드를 만들어 주세요.'); }
        if (rec.s === 'approved') throw new HttpError(409, 'already_approved');
        const customToken = await admin.auth().createCustomToken(me.uid);
        await ref.set({ ...rec, s: 'approved', u: me.uid, ct: customToken, a: t });
        return send(200, { ok: true });
      }
      if (action === 'link-poll') {
        const code = cleanCode(b.code), secret = String(b.secret || '');
        if (code.length !== 8 || !secret) throw new HttpError(400, 'invalid_request');
        const ref = db.ref(`palBrowser/links/${code}`); const rec = (await ref.get()).val();
        if (!rec) return send(200, { ok: true, status: 'expired' });
        if (!sameHex(rec.h || '', await sha256Hex(secret))) throw new HttpError(403, 'bad_secret');
        if (t - rec.t > LINK_TTL_SEC * 1000) { await ref.remove(); return send(200, { ok: true, status: 'expired' }); }
        if (rec.s !== 'approved') return send(200, { ok: true, status: 'pending' });
        await ref.remove(); // 한 번만 받을 수 있어요
        return send(200, { ok: true, status: 'approved', customToken: rec.ct });
      }

      // ---------- 앱 설정 (로그인 없이) ----------
      if (action === 'config') return send(200, { ok: true, ...(await readConfig(db)) });
      if (action === 'icon') { // 올린 아이콘 그림 (앱이 config 의 sha256 과 맞는지 확인하고 써요)
        const id = String(b.id || '');
        if (!LOGO_ID.test(id)) throw new HttpError(400, 'invalid_logo');
        const meta = (await db.ref(`palBrowser/iconMeta/${id}`).get()).val();
        const png = meta && (await db.ref(`palBrowser/iconData/${id}`).get()).val();
        if (!png) throw new HttpError(404, 'icon_not_found');
        return send(200, { ok: true, id, sha256: meta.sha256, png });
      }

      // ---------- 로그인이 필요한 것 ----------
      const me = await authOf(admin, req);
      if (action === 'session') {
        await guardian(db, me.uid);
        const bill = (await db.ref(`billing/${me.uid}`).get()).val() || {};
        const planId = str(bill.plan || 'free', 40); const plan = (await db.ref(`plans/${planId}`).get()).val();
        const isAdmin = (await db.ref(`admins/${me.uid}`).get()).val() === true;
        const role = isAdmin ? (await db.ref(`adminRoles/${me.uid}`).get()).val() : null;
        return send(200, { ok: true, uid: me.uid, name: str(me.rec.displayName, 60), email: str(me.rec.email, 120), plan: planId, planName: str(plan && plan.name, 40) || (planId === 'free' ? '무료' : planId), planUntil: Number(bill.planUntil) || 0, admin: isAdmin && (!role || role.grade === 'owner') });
      }
      if (action === 'event') {
        const type = String(b.type || '');
        if (!TYPES.includes(type)) throw new HttpError(400, 'invalid_type');
        const uref = db.ref(`palBrowser/users/${me.uid}`); const cur = (await uref.get()).val() || {};
        const recent = (Array.isArray(cur.recent) ? cur.recent : []).filter((x) => t - Number(x) < 3600e3);
        if (recent.length >= MAX_EVENTS_PER_HOUR) throw new HttpError(429, 'too_many_events');
        recent.push(t);
        const detail = {}; const src = b.detail && typeof b.detail === 'object' ? b.detail : {};
        Object.keys(src).slice(0, 6).forEach((k) => { if (/^[a-z_]{1,20}$/.test(k)) detail[k] = str(src[k], 120); });
        const n = { ...(cur.n || {}) }; n[type] = (Number(n[type]) || 0) + 1;
        await uref.set({ first: cur.first || t, last: t, version: str(b.version, 20), os: str(b.os, 40), n, recent });
        const ev = { type, version: str(b.version, 20), detail, ts: t };
        await db.ref(`palBrowser/events/${me.uid}`).push(ev);
        if (ALERT_TYPES.includes(type)) await db.ref('palBrowser/alerts').push({ uid: me.uid, ...ev });
        return send(200, { ok: true });
      }

      // ---------- 관리자 ----------
      if (action.startsWith('admin-')) {
        await requireOwner(db, me.uid);
        if (action === 'admin-config-get') return send(200, { ok: true, ...(await readConfig(db)) });
        if (action === 'admin-icon-upload') {
          const bytes = parseIcon(b.png);
          if ((await readIcons(db)).length >= MAX_ICONS) throw new HttpError(409, 'too_many_icons', `아이콘은 ${MAX_ICONS}개까지 올릴 수 있어요. 안 쓰는 것을 지워 주세요.`);
          const id = 'c' + randomCode(8).toLowerCase(), name = str(b.name, 30).trim() || '올린 아이콘';
          await db.ref(`palBrowser/iconData/${id}`).set(b.png);
          await db.ref(`palBrowser/iconMeta/${id}`).set({ name, sha256: await sha256Bytes(bytes), size: bytes.length, t, by: me.uid });
          if (b.apply === true) { // 모든 사용자에게 바로 적용: 기본 아이콘으로 지정하고 잠금 (정책 화면에서 다시 풀 수 있어요)
            const cur = (await db.ref('palBrowser/config').get()).val() || {};
            const allowed = Array.isArray(cur.logoAllowed) && cur.logoAllowed.length ? { logoAllowed: cur.logoAllowed.concat(id).slice(-40) } : {};
            await db.ref('palBrowser/config').set({ ...cur, ...allowed, logoDefault: id, logoLocked: true, logoMode: 'fixed', updatedAt: t, updatedBy: me.uid });
          }
          await base.logAudit(db, { uid: me.uid, email: me.rec.email }, 'palBrowser.icon.upload', id, name + (b.apply === true ? ' (바로 적용)' : ''));
          return send(200, { ok: true, id, ...(await readConfig(db)) });
        }
        if (action === 'admin-icon-delete') {
          const id = String(b.id || '');
          if (!LOGO_ID.test(id) || !(await db.ref(`palBrowser/iconMeta/${id}`).get()).val()) throw new HttpError(404, 'icon_not_found');
          await db.ref(`palBrowser/iconMeta/${id}`).remove();
          await db.ref(`palBrowser/iconData/${id}`).remove();
          const cur = (await db.ref('palBrowser/config').get()).val() || {};
          const next = { ...cur, updatedAt: t, updatedBy: me.uid };
          if (next.logoDefault === id) { next.logoDefault = ''; next.logoLocked = false; }
          if (Array.isArray(next.logoAllowed)) next.logoAllowed = next.logoAllowed.filter((x) => x !== id);
          await db.ref('palBrowser/config').set(next);
          await base.logAudit(db, { uid: me.uid, email: me.rec.email }, 'palBrowser.icon.delete', id, '');
          return send(200, { ok: true, ...(await readConfig(db)) });
        }
        if (action === 'admin-config-set') {
          const next = {};
          if (b.logoDefault !== undefined) { if (b.logoDefault !== '' && !LOGO_ID.test(String(b.logoDefault))) throw new HttpError(400, 'invalid_logo'); next.logoDefault = String(b.logoDefault); }
          if (b.logoAllowed !== undefined) {
            if (!Array.isArray(b.logoAllowed) || b.logoAllowed.length > 40 || b.logoAllowed.some((x) => !LOGO_ID.test(String(x)))) throw new HttpError(400, 'invalid_logo');
            next.logoAllowed = b.logoAllowed.map(String);
          }
          if (b.logoLocked !== undefined) next.logoLocked = b.logoLocked === true;
          if (b.logoMode !== undefined) { if (!LOGO_MODES.includes(b.logoMode)) throw new HttpError(400, 'invalid_mode'); next.logoMode = b.logoMode; }
          if (b.notice !== undefined) next.notice = str(b.notice, 300);
          const cur = (await db.ref('palBrowser/config').get()).val() || {};
          await db.ref('palBrowser/config').set({ ...cur, ...next, updatedAt: t, updatedBy: me.uid });
          await base.logAudit(db, { uid: me.uid, email: me.rec.email }, 'palBrowser.config', '*', JSON.stringify(next));
          return send(200, { ok: true, ...(await readConfig(db)) });
        }
        if (action === 'admin-users') {
          const all = (await db.ref('palBrowser/users').get()).val() || {};
          const rows = Object.entries(all).map(([uid, v]) => ({ uid, first: v.first || 0, last: v.last || 0, version: v.version || '', os: v.os || '', n: v.n || {} }))
            .sort((a, z) => z.last - a.last).slice(0, Math.min(Number(b.limit) || 100, 200));
          for (const r of rows) { try { const u = await admin.auth().getUser(r.uid); r.email = u.email || ''; r.name = u.displayName || ''; } catch (e) { r.email = ''; r.name = ''; } }
          return send(200, { ok: true, users: rows });
        }
        if (action === 'admin-events') {
          const lim = Math.min(Number(b.limit) || 100, 300);
          const path = b.uid ? `palBrowser/events/${String(b.uid)}` : 'palBrowser/alerts';
          if (b.uid && !/^[A-Za-z0-9_-]{1,128}$/.test(String(b.uid))) throw new HttpError(400, 'invalid_uid');
          const raw = (await db.ref(path).limitToLast(lim).get()).val() || {};
          const list = Object.entries(raw).map(([id, v]) => ({ id, uid: b.uid ? String(b.uid) : v.uid, ...v })).sort((a, z) => z.ts - a.ts).slice(0, lim);
          const emails = {};
          for (const uid of [...new Set(list.map((e) => e.uid))].slice(0, 60)) { try { emails[uid] = (await admin.auth().getUser(uid)).email || ''; } catch (e) { emails[uid] = ''; } }
          return send(200, { ok: true, events: list.map((e) => ({ ...e, email: emails[e.uid] || '' })) });
        }
        if (action === 'admin-user') {
          const uid = String(b.uid || '');
          if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) throw new HttpError(400, 'invalid_uid');
          let rec = null; try { rec = await admin.auth().getUser(uid); } catch (e) { throw new HttpError(404, 'user_not_found'); }
          const sum = (await db.ref(`palBrowser/users/${uid}`).get()).val() || {};
          const bill = (await db.ref(`billing/${uid}`).get()).val() || {};
          const planId = str(bill.plan || 'free', 40); const plan = (await db.ref(`plans/${planId}`).get()).val();
          const raw = (await db.ref(`palBrowser/events/${uid}`).limitToLast(150).get()).val() || {};
          const events = Object.entries(raw).map(([id, v]) => ({ id, ...v })).sort((a, z) => z.ts - a.ts);
          return send(200, { ok: true, user: { uid, email: rec.email || '', name: rec.displayName || '', disabled: !!rec.disabled, plan: planId, planName: str(plan && plan.name, 40) || (planId === 'free' ? '무료' : planId), first: sum.first || 0, last: sum.last || 0, version: sum.version || '', os: sum.os || '', n: sum.n || {} }, events });
        }        throw new HttpError(400, 'unknown_action');
      }
      throw new HttpError(400, 'unknown_action');
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      console.error('pal-browser error:', err && err.code, err && err.message);
      send(500, { error: 'server_error' });
    }
  };
}

module.exports = { createHandler, TYPES, ALERT_TYPES, LOGO_IDS, LINK_TTL_SEC };
