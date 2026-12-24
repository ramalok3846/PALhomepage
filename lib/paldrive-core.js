// PAL Drive 서버 기능 (Vercel · Cloudflare Worker 공용) — POST /api/paldrive
//   Authorization: Bearer <Firebase ID 토큰>  { action:'status'|'list'|'mkdir'|'upload'|'done'|'download'|'preview'|'rename'|'trash'|'restore'|'remove'|'empty', … }
//
// 파일 내용은 서버를 거치지 않아요. 서버는 "잠깐만 유효한 서명 링크"를 주고, 브라우저가 Firebase Storage 와 직접 주고받아요.
//   저장소:  paldrive/{uid}/{번호}                    (파일 이름은 주소에 넣지 않아요)
//   RTDB:    paldrive/users/{uid}/items/{번호}        = { name, parent, dir, size, type, at, pending, trashedAt }
//            paldrive/users/{uid}/day                 = { day, n }   하루 업로드 바이트
//            paldrive/users/{uid}/gone/{번호}          업로드 링크가 살아 있을 때 지운 파일. 링크가 끝난 뒤 저장소를 한 번 더 지워요.
//   규칙에 없는 경로라 브라우저에서는 막혀 있어요(서버만 읽고 써요). 규칙을 다시 게시하지 않아도 돼요.
//
// 환경변수: FIREBASE_PROJECT_ID · FIREBASE_CLIENT_EMAIL · FIREBASE_PRIVATE_KEY · FIREBASE_STORAGE_BUCKET
const minor = require('./minor.js');
const { signV4Url } = require('./gcs-sign.js');

const MB = 1024 * 1024;
const LIMIT = { total: 1024 * MB, file: 100 * MB, day: 2048 * MB, items: 1000, depth: 10, name: 120, putSec: 15 * 60, getSec: 60, viewSec: 5 * 60, stale: 60 * 60 * 1000, trashDays: 30 };
// 화면에서 바로 여는 형식. SVG · HTML 은 스크립트가 들어갈 수 있어서 넣지 않아요.
const VIEW = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', pdf: 'application/pdf' };
const viewType = (i) => (Object.values(VIEW).includes(i.type) ? i.type : VIEW[String(i.name).split('.').pop().toLowerCase()] || '');
const ID_RE = /^[a-z0-9]{12,40}$/;

class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const root = (uid) => `paldrive/users/${uid}`;
const objectOf = (uid, id) => `paldrive/${uid}/${id}`;
const val = async (db, p) => (await db.ref(p).get()).val();
const dayOf = (now) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
const newId = (now) => { const a = new Uint8Array(8); globalThis.crypto.getRandomValues(a); return now.toString(36).padStart(9, '0') + Array.from(a, (x) => x.toString(16).padStart(2, '0')).join(''); };
const cleanName = (v) => {
  const s = String(v == null ? '' : v).normalize('NFC').replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069/\\]+/g, ' ').trim().slice(0, LIMIT.name);
  if (!s || s === '.' || s === '..') throw new HttpError(400, 'bad_name', '이름을 확인해 주세요.');
  return s;
};
const cleanType = (v) => (/^[\w.+-]{1,60}\/[\w.+-]{1,100}$/.test(String(v || '')) ? String(v) : 'application/octet-stream');
const enc5987 = (s) => encodeURIComponent(s).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const usedOf = (items) => Object.values(items || {}).reduce((a, i) => a + (Number(i.size) || 0), 0);
const depthOf = (items, id) => { let n = 0; for (let p = id; p && items[p] && n <= LIMIT.depth; p = items[p].parent) n++; return n; };

/** 자기나 위 폴더가 휴지통에 있으면 true */
const trashed = (items, id) => { for (let p = id, n = 0; p && items[p] && n <= LIMIT.depth + 1; p = items[p].parent, n++) if (items[p].trashedAt) return true; return false; };
/** 고른 항목과 그 안의 모든 것 (안쪽부터) */
const subtree = (items, tops) => { const ids = [...tops], seen = new Set(ids); for (let n = 0; n < ids.length; n++) Object.keys(items).forEach((k) => { if (items[k].parent === ids[n] && !seen.has(k)) { seen.add(k); ids.push(k); } }); return ids.reverse(); };

/** 저장소 요청 (서명 링크 → fetch) */
function storage(env, doFetch, clock) {
  const bucket = String(env.FIREBASE_STORAGE_BUCKET || '').replace(/^gs:\/\//, '');
  if (!bucket) throw new HttpError(500, 'server_misconfigured', '파일 저장소가 아직 설정되지 않았어요.');
  const sign = (uid, id, o) => signV4Url({ subtle: globalThis.crypto.subtle, bucket, clientEmail: env.FIREBASE_CLIENT_EMAIL, privateKey: env.FIREBASE_PRIVATE_KEY, objectPath: objectOf(uid, id), nowMs: clock(), expiresSeconds: LIMIT.getSec, ...o });
  return {
    sign,
    /** 올라온 크기. 없으면 null */
    async size(uid, id) {
      const r = await doFetch(await sign(uid, id, { method: 'HEAD' }), { method: 'HEAD' });
      if (r.status === 404) return null;
      if (!r.ok) throw new HttpError(502, 'storage_error', '저장소를 확인하지 못했어요. 잠시 뒤 다시 해 주세요.');
      return Number(r.headers.get('content-length')) || 0;
    },
    async remove(uid, id) {
      const r = await doFetch(await sign(uid, id, { method: 'DELETE' }), { method: 'DELETE' });
      if (!r.ok && r.status !== 404) { console.error('paldrive delete failed', r.status); throw new HttpError(502, 'storage_error', '파일을 지우지 못했어요. 잠시 뒤 다시 해 주세요.'); }
    },
  };
}

/** 항목 지우기: 저장소 → 목록 순서. 업로드 링크가 아직 살아 있을 수 있는 파일은 gone 에 적어 둬요. */
async function erase(db, st, uid, ids, items, now) {
  const up = {};
  for (const id of ids) {
    const i = items[id];
    if (!i.dir) {
      await st.remove(uid, id);
      const until = (i.at || 0) + LIMIT.putSec * 1000;
      if (until > now) up[`gone/${id}`] = until;
    }
    up[`items/${id}`] = null;
  }
  if (ids.length) await db.ref(root(uid)).update(up);
}

/** 끝내지 못한 업로드, 휴지통에 30일 넘게 있던 것, 지운 뒤에 다시 올라온 파일을 정리해요 */
async function sweep(db, st, uid, items, now) {
  const stale = Object.keys(items).filter((k) => items[k].pending && now - items[k].at > LIMIT.stale);
  await erase(db, st, uid, stale, items, now);
  stale.forEach((k) => delete items[k]);
  const old = subtree(items, Object.keys(items).filter((k) => items[k].trashedAt && now - items[k].trashedAt > LIMIT.trashDays * 864e5));
  await erase(db, st, uid, old, items, now);
  old.forEach((k) => delete items[k]);
  const gone = (await val(db, `${root(uid)}/gone`)) || {};
  for (const id of Object.keys(gone)) if (gone[id] < now) { await st.remove(uid, id); await db.ref(`${root(uid)}/gone/${id}`).remove(); }
}

/** 탈퇴: 저장소의 파일을 모두 지운 뒤 목록을 지워요. 실패하면 던져서 다시 시도할 수 있게 해요. */
async function closeDrive(db, env, uid, doFetch, clock) {
  const d = await val(db, root(uid));
  if (!d) return;
  const ids = [...Object.keys(d.items || {}).filter((k) => !d.items[k].dir), ...Object.keys(d.gone || {})];
  if (ids.length) {
    const st = storage(env, doFetch || ((...a) => fetch(...a)), clock || (() => Date.now()));
    for (const id of ids) await st.remove(uid, id);
  }
  await db.ref(root(uid)).remove();
}

/** 항목 하나 추가 (개수 · 용량 확인과 추가를 한 번에) */
async function insert(db, uid, id, item) {
  let why = null;
  const r = await db.ref(`${root(uid)}/items`).transaction((v) => {
    const items = v || {}; why = null;
    if (Object.keys(items).length >= LIMIT.items) why = new HttpError(409, 'too_many', `파일과 폴더는 ${LIMIT.items}개까지예요.`);
    else if (item.parent && !(items[item.parent] && items[item.parent].dir && !trashed(items, item.parent))) why = new HttpError(404, 'no_folder', '폴더를 찾을 수 없어요.');
    else if (item.dir && depthOf(items, item.parent) >= LIMIT.depth) why = new HttpError(409, 'too_deep', `폴더는 ${LIMIT.depth}단계까지예요.`);
    else if (usedOf(items) + item.size > LIMIT.total) why = new HttpError(409, 'drive_full', '저장 공간이 부족해요. 파일을 지운 뒤 다시 올려 주세요.');
    return why ? v : { ...items, [id]: item };
  });
  if (why) throw why;
  if (!r.committed) throw new HttpError(409, 'busy', '잠시 뒤 다시 해 주세요.');
}

function createHandler(getAdmin, getEnv, now, opts) {
  const envOf = getEnv || (() => process.env), clock = now || (() => Date.now());
  const doFetch = (opts && opts.fetch) || ((...a) => fetch(...a));
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const send = (s, b) => res.status(s).json(b);
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      const env = envOf(), h = req.headers || {}, t = clock();
      const missing = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY', 'FIREBASE_STORAGE_BUCKET'].filter((k) => !env[k]);
      if (missing.length) return send(500, { error: 'server_misconfigured', missing });
      const m = /^Bearer (.+)$/.exec(h.authorization || h.Authorization || '');
      if (!m) throw new HttpError(401, 'missing_token');
      const admin = getAdmin(env), db = admin.database();
      let me; try { me = await admin.auth().verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
      const uid = me.uid, b = req.body && typeof req.body === 'object' ? req.body : {}, action = String(b.action || '');
      const mi = await minor.minorInfo(db, uid, t);
      if (mi && mi.status !== 'approved') throw new HttpError(403, 'guardian_consent_required', '보호자 동의가 끝난 뒤에 쓸 수 있어요.');
      const st = storage(env, doFetch, clock);
      const items = (await val(db, `${root(uid)}/items`)) || {};
      const pick = (v) => { const id = String(v || ''); if (!ID_RE.test(id) || !items[id]) throw new HttpError(404, 'not_found', '파일을 찾을 수 없어요.'); return id; };
      const parentOf = (v) => { const p = String(v || ''); if (p && !(ID_RE.test(p) && items[p] && items[p].dir && !trashed(items, p))) throw new HttpError(404, 'no_folder', '폴더를 찾을 수 없어요.'); return p; };

      if (action === 'status' || action === 'list') {
        await sweep(db, st, uid, items, t);
        const list = Object.keys(items).filter((k) => !items[k].pending).map((k) => ({ id: k, name: items[k].name, parent: items[k].parent || '', dir: !!items[k].dir, size: items[k].size || 0, at: items[k].at, trashedAt: items[k].trashedAt || 0, view: items[k].dir ? '' : viewType(items[k]) }));
        return send(200, { ok: true, items: list, used: usedOf(items), limit: LIMIT.total, fileLimit: LIMIT.file, trashDays: LIMIT.trashDays });
      }
      if (action === 'mkdir') {
        const id = newId(t);
        await insert(db, uid, id, { name: cleanName(b.name), parent: parentOf(b.parent), dir: true, size: 0, at: t });
        return send(200, { ok: true, id });
      }
      if (action === 'upload') {
        const size = Number(b.size);
        if (!Number.isInteger(size) || size < 0) throw new HttpError(400, 'bad_size');
        if (size > LIMIT.file) throw new HttpError(413, 'file_too_big', `파일 하나는 ${LIMIT.file / MB}MB까지 올릴 수 있어요.`);
        const name = cleanName(b.name), parent = parentOf(b.parent), type = cleanType(b.type), id = newId(t), day = dayOf(t);
        const q = await db.ref(`${root(uid)}/day`).transaction((v) => { const used = v && v.day === day ? Number(v.n) || 0 : 0; return used + size > LIMIT.day ? undefined : { day, n: used + size }; });
        if (!q.committed) throw new HttpError(429, 'daily_limit', '오늘 올릴 수 있는 양을 넘었어요. 내일 다시 올려 주세요.');
        await insert(db, uid, id, { name, parent, dir: false, size, type, at: t, pending: true });
        const headers = { 'content-type': type, 'x-goog-content-length-range': `0,${size}` }; // 적어 낸 크기보다 큰 파일은 저장소가 거절해요
        const url = await st.sign(uid, id, { method: 'PUT', headers, expiresSeconds: LIMIT.putSec });
        return send(200, { ok: true, id, url, headers });
      }
      if (action === 'done') {
        const id = pick(b.id), i = items[id];
        if (i.dir) throw new HttpError(400, 'bad_id');
        const size = await st.size(uid, id);
        if (size === null) throw new HttpError(409, 'not_uploaded', '파일이 올라오지 않았어요. 다시 올려 주세요.');
        if (size > i.size) { await erase(db, st, uid, [id], items, t); throw new HttpError(413, 'file_too_big', '파일 크기가 맞지 않아요.'); }
        await db.ref(`${root(uid)}/items/${id}`).update({ size, pending: null });
        return send(200, { ok: true, id });
      }
      if (action === 'download') {
        const id = pick(b.id), i = items[id];
        if (i.dir || i.pending || trashed(items, id)) throw new HttpError(400, 'bad_id');
        const url = await st.sign(uid, id, { disposition: `attachment; filename*=UTF-8''${enc5987(i.name)}` });
        return send(200, { ok: true, url });
      }
      if (action === 'preview') {
        const id = pick(b.id), i = items[id], type = viewType(i);
        if (i.dir || i.pending || trashed(items, id) || !type) throw new HttpError(400, 'no_preview', '미리 볼 수 없는 파일이에요.');
        const url = await st.sign(uid, id, { expiresSeconds: LIMIT.viewSec, responseType: type, disposition: `inline; filename*=UTF-8''${enc5987(i.name)}` });
        return send(200, { ok: true, url, type });
      }
      if (action === 'rename') {
        const id = pick(b.id);
        await db.ref(`${root(uid)}/items/${id}`).update({ name: cleanName(b.name) });
        return send(200, { ok: true });
      }
      if (action === 'trash') { // 폴더는 안에 있는 것도 함께 휴지통으로 (맨 위 항목에만 표시해요)
        const id = pick(b.id);
        if (items[id].pending) throw new HttpError(400, 'bad_id');
        if (!trashed(items, id)) await db.ref(`${root(uid)}/items/${id}`).update({ trashedAt: t });
        return send(200, { ok: true });
      }
      if (action === 'restore') { // 원래 폴더가 휴지통에 있으면 내 드라이브로 꺼내요
        const id = pick(b.id), p = items[id].parent;
        if (!items[id].trashedAt) return send(200, { ok: true });
        const moved = !!p && (!items[p] || trashed(items, p));
        await db.ref(`${root(uid)}/items/${id}`).update({ trashedAt: null, ...(moved ? { parent: '' } : {}) });
        return send(200, { ok: true, moved });
      }
      if (action === 'remove') { // 완전 삭제: 휴지통에 있는 것과 끝내지 못한 업로드만
        const id = pick(b.id);
        if (!items[id].pending && !trashed(items, id)) throw new HttpError(409, 'not_trashed', '먼저 휴지통으로 옮겨 주세요.');
        const ids = subtree(items, [id]);
        await erase(db, st, uid, ids, items, t);
        return send(200, { ok: true, n: ids.length });
      }
      if (action === 'empty') {
        const ids = subtree(items, Object.keys(items).filter((k) => items[k].trashedAt));
        await erase(db, st, uid, ids, items, t);
        return send(200, { ok: true, n: ids.length });
      }
      throw new HttpError(400, 'unknown_action');
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      console.error('paldrive error:', err && err.code, err && err.message);
      return send(500, { error: 'server_error' });
    }
  };
}

module.exports = { createHandler, closeDrive, LIMIT };
