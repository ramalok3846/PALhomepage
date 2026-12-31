// PAL Mail 서버 기능 (Vercel · Cloudflare Worker 공용) — POST /api/palmail
//   ① 회원 화면:  Authorization: Bearer <Firebase ID 토큰>  { action:'status'|'open'|'list'|'get'|'att'|'send'|'draft'|'mark'|'delete'|'settings'|'block' , … }
//   ② 외부에서 온 메일:  X-Palmail-Secret + 메일 원문(application/octet-stream) — worker/palmail (Cloudflare Email Routing) 이 보내요
//
// 저장 위치(Realtime Database, 서버만 읽고 써요 — 규칙에 없는 경로라 브라우저에서는 막혀 있어요)
//   palmail/addresses/{아이디} = uid | '#closed'      한 번 쓴 주소는 다른 회원에게 넘어가지 않아요 (아이디를 바꾸거나 탈퇴해도 남의 메일이 새 주인에게 가지 않게)
//   palmail/boxes/{uid}/meta · list/{메일} · body/{메일} · att/{메일}/{번호} · blocked/{주소} · quota
//   palmail/extDay = { day, n }                        하루 전체 외부 발송 수
//
// 환경변수 (모두 선택. 없으면 PAL 회원끼리만 주고받아요)
//   PALMAIL_DOMAIN          메일 주소 뒷부분 (기본 ramalok.kr)
//   PALMAIL_EXTERNAL=on     외부로 보내기 켜기. SENDGRID_API_KEY 또는 RESEND_API_KEY 도 있어야 하고, 그 서비스에서 위 도메인을 인증해야 해요
//   PALMAIL_EXTERNAL_DAILY  하루 전체 외부 발송 한도 (기본 90 — 무료 요금제 하루 100통 안쪽)
//   PALMAIL_INBOUND_SECRET  외부 메일 받기용 비밀값 (24자 이상)
const minor = require('./minor.js');
const terms = require('./terms.js');
const ids = require('./id-core.js');
const cfgLib = require('./palmail-config.js');
const guardian = require('./palmail-guardian.js');
const Roles = require('../js/pal-roles.js');

const MB = 1024 * 1024;
const LIMIT = { text: 200000, html: 600000, files: 5, fileBytes: 2 * MB, box: 30 * MB, to: 10, intDay: 100, extDay: 20, inDay: 300, addresses: 5, trashDays: 30, raw: 4 * MB };
const CLOSED = '#closed';
const FOLDERS = ['inbox', 'sent', 'drafts', 'spam', 'trash', 'archive'];
const LABEL_COLORS = 6, LABEL_MAX = 20, LID_RE = /^l[a-z0-9]{4,20}$/;
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?=.{4,190}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const MID_RE = /^[a-z0-9]{12,40}$/;
// 도메인 관리용 주소. 특히 인증서 발급 확인 메일(admin@ · postmaster@ …)을 회원이 받으면 안 돼요.
const RESERVED = new Set(['postmaster', 'hostmaster', 'webmaster', 'admin', 'administrator', 'root', 'abuse', 'noreply', 'no_reply', 'donotreply', 'security', 'mailer_daemon', 'mailerdaemon', 'info', 'contact', 'privacy', 'legal', 'notice', 'mail', 'palmail', 'ssladmin', 'sysadmin', 'certmaster', 'official', 'support',
  ...Array.from({ length: 10 }, (_, i) => 'support' + i)]); // support1 · support2 는 실제 고객지원 주소예요 (Cloudflare Email Routing 에서 전달)

class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const oneLine = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim().slice(0, n);
const cleanName = (v) => oneLine(v, 60).replace(/[<>"\\,;]/g, '').trim();
const bytesOf = (s) => new TextEncoder().encode(String(s || '')).length;
const domainOf = (env) => String(env.PALMAIL_DOMAIN || 'ramalok.kr').trim().toLowerCase();
const extOn = (env) => env.PALMAIL_EXTERNAL === 'on' && !!(env.SENDGRID_API_KEY || env.RESEND_API_KEY);
const dayOf = (now) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
const rnd = () => { const a = new Uint8Array(6); globalThis.crypto.getRandomValues(a); return Array.from(a, (x) => x.toString(16).padStart(2, '0')).join(''); };
const newId = (now) => now.toString(36).padStart(9, '0') + rnd(); // 시간순으로 정렬되는 번호
const blockKey = (addr) => encodeURIComponent(addr).replace(/\./g, '%2E');
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const box = (uid) => `palmail/boxes/${uid}`;
const val = async (db, p) => (await db.ref(p).get()).val();

const labelList = (meta) => Object.entries((meta && meta.labels) || {}).map(([id, l]) => ({ id, name: l.name, color: l.color || 0, order: l.order || 0 })).sort((a, b) => a.order - b.order);

/** "이름 <주소>, 아이디" 같은 입력 → 소문자 주소 목록 (@ 없이 아이디만 적으면 PAL 주소로 봐요) */
function parseList(v, domain) {
  const out = [], bad = [];
  (Array.isArray(v) ? v : String(v || '').split(/[,;\n]/)).forEach((x) => {
    let s = String(x == null ? '' : x).trim(); if (!s) return;
    const m = /<([^<>]+)>\s*$/.exec(s); if (m) s = m[1].trim();
    s = s.toLowerCase(); if (!s.includes('@')) s += '@' + domain;
    if (!EMAIL_RE.test(s)) bad.push(oneLine(x, 80)); else if (!out.includes(s)) out.push(s);
  });
  return { list: out, bad };
}

/** 하루 사용량 n 만큼 쓰기. 한도를 넘으면 false */
async function take(db, path, day, n, max) {
  const r = await db.ref(path).transaction((v) => {
    const used = v && v.day === day ? Number(v.n) || 0 : 0;
    return used + n > max ? undefined : { day, n: used + n };
  });
  return !!r.committed;
}
const giveBack = (db, path, day, n) => db.ref(path).transaction((v) => (v && v.day === day ? { day, n: Math.max(0, (Number(v.n) || 0) - n) } : v));
const addBytes = (db, uid, n) => db.ref(`${box(uid)}/bytes`).transaction((v) => Math.max(0, (Number(v) || 0) + n));

/** 메일 한 통 저장 */
async function store(db, uid, now, m, id) {
  const mid = id || newId(now);
  const files = m.files || [];
  const atts = files.map((f, i) => ({ n: i, name: f.name, type: f.type, size: f.size, ...(f.cid ? { cid: f.cid } : {}) }));
  const text = String(m.text || '').slice(0, LIMIT.text);
  const html = m.html && m.html.length <= LIMIT.html ? m.html : '';
  const size = bytesOf(text) + bytesOf(html) + files.reduce((a, f) => a + f.data.length, 0) + 500;
  const item = {
    folder: m.folder, from: m.from, fromName: m.fromName || '', to: (m.to || []).slice(0, 20), subject: oneLine(m.subject, 300), snippet: oneLine(text.slice(0, 400), 140),
    at: now, read: !!m.read, star: false, ...(m.important ? { important: true } : {}), ...(m.individual ? { individual: true } : {}), files: atts.filter((a) => !a.cid).length, size, ext: !!m.ext,
  };
  const body = { text, html, individual: !!m.individual, to: (m.to || []).slice(0, 50), cc: (m.cc || []).slice(0, 50), replyTo: m.replyTo || '', messageId: oneLine(m.messageId, 400), references: oneLine(m.references, 2000), atts, warn: m.warn || '', skipped: (m.skipped || []).slice(0, 20) };
  const up = { [`list/${mid}`]: item, [`body/${mid}`]: body };
  files.forEach((f, i) => { up[`att/${mid}/${i}`] = f.data; });
  await db.ref(box(uid)).update(up);
  await addBytes(db, uid, size);
  return { id: mid, item };
}
async function erase(db, uid, items) { // items: { mid: item }
  const up = {}; let n = 0;
  Object.keys(items).forEach((k) => { up[`list/${k}`] = null; up[`body/${k}`] = null; up[`att/${k}`] = null; n += Number(items[k].size) || 0; });
  if (!Object.keys(up).length) return;
  await db.ref(box(uid)).update(up);
  await addBytes(db, uid, -n);
}
const configOf = async (db, env) => cfgLib.normalize(await val(db, 'palmail/config'), env);
const agreed = (meta) => !!(meta && meta.extAgreed && meta.extAgreed.v === cfgLib.TERMS_VERSION);
const isFull = async (db, uid, add) => (Number(await val(db, `${box(uid)}/bytes`)) || 0) + add > LIMIT.box;

/** 주소 → 받을 회원 uid (메일을 시작한 회원만) */
async function resolveLocal(db, addr) {
  const local = addr.slice(0, addr.lastIndexOf('@')).split('+')[0]; // 아이디+태그@… 도 받아요
  if (!ids.ID_RE.test(local)) return null;
  const uid = await val(db, `palmail/addresses/${local}`);
  return typeof uid === 'string' && uid !== CLOSED ? uid : null;
}

/** 내 PAL 아이디를 메일 주소로 차지해요. */
async function claim(db, uid, id) {
  if (!id) throw new HttpError(409, 'no_id', 'PAL 아이디를 먼저 만들어 주세요.');
  if (ids.validate(id, await ids.isAdminUid(db, uid)) || RESERVED.has(id)) throw new HttpError(409, 'address_reserved', '이 아이디는 메일 주소로 쓸 수 없어요. 내 계정에서 다른 아이디로 바꿔 주세요.');
  const mine = (await val(db, `${box(uid)}/meta/addresses`)) || {};
  if (!mine[id] && Object.keys(mine).length >= LIMIT.addresses) throw new HttpError(409, 'too_many_addresses', `메일 주소는 ${LIMIT.addresses}개까지만 만들 수 있어요. 예전에 쓰던 아이디로 되돌려 주세요.`);
  const tx = await db.ref(`palmail/addresses/${id}`).transaction((v) => (v === null || v === undefined || v === uid ? uid : undefined));
  if (!tx.committed) throw new HttpError(409, 'address_used', '예전에 다른 회원이 쓰던 메일 주소라 쓸 수 없어요. 내 계정에서 다른 아이디로 바꿔 주세요.');
}

// ---------- 외부로 보내기 ----------
async function sendExternal(env, doFetch, m) {
  const headers = {};
  if (m.important) { headers['X-Priority'] = '1'; headers.Importance = 'high'; }
  if (m.inReplyTo) { headers['In-Reply-To'] = m.inReplyTo; headers.References = m.references || m.inReplyTo; }
  const html = '<div style="font-family:sans-serif;font-size:15px;line-height:1.6;white-space:pre-wrap">' + escHtml(m.text) + '</div>';
  let r;
  if (!env.RESEND_API_KEY) { // 둘 다 있으면 Resend (SendGrid 키는 관리자 메일용으로 주소 하나만 인증해 둔 경우가 있어서)
    const one = { to: m.to.map((email) => ({ email })) }; if (m.cc.length) one.cc = m.cc.map((email) => ({ email }));
    const b = { personalizations: [one], from: { email: m.from, name: m.fromName }, subject: m.subject, content: [{ type: 'text/plain', value: m.text || ' ' }, { type: 'text/html', value: html }], tracking_settings: { click_tracking: { enable: false, enable_text: false }, open_tracking: { enable: false } } };
    if (Object.keys(headers).length) b.headers = headers;
    if (m.files.length) b.attachments = m.files.map((f) => ({ content: f.data, filename: f.name, type: f.type, disposition: 'attachment' }));
    r = await doFetch('https://api.sendgrid.com/v3/mail/send', { method: 'POST', headers: { Authorization: 'Bearer ' + env.SENDGRID_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  } else {
    const b = { from: `"${m.fromName}" <${m.from}>`, to: m.to, subject: m.subject, text: m.text || ' ', html, headers };
    if (m.cc.length) b.cc = m.cc;
    if (m.files.length) b.attachments = m.files.map((f) => ({ filename: f.name, content: f.data }));
    r = await doFetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  }
  if (!r.ok) { let t = ''; try { t = (await r.text()).slice(0, 300); } catch (e) {} console.error('palmail external send failed', r.status, t); throw Object.assign(new HttpError(502, 'external_failed', '외부 메일 서비스가 발송을 거절했어요. 잠시 뒤 다시 시도해 주세요. (아무에게도 보내지 않았어요)'), { rate: r.status === 429 }); }
}

function readFiles(v) {
  const list = Array.isArray(v) ? v : [];
  if (list.length > LIMIT.files) throw new HttpError(400, 'too_many_files', `첨부 파일은 ${LIMIT.files}개까지예요.`);
  let sum = 0;
  return list.map((f) => {
    const data = String((f && f.data) || '');
    if (!data || data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new HttpError(400, 'bad_file', '첨부 파일을 읽지 못했어요.');
    const size = Math.floor(data.length * 3 / 4) - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
    sum += size; if (sum > LIMIT.fileBytes) throw new HttpError(400, 'files_too_big', '첨부 파일은 모두 합쳐 2MB까지예요.');
    return { name: oneLine(f.name, 120).replace(/[/\\]/g, '_') || '파일', type: /^[\w.+-]+\/[\w.+-]+$/.test(f.type || '') ? f.type : 'application/octet-stream', size, data };
  });
}

// ---------- 외부에서 받기 ----------
const toB64 = (buf) => {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (typeof Buffer !== 'undefined') return Buffer.from(u.buffer, u.byteOffset, u.byteLength).toString('base64');
  let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s);
};
/** Cloudflare 가 맨 앞에 붙인 첫 번째 Authentication-Results 만 믿어요 (뒤에 있는 건 보낸 쪽이 지어낼 수 있어요) */
function dmarcOf(headers) {
  const h = (headers || []).find((x) => x.key === 'authentication-results');
  if (!h || !/^\s*mx\.cloudflare\.net\s*;/i.test(h.value)) return '';
  const m = /;\s*dmarc=(\w+)/i.exec(h.value.replace(/\([^)]*\)/g, '')); return m ? m[1].toLowerCase() : '';
}
const flat = (l) => (l || []).flatMap((a) => (a.group ? a.group : [a])).map((a) => oneLine(a.address, 200).toLowerCase()).filter(Boolean);
/** → { ok:true } 또는 { reject:'이유' } (다시 보내도 소용없는 거절) */
async function deliverInbound(db, env, now, { to, raw }) {
  const domain = domainOf(env), addr = String(to || '').trim().toLowerCase();
  if (!addr.endsWith('@' + domain)) return { reject: 'No such mailbox' };
  const uid = await resolveLocal(db, addr);
  if (!uid) return { reject: 'No such mailbox' };
  const child = minor.isRestricted(await minor.minorInfo(db, uid, now));
  const permit = child ? await guardian.permit(db, uid) : null;
  if (child && !permit.ok) return { reject: 'This mailbox does not accept external mail' };
  const cfg = await configOf(db, env);
  if (!cfg.external || (!child && !agreed(await val(db, `${box(uid)}/meta`)))) return { reject: 'This mailbox does not accept external mail' };
  if (raw.byteLength > LIMIT.raw) return { reject: 'Message too large' };
  if (await isFull(db, uid, raw.byteLength)) return { reject: 'Mailbox full' };
  if (!(await take(db, `${box(uid)}/quota/in`, dayOf(now), 1, cfg.inDay))) return { reject: 'Mailbox receiving limit exceeded' };
  const PM = require('./vendor/postal-mime.js');
  let p; try { p = await new (PM.default || PM)().parse(raw); } catch (e) { return { reject: 'Malformed message' }; }
  const from = oneLine(p.from && p.from.address, 200).toLowerCase() || 'unknown';
  const dmarc = dmarcOf(p.headers);
  // 아동: 보호자가 허용한 주소에서 왔고, 보낸 주소가 진짜로 확인된(DMARC) 메일만
  if (child && !(dmarc === 'pass' && permit.allow.some((x) => x.address === from))) return { reject: 'This mailbox does not accept external mail' };
  const forged = from.endsWith('@' + domain) && dmarc !== 'pass'; // 밖에서 온 메일이 PAL 회원 주소를 흉내 낸 경우
  const blocked = (await val(db, `${box(uid)}/blocked/${blockKey(from)}`)) === true;
  const warn = forged ? 'forged' : dmarc === 'fail' ? 'dmarc' : '';
  const files = [], skipped = []; let sum = 0;
  (p.attachments || []).forEach((a) => {
    const size = a.content ? (a.content.byteLength || a.content.length || 0) : 0, name = oneLine(a.filename, 120).replace(/[/\\]/g, '_') || '첨부 파일';
    if (!size || files.length >= 20 || sum + size > LIMIT.raw) { skipped.push(name); return; }
    sum += size;
    files.push({ name, type: /^[\w.+-]+\/[\w.+-]+$/.test(a.mimeType || '') ? a.mimeType : 'application/octet-stream', size, cid: a.related && a.contentId ? oneLine(a.contentId, 200).replace(/^<|>$/g, '') : '', data: toB64(typeof a.content === 'string' ? new TextEncoder().encode(a.content) : a.content) });
  });
  const html = String(p.html || '');
  let text = String(p.text || '');
  if (!text.trim() && html) text = html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|h\d|li)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
  await store(db, uid, now, {
    folder: warn || blocked ? 'spam' : 'inbox', from, fromName: cleanName(p.from && p.from.name), to: flat(p.to), cc: flat(p.cc), replyTo: flat(p.replyTo)[0] || '',
    important: (p.headers || []).some((x) => (x.key === 'importance' && /^\s*high/i.test(x.value)) || (x.key === 'x-priority' && /^\s*[12]\b/.test(x.value))),
    subject: p.subject, text, html, files, skipped, messageId: p.messageId, references: p.references, ext: true, warn,
  });
  return { ok: true };
}
function sameSecret(a, b) { // 길이·내용이 달라도 걸리는 시간이 같게
  const x = new TextEncoder().encode(String(a || '')), y = new TextEncoder().encode(String(b || '')); let d = x.length ^ y.length;
  for (let i = 0; i < y.length; i++) d |= (x[i] || 0) ^ y[i];
  return d === 0;
}

// ---------- 탈퇴 · 계정 통합 때 정리 ----------
/** 메일함을 지우고 주소는 "닫힘"으로 남겨요 (다른 사람이 같은 주소를 물려받지 않게) */
async function closeMailbox(db, uid) {
  const a = Object.keys((await val(db, `${box(uid)}/meta/addresses`)) || {});
  for (const id of a) await db.ref(`palmail/addresses/${id}`).transaction((v) => (v === uid || v === null ? CLOSED : undefined));
  await db.ref(box(uid)).remove();
  await db.ref(`palmail/guardian/${uid}`).remove();
}
/** from 의 메일·주소를 keep 으로 옮겨요 */
async function moveMailbox(db, from, keep) {
  const src = await val(db, box(from));
  if (!src || !src.meta) return false;
  const dst = await val(db, `${box(keep)}/meta`);
  const up = {};
  ['list', 'body', 'att', 'blocked'].forEach((k) => Object.keys(src[k] || {}).forEach((id) => { up[`${k}/${id}`] = src[k][id]; }));
  Object.keys(src.meta.addresses || {}).forEach((id) => { up[`meta/addresses/${id}`] = true; });
  Object.keys(src.meta.labels || {}).forEach((id) => { up[`meta/labels/${id}`] = src.meta.labels[id]; });
  if (!dst) { up['meta/address'] = src.meta.address; up['meta/createdAt'] = src.meta.createdAt || 0; up['meta/signature'] = src.meta.signature || ''; }
  await db.ref(box(keep)).update(up);
  await addBytes(db, keep, Number(src.bytes) || 0);
  for (const id of Object.keys(src.meta.addresses || {})) await db.ref(`palmail/addresses/${id}`).set(keep);
  await db.ref(box(from)).remove();
  return true;
}

// ---------- API ----------
function createHandler(getAdmin, getEnv, now, opts) {
  const envOf = getEnv || (() => process.env), clock = now || (() => Date.now());
  const doFetch = (opts && opts.fetch) || ((...a) => fetch(...a));
  const sleep = (opts && opts.sleep) || ((ms) => new Promise((r) => setTimeout(r, ms)));
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const send = (s, b) => res.status(s).json(b);
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      const env = envOf(), h = req.headers || {}, t = clock(), domain = domainOf(env);
      const missing = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'].filter((k) => !env[k]);
      if (missing.length) return send(500, { error: 'server_misconfigured', missing });

      if (h['x-palmail-secret'] !== undefined) {
        const sec = String(env.PALMAIL_INBOUND_SECRET || '');
        if (sec.length < 24) throw new HttpError(503, 'inbound_off');
        if (!sameSecret(h['x-palmail-secret'], sec)) throw new HttpError(401, 'bad_secret');
        const raw = req.body;
        if (!raw || typeof raw !== 'object' || !(raw.byteLength > 0)) throw new HttpError(400, 'empty_message');
        const r = await deliverInbound(getAdmin(env).database(), env, t, { to: h['x-palmail-to'], raw });
        return send(r.ok ? 200 : 422, r);
      }

      const m = /^Bearer (.+)$/.exec(h.authorization || h.Authorization || '');
      if (!m) throw new HttpError(401, 'missing_token');
      const admin = getAdmin(env), db = admin.database();
      let me; try { me = await admin.auth().verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
      const uid = me.uid, B = box(uid), b = req.body && typeof req.body === 'object' ? req.body : {}, action = String(b.action || '');
      if (['guardianGet', 'guardianSet', 'guardianList', 'guardianRelease'].includes(action)) return send(200, { ok: true, ...(await guardian.run({ admin, db, me, t, b, action, domain, HttpError, parseList })) });
      if (action === 'adminConfig' || action === 'setAdminConfig') {
        const role = (await val(db, `admins/${uid}`)) === true ? Roles.resolve(await val(db, `adminRoles/${uid}`)) : null;
        if (!role || !role.perms.security) throw new HttpError(403, 'forbidden', '이 작업을 할 권한(등급)이 없어요.');
        if (action === 'setAdminConfig') {
          if (!(Number(me.auth_time) > t / 1000 - 12 * 3600)) throw new HttpError(401, 'reauth_required', '보안을 위해 로그아웃한 뒤 다시 로그인하고 바꿔 주세요.');
          const next = cfgLib.normalize({ ...(await configOf(db, env)), ...(b.config && typeof b.config === 'object' ? b.config : {}) }, env);
          await db.ref('palmail/config').set(next);
          await require('./admin-accounts-core.js').logAudit(db, { uid, email: me.email || '' }, 'mail.settings', 'palmail config', Object.entries(next).map(([k, v]) => `${k}=${v}`).join(', '));
        }
        const d = await val(db, 'palmail/extDay');
        return send(200, { ok: true, config: await configOf(db, env), bounds: cfgLib.BOUNDS, extToday: d && d.day === dayOf(t) ? d.n : 0, ready: extOn(env), inbound: String(env.PALMAIL_INBOUND_SECRET || '').length >= 24 });
      }
      const mi = await minor.minorInfo(db, uid, t);
      if (mi && mi.status !== 'approved') throw new HttpError(403, 'guardian_consent_required', '보호자 동의가 끝난 뒤에 쓸 수 있어요.');
      if (await terms.needsAgree(db, uid)) throw new HttpError(403, 'terms_required', terms.MESSAGE);
      const child = minor.isRestricted(mi);
      const permit = child ? await guardian.permit(db, uid) : null;
      const extAllowed = !child || permit.ok;
      let meta = await val(db, `${B}/meta`);
      const cfg = await configOf(db, env);

      if (action === 'status' || action === 'open') {
        const id = (await ids.ensureId(admin, db, uid)).id; // 아이디가 없으면 자동으로 만들어요
        let problem = '';
        if ((action === 'open' && b.agree === true) || (meta && id && !(meta.addresses || {})[id])) { // 처음 시작 · 아이디를 바꾼 뒤
          try {
            await claim(db, uid, id);
            await db.ref(`${B}/meta`).update({ address: id, [`addresses/${id}`]: true, ...(meta ? {} : { createdAt: t, agreedAt: t }) });
            const first = !meta;
            meta = await val(db, `${B}/meta`);
            if (first) await store(db, uid, t, { folder: 'inbox', from: 'palmail@' + domain, fromName: 'PAL Mail', to: [`${id}@${domain}`], subject: 'PAL Mail에 오신 것을 환영해요', text: `내 주소는 ${id}@${domain} 이에요.\n\nPAL 회원에게는 아이디만 적어도 보낼 수 있어요. 받는 사람도 PAL Mail을 시작한 상태여야 해요.\n휴지통에 넣은 메일은 ${LIMIT.trashDays}일 뒤에 지워져요.` });
          } catch (e) { if (!(e instanceof HttpError) || !meta) throw e; problem = e.message; }
        } else if (meta && id && meta.address !== id) { await db.ref(`${B}/meta/address`).set(id); meta.address = id; }
        return send(200, {
          ok: true, active: !!meta, id, domain, problem, address: meta ? `${meta.address}@${domain}` : '', addresses: meta ? Object.keys(meta.addresses || {}).map((x) => `${x}@${domain}`) : [],
          signature: (meta && meta.signature) || '', labels: labelList(meta), used: Number(await val(db, `${B}/bytes`)) || 0, limit: LIMIT.box, blocked: Object.keys((await val(db, `${B}/blocked`)) || {}).map((k) => decodeURIComponent(k)),
          external: {
            send: extOn(env) && cfg.external && extAllowed && (child || agreed(meta)) && me.email_verified === true,
            receive: String(env.PALMAIL_INBOUND_SECRET || '').length >= 24 && cfg.external && extAllowed && (child || agreed(meta)),
            agreed: child ? permit.ok : agreed(meta), version: cfgLib.TERMS_VERSION,
            why: !extAllowed ? 'guardian' : !extOn(env) || !cfg.external ? 'off' : !child && !agreed(meta) ? 'terms' : me.email_verified !== true ? 'unverified' : '',
          },
          admin: (await val(db, `admins/${uid}`)) === true,
          // 아동 본인에게: 보호자에게 요청 메일을 보낼 주소와 지금 허용된 주소
          child: child ? { uid, guardianEmail: (await val(db, `minors/${uid}/guardian/email`)) || '', external: permit.ok, allow: permit.allow } : null,
          limits: { intDay: cfg.intDay, extDay: cfg.extDay, to: cfg.to },
        });
      }
      if (!meta) throw new HttpError(409, 'not_started', 'PAL Mail을 먼저 시작해 주세요.');
      const mid = (v) => { const s = String(v || ''); if (!MID_RE.test(s)) throw new HttpError(400, 'bad_id'); return s; };
      const midList = () => { const l = Array.isArray(b.ids) ? b.ids : []; if (!l.length || l.length > 200) throw new HttpError(400, 'bad_id'); return l.map(mid); };
      const pick = async (l) => { const o = {}; await Promise.all(l.map(async (k) => { const v = await val(db, `${B}/list/${k}`); if (v) o[k] = v; })); return o; };

      if (action === 'list') {
        const n = Math.min(2000, Math.max(50, Number(b.n) || 300));
        const all = (await db.ref(`${B}/list`).limitToLast(n).get()).val() || {};
        const old = {}; Object.keys(all).forEach((k) => { if (all[k].folder === 'trash' && t - (all[k].trashedAt || t) > LIMIT.trashDays * 864e5) { old[k] = all[k]; delete all[k]; } });
        await erase(db, uid, old);
        return send(200, { ok: true, items: Object.keys(all).map((id) => ({ id, ...all[id] })).sort((x, y) => y.at - x.at), more: Object.keys(all).length + Object.keys(old).length >= n });
      }
      if (action === 'get') {
        const id = mid(b.id), [item, body] = await Promise.all([val(db, `${B}/list/${id}`), val(db, `${B}/body/${id}`)]);
        if (!item || !body) throw new HttpError(404, 'not_found', '메일을 찾을 수 없어요.');
        if (!item.read) { await db.ref(`${B}/list/${id}/read`).set(true); item.read = true; }
        const inline = {};
        for (const a of body.atts || []) if (a.cid && /^image\/(png|jpeg|gif|webp|bmp)$/.test(a.type) && body.html) inline[a.cid] = `data:${a.type};base64,${await val(db, `${B}/att/${id}/${a.n}`)}`;
        return send(200, { ok: true, item: { id, ...item }, body: { ...body, atts: body.atts || [], cc: body.cc || [], to: body.to || [], skipped: body.skipped || [] }, inline });
      }
      if (action === 'att') {
        const id = mid(b.id), n = Number(b.n);
        if (!Number.isInteger(n) || n < 0 || n > 50) throw new HttpError(400, 'bad_id');
        const data = await val(db, `${B}/att/${id}/${n}`);
        if (typeof data !== 'string') throw new HttpError(404, 'not_found', '첨부 파일을 찾을 수 없어요.');
        return send(200, { ok: true, data });
      }
      if (action === 'mark') {
        const got = await pick(midList()), up = {};
        const folder = b.folder === undefined ? '' : String(b.folder);
        if (folder && !['inbox', 'spam', 'trash', 'archive'].includes(folder)) throw new HttpError(400, 'bad_folder');
        const label = b.label === undefined ? '' : String(b.label);
        if (label && !(LID_RE.test(label) && (meta.labels || {})[label])) throw new HttpError(400, 'bad_label', '없는 라벨이에요.');
        Object.keys(got).forEach((k) => {
          if (label) up[`${k}/labels/${label}`] = b.on === false ? null : true;
          if (folder === 'archive' && got[k].folder === 'inbox') up[`${k}/folder`] = 'archive';
          if (typeof b.read === 'boolean') up[`${k}/read`] = b.read;
          if (typeof b.star === 'boolean') up[`${k}/star`] = b.star;
          if (folder === 'trash' && got[k].folder !== 'trash') { up[`${k}/folder`] = 'trash'; up[`${k}/trashedAt`] = t; up[`${k}/was`] = got[k].folder; }
          else if (folder === 'inbox') { up[`${k}/folder`] = got[k].folder === 'trash' && FOLDERS.includes(got[k].was) && got[k].was !== 'spam' ? got[k].was : got[k].folder === 'sent' || got[k].folder === 'drafts' ? got[k].folder : 'inbox'; up[`${k}/trashedAt`] = null; up[`${k}/was`] = null; }
          else if (folder === 'spam' && got[k].folder === 'inbox') up[`${k}/folder`] = 'spam';
        });
        if (Object.keys(up).length) await db.ref(`${B}/list`).update(up);
        return send(200, { ok: true });
      }
      if (action === 'delete') { // 완전히 지우기: 휴지통 · 스팸 · 임시 보관만
        const got = await pick(midList());
        Object.keys(got).forEach((k) => { if (!['trash', 'spam', 'drafts'].includes(got[k].folder)) delete got[k]; });
        await erase(db, uid, got);
        return send(200, { ok: true, n: Object.keys(got).length });
      }
      if (action === 'labels') { // 라벨 목록 전체를 바꿔요 (없어진 라벨은 메일에서도 안 보여요)
        const next = {};
        (Array.isArray(b.labels) ? b.labels : []).slice(0, LABEL_MAX).forEach((l, i) => {
          const name = oneLine(l && l.name, 20).trim(); if (!name) return;
          const id = LID_RE.test(l.id || '') ? l.id : 'l' + rnd();
          next[id] = { name, color: Math.min(LABEL_COLORS - 1, Math.max(0, Math.floor(Number(l.color) || 0))), order: i };
        });
        await db.ref(`${B}/meta/labels`).set(Object.keys(next).length ? next : null);
        return send(200, { ok: true, labels: labelList({ labels: next }) });
      }
      if (action === 'agreeExternal') {
        if (child) throw new HttpError(403, 'external_minor', '만 14세 미만 회원은 외부 메일을 쓸 수 없어요.');
        if (b.agree !== true || String(b.version || '') !== cfgLib.TERMS_VERSION) throw new HttpError(400, 'agree_required', '약관 내용을 확인하고 동의해 주세요.');
        await db.ref(`${B}/meta/extAgreed`).set({ v: cfgLib.TERMS_VERSION, at: t });
        return send(200, { ok: true });
      }
      if (action === 'settings') { await db.ref(`${B}/meta/signature`).set(String(b.signature || '').slice(0, 1000)); return send(200, { ok: true }); }
      if (action === 'block') {
        const { list } = parseList(String(b.address || ''), domain); if (list.length !== 1) throw new HttpError(400, 'bad_address', '주소를 확인해 주세요.');
        const on = b.on !== false;
        if (on && Object.keys((await val(db, `${B}/blocked`)) || {}).length >= 500) throw new HttpError(400, 'too_many_blocked', '차단은 500개까지예요.');
        await db.ref(`${B}/blocked/${blockKey(list[0])}`).set(on ? true : null);
        return send(200, { ok: true });
      }

      if (action === 'draft') {
        const text = String(b.text || '').slice(0, LIMIT.text); let id;
        if (await isFull(db, uid, bytesOf(text) + 500)) throw new HttpError(409, 'box_full', '메일함이 가득 찼어요. 휴지통을 비워 주세요.');
        if (b.id) { id = mid(b.id); const old = await pick([id]); if (old[id] && old[id].folder !== 'drafts') throw new HttpError(409, 'not_draft'); if (old[id]) await erase(db, uid, old); }
        const l = (v) => String(v || '').split(/[,;\n]/).map((x) => oneLine(x, 200)).filter(Boolean).slice(0, 50);
        const r = await store(db, uid, t, { folder: 'drafts', from: `${meta.address}@${domain}`, to: l(b.to), cc: l(b.cc), subject: b.subject, text, read: true, important: b.important === true, individual: b.individual === true, references: b.replyId && MID_RE.test(b.replyId) ? b.replyId : '' }, id);
        return send(200, { ok: true, id: r.id });
      }
      if (action === 'send') {
        const to = parseList(b.to, domain), cc = parseList(b.cc, domain), bad = [...to.bad, ...cc.bad];
        if (bad.length) throw new HttpError(400, 'bad_address', '주소를 확인해 주세요: ' + bad.slice(0, 3).join(', '));
        cc.list = cc.list.filter((x) => !to.list.includes(x));
        const individual = b.individual === true, important = b.important === true;
        if (individual) { to.list = [...to.list, ...cc.list]; cc.list = []; } // 개별 발송: 각자에게 자기 주소만 보여요
        const all = [...to.list, ...cc.list];
        if (!to.list.length) throw new HttpError(400, 'no_recipients', '받는 사람을 적어 주세요.');
        if (all.length > cfg.to) throw new HttpError(400, 'too_many_recipients', `한 번에 ${cfg.to}명까지 보낼 수 있어요.`);
        const subject = oneLine(b.subject, 300) || '(제목 없음)', text = String(b.text || '').slice(0, LIMIT.text), files = readFiles(b.files);
        if (!text.trim() && !files.length) throw new HttpError(400, 'empty_message', '내용을 적어 주세요.');
        const internal = [], external = [], unknown = [], seen = new Set();
        for (const a of all) {
          if (!a.endsWith('@' + domain)) { external.push(a); continue; }
          const u = await resolveLocal(db, a); if (!u) unknown.push(a); else if (!seen.has(u)) { seen.add(u); internal.push({ uid: u, a }); }
        }
        if (unknown.length) throw new HttpError(400, 'unknown_recipient', 'PAL Mail을 시작하지 않았거나 없는 주소예요: ' + unknown.slice(0, 3).join(', '));
        if (external.length) {
          if (!extAllowed) throw new HttpError(403, 'external_minor', '보호자가 외부 메일을 허용해야 보낼 수 있어요. 지금은 PAL 회원에게만 보낼 수 있어요.');
          const denied = child ? external.filter((a) => !permit.allow.some((x) => x.address === a)) : [];
          if (denied.length) throw new HttpError(403, 'external_not_allowed', '보호자가 허용한 주소에만 보낼 수 있어요: ' + denied.slice(0, 3).join(', '));
          if (!extOn(env) || !cfg.external) throw new HttpError(403, 'external_off', '외부 메일 발송은 아직 준비 중이에요. 지금은 PAL 회원에게만 보낼 수 있어요.');
          if (!child && !agreed(meta)) throw new HttpError(403, 'terms_required', '외부 메일 이용 약관에 동의한 뒤 보낼 수 있어요.');
          if (me.email_verified !== true) throw new HttpError(403, 'email_unverified', '외부로 보내려면 내 계정에서 이메일 인증을 먼저 해 주세요.');
        }
        const size = bytesOf(text) + files.reduce((s, f) => s + f.data.length, 0) + 500;
        if (await isFull(db, uid, size)) throw new HttpError(409, 'box_full', '메일함이 가득 찼어요. 휴지통을 비워 주세요.');
        for (const r of internal) if (r.uid !== uid && await isFull(db, r.uid, size)) throw new HttpError(409, 'recipient_full', '받는 사람의 메일함이 가득 찼어요: ' + r.a);

        // 답장이면 원래 메일과 이어지게 번호를 넣어요
        let inReplyTo = '', references = '';
        if (b.replyId && MID_RE.test(b.replyId)) { const o = await val(db, `${B}/body/${b.replyId}`); if (o && o.messageId) { inReplyTo = o.messageId; references = oneLine(`${o.references || ''} ${o.messageId}`, 4000).slice(-900).replace(/^[^<]*/, ''); } }
        const from = `${meta.address}@${domain}`, fromName = cleanName(me.name) || meta.address, day = dayOf(t);
        const over = () => new HttpError(429, 'daily_limit', `하루에 보낼 수 있는 수를 넘었어요. (회원 ${cfg.intDay}명 · 외부 ${cfg.extDay}명)`);
        if (internal.length && !(await take(db, `${B}/quota/int`, day, internal.length, cfg.intDay))) throw over();
        const extFailed = [];
        if (external.length) {
          const undo = async () => { if (internal.length) await giveBack(db, `${B}/quota/int`, day, internal.length); };
          if (!(await take(db, `${B}/quota/ext`, day, external.length, cfg.extDay))) { await undo(); throw over(); }
          if (!(await take(db, 'palmail/extDay', day, external.length, cfg.extTotal))) { await undo(); await giveBack(db, `${B}/quota/ext`, day, external.length); throw new HttpError(429, 'service_limit', '오늘 PAL Mail 전체의 외부 발송 한도가 찼어요. 내일 다시 보내 주세요.'); }
          const base = { from, fromName, subject, text, files, inReplyTo, references, important };
          const refund = async (n) => { await giveBack(db, `${B}/quota/ext`, day, n); await giveBack(db, 'palmail/extDay', day, n); };
          if (individual) { // 한 사람에 한 통씩. 발송 서비스의 초당 제한에 걸리면 잠깐 쉬고 한 번 더
            let firstError = null;
            for (let i = 0; i < external.length; i++) {
              if (i) await sleep(600);
              const one = { ...base, to: [external[i]], cc: [] };
              try {
                try { await sendExternal(env, doFetch, one); } catch (e) { if (!e.rate) throw e; await sleep(1500); await sendExternal(env, doFetch, one); }
              } catch (e) { firstError = firstError || e; extFailed.push(external[i]); }
            }
            if (extFailed.length) await refund(extFailed.length);
            if (extFailed.length === external.length && !internal.length) { throw firstError; }
          } else {
            let xt = external.filter((a) => to.list.includes(a)), xc = external.filter((a) => !to.list.includes(a));
            if (!xt.length) { xt = xc; xc = []; } // 받는 사람이 모두 PAL 회원이고 참조만 외부일 때
            try { await sendExternal(env, doFetch, { ...base, to: xt, cc: xc }); }
            catch (e) { await undo(); await refund(external.length); throw e; }
          }
        }
        const messageId = `<${newId(t)}@${domain}>`, common = { from, fromName, to: to.list, cc: cc.list, subject, text, files, messageId, references, important };
        const failed = [...extFailed];
        for (const r of internal) {
          try { const blk = (await val(db, `${box(r.uid)}/blocked/${blockKey(from)}`)) === true; await store(db, r.uid, t, { ...common, ...(individual ? { to: [r.a] } : {}), folder: blk ? 'spam' : 'inbox' }); }
          catch (e) { failed.push(r.a); console.error('palmail deliver failed', e && e.message); }
        }
        if (failed.length === all.length) throw new HttpError(500, 'server_error');
        const sent = await store(db, uid, t, { ...common, folder: 'sent', read: true, ext: external.length > 0, individual });
        if (b.draftId && MID_RE.test(b.draftId)) { const d = await pick([b.draftId]); if (d[b.draftId] && d[b.draftId].folder === 'drafts') await erase(db, uid, d); }
        return send(200, { ok: true, id: sent.id, failed });
      }
      throw new HttpError(400, 'unknown_action');
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      console.error('palmail error:', err && err.code, err && err.message);
      return send(500, { error: 'server_error' });
    }
  };
}

module.exports = { createHandler, deliverInbound, closeMailbox, moveMailbox, parseList, dmarcOf, LIMIT, RESERVED };
