// PAL edu 패런츠 — 학부모 앱 API (POST /api/pal-parents)
// Vercel(api/pal-parents.js) · Cloudflare Worker(lib/worker-api.mjs) 가 같이 써요. 안드로이드 · 아이폰 앱에서도 부를 수 있게 CORS 를 열어 둬요.
//
// 학부모(처음): login {code}            PAL 학생번호(영숫자 8자)로 들어오면 서명한 토큰(60일)을 줘요.
//              login {aid, name, phone4}  학원 링크의 학원 코드 + 자녀 이름 + 학부모 전화번호 뒤 4자리로도 들어올 수 있어요 (phoneLogin)
// 학부모(토큰): summary · messages · send {text}
// 학원 구성원(Authorization: Bearer Firebase ID 토큰): issue {aid, sids:[…] (한 번에 10명까지)} · revoke {aid, sid}
//
// 데이터 (palacademy/ 아래)
//   palno/{CODE}                       {aid, sid, at}   — 서버만 읽고 써요 (데이터베이스 규칙으로 막혀 있어요)
//   data/{aid}/students/{sid}/palNo    CODE
//   data/{aid}/msgs/{sid}/{id}         {from: 'parent'|'academy', text, at, by}
//   data/{aid}/msgMeta/{sid}           {last, lastAt, lastFrom, unreadA, unreadP}   unreadA = 학원이 아직 안 읽은 학부모 메시지 수
//   data/{aid}/pfeed/{sid}/{id}        {t: 'in'|'out'|'note', text, at}            — 등원 · 하원 알림 (출석체크 키오스크가 써요)
//   pfail/{ip 해시}                    {d, n} 틀린 학생번호 횟수 (하루 40번이 넘으면 그날은 막아요)
// 학생번호를 다시 만들거나 지우면 그 번호로 받은 토큰은 바로 못 써요.
'use strict';
const base = require('./admin-accounts-core.js');

class HttpError extends Error {
  constructor(status, code, message) { super(message || code); this.status = status; this.code = code; }
}
const CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
const AID_RE = /^[A-Za-z0-9]{6,24}$/;
const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;
const TOKEN_MS = 60 * 864e5;
const FAIL_MAX = 40;
const enc = new TextEncoder(), dec = new TextDecoder();
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const normCode = (s) => String(s || '').toUpperCase().replace(/[\s-]+/g, '');
const dayKey = (t) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10); // 한국 시간 날짜

const b64u = (bytes) => { const u = new Uint8Array(bytes); let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64u = (s) => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };

function newCode(rand) {
  const a = new Uint32Array(8); rand(a);
  return Array.from(a, (v) => CODE_CH[v % CODE_CH.length]).join('');
}

/* ---------- 토큰 (HMAC-SHA256) ---------- */
const keyCache = new Map();
async function hmacKey(env, subtle) {
  const secret = String(env.PAL_PARENTS_SECRET || 'pal-parents:' + (env.FIREBASE_PRIVATE_KEY || ''));
  if (!keyCache.has(secret)) keyCache.set(secret, subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']));
  return keyCache.get(secret);
}
async function signToken(env, subtle, payload) {
  const body = b64u(enc.encode(JSON.stringify(payload)));
  const sig = await subtle.sign('HMAC', await hmacKey(env, subtle), enc.encode(body));
  return body + '.' + b64u(sig);
}
async function readToken(env, subtle, tok, now) {
  const parts = String(tok || '').split('.');
  const bad = () => new HttpError(401, 'bad_token', '다시 로그인해 주세요.');
  if (parts.length !== 2 || !parts[0] || !parts[1] || parts[0].length > 600) throw bad();
  let ok = false;
  try { ok = await subtle.verify('HMAC', await hmacKey(env, subtle), fromB64u(parts[1]), enc.encode(parts[0])); } catch (e) { ok = false; }
  if (!ok) throw bad();
  let p; try { p = JSON.parse(dec.decode(fromB64u(parts[0]))); } catch (e) { throw bad(); }
  if (!p || !AID_RE.test(p.a || '') || !KEY_RE.test(p.s || '') || !CODE_RE.test(p.c || '')) throw bad();
  if (!(num(p.e) > now)) throw new HttpError(401, 'token_expired', '로그인 기간이 끝났어요. 학생번호로 다시 들어와 주세요.');
  return p;
}
async function sha16(subtle, s) { const h = await subtle.digest('SHA-256', enc.encode(String(s))); return Array.from(new Uint8Array(h).slice(0, 8), (x) => x.toString(16).padStart(2, '0')).join(''); }
const ipOf = (h) => String(h['cf-connecting-ip'] || h['x-real-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || '').trim();

/* ---------- 데이터 읽기 ---------- */
const getv = async (db, p) => (await db.ref(p).get()).val();
const getLast = async (db, p, n) => { try { return (await db.ref(p).limitToLast(n).get()).val() || {}; } catch (e) { return (await getv(db, p)) || {}; } };
const entries = (o) => Object.keys(o || {}).map((k) => [k, o[k]]).filter(([, v]) => v && typeof v === 'object');
const byAtDesc = (a, b) => num(b[1].at) - num(a[1].at); // 키 순서에 기대지 않고 시간으로 정렬해요

/** 학부모 화면에 보여 줄 것만 골라 모아요 (연락처 · 수강료 · 내부 메모는 빼요) */
async function summary(db, aid, sid, now) {
  const D = `palacademy/data/${aid}`;
  const [st, ac] = await Promise.all([getv(db, `${D}/students/${sid}`), getv(db, `palacademy/academies/${aid}`)]);
  if (!st) throw new HttpError(404, 'student_gone', '학생 정보가 없어요. 학원에 문의해 주세요.');
  const cids = Object.keys(st.classes || {}).filter((c) => KEY_RE.test(c) && st.classes[c]).slice(0, 8);
  const today = dayKey(now), from = dayKey(now - 21 * 864e5), until = dayKey(now + 14 * 864e5);
  const [classes, att, pts, feed, meta, tests, progs, sprog, face] = await Promise.all([
    Promise.all(cids.map((c) => getv(db, `${D}/classes/${c}`))),
    getLast(db, `${D}/attend/${sid}`, 40), getLast(db, `${D}/points/${sid}`, 30), getLast(db, `${D}/pfeed/${sid}`, 30),
    getv(db, `${D}/msgMeta/${sid}`), getv(db, `${D}/tests`), Promise.all(cids.map((c) => getv(db, `${D}/progress/${c}`))),
    getLast(db, `${D}/sprog/${sid}`, 20), getv(db, `${D}/faces/${sid}`),
  ]);
  const cls = {}; cids.forEach((c, i) => { const x = classes[i]; if (x && !x.archived) cls[c] = x; });
  const cname = (c) => (cls[c] ? str(cls[c].name, 40) : '');
  const myTests = entries(tests).filter(([, t]) => cls[t.cid] && String(t.date || '') <= today).sort((a, b) => String(b[1].date || '').localeCompare(String(a[1].date || ''))).slice(0, 6);
  const scores = await Promise.all(myTests.map(([tid]) => getv(db, `${D}/scores/${tid}/${sid}`)));
  const homework = [];
  cids.forEach((c, i) => entries(progs[i]).forEach(([, r]) => { const d = String(r.date || ''); if (cls[c] && r.hw && d >= from && d <= until) homework.push({ date: d, cls: cname(c), unit: str(r.unit, 80), content: str(r.content, 200), hw: str(r.hw, 300), done: !!r.done }); }));
  homework.sort((a, b) => b.date.localeCompare(a.date));
  return {
    child: { name: str(st.name, 30), school: str(st.school, 40), grade: str(st.grade, 20), status: str(st.status, 10), face: typeof face === 'string' && face.length < 60000 ? face : '' },
    academy: { name: str(ac && ac.name, 60), phone: str(ac && ac.phone, 30), address: str(ac && ac.address, 120) },
    classes: Object.keys(cls).map((c) => ({ id: c, name: cname(c), room: str(cls[c].room, 30), color: str(cls[c].color, 9), teacher: typeof cls[c].teacher === 'string' ? str(cls[c].teacher, 30) : '', sched: (Array.isArray(cls[c].sched) ? cls[c].sched : []).slice(0, 14).map((x) => ({ d: num(x && x.d), s: str(x && x.s, 5), e: str(x && x.e, 5) })) })),
    points: { total: num(st.pt), pos: num(st.pos), neg: num(st.neg), recent: entries(pts).sort(byAtDesc).slice(0, 20).map(([, r]) => ({ name: str(r.name, 40), pts: num(r.pts), at: num(r.at), note: str(r.note, 80), cls: cname(r.cid) })) },
    attend: Object.keys(att).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= from && d <= today).sort().reverse().map((d) => ({ date: d, items: entries(att[d]).map(([c, r]) => ({ cls: cname(c), st: str(r.st, 10), min: num(r.min), note: str(r.note, 80) })) })),
    feed: entries(feed).sort(byAtDesc).slice(0, 30).map(([, r]) => ({ t: str(r.t, 10), text: str(r.text, 120), at: num(r.at) })),
    homework: homework.slice(0, 15),
    personal: entries(sprog).filter(([, r]) => !r.done).sort((x, y) => String(y[1].date || '').localeCompare(String(x[1].date || '')) || byAtDesc(x, y)).slice(0, 10).map(([, r]) => ({ date: str(r.date, 10), book: str(r.book, 60), range: str(r.range, 60), note: str(r.note, 120) })),
    tests: myTests.map(([, t], i) => ({ name: str(t.name, 60), date: str(t.date, 10), cls: cname(t.cid), max: num(t.max) || 100, score: scores[i] && scores[i].score !== undefined && scores[i].score !== '' ? num(scores[i].score) : null })),
    unread: num(meta && meta.unreadP),
    now,
  };
}


/* ---------- 전화번호 뒤 4자리 로그인 (학원 링크 + 자녀 이름 + 학부모 전화번호 뒤 4자리) ----------
 * 학부모 연락처(parentPhone, 없으면 학생 연락처 phone)의 뒤 4자리로 확인해요. 토큰은 t:'ph' (60일).
 * 4자리는 약해서 같은 학생에게 하루 10번, 같은 IP 에서 하루 40번 틀리면 막고, 학원에 등록된 번호가 바뀌면 옛 토큰은 못 써요. */
const PH_STUDENT_MAX = 10;
const digits4 = (v) => String(v || '').replace(/\D/g, '').slice(-4);
const phonesOf = (st) => [st && st.parentPhone, st && st.phone].map(digits4).filter((x) => x.length === 4);
const parentLast4 = (st) => { const p = digits4(st && st.parentPhone); return p.length === 4 ? [p] : phonesOf(st); };
const normName = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
async function phHash(subtle, sid, l4) { const h = await subtle.digest('SHA-256', enc.encode(`palparents:${sid}:${l4}`)); return Array.from(new Uint8Array(h).slice(0, 8), (x) => x.toString(16).padStart(2, '0')).join(''); }
async function signPh(env, subtle, payload) { const body = b64u(enc.encode(JSON.stringify(payload))); const sig = await subtle.sign('HMAC', await hmacKey(env, subtle), enc.encode(body)); return body + '.' + b64u(sig); }
function phPayload(tok) { try { const p = JSON.parse(dec.decode(fromB64u(String(tok || '').split('.')[0]))); return p && p.t === 'ph' ? p : null; } catch (e) { return null; } }
async function readPh(env, subtle, tok, now) {
  const bad = () => new HttpError(401, 'bad_token', '다시 로그인해 주세요.'); const parts = String(tok || '').split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1] || parts[0].length > 600) throw bad();
  let ok = false; try { ok = await subtle.verify('HMAC', await hmacKey(env, subtle), fromB64u(parts[1]), enc.encode(parts[0])); } catch (e) { ok = false; }
  if (!ok) throw bad(); const p = phPayload(tok);
  if (!p || !AID_RE.test(p.a || '') || !KEY_RE.test(p.s || '') || !/^[0-9a-f]{16}$/.test(p.h || '')) throw bad();
  if (!(num(p.e) > now)) throw new HttpError(401, 'token_expired', '로그인 기간이 끝났어요. 다시 들어와 주세요.');
  return p;
}
/** 학부모 토큰(학생번호 방식 · 전화번호 방식 모두)을 확인해서 {a: 학원, s: 학생} 을 돌려줘요. 번호가 바뀌었으면 401 */
async function authParent(ctx, tok, now) {
  const { db, env, subtle } = ctx;
  if (phPayload(tok)) {
    const p = await readPh(env, subtle, tok, now);
    const st = await getv(db, `palacademy/data/${p.a}/students/${p.s}`);
    let ok = false; if (st && st.status !== 'left') for (const l4 of phonesOf(st)) if ((await phHash(subtle, p.s, l4)) === p.h) ok = true;
    if (!ok) throw new HttpError(401, 'revoked', '등록된 전화번호가 바뀌었거나 학생 정보가 지워졌어요. 다시 로그인해 주세요.');
    return p;
  }
  const p = await readToken(env, subtle, tok, now);
  const hit = await getv(db, `palacademy/palno/${p.c}`);
  if (!hit || hit.aid !== p.a || hit.sid !== p.s) throw new HttpError(401, 'revoked', '학생번호가 바뀌었거나 지워졌어요. 학원에서 받은 새 번호로 다시 들어와 주세요.');
  return p;
}
async function phoneLogin(ctx, b) {
  const { db, now, subtle, env, ip } = ctx; const t = now(); const aid = String(b.aid || '').trim();
  if (!AID_RE.test(aid)) throw new HttpError(400, 'invalid_academy', '학원 링크로 들어오거나 학원 코드를 입력해 주세요.');
  const name = normName(b.name), l4 = String(b.phone4 || '').replace(/\D/g, '');
  if (!name || name.length > 30) throw new HttpError(400, 'bad_name', '자녀 이름을 적어 주세요.');
  if (l4.length !== 4) throw new HttpError(400, 'bad_phone4', '전화번호 뒤 4자리를 입력해 주세요.');
  const day = dayKey(t); const ipKey = ip ? 'palacademy/pfail/ph_' + (await sha16(subtle, ip)) : '';
  if (ipKey) { const f = (await getv(db, ipKey)) || {}; if (f.d === day && num(f.n) >= FAIL_MAX) throw new HttpError(429, 'too_many_tries', '틀린 입력이 너무 많아요. 내일 다시 하거나 학원에 문의해 주세요.'); }
  const bump = async (k) => { const f = (await getv(db, k)) || {}; await db.ref(k).set({ d: day, n: f.d === day ? num(f.n) + 1 : 1 }); };
  const fail = async (sk) => { if (ipKey) await bump(ipKey); if (sk) await bump(sk); return new HttpError(404, 'not_found', '입력한 내용과 맞는 학생을 찾지 못했어요. 이름과 학원에 등록된 학부모 전화번호 뒤 4자리를 확인해 주세요.'); };
  const stu = (await getv(db, `palacademy/data/${aid}/students`)) || {};
  let hits = entries(stu).filter(([, x]) => x.status !== 'left' && normName(x.name) === name);
  if (!hits.length) throw await fail('');
  if (hits.length > 1) { hits = hits.filter(([, x]) => parentLast4(x).includes(l4)); if (hits.length !== 1) throw await fail(''); }
  const [sid, st] = hits[0]; const sk = `palacademy/pfail/ps_${aid}_${sid}`; const sf = (await getv(db, sk)) || {};
  if (sf.d === day && num(sf.n) >= PH_STUDENT_MAX) throw new HttpError(429, 'locked', '이 학생은 오늘 틀린 입력이 너무 많아 잠겼어요. 내일 다시 하거나 학원에 문의해 주세요.');
  if (!parentLast4(st).includes(l4)) throw await fail(sk);
  const ac = await getv(db, `palacademy/academies/${aid}`); const exp = t + TOKEN_MS;
  const token = await signPh(env, subtle, { t: 'ph', a: aid, s: sid, h: await phHash(subtle, sid, l4), i: t, e: exp });
  return { token, exp, child: { name: str(st.name, 30), grade: str(st.grade, 20) }, academy: { name: str(ac && ac.name, 60) } };
}

/* ---------- 학부모 ---------- */
async function parentAction(action, b, ctx) {
  const { db, env, now, subtle, ip } = ctx;
  const t = now();
  if (action === 'login') {
    if (b.aid || b.name || b.phone4) return phoneLogin(ctx, b);
    const code = normCode(b.code);
    const failKey = ip ? 'palacademy/pfail/' + (await sha16(subtle, ip)) : '';
    if (failKey) { const f = (await getv(db, failKey)) || {}; if (f.d === dayKey(t) && num(f.n) >= FAIL_MAX) throw new HttpError(429, 'too_many_tries', '틀린 학생번호를 너무 많이 넣었어요. 내일 다시 해 보거나 학원에 문의해 주세요.'); }
    const fail = async () => {
      if (failKey) await db.ref(failKey).transaction((cur) => (cur && cur.d === dayKey(t) ? { d: cur.d, n: num(cur.n) + 1 } : { d: dayKey(t), n: 1 }));
      return new HttpError(404, 'not_found', '학생번호를 찾지 못했어요. 학원에서 받은 8자리를 다시 확인해 주세요.');
    };
    if (!CODE_RE.test(code)) throw new HttpError(400, 'bad_code', '학생번호는 영어 대문자와 숫자 8자리예요.');
    const hit = await getv(db, `palacademy/palno/${code}`);
    if (!hit || !AID_RE.test(hit.aid || '') || !KEY_RE.test(hit.sid || '')) throw await fail();
    const st = await getv(db, `palacademy/data/${hit.aid}/students/${hit.sid}`);
    if (!st || st.palNo !== code) throw await fail();
    const ac = await getv(db, `palacademy/academies/${hit.aid}`);
    const token = await signToken(env, subtle, { a: hit.aid, s: hit.sid, c: code, i: t, e: t + TOKEN_MS });
    return { token, exp: t + TOKEN_MS, child: { name: str(st.name, 30), grade: str(st.grade, 20) }, academy: { name: str(ac && ac.name, 60) } };
  }
  const p = await authParent(ctx, b.token, t);
  const D = `palacademy/data/${p.a}`;
  if (action === 'summary') return summary(db, p.a, p.s, t);
  if (action === 'messages') {
    const raw = await getLast(db, `${D}/msgs/${p.s}`, 80);
    const list = entries(raw).map(([id, m]) => ({ id, from: m.from === 'parent' ? 'parent' : 'academy', text: str(m.text, 1000), at: num(m.at), by: m.from === 'parent' ? '' : str(m.by, 30) })).filter((m) => m.text).sort((a, b) => a.at - b.at);
    const meta = await getv(db, `${D}/msgMeta/${p.s}`);
    if (meta && num(meta.unreadP)) await db.ref(`${D}/msgMeta/${p.s}`).update({ unreadP: 0, readP: t });
    return { messages: list };
  }
  if (action === 'send') {
    const text = str(b.text, 1000).trim();
    if (!text) throw new HttpError(400, 'empty', '보낼 말을 적어 주세요.');
    const meta = (await getv(db, `${D}/msgMeta/${p.s}`)) || {};
    if (meta.lastFrom === 'parent' && t - num(meta.lastAt) < 1500) throw new HttpError(429, 'too_fast', '조금 천천히 보내 주세요.');
    const r = await db.ref(`${D}/msgs/${p.s}`).push({ from: 'parent', text, at: t, by: '학부모' });
    await db.ref(`${D}/msgMeta/${p.s}`).transaction((cur) => Object.assign({}, cur || {}, { last: text.slice(0, 80), lastAt: t, lastFrom: 'parent', unreadA: num(cur && cur.unreadA) + 1 }));
    return { sent: { id: r && r.key ? r.key : '', from: 'parent', text, at: t } };
  }
  throw new HttpError(400, 'unknown_action');
}

/* ---------- 학원 (학생번호 만들기 · 지우기) ---------- */
async function staffAction(action, b, ctx, caller) {
  const { db, now, rand } = ctx;
  const aid = String(b.aid || '');
  if (!AID_RE.test(aid)) throw new HttpError(400, 'invalid_academy', '학원을 먼저 골라 주세요.');
  const m = await getv(db, `palacademy/members/${aid}/${caller.uid}`);
  if (!m) throw new HttpError(403, 'not_member', '이 학원의 구성원만 쓸 수 있어요.');
  const can = m.role === 'owner' || (m.perm && typeof m.perm.students === 'boolean' ? m.perm.students : ['manager', 'teacher', 'staff'].includes(m.role));
  if (!can) throw new HttpError(403, 'no_permission', "'학생 관리' 권한이 있어야 학생번호를 만들 수 있어요.");
  const D = `palacademy/data/${aid}`;
  if (action === 'revoke') {
    const sid = String(b.sid || ''); if (!KEY_RE.test(sid)) throw new HttpError(400, 'invalid_student');
    const st = await getv(db, `${D}/students/${sid}`);
    const up = { [`data/${aid}/students/${sid}/palNo`]: null };
    if (st && CODE_RE.test(st.palNo || '')) { const old = await getv(db, `palacademy/palno/${st.palNo}`); if (old && old.aid === aid && old.sid === sid) up[`palno/${st.palNo}`] = null; }
    await db.ref('palacademy').update(up);
    return { revoked: sid };
  }
  // issue: 한 번에 10명까지 (Cloudflare 요청 한도 때문에 나눠 불러요)
  const sids = (Array.isArray(b.sids) ? b.sids : [b.sid]).map(String).filter((s) => KEY_RE.test(s)).slice(0, 10);
  if (!sids.length) throw new HttpError(400, 'invalid_student');
  const codes = {};
  for (const sid of sids) {
    const st = await getv(db, `${D}/students/${sid}`); if (!st) continue;
    let code = '';
    for (let i = 0; i < 5 && !code; i++) { const c = newCode(rand); if (!(await getv(db, `palacademy/palno/${c}`))) code = c; }
    if (!code) throw new HttpError(500, 'code_failed', '학생번호를 만들지 못했어요. 다시 시도해 주세요.');
    const up = { [`palno/${code}`]: { aid, sid, at: now() }, [`data/${aid}/students/${sid}/palNo`]: code };
    if (CODE_RE.test(st.palNo || '') && st.palNo !== code) up[`palno/${st.palNo}`] = null; // 옛 번호는 못 쓰게
    await db.ref('palacademy').update(up);
    codes[sid] = code;
  }
  return { codes };
}

function createHandler(getAdmin, getEnv, now, deps) {
  const envOf = getEnv || (() => process.env);
  const clock = now || (() => Date.now());
  const d = deps || {};
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '86400');
    const send = (s, b) => res.status(s).json(b);
    if (req.method === 'OPTIONS') return send(200, { ok: true });
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      const env = envOf();
      const missing = base.missingEnv(env);
      if (missing.length) return send(500, { error: 'server_misconfigured', missing });
      const admin = getAdmin(env), db = admin.database();
      const subtle = d.subtle || (globalThis.crypto && globalThis.crypto.subtle);
      const rand = d.rand || ((a) => globalThis.crypto.getRandomValues(a));
      const b = (req.body && typeof req.body === 'object') ? req.body : {};
      const action = String(b.action || '');
      const ctx = { db, env, now: clock, subtle, rand, ip: ipOf(req.headers || {}) };
      let out;
      if (action === 'issue' || action === 'revoke') {
        const m = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
        if (!m) throw new HttpError(401, 'missing_token');
        let caller; try { caller = await admin.auth().verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
        out = await staffAction(action, b, ctx, caller);
      } else out = await parentAction(action, b, ctx);
      send(200, Object.assign({ ok: true }, out));
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      console.error('pal-parents error:', err && err.code, err && err.message);
      send(500, { error: 'server_error' });
    }
  };
}

module.exports = { createHandler, signToken, readToken, authParent, normCode, newCode, CODE_RE, dayKey, HttpError };
