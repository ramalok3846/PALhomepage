// PAL Drive 서버 기능 (Vercel · Cloudflare Worker 공용) — POST /api/paldrive
//   Authorization: Bearer <Firebase ID 토큰>  { action:'status'|'list'|'mkdir'|'upload'|'done'|'download'|'preview'|'rename'|'move'|'trash'|'restore'|'remove'|'empty', … }
//   공유:  'link'|'unlink'|'share'|'unshare'|'inbox'|'leave'   (download·preview 는 shared:true 면 공유받은 파일)
//   관리자:  'adminMe'|'policy'|'setPolicy'|'admin…'  (lib/paldrive-admin.js). 설정 항목은 lib/paldrive-policy.js
//   download·open 이 { warn:[…] } 만 주면 사용자가 확인한 뒤 ack:true 로 다시 요청해요
//   데스크톱 앱:  'rev' 는 바뀐 표시만 줘요(달라졌을 때만 list). upload 의 replace 는 고친 파일로 바꿔 넣기(예전 것은 휴지통, 공유는 이어져요)
//   로그인 없이:  { action:'open', token }  — 공유 링크 (paldrive/share.html)
//
// 파일 내용은 서버를 거치지 않아요. 서버는 "잠깐만 유효한 서명 링크"를 주고, 브라우저가 Firebase Storage 와 직접 주고받아요.
//   저장소:  paldrive/{uid}/{번호}                    (파일 이름은 주소에 넣지 않아요)
//   RTDB:    paldrive/users/{uid}/items/{번호}        = { name, parent, dir, size, type, at, pending, trashedAt }
//            (items 의 obj = 계정 병합 전 저장소 주인, link = { t, until }, to = { uid: PAL 아이디 })
//            paldrive/users/{uid}/inbox/{번호} = { o: 주인 uid, from, at }   공유받은 파일
//            paldrive/users/{uid}/blocked/{uid} = PAL 아이디    paldrive/links/{토큰} = { uid, id, until, day, n }
//            paldrive/users/{uid}/day                 = { day, n }   하루 업로드 바이트
//            paldrive/users/{uid}/gone/{번호}          업로드 링크가 살아 있을 때 지운 파일. 링크가 끝난 뒤 저장소를 한 번 더 지워요.
//   규칙에 없는 경로라 브라우저에서는 막혀 있어요(서버만 읽고 써요). 규칙을 다시 게시하지 않아도 돼요.
//
// 환경변수: FIREBASE_PROJECT_ID · FIREBASE_CLIENT_EMAIL · FIREBASE_PRIVATE_KEY · FIREBASE_STORAGE_BUCKET
const minor = require('./minor.js');
const terms = require('./terms.js');
const ids = require('./id-core.js');
const policyLib = require('./paldrive-policy.js');
const adminLib = require('./paldrive-admin.js');
const redirects = require('./pal-redirects.js');
const kids = require('./paldrive-guardian.js');
const { signV4Url } = require('./gcs-sign.js');

const MB = 1024 * 1024;
const LIMIT = { total: 5 * 1024 * MB, file: 500 * MB, day: 10 * 1024 * MB, items: 5000, depth: 10, name: 120, putSec: 15 * 60, getSec: 60, viewSec: 5 * 60, mediaSec: 60 * 60, shareTo: 20, shareDay: 30, linkOpens: 50, stale: 60 * 60 * 1000, trashDays: 30 };
// 미리보기 종류. 태그(img·video·audio·iframe)로 여는 것은 형식을 서버가 정해요. 글·문서는 화면이 받아서 글로 바꿔 보여 줘요.
// SVG 는 <img> 로만 보이게 "내려받기" 처리로 서명해요(주소를 바로 열면 스크립트가 돌 수 있어서).
const MEDIA = {
  png: ['image', 'image/png'], jpg: ['image', 'image/jpeg'], jpeg: ['image', 'image/jpeg'], gif: ['image', 'image/gif'], webp: ['image', 'image/webp'], bmp: ['image', 'image/bmp'], svg: ['image', 'image/svg+xml'],
  pdf: ['pdf', 'application/pdf'], mp4: ['video', 'video/mp4'], webm: ['video', 'video/webm'], mkv: ['video', 'video/x-matroska'],
  mov: ['video', 'video/mp4'], m4v: ['video', 'video/mp4'], avif: ['image', 'image/avif'], ico: ['image', 'image/x-icon'],
  wav: ['audio', 'audio/wav'], ogg: ['audio', 'audio/ogg'], opus: ['audio', 'audio/ogg'], flac: ['audio', 'audio/flac'],
  m4a: ['audio', 'audio/mp4'], aac: ['audio', 'audio/aac'], mp3: ['audio', 'audio/mpeg'],
};
const TEXT = ['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'xml', 'html', 'htm', 'rtf', 'log', 'tex',
  'mcp', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'properties', 'srt', 'vtt', 'sql', 'css', 'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'vue', 'py', 'ipynb', 'java', 'kt', 'c', 'h', 'cpp', 'hpp', 'cs', 'go', 'rs', 'rb', 'php', 'swift', 'lua', 'sh', 'bat', 'cmd', 'diff', 'patch'];
const ZIP = ['zip', 'mcpb', 'dxt']; // 압축 안 목록. mcpb·dxt 는 MCP 서버 묶음이라 manifest 를 보여 줘요
const DOC = ['doc', 'docx', 'dotx', 'docm', 'pptx', 'potx', 'ppsx', 'pptm', 'xlsx', 'xlsm', 'xltx', 'odt', 'odp', 'ods', 'hwp', 'hwpx'];
const { extOf } = policyLib;
/** { kind, type } 또는 null. 확장자가 없으면 올릴 때의 형식으로 봐요 */
const viewOf = (i) => {
  const e = extOf(i.name);
  if (Object.prototype.hasOwnProperty.call(MEDIA, e)) return { kind: MEDIA[e][0], type: MEDIA[e][1] };
  if (TEXT.includes(e)) return { kind: 'text' };
  if (DOC.includes(e)) return { kind: 'doc' };
  if (ZIP.includes(e)) return { kind: 'zip' };
  const m = Object.values(MEDIA).find((x) => x[1] === i.type);
  return m ? { kind: m[0], type: m[1] } : null;
};

const ID_RE = /^[a-z0-9]{12,40}$/;

class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const root = (uid) => `paldrive/users/${uid}`;
const objectOf = (uid, id) => `paldrive/${uid}/${id}`;
const ownerObj = (uid, i) => (i && i.obj) || uid; // 계정 병합으로 옮겨 온 파일은 저장소 위치가 예전 uid 예요
const val = async (db, p) => (await db.ref(p).get()).val();
const dayOf = (now) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
const newId = (now) => { const a = new Uint8Array(8); globalThis.crypto.getRandomValues(a); return now.toString(36).padStart(9, '0') + Array.from(a, (x) => x.toString(16).padStart(2, '0')).join(''); };
const cleanName = (v) => {
  const s = String(v == null ? '' : v).normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff/\\]+/g, ' ').trim().slice(0, LIMIT.name).replace(/[. ]+$/, ''); // 끝의 점·공백은 Windows 가 버려서 확장자를 속일 수 있어요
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
    /** 올라온 파일 정보 { size, gen, md5 }. 없으면 null */
    async stat(uid, id) {
      const r = await doFetch(await sign(uid, id, { method: 'HEAD' }), { method: 'HEAD' });
      if (r.status === 404) return null;
      if (!r.ok) throw new HttpError(502, 'storage_error', '저장소를 확인하지 못했어요. 잠시 뒤 다시 해 주세요.');
      const b64 = (/md5=([A-Za-z0-9+/=]+)/.exec(r.headers.get('x-goog-hash') || '') || [])[1];
      return { size: Number(r.headers.get('content-length')) || 0, gen: r.headers.get('x-goog-generation') || '', md5: b64 ? Array.from(atob(b64), (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('') : '' };
    },
    /** 앞부분 1KB */
    async head(uid, id) {
      const r = await doFetch(await sign(uid, id, {}), { method: 'GET', headers: { range: 'bytes=0-1023' } });
      if (!r.ok) throw new HttpError(502, 'storage_error', '파일을 검사하지 못했어요. 잠시 뒤 다시 해 주세요.');
      return new Uint8Array(await r.arrayBuffer()).subarray(0, 1024);
    },
    async remove(uid, id) {
      const r = await doFetch(await sign(uid, id, { method: 'DELETE' }), { method: 'DELETE' });
      if (!r.ok && r.status !== 404) { console.error('paldrive delete failed', r.status); throw new HttpError(502, 'storage_error', '파일을 지우지 못했어요. 잠시 뒤 다시 해 주세요.'); }
    },
  };
}

/** 지워지는 항목의 공유 링크와 받은 사람 목록도 지워요 */
async function unshareAll(db, id, i) {
  if (i.link) await db.ref(`paldrive/links/${i.link.t}`).remove();
  for (const to of Object.keys(i.to || {})) await db.ref(`${root(to)}/inbox/${id}`).remove();
}

/** 새 파일(id)이 예전 파일(old)을 대신해요: 공유를 이어받고 예전 것은 휴지통으로 */
async function takeOver(db, uid, old, o, id, now) {
  const to = o.to || {};
  for (const u of Object.keys(to)) {
    const s = await val(db, `${root(u)}/inbox/${old}`);
    if (s) await db.ref(`${root(u)}`).update({ [`inbox/${id}`]: s, [`inbox/${old}`]: null });
  }
  if (o.link) await db.ref(`paldrive/links/${o.link.t}/id`).set(id);
  await db.ref(root(uid)).update({ [`items/${id}/to`]: Object.keys(to).length ? to : null, [`items/${id}/link`]: o.link || null, [`items/${old}/to`]: null, [`items/${old}/link`]: null, [`items/${old}/trashedAt`]: now });
}

/** 항목 지우기: 저장소 → 목록 순서. 업로드 링크가 아직 살아 있을 수 있는 파일은 gone 에 적어 둬요. */
async function erase(db, st, uid, list, items, now) {
  const up = {};
  for (const id of list) {
    const i = items[id];
    await unshareAll(db, id, i);
    if (!i.dir) {
      await st.remove(ownerObj(uid, i), id);
      const until = (i.at || 0) + LIMIT.putSec * 1000;
      if (until > now) up[`gone/${id}`] = { t: until, o: ownerObj(uid, i) };
    }
    up[`items/${id}`] = null;
  }
  if (list.length) await db.ref(root(uid)).update(up);
}

/** 끝내지 못한 업로드, 휴지통에 30일 넘게 있던 것, 지운 뒤에 다시 올라온 파일을 정리해요 */
async function sweep(db, st, uid, items, now, trashDays, staleMs) {
  const stale = Object.keys(items).filter((k) => items[k].pending && now - items[k].at > staleMs);
  await erase(db, st, uid, stale, items, now);
  stale.forEach((k) => delete items[k]);
  const old = subtree(items, Object.keys(items).filter((k) => items[k].trashedAt && now - items[k].trashedAt > trashDays * 864e5));
  await erase(db, st, uid, old, items, now);
  old.forEach((k) => delete items[k]);
  const gone = (await val(db, `${root(uid)}/gone`)) || {};
  for (const id of Object.keys(gone)) if (gone[id].t < now) { await st.remove(gone[id].o, id); await db.ref(`${root(uid)}/gone/${id}`).remove(); }
}

/** 탈퇴·계정 삭제: 저장소의 파일을 모두 지운 뒤 목록·링크·공유를 지워요. 실패하면 던져서 다시 시도할 수 있게 해요. */
async function closeDrive(db, env, uid, doFetch, clock) {
  const d = await val(db, root(uid));
  if (!d) return;
  const items = d.items || {}, gone = d.gone || {};
  const objects = [...Object.keys(items).filter((k) => !items[k].dir).map((k) => [ownerObj(uid, items[k]), k]), ...Object.keys(gone).map((k) => [gone[k].o, k])];
  if (objects.length) {
    const st = storage(env, doFetch || ((...a) => fetch(...a)), clock || (() => Date.now()));
    for (const [o, id] of objects) await st.remove(o, id);
  }
  for (const id of Object.keys(items)) await unshareAll(db, id, items[id]);
  for (const id of Object.keys(d.inbox || {})) await db.ref(`${root(d.inbox[id].o)}/items/${id}/to/${uid}`).remove(); // 남에게 받은 것에서 나를 빼요
  await db.ref(root(uid)).remove();
  await db.ref(`paldrive/guardian/${uid}`).remove();
}

/** 계정 병합: from 의 드라이브를 keep 으로 옮겨요. 저장소 파일은 그대로 두고 위치(obj)를 적어 둬요. 용량이 넘어도 옮겨요. */
async function moveDrive(db, from, keep) {
  const d = await val(db, root(from));
  if (!d) return false;
  const up = {};
  for (const [id, i] of Object.entries(d.items || {})) {
    const to = { ...(i.to || {}) }; delete to[keep];
    up[`items/${id}`] = { ...i, ...(i.dir ? {} : { obj: ownerObj(from, i) }), to: Object.keys(to).length ? to : null };
    if (i.link) await db.ref(`paldrive/links/${i.link.t}/uid`).set(keep);
    for (const u of Object.keys(to)) await db.ref(`${root(u)}/inbox/${id}/o`).set(keep);
    if ((i.to || {})[keep]) await db.ref(`${root(keep)}/inbox/${id}`).remove();
  }
  Object.entries(d.gone || {}).forEach(([id, g]) => { up[`gone/${id}`] = g; });
  Object.entries(d.blocked || {}).forEach(([u, n]) => { up[`blocked/${u}`] = n; });
  for (const [id, s] of Object.entries(d.inbox || {})) {
    if (s.o === keep) { await db.ref(`${root(keep)}/items/${id}/to/${from}`).remove(); continue; }
    const name = (await val(db, `${root(s.o)}/items/${id}/to/${from}`)) || '';
    await db.ref(`${root(s.o)}/items/${id}/to/${from}`).remove();
    await db.ref(`${root(s.o)}/items/${id}/to/${keep}`).set(name);
    up[`inbox/${id}`] = s;
  }
  up.rev = newId(Date.now());
  await db.ref(root(keep)).update(up);
  await db.ref(root(from)).remove();
  return true;
}

/** 바뀐 표시: 데스크톱 앱이 목록을 통째로 받지 않고도 바뀐 것을 알아요 */
const touch = (db, uid, now) => db.ref(`${root(uid)}/rev`).set(newId(now));

/** 항목 하나 추가 (개수 · 용량 확인과 추가를 한 번에) */
async function insert(db, uid, id, item, total, max) {
  let why = null;
  const r = await db.ref(`${root(uid)}/items`).transaction((v) => {
    const items = v || {}; why = null;
    if (Object.keys(items).length >= max) why = new HttpError(409, 'too_many', `파일과 폴더는 ${max}개까지예요.`);
    else if (item.parent && !(items[item.parent] && items[item.parent].dir && !trashed(items, item.parent))) why = new HttpError(404, 'no_folder', '폴더를 찾을 수 없어요.');
    else if (item.dir && depthOf(items, item.parent) >= LIMIT.depth) why = new HttpError(409, 'too_deep', `폴더는 ${LIMIT.depth}단계까지예요.`);
    else if (usedOf(items) + item.size > total) why = new HttpError(409, 'drive_full', '저장 공간이 부족해요. 파일을 지운 뒤 다시 올려 주세요.');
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
      const b = req.body && typeof req.body === 'object' ? req.body : {}, action = String(b.action || '');
      const st = storage(env, doFetch, clock);
      const dispo = (how, name) => `${how}; filename*=UTF-8''${enc5987(name)}`;
      // 검사한 그 버전(generation)만 내려줘요. 검사 뒤에 업로드 링크로 바꿔치기하면 링크가 열리지 않아요.
      const pin = (i) => (i.gen ? { query: { generation: i.gen } } : {});
      const downloadUrl = (owner, id, i) => st.sign(ownerObj(owner, i), id, { disposition: dispo('attachment', i.name), ...pin(i) });
      const readPolicy = async (db) => policyLib.normalize(await val(db, 'paldrive/config'));
      /** 저장소의 파일을 검사해요 → { size, gen, scan } (파일이 없으면 null) */
      const inspect = async (owner, id, i) => {
        const o = ownerObj(owner, i), info = await st.stat(o, id);
        if (!info) return null;
        const p = await readPolicy(getAdmin(env).database());
        let scan = policyLib.inspectHead(i.name, info.size ? await st.head(o, id) : new Uint8Array(), p);
        if (scan.v !== 'block' && env.VIRUSTOTAL_API_KEY && policyLib.vtWanted(p, i.name)) {
          const day = dayOf(t); // 하루 조회 한도 (관리 화면에서 정해요)
          const q = await getAdmin(env).database().ref('paldrive/stats/vt').transaction((v) => { const n = v && v.day === day ? Number(v.n) || 0 : 0; return n >= p.vtDaily ? undefined : { day, n: n + 1 }; });
          const vt = q.committed ? await policyLib.virusTotal(env, doFetch, info.md5, p) : null;
          if (vt) { if (vt.v === 'block' || (vt.v === 'warn' && scan.v === 'ok')) scan = vt; }
          else if (p.vtFail === 'warn' && scan.v === 'ok') scan = { v: 'warn', why: '바이러스 검사를 하지 못한 파일이에요.' };
        }
        return { size: info.size, gen: info.gen, scan };
      };
      /** 차단 목록·검사 결과 확인. 예전에 올려 검사 기록이 없는 파일은 지금 검사해요 */
      const check = async (db, owner, id, i) => {
        if (!i.scan) {
          const r = await inspect(owner, id, i);
          if (!r) throw new HttpError(404, 'not_found', '파일을 찾을 수 없어요.');
          Object.assign(i, { scan: r.scan, gen: r.gen });
          await db.ref(`${root(owner)}/items/${id}`).update({ scan: r.scan, gen: r.gen });
        }
        const v = policyLib.verdict(await readPolicy(db), i.name, i.size, i.scan);
        if (v.block) throw new HttpError(403, 'blocked', v.block);
        return v;
      };
      const ownerState = async (db, u) => (await val(db, `paldrive/adminUsers/${u}`)) || {};
      /** 만 14세 미만이면 보호자 설정, 아니면 null */
      const kidOf = async (db, u) => (minor.isRestricted(await minor.minorInfo(db, u, t)) ? kids.effective(await kids.read(db, u)) : null);
      const extBlocked = (kid, name) => !!kid && kid.blockExt.includes(extOf(name));
      const give = async (db, owner, id, i) => { const v = await check(db, owner, id, i); return v.warn.length && b.ack !== true ? { warn: v.warn } : { url: await downloadUrl(owner, id, i) }; };
      /** 미리보기 주소. 글·문서는 화면이 직접 받아서 읽어요 */
      const viewUrl = async (owner, id, i) => {
        const v = viewOf(i);
        if (!v) throw new HttpError(400, 'no_preview', '미리 볼 수 없는 파일이에요.');
        const tag = !!v.type, attach = !tag || v.type === 'image/svg+xml';
        const url = await st.sign(ownerObj(owner, i), id, { expiresSeconds: v.kind === 'video' || v.kind === 'audio' ? LIMIT.mediaSec : LIMIT.viewSec, ...(tag ? { responseType: v.type } : {}), disposition: dispo(attach ? 'attachment' : 'inline', i.name), ...pin(i) });
        return { url, kind: v.kind, tab: !attach };
      };

      if (action === 'siteRedirects') // 로그인 없이: 기존 주소를 어디로 옮길지 (js/pal-move.js)
        return send(200, { ok: true, rules: redirects.normalize(await val(getAdmin(env).database(), 'paldrive/redirects')) });
      if (action === 'open') { // 공유 링크: 로그인 없이
        const token = String(b.token || ''), gone = new HttpError(404, 'link_gone', '없거나 기간이 끝난 링크예요.');
        if (!/^[a-f0-9]{32}$/.test(token)) throw gone;
        const db = getAdmin(env).database(), l = await val(db, `paldrive/links/${token}`), p = await readPolicy(db);
        if (!l || l.until < t || !p.service || !p.shareLink || (await ownerState(db, l.uid)).status === 'blocked') throw gone;
        const items = (await val(db, `${root(l.uid)}/items`)) || {}, i = items[l.id], kid = await kidOf(db, l.uid);
        if ((kid && (!kid.access || !kid.link)) || !i || i.dir || i.pending || trashed(items, l.id) || !i.link || i.link.t !== token) throw gone;
        const day = dayOf(t);
        const q = await db.ref(`paldrive/links/${token}`).transaction((v) => { if (!v) return v; const n = v.day === day ? Number(v.n) || 0 : 0; return n >= p.linkOpens ? undefined : { ...v, day, n: n + 1 }; });
        if (!q.committed) throw new HttpError(429, 'link_busy', '오늘 이 링크를 너무 많이 열었어요. 내일 다시 열어 주세요.');
        const got = await give(db, l.uid, l.id, i);
        const view = p.preview && viewOf(i) ? await viewUrl(l.uid, l.id, i) : null;
        return send(200, { ok: true, name: i.name, size: i.size, until: l.until, ...got, view });
      }

      const m = /^Bearer (.+)$/.exec(h.authorization || h.Authorization || '');
      if (!m) throw new HttpError(401, 'missing_token');
      const admin = getAdmin(env), db = admin.database();
      let me; try { me = await admin.auth().verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
      const uid = me.uid;
      const mi = await minor.minorInfo(db, uid, t);
      if (mi && mi.status !== 'approved') throw new HttpError(403, 'guardian_consent_required', '보호자 동의가 끝난 뒤에 쓸 수 있어요.');
      if (await terms.needsAgree(db, uid)) throw new HttpError(403, 'terms_required', terms.MESSAGE);
      const role = await adminLib.roleOf(db, uid);
      const isAdmin = !!(role && (role.perms.security || role.perms.accounts));
      if (adminLib.isAdminAction(action)) {
        const out = await adminLib.run(action, {
          admin, db, env, me, role, t, b, HttpError, usedOf, subtree,
          erase: async (u, list, its) => { await erase(db, st, u, list, its, t); await touch(db, u, t); },
          wipe: (u) => closeDrive(db, env, u, doFetch, clock),
        });
        return send(200, { ok: true, ...out });
      }
      const policy = await readPolicy(db), mine = await ownerState(db, uid);
      if (!policy.service && !isAdmin) throw new HttpError(503, 'service_off', policy.notice || 'PAL Drive 점검 중이에요. 잠시 뒤 다시 와 주세요.');
      if (mine.status === 'blocked') throw new HttpError(403, 'suspended', '이 계정은 PAL Drive 이용이 제한됐어요. 고객지원에 문의해 주세요.');
      const WRITE = ['mkdir', 'upload', 'done', 'link', 'share', 'restore', 'rename', 'move'];
      if (mine.status === 'readonly' && WRITE.includes(action)) throw new HttpError(403, 'readonly', '이 계정은 지금 읽기·삭제만 할 수 있어요.');
      const kid = minor.isRestricted(mi) ? kids.effective(await kids.read(db, uid)) : null;
      if (kid && !kid.access) throw new HttpError(403, 'guardian_blocked', '보호자가 PAL Drive 사용을 꺼 두었어요.');
      const allow = (on) => { if (!on) throw new HttpError(403, 'guardian_limited', '보호자 설정에서 막아 둔 기능이에요.'); };
      if (kid) {
        if (['upload', 'done', 'mkdir'].includes(action)) allow(kid.upload);
        if (action === 'preview') allow(kid.preview);
        if (action === 'download') allow(kid.download);
        if (['trash', 'remove', 'empty'].includes(action)) allow(kid.remove);
        if (action === 'inbox' || b.shared === true) allow(kid.shareIn);
      }
      const off = (on) => { if (!on) throw new HttpError(403, 'feature_off', '관리자가 잠시 꺼 둔 기능이에요.'); };
      if (action === 'upload' || action === 'done') off(policy.upload);
      if (action === 'preview') off(policy.preview);
      if (action === 'link') off(policy.shareLink);
      if (action === 'share' || action === 'inbox' || b.shared === true) off(policy.shareUser);
      // 관리자 계정(등급 무관)은 파일 크기 · 저장 공간 · 하루 양 · 개수 제한이 없어요. 차단 확장자와 악성 파일 검사는 그대로예요
      const unlimited = !!role, cap = (n) => (unlimited ? Infinity : n);
      const fileLimit = Math.round(Math.min(policy.fileMB, (kid && kid.fileMB) || policy.fileMB) * MB), baseGB = mine.totalGB || policy.totalGB, total = Math.round(Math.min(baseGB, (kid && kid.totalGB) || baseGB) * 1024 * MB), dayLimit = Math.max(policy.dayGB * 1024 * MB, total);
      const startRev = (await val(db, `${root(uid)}/rev`)) || ''; // 목록보다 먼저 읽어야 그 사이의 변경을 놓치지 않아요
      if (action === 'rev') return send(200, { ok: true, rev: startRev });
      const changed = async (body) => { await touch(db, uid, t); return send(200, body); };
      const items = (await val(db, `${root(uid)}/items`)) || {};
      const pick = (v) => { const id = String(v || ''); if (!ID_RE.test(id) || !items[id]) throw new HttpError(404, 'not_found', '파일을 찾을 수 없어요.'); return id; };
      const parentOf = (v) => { const p = String(v || ''); if (p && !(ID_RE.test(p) && items[p] && items[p].dir && !trashed(items, p))) throw new HttpError(404, 'no_folder', '폴더를 찾을 수 없어요.'); return p; };

      if ((action === 'download' || action === 'preview') && b.shared === true) { // 공유받은 파일
        const id = String(b.id || ''), s = ID_RE.test(id) ? await val(db, `${root(uid)}/inbox/${id}`) : null;
        const theirs = s ? (await val(db, `${root(s.o)}/items`)) || {} : {}, i = theirs[id];
        if (!i || i.dir || i.pending || !(i.to && uid in i.to) || trashed(theirs, id) || (await ownerState(db, s.o)).status === 'blocked' || (kid && kid.friends && !kid.friends.includes(s.from)) || extBlocked(kid, i.name)) throw new HttpError(404, 'not_found', '더 이상 공유되지 않는 파일이에요.');
        if (action === 'download') return send(200, { ok: true, ...(await give(db, s.o, id, i)) });
        await check(db, s.o, id, i);
        return send(200, { ok: true, ...(await viewUrl(s.o, id, i)) });
      }
      if (action === 'inbox') {
        const inbox = (await val(db, `${root(uid)}/inbox`)) || {}, owners = {}, list = [];
        for (const [id, s] of Object.entries(inbox)) {
          if (kid && kid.friends && !kid.friends.includes(s.from)) continue;
          const theirs = (owners[s.o] = owners[s.o] || (await val(db, `${root(s.o)}/items`)) || {}), i = theirs[id];
          if (!i || !(i.to && uid in i.to)) { await db.ref(`${root(uid)}/inbox/${id}`).remove(); continue; }
          if (!trashed(theirs, id) && !extBlocked(kid, i.name)) { const v = viewOf(i); list.push({ id, name: i.name, size: i.size, at: s.at, from: s.from, view: v ? v.kind : '' }); }
        }
        return send(200, { ok: true, items: list.sort((x, y) => y.at - x.at) });
      }
      if (action === 'leave') { // 공유받은 목록에서 빼기 (block 이면 그 사람의 공유를 앞으로 받지 않아요)
        const id = String(b.id || ''), s = ID_RE.test(id) ? await val(db, `${root(uid)}/inbox/${id}`) : null;
        if (!s) throw new HttpError(404, 'not_found', '파일을 찾을 수 없어요.');
        if (b.block === true) await db.ref(`${root(uid)}/blocked/${s.o}`).set(s.from || true);
        const all = (await val(db, `${root(uid)}/inbox`)) || {};
        for (const k of Object.keys(all)) if (k === id || (b.block === true && all[k].o === s.o)) { await db.ref(`${root(s.o)}/items/${k}/to/${uid}`).remove(); await db.ref(`${root(uid)}/inbox/${k}`).remove(); }
        return send(200, { ok: true });
      }
      const sharable = (v) => { const id = pick(v), i = items[id]; if (i.dir || i.pending || trashed(items, id)) throw new HttpError(400, 'not_sharable', '파일만 공유할 수 있어요.'); return id; };
      const canShare = (k) => { if (kid && !kid[k]) throw new HttpError(403, 'share_minor', '만 14세 미만 회원은 보호자가 허용해야 파일을 공유할 수 있어요.'); };
      if (action === 'link') {
        canShare('link');
        if (policy.linkNeedsEmail && me.email_verified !== true) throw new HttpError(403, 'email_unverified', '링크를 만들려면 내 계정에서 이메일 인증을 먼저 해 주세요.');
        const id = sharable(b.id), days = Math.min(policy.linkMaxDays, [1, 7, 30].includes(Number(b.days)) ? Number(b.days) : 7);
        const a = new Uint8Array(16); globalThis.crypto.getRandomValues(a);
        const token = Array.from(a, (x) => x.toString(16).padStart(2, '0')).join(''), until = t + days * 864e5;
        if (items[id].link) await db.ref(`paldrive/links/${items[id].link.t}`).remove(); // 새로 만들면 예전 링크는 끊겨요
        await db.ref(`paldrive/links/${token}`).set({ uid, id, until });
        await db.ref(`${root(uid)}/items/${id}/link`).set({ t: token, until });
        return send(200, { ok: true, token, until });
      }
      if (action === 'unlink') {
        const id = pick(b.id);
        if (items[id].link) { await db.ref(`paldrive/links/${items[id].link.t}`).remove(); await db.ref(`${root(uid)}/items/${id}/link`).remove(); }
        return send(200, { ok: true });
      }
      if (action === 'share') {
        canShare('shareOut');
        const id = sharable(b.id), name = String(b.to || '').trim().toLowerCase().replace(/@ramalok\.kr$/, '');
        const no = new HttpError(400, 'cannot_share', '이 아이디에는 공유할 수 없어요. PAL 아이디를 확인해 주세요.');
        if (!ids.ID_RE.test(name)) throw no;
        if (kid && kid.friends && !kid.friends.includes(name)) throw new HttpError(403, 'guardian_limited', '보호자가 정한 친구에게만 공유할 수 있어요.');
        const mine = (await val(db, `users/${uid}/username`)) || '';
        if (!mine) throw new HttpError(409, 'no_id', '내 계정에서 PAL 아이디를 먼저 만들어 주세요.');
        const to = await val(db, `usernames/${name}`);
        if (typeof to !== 'string' || to === uid) throw no;
        if (Object.keys(items[id].to || {}).length >= policy.shareTo && !(items[id].to || {})[to]) throw new HttpError(409, 'too_many_shares', `파일 하나는 ${policy.shareTo}명까지 공유할 수 있어요.`);
        const day = dayOf(t); // 모르는 사람에게 마구 보내거나 아이디를 캐내지 못하게
        const q = await db.ref(`${root(uid)}/shareDay`).transaction((v) => { const n = v && v.day === day ? Number(v.n) || 0 : 0; return n >= policy.shareDay ? undefined : { day, n: n + 1 }; });
        if (!q.committed) throw new HttpError(429, 'share_limit', '오늘 공유할 수 있는 수를 넘었어요.');
        const theirKid = await kidOf(db, to); // 받는 사람이 아동이면 그 보호자 설정을 따라요
        if ((theirKid && (!theirKid.access || !theirKid.shareIn || (theirKid.friends && !theirKid.friends.includes(mine)) || extBlocked(theirKid, items[id].name))) || (await val(db, `${root(to)}/blocked/${uid}`))) throw no;
        await db.ref(`${root(uid)}/items/${id}/to/${to}`).set(name);
        await db.ref(`${root(to)}/inbox/${id}`).set({ o: uid, from: mine, at: t });
        return send(200, { ok: true, to: { uid: to, id: name } });
      }
      if (action === 'unshare') {
        const id = pick(b.id), to = String(b.toUid || '');
        if (!items[id].to || !Object.prototype.hasOwnProperty.call(items[id].to, to)) throw new HttpError(404, 'not_found', '공유한 사람을 찾을 수 없어요.');
        await db.ref(`${root(uid)}/items/${id}/to/${to}`).remove();
        await db.ref(`${root(to)}/inbox/${id}`).remove();
        return send(200, { ok: true });
      }
      if (action === 'status' || action === 'list') {
        await sweep(db, st, uid, items, t, policy.trashDays, unlimited ? 24 * LIMIT.stale : LIMIT.stale); // 관리자의 아주 큰 파일은 올리는 데 1시간이 넘을 수 있어요
        const list = Object.keys(items).filter((k) => !items[k].pending).map((k) => ({ id: k, name: items[k].name, parent: items[k].parent || '', dir: !!items[k].dir, size: items[k].size || 0, at: items[k].at, trashedAt: items[k].trashedAt || 0, view: (!items[k].dir && viewOf(items[k]) || {}).kind || '',
          link: items[k].link && items[k].link.until > t ? items[k].link : null, to: Object.entries(items[k].to || {}).map(([u, n]) => ({ uid: u, id: n })) }));
        return send(200, { ok: true, items: list, used: usedOf(items), limit: unlimited ? null : total, fileLimit: unlimited ? null : fileLimit, unlimited, rev: startRev, trashDays: policy.trashDays, block: policy.block, warn: policy.warn, admin: isAdmin,
          features: { upload: policy.upload && mine.status !== 'readonly' && (!kid || kid.upload), preview: policy.preview && (!kid || kid.preview), shareLink: policy.shareLink && (!kid || kid.link), shareUser: policy.shareUser && (!kid || kid.shareIn || kid.shareOut), download: !kid || kid.download, remove: !kid || kid.remove },
          linkMaxDays: policy.linkMaxDays, child: kid ? { uid, guardianEmail: (await val(db, `minors/${uid}/guardian/email`)) || '' } : null,
          notice: [policy.notice, kid && kid.mode !== 'basic' ? '보호자 설정이 적용되고 있어요.' : ''].filter(Boolean).join(' ') });
      }
      if (action === 'mkdir') {
        const id = newId(t);
        await insert(db, uid, id, { name: cleanName(b.name), parent: parentOf(b.parent), dir: true, size: 0, at: t }, cap(total), cap(policy.items));
        return changed({ ok: true, id });
      }
      if (action === 'upload') {
        const size = Number(b.size);
        if (!Number.isInteger(size) || size < 0) throw new HttpError(400, 'bad_size');
        if (size > cap(fileLimit)) throw new HttpError(413, 'file_too_big', `파일 하나는 ${policy.fileMB}MB까지 올릴 수 있어요.`);
        const name = cleanName(b.name), parent = parentOf(b.parent), type = cleanType(b.type), id = newId(t), day = dayOf(t);
        const replace = b.replace ? pick(b.replace) : ''; // 데스크톱 앱: 고친 파일로 바꿔 넣기
        if (replace && (items[replace].dir || items[replace].pending || trashed(items, replace))) throw new HttpError(400, 'bad_id');
        if (extBlocked(kid, name)) throw new HttpError(403, 'guardian_limited', '보호자 설정에서 막아 둔 종류의 파일이에요.');
        const early = policyLib.verdict(policy, name, size);
        if (early.block) throw new HttpError(403, 'blocked', early.block);
        const q = await db.ref(`${root(uid)}/day`).transaction((v) => { const used = v && v.day === day ? Number(v.n) || 0 : 0; return used + size > cap(dayLimit) ? undefined : { day, n: used + size }; });
        if (!q.committed) throw new HttpError(429, 'daily_limit', '오늘 올릴 수 있는 양을 넘었어요. 내일 다시 올려 주세요.');
        await insert(db, uid, id, { name, parent, dir: false, size, type, at: t, pending: true, ...(replace ? { replace } : {}) }, cap(total), cap(policy.items));
        const headers = { 'content-type': type, 'x-goog-content-length-range': `0,${size}` }; // 적어 낸 크기보다 큰 파일은 저장소가 거절해요
        const url = await st.sign(uid, id, { method: 'PUT', headers, expiresSeconds: LIMIT.putSec });
        return send(200, { ok: true, id, url, headers });
      }
      if (action === 'done') {
        const id = pick(b.id), i = items[id];
        if (i.dir) throw new HttpError(400, 'bad_id');
        const r = await inspect(uid, id, i);
        if (!r) throw new HttpError(409, 'not_uploaded', '파일이 올라오지 않았어요. 다시 올려 주세요.');
        if (r.size > i.size) { await erase(db, st, uid, [id], items, t); throw new HttpError(413, 'file_too_big', '파일 크기가 맞지 않아요.'); }
        const v = policyLib.verdict(policy, i.name, r.size, r.scan);
        if (v.block) { await erase(db, st, uid, [id], items, t); throw new HttpError(403, 'blocked', v.block); }
        await db.ref(`${root(uid)}/items/${id}`).update({ size: r.size, gen: r.gen, scan: r.scan, pending: null, replace: null });
        if (i.replace && items[i.replace] && !trashed(items, i.replace)) await takeOver(db, uid, i.replace, items[i.replace], id, t);
        return changed({ ok: true, id });
      }
      if (action === 'download' || action === 'preview') {
        const id = pick(b.id), i = items[id];
        if (i.dir || i.pending || trashed(items, id)) throw new HttpError(400, 'bad_id');
        if (extBlocked(kid, i.name)) throw new HttpError(403, 'guardian_limited', '보호자 설정에서 막아 둔 종류의 파일이에요.');
        if (action === 'download') return send(200, { ok: true, ...(await give(db, uid, id, i)) });
        await check(db, uid, id, i);
        return send(200, { ok: true, ...(await viewUrl(uid, id, i)) });
      }
      if (action === 'rename') {
        const id = pick(b.id);
        const name = cleanName(b.name);
        if (!items[id].dir && extOf(name) !== extOf(items[id].name)) throw new HttpError(400, 'ext_locked', '파일 확장자는 바꿀 수 없어요.');
        await db.ref(`${root(uid)}/items/${id}`).update({ name });
        return changed({ ok: true });
      }
      if (action === 'move') { // 다른 폴더로 (parent: '' 이면 내 드라이브)
        const id = pick(b.id), parent = parentOf(b.parent);
        if (items[id].pending || trashed(items, id)) throw new HttpError(400, 'bad_id');
        if (items[id].dir) {
          const inside = subtree(items, [id]);
          if (inside.includes(parent)) throw new HttpError(400, 'bad_parent', '폴더를 자기 안으로 옮길 수 없어요.');
          const base = depthOf(items, id), deep = Math.max(...inside.filter((k) => items[k].dir).map((k) => depthOf(items, k) - base + 1));
          if (depthOf(items, parent) + deep > LIMIT.depth) throw new HttpError(409, 'too_deep', `폴더는 ${LIMIT.depth}단계까지예요.`);
        }
        await db.ref(`${root(uid)}/items/${id}`).update({ parent });
        return changed({ ok: true });
      }
      if (action === 'trash') { // 폴더는 안에 있는 것도 함께 휴지통으로 (맨 위 항목에만 표시해요)
        const id = pick(b.id);
        if (items[id].pending) throw new HttpError(400, 'bad_id');
        if (!trashed(items, id)) await db.ref(`${root(uid)}/items/${id}`).update({ trashedAt: t });
        return changed({ ok: true });
      }
      if (action === 'restore') { // 원래 폴더가 휴지통에 있으면 내 드라이브로 꺼내요
        const id = pick(b.id), p = items[id].parent;
        if (!items[id].trashedAt) return send(200, { ok: true });
        const moved = !!p && (!items[p] || trashed(items, p));
        await db.ref(`${root(uid)}/items/${id}`).update({ trashedAt: null, ...(moved ? { parent: '' } : {}) });
        return changed({ ok: true, moved });
      }
      if (action === 'remove') { // 완전 삭제: 휴지통에 있는 것과 끝내지 못한 업로드만
        const id = pick(b.id);
        if (!items[id].pending && !trashed(items, id)) throw new HttpError(409, 'not_trashed', '먼저 휴지통으로 옮겨 주세요.');
        const ids = subtree(items, [id]);
        await erase(db, st, uid, ids, items, t);
        return changed({ ok: true, n: ids.length });
      }
      if (action === 'empty') {
        const ids = subtree(items, Object.keys(items).filter((k) => items[k].trashedAt));
        await erase(db, st, uid, ids, items, t);
        return changed({ ok: true, n: ids.length });
      }
      throw new HttpError(400, 'unknown_action');
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      console.error('paldrive error:', err && err.code, err && err.message);
      return send(500, { error: 'server_error' });
    }
  };
}

module.exports = { createHandler, closeDrive, moveDrive, viewOf, LIMIT };
