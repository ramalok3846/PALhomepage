// PAL Drive 관리자 기능 — /api/paldrive 의 admin* · policy · setPolicy (lib/paldrive-core.js 가 로그인 확인 뒤 불러요)
//  권한: admins/{uid} === true 이고 adminRoles 등급의  security = 설정·기록,  accounts = 사용자·파일·공유 링크
//  바꾸는 작업은 12시간 안에 로그인한 토큰만. 파일 "내용"은 관리자도 열 수 없어요. 모든 변경은 auditLog 에 남아요.
//  저장: paldrive/config (정책) · paldrive/adminUsers/{uid} = { status:'ok'|'readonly'|'blocked', totalGB, note }
const Roles = require('../js/pal-roles.js');
const policyLib = require('./paldrive-policy.js');
const redirectLib = require('./pal-redirects.js');

const FRESH_SEC = 12 * 3600;
const UID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const WRITES = new Set(['setPolicy', 'setRedirects', 'adminSetUser', 'adminDeleteFile', 'adminRevokeLink', 'adminRevokeLinks', 'adminWipe']);
const NEED = { policy: ['security'], setPolicy: ['security'], redirects: ['security'], setRedirects: ['security'], adminLog: ['security'], adminStats: ['security', 'accounts'],
  adminFind: ['accounts'], adminSetUser: ['accounts'], adminDeleteFile: ['accounts'], adminWipe: ['accounts'], adminLinks: ['accounts'], adminRevokeLink: ['accounts'], adminRevokeLinks: ['accounts'] };
const val = async (db, p) => (await db.ref(p).get()).val();
const dayOf = (now) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);

/** 관리자면 { grade, label, perms }, 아니면 null */
async function roleOf(db, uid) {
  return (await val(db, `admins/${uid}`)) === true ? Roles.resolve(await val(db, `adminRoles/${uid}`)) : null;
}
const isAdminAction = (a) => a === 'adminMe' || Object.prototype.hasOwnProperty.call(NEED, a);

/** ctx: { admin, db, env, me, role, t, b, HttpError, erase(uid, ids, items), subtree(items, tops), wipe(uid), usedOf, limits(policy) } */
async function run(action, ctx) {
  const { admin, db, env, me, role, t, b, HttpError } = ctx, uid = me.uid;
  if (!role) throw new HttpError(403, 'not_admin', '관리자 계정만 쓸 수 있어요.');
  const can = { settings: !!role.perms.security, users: !!role.perms.accounts };
  if (action === 'adminMe') {
    const vt = await val(db, 'paldrive/stats/vt');
    return { me: { uid, email: me.email || '', grade: role.grade, label: role.label, authTime: Number(me.auth_time) || 0 }, can, virusTotal: !!env.VIRUSTOTAL_API_KEY, vtToday: vt && vt.day === dayOf(t) ? vt.n : 0 };
  }
  if (!NEED[action].some((p) => role.perms[p])) throw new HttpError(403, 'forbidden', '이 작업을 할 권한(등급)이 없어요.');
  if (WRITES.has(action) && !(Number(me.auth_time) > t / 1000 - FRESH_SEC)) throw new HttpError(401, 'reauth_required', '보안을 위해 로그아웃한 뒤 다시 로그인하고 바꿔 주세요.');
  const log = (name, target, detail) => require('./admin-accounts-core.js').logAudit(db, { uid, email: me.email || '' }, name, `paldrive ${target}`.trim(), detail);
  const readPolicy = async () => policyLib.normalize(await val(db, 'paldrive/config'));
  const nameOf = async (u) => (await val(db, `users/${u}/username`)) || '';

  if (action === 'policy' || action === 'setPolicy') {
    if (action === 'setPolicy') {
      const before = await readPolicy(), p = policyLib.normalize({ ...before, ...(b.policy && typeof b.policy === 'object' ? b.policy : {}) });
      const saved = { ...p }; policyLib.LISTS.forEach((k) => { saved[k] = p[k].join(' ') || '-'; });
      await db.ref('paldrive/config').set(saved);
      const changed = Object.keys(p).filter((k) => String(p[k]) !== String(before[k]));
      await log('drive.settings', 'config', changed.map((k) => `${k}=${String(p[k]).slice(0, 30)}`).join(', ') || '변경 없음');
    }
    return { policy: await readPolicy(), defaults: policyLib.DEFAULTS, bounds: policyLib.BOUNDS, virusTotal: !!env.VIRUSTOTAL_API_KEY };
  }
  if (action === 'redirects' || action === 'setRedirects') {
    if (action === 'setRedirects') {
      const next = redirectLib.normalize(b.rules);
      await db.ref('paldrive/redirects').set(next);
      await log('drive.settings', 'redirects', redirectLib.SERVICES.map((s) => `${s}=${next[s].mode}`).join(', '));
    }
    return { rules: redirectLib.normalize(await val(db, 'paldrive/redirects')) };
  }
  if (action === 'adminLog') {
    const all = Object.values((await db.ref('auditLog').limitToLast(500).get()).val() || {});
    return { items: all.filter((x) => /^pal(drive|mail)/.test(String(x.target || ''))).sort((x, y) => y.ts - x.ts).slice(0, 100) };
  }
  if (action === 'adminStats') {
    const users = (await val(db, 'paldrive/users')) || {}, links = (await val(db, 'paldrive/links')) || {};
    let files = 0, bytes = 0, trashed = 0, owners = 0;
    for (const d of Object.values(users)) {
      const list = Object.values(d.items || {}).filter((i) => !i.dir);
      if (list.length) owners++;
      list.forEach((i) => { files++; bytes += Number(i.size) || 0; if (i.trashedAt) trashed++; });
    }
    const vt = await val(db, 'paldrive/stats/vt');
    return { users: owners, files, bytes, trashed, links: Object.values(links).filter((l) => l.until > t).length, vtToday: vt && vt.day === dayOf(t) ? vt.n : 0 };
  }
  if (action === 'adminLinks') {
    const links = (await val(db, 'paldrive/links')) || {}, cache = {};
    const list = [];
    for (const [token, l] of Object.entries(links).sort((a, z) => z[1].until - a[1].until).slice(0, 200)) {
      if (l.until <= t) continue;
      const c = cache[l.uid] || (cache[l.uid] = { items: (await val(db, `paldrive/users/${l.uid}/items`)) || {}, id: await nameOf(l.uid) });
      list.push({ token, uid: l.uid, owner: c.id, name: (c.items[l.id] || {}).name || '(없음)', until: l.until, today: l.day === dayOf(t) ? l.n : 0 });
    }
    return { items: list };
  }
  if (action === 'adminRevokeLink') {
    const token = String(b.token || '');
    if (!/^[a-f0-9]{32}$/.test(token)) throw new HttpError(400, 'bad_id');
    const l = await val(db, `paldrive/links/${token}`);
    if (l) { await db.ref(`paldrive/users/${l.uid}/items/${l.id}/link`).remove(); await db.ref(`paldrive/links/${token}`).remove(); await log('drive.link', l.uid, '공유 링크 끊기'); }
    return {};
  }

  // ---- 여기부터는 한 사용자를 다루는 작업 ----
  let target = String(b.uid || '');
  if (action === 'adminFind') {
    const q = String(b.q || '').trim();
    if (!q) throw new HttpError(400, 'bad_query', 'PAL 아이디, 이메일 또는 UID 를 적어 주세요.');
    if (q.includes('@') && !q.toLowerCase().endsWith('@ramalok.kr')) { try { target = (await admin.auth().getUserByEmail(q.toLowerCase())).uid; } catch (e) { target = ''; } }
    else {
      const low = q.toLowerCase().replace(/@ramalok\.kr$/, '');
      const byId = /^[a-z][a-z0-9_]{3,19}$/.test(low) ? await val(db, `usernames/${low}`) : null;
      target = typeof byId === 'string' ? byId : UID_RE.test(q) ? q : '';
    }
  }
  if (!UID_RE.test(target)) throw new HttpError(404, 'user_not_found', '사용자를 찾을 수 없어요.');
  let record = null; try { record = await admin.auth().getUser(target); } catch (e) { record = null; }
  const d = (await val(db, `paldrive/users/${target}`)) || {};
  if (!record && !d.items) throw new HttpError(404, 'user_not_found', '사용자를 찾을 수 없어요.');
  const targetRole = await roleOf(db, target);
  // 다른 관리자의 드라이브는 최고관리자만
  if (targetRole && target !== uid && !role.perms.roles) throw new HttpError(403, 'protected_admin', '관리자 계정의 드라이브는 최고관리자만 다룰 수 있어요.');
  const items = d.items || {};

  if (action === 'adminFind') {
    await log('drive.view', target, '사용자 드라이브 목록 열람');
    const over = (await val(db, `paldrive/adminUsers/${target}`)) || {};
    return { user: { uid: target, email: (record && record.email) || '', id: await nameOf(target), disabled: !!(record && record.disabled), admin: targetRole ? targetRole.label : '' },
      override: { status: over.status || 'ok', totalGB: over.totalGB || 0, note: over.note || '' }, used: ctx.usedOf(items),
      files: Object.entries(items).map(([id, i]) => ({ id, name: i.name, dir: !!i.dir, size: i.size || 0, at: i.at, trashed: !!i.trashedAt, scan: (i.scan && i.scan.v) || '', link: !!(i.link && i.link.until > t), shared: Object.keys(i.to || {}).length })).sort((x, y) => y.at - x.at).slice(0, 500) };
  }
  if (action === 'adminSetUser') {
    const status = ['ok', 'readonly', 'blocked'].includes(b.status) ? b.status : 'ok';
    const n = Number(b.totalGB), totalGB = Number.isFinite(n) && n > 0 ? Math.min(100, Math.max(0.1, n)) : 0;
    const note = String(b.note || '').slice(0, 200);
    if (target === uid && status !== 'ok') throw new HttpError(400, 'cannot_block_self', '본인 계정은 제한할 수 없어요.');
    await db.ref(`paldrive/adminUsers/${target}`).set(status === 'ok' && !totalGB && !note ? null : { status, totalGB: totalGB || null, note: note || null });
    await log('drive.user', target, `상태=${status}${totalGB ? ` 용량=${totalGB}GB` : ''}`);
    return {};
  }
  if (action === 'adminRevokeLinks') {
    for (const [id, i] of Object.entries(items)) if (i.link) { await db.ref(`paldrive/links/${i.link.t}`).remove(); await db.ref(`paldrive/users/${target}/items/${id}/link`).remove(); }
    await log('drive.link', target, '공유 링크 모두 끊기');
    return {};
  }
  if (action === 'adminDeleteFile') {
    const id = String(b.id || '');
    if (!items[id]) throw new HttpError(404, 'not_found', '파일을 찾을 수 없어요.');
    const ids = ctx.subtree(items, [id]);
    await ctx.erase(target, ids, items);
    await log('drive.delete', target, `${items[id].name} 삭제 (${ids.length}개)`);
    return { n: ids.length };
  }
  if (action === 'adminWipe') {
    if (b.confirm !== '삭제') throw new HttpError(400, 'confirm_required', '"삭제"를 입력해 주세요.');
    await ctx.wipe(target);
    await log('drive.delete', target, '드라이브 전체 삭제');
    return {};
  }
  throw new HttpError(400, 'unknown_action');
}

module.exports = { run, roleOf, isAdminAction };
