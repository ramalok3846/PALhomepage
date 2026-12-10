// PALAttend 출결 시스템 (테스트용 · 폴더 pallab/) — 서버 API (POST /api/pal-attend)
// Vercel(api/pal-attend.js) · Cloudflare Worker(lib/worker-api.mjs) 가 같이 써요. 나중에 없앨 때는 docs/PALLAB.md 를 보세요.
//
// 누가 부르나
//   학부모 앱(pallab/parent.html)  본문에 token (PAL edu 패런츠와 같은 학생번호 토큰)   → config · poll · today · callStart · callPoll · callAccept · callEnd · signal · vm
//   학원 직원(pallab/index.html)   Authorization: Bearer Firebase ID 토큰 + aid           → 아래 STAFF 목록
//   시스템 관리자                  같은 Bearer, admins/{uid}=true — 어느 학원이든 직원처럼 쓸 수 있고(이용권 없이도) adminList · adminSetConfig · adminGrant 를 써요
//
// 저장 위치 (palacademy/ 아래 — 데이터베이스 규칙에 없는 곳이라 브라우저에서는 못 읽고, 서버만 읽고 써요 → 규칙 수정 필요 없음)
//   labcfg                      {price, periodDays, mode:'test', ice:[{urls,username?,credential?}], downloads:{apk,exe,ios}}
//   labsub/{aid}                {until, plan, by, at}                                   출결 시스템 이용권
//   laborders/{aid}/{id}        {ts, uid, amount, mode, until}                           결제 기록 (테스트는 청구 없음)
//   lab/{aid}/settings          {before, grace, early, mirror, notifyIn, notifyOut}
//   lab/{aid}/ars               ARS 설정 (sanitizeArs 참고)
//   lab/{aid}/checkins/{day}/{sid}   {in, out, n, by}
//   lab/{aid}/attend/{day}/{sid}/{cid}   {st, min?, note?, at, by, cid}
//   lab/{aid}/feed/{sid}/{id}   {t:'in'|'out'|'late'|'absent'|'note'|'call', text, at}   부모 앱 알림
//   lab/{aid}/hb/{sid}          {at}      부모 앱이 마지막으로 연결된 시간
//   lab/{aid}/staffHb/{uid}     {at, name, rest}   직원 화면이 마지막으로 연결된 시간 · 휴식(업무 일시 중단) 끝나는 시간
//   lab/{aid}/calls/{id}        통화 한 건 (신호 교환용)        lab/{aid}/queue/{id} 상담원 대기열      lab/{aid}/ring/{sid} 직원이 거는 중인 통화
//   lab/{aid}/vm/{id}           {sid, name, text?, audio?, secs, at, read}   ARS 메시지 남기기
//   lab/{aid}/incidents/{id}    {at, sid, name, step, note, uid}             폭언 대응 기록 (산업안전보건법 제41조 대응 자료)
// 설정 mirror=true 이면 출결을 기존 PAL 아카데미 데이터(data/{aid}/attend · checkins · pfeed)에도 같이 써요 (기본은 꺼짐 = 테스트 데이터만).
'use strict';
const base = require('./admin-accounts-core.js');
const Roles = require('../js/pal-roles.js');
const pp = require('./pal-parents-core.js');

class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const AID_RE = /^[A-Za-z0-9]{6,24}$/;
const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DAY = 864e5, KST = 9 * 3600e3;
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const int = (v, a, b, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= a && n <= b ? n : d; };
const dayKey = pp.dayKey;
const minOfDay = (t) => { const d = new Date(t + KST); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const dowOf = (t) => new Date(t + KST).getUTCDay();
const toMin = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const hm = (t) => { const d = new Date(t + KST); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
const getv = async (db, p) => (await db.ref(p).get()).val();
const softv = (db, p) => getv(db, p).catch((e) => { console.error('pal-attend soft read failed', p, e && e.message); return null; });
const entries = (o) => Object.keys(o || {}).map((k) => [k, o[k]]).filter(([, v]) => v && typeof v === 'object');
const ST = ['in', 'late', 'early', 'absent', 'excused'];
const SET_DEF = { before: 120, grace: 5, early: true, mirror: false, notifyIn: true, notifyOut: true };
const RING_MS = 45e3, ONLINE_MS = 25e3;

/* ---------- ARS 기본 문구 · 산업안전보건법 제41조(고객응대근로자 보호) 대응 ----------
 * 법 제41조 · 시행규칙 제41조 제1호: 고객이 폭언 등을 하지 않도록 요청하는 문구를 게시하거나 음성으로 안내해야 해요.
 * 아래 문구는 참고용 기본값이에요. 학원 사정에 맞게 고칠 수 있고, 법률 자문은 아니에요. */
const LEGAL = {
  on: true,
  notice: '고객응대 근로자 보호를 위해 안내드립니다. 상담 직원에게 폭언, 욕설, 성희롱 등 과도한 언행을 삼가 주시기 바랍니다. 이러한 언행이 계속되면 통화가 종료될 수 있습니다.',
  noRecord: true, noRecordText: '이 통화는 녹음되지 않습니다.',
  warn1: '상담 직원 보호를 위해 안내드립니다. 폭언이나 욕설은 삼가 주세요. 계속되면 통화를 종료합니다.',
  warn2: '폭언이 계속되어 통화를 종료합니다. 차분히 말씀하실 수 있을 때 다시 연락해 주세요.',
};
function defaultArs(name) {
  return {
    enabled: true,
    greeting: `${name || 'PAL 아카데미'}에 전화 주셔서 감사합니다.`,
    hours: { on: false, start: '09:00', end: '22:00', days: [1, 2, 3, 4, 5, 6] },
    outOfHours: '지금은 상담 시간이 아닙니다. 메시지를 남겨 주시면 확인 후 연락드릴게요.',
    noStaff: '지금은 모든 상담 직원이 통화 중이거나 자리를 비웠습니다. 잠시 후 다시 걸어 주시거나 메시지를 남겨 주세요.',
    waitSec: 30, idleSec: 8, maxRepeat: 2,
    legal: Object.assign({}, LEGAL),
    nodes: {
      root: { say: '오늘 출결을 확인하시려면 1번, 학원 안내는 2번, 수업과 상담 문의는 3번, 메시지를 남기시려면 9번, 상담 직원 연결은 0번을 눌러 주세요.', keys: {
        '1': { label: '오늘 출결 확인', a: { t: 'attend' } },
        '2': { label: '학원 안내', a: { t: 'info', say: '학원 운영 시간과 위치는 학원 앱의 학원 정보에서 확인하실 수 있습니다.' } },
        '3': { label: '수업 · 상담 문의', a: { t: 'goto', to: 'consult' } },
        '9': { label: '메시지 남기기', a: { t: 'vm' } },
        '0': { label: '상담 직원 연결', a: { t: 'connect', dept: '' } },
      } },
      consult: { say: '상담 직원과 통화하시려면 1번, 메시지를 남기시려면 2번, 이전 메뉴로 돌아가시려면 별표를 눌러 주세요.', keys: {
        '1': { label: '상담 직원 연결', a: { t: 'connect', dept: '상담' } },
        '2': { label: '메시지 남기기', a: { t: 'vm' } },
      } },
    },
  };
}
const A_TYPES = ['goto', 'connect', 'info', 'vm', 'attend', 'hangup', 'repeat'];
function sanitizeArs(x, name) {
  const d = defaultArs(name); x = x && typeof x === 'object' ? x : {};
  const out = { enabled: x.enabled !== false, greeting: str(x.greeting, 200), outOfHours: str(x.outOfHours || d.outOfHours, 300), noStaff: str(x.noStaff || d.noStaff, 300),
    waitSec: int(x.waitSec, 10, 60, d.waitSec), idleSec: int(x.idleSec, 4, 20, d.idleSec), maxRepeat: int(x.maxRepeat, 0, 5, d.maxRepeat) };
  const h = x.hours || {};
  out.hours = { on: !!h.on, start: toMin(h.start) === null ? '09:00' : str(h.start, 5), end: toMin(h.end) === null ? '22:00' : str(h.end, 5), days: (Array.isArray(h.days) ? h.days : d.hours.days).map(Number).filter((n) => n >= 0 && n <= 6).slice(0, 7) };
  const l = x.legal || {};
  out.legal = { on: l.on !== false, notice: str(l.notice || LEGAL.notice, 400), noRecord: l.noRecord !== false, noRecordText: str(l.noRecordText || LEGAL.noRecordText, 100), warn1: str(l.warn1 || LEGAL.warn1, 300), warn2: str(l.warn2 || LEGAL.warn2, 300) };
  const nodes = {}; const src = x.nodes && typeof x.nodes === 'object' ? x.nodes : d.nodes;
  Object.keys(src).filter((k) => KEY_RE.test(k)).slice(0, 20).forEach((k) => {
    const n = src[k] || {}, keys = {};
    Object.keys(n.keys || {}).filter((c) => /^[0-9*#]$/.test(c)).forEach((c) => {
      const e = n.keys[c] || {}, a = e.a || {}; if (!A_TYPES.includes(a.t)) return;
      keys[c] = { label: str(e.label, 40), a: { t: a.t } };
      if (a.t === 'goto') keys[c].a.to = str(a.to, 40);
      if (a.t === 'connect') keys[c].a.dept = str(a.dept, 20);
      if (a.t === 'info') keys[c].a.say = str(a.say, 400);
    });
    nodes[k] = { say: str(n.say, 500), keys };
  });
  if (!nodes.root) nodes.root = d.nodes.root;
  out.nodes = nodes; return out;
}
const sanitizeIce = (a) => (Array.isArray(a) ? a : []).slice(0, 4).map((s) => {
  const u = (Array.isArray(s && s.urls) ? s.urls : [s && s.urls]).map((x) => str(x, 200)).filter((x) => /^(stun|turn|turns):/.test(x)).slice(0, 3);
  if (!u.length) return null; const o = { urls: u }; if (s.username) o.username = str(s.username, 200); if (s.credential) o.credential = str(s.credential, 300); return o;
}).filter(Boolean);
const STUN_DEF = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

async function cfgOf(db) {
  const c = (await getv(db, 'palacademy/labcfg')) || {}, dl = c.downloads || {};
  const link = (v) => (/^https:\/\/[^\s]{4,300}$/.test(String(v || '')) ? String(v) : '');
  return { price: int(c.price, 100, 1000000, 1000), periodDays: int(c.periodDays, 1, 3650, 30), mode: 'test', ice: sanitizeIce(c.ice), downloads: { apk: link(dl.apk), exe: link(dl.exe), ios: link(dl.ios) } };
}
async function subOf(db, aid, t) { const s = (await getv(db, `palacademy/labsub/${aid}`)) || {}; return { until: num(s.until), active: num(s.until) > t, plan: str(s.plan, 20) }; }
async function settingsOf(db, aid) { const s = (await getv(db, `palacademy/lab/${aid}/settings`)) || {}; return { before: int(s.before, 0, 600, SET_DEF.before), grace: int(s.grace, 0, 60, SET_DEF.grace), early: s.early !== false, mirror: s.mirror === true, notifyIn: s.notifyIn !== false, notifyOut: s.notifyOut !== false }; }


/* ---------- 학부모 로그인: 학원 + 자녀 이름 + 학부모 전화번호 뒤 4자리 ----------
 * 학부모 연락처(parentPhone, 없으면 학생 연락처 phone)의 뒤 4자리로 확인해요. 토큰 t:'ph' (60일). 번호가 바뀌면 토큰도 못 써요.
 * 4자리는 약해서: 같은 학생에게 하루 10번, 같은 IP 에서 하루 40번 틀리면 막아요. */
const enc = new TextEncoder(), dec = new TextDecoder();
const digits4 = (v) => String(v || '').replace(/\D/g, '').slice(-4);
const phonesOf = (st) => [st && st.parentPhone, st && st.phone].map(digits4).filter((x) => x.length === 4);
const parentLast4 = (st) => { const p = digits4(st && st.parentPhone); return p.length === 4 ? [p] : phonesOf(st); };
const normName = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
async function phHash(ctx, sid, l4) { const h = await ctx.subtle.digest('SHA-256', enc.encode(`pallab:${sid}:${l4}`)); return Array.from(new Uint8Array(h).slice(0, 8), (x) => x.toString(16).padStart(2, '0')).join(''); }
async function signPh(ctx, payload) { const body = pp.b64u(enc.encode(JSON.stringify(payload))); const sig = await ctx.subtle.sign('HMAC', await pp.hmacKey(ctx.env, ctx.subtle), enc.encode(body)); return body + '.' + pp.b64u(sig); }
function tokenKind(tok) { try { const p = JSON.parse(dec.decode(pp.fromB64u(String(tok || '').split('.')[0]))); return p && p.t === 'ph' ? p : null; } catch (e) { return null; } }
async function readPh(ctx, tok, t) {
  const bad = () => new HttpError(401, 'bad_token', '다시 로그인해 주세요.'); const parts = String(tok || '').split('.');
  if (parts.length !== 2) throw bad(); let ok = false;
  try { ok = await ctx.subtle.verify('HMAC', await pp.hmacKey(ctx.env, ctx.subtle), pp.fromB64u(parts[1]), enc.encode(parts[0])); } catch (e) { ok = false; }
  if (!ok) throw bad(); const p = tokenKind(tok); if (!p || !AID_RE.test(p.a || '') || !KEY_RE.test(p.s || '')) throw bad();
  if (!(num(p.e) > t)) throw new HttpError(401, 'token_expired', '로그인 기간이 끝났어요. 다시 들어와 주세요.'); return p;
}
async function phoneLogin(ctx, b) {
  const { db, now } = ctx; const t = now(); const aid = String(b.aid || '');
  if (!AID_RE.test(aid)) throw new HttpError(400, 'invalid_academy', '학원 링크로 들어와 주세요. (학원에서 받은 주소가 필요해요)');
  const name = normName(b.name), l4 = String(b.phone4 || '').replace(/\D/g, '');
  if (!name || name.length > 30) throw new HttpError(400, 'bad_name', '자녀 이름을 적어 주세요.');
  if (l4.length !== 4) throw new HttpError(400, 'bad_phone4', '전화번호 뒤 4자리를 입력해 주세요.');
  const ipKey = ctx.ip ? 'palacademy/labfail/ip_' + (await pp.sha16(ctx.subtle, ctx.ip)) : '';
  const day = dayKey(t);
  if (ipKey) { const f = (await getv(db, ipKey)) || {}; if (f.d === day && num(f.n) >= 40) throw new HttpError(429, 'too_many_tries', '틀린 입력이 너무 많아요. 내일 다시 하거나 학원에 문의해 주세요.'); }
  const fail = async (sidKey) => { const wr = async (k) => { const f = (await getv(db, k)) || {}; await db.ref(k).set({ d: day, n: f.d === day ? num(f.n) + 1 : 1 }); }; if (ipKey) await wr(ipKey); if (sidKey) await wr(sidKey); return new HttpError(404, 'not_found', '입력한 내용과 맞는 학생을 찾지 못했어요. 이름과 학원에 등록된 학부모 전화번호 뒤 4자리를 확인해 주세요.'); };
  const stu = (await getv(db, `palacademy/data/${aid}/students`)) || {};
  const hits = entries(stu).filter(([, x]) => x.status !== 'left' && normName(x.name) === name);
  if (!hits.length) throw await fail('');
  if (hits.length > 1) { const same = hits.filter(([, x]) => parentLast4(x).includes(l4)); if (same.length !== 1) throw await fail(''); hits.splice(0, hits.length, same[0]); }
  const [sid, st] = hits[0]; const sk = `palacademy/labfail/${aid}_${sid}`; const sf = (await getv(db, sk)) || {};
  if (sf.d === day && num(sf.n) >= 10) throw new HttpError(429, 'locked', '이 학생은 오늘 틀린 입력이 너무 많아 잠겼어요. 내일 다시 하거나 학원에 문의해 주세요.');
  if (!parentLast4(st).includes(l4)) throw await fail(sk);
  const sub = await subOf(db, aid, t); if (!sub.active) throw new HttpError(402, 'subscription_required', '이 학원은 아직 출결 알림 서비스를 쓰고 있지 않아요. 학원에 문의해 주세요.');
  const ac = await getv(db, `palacademy/academies/${aid}`); const exp = t + 60 * DAY;
  const token = await signPh(ctx, { t: 'ph', a: aid, s: sid, h: await phHash(ctx, sid, l4), i: t, e: exp });
  return { token, exp, child: { name: str(st.name, 30), grade: str(st.grade, 20) }, academy: { name: str(ac && ac.name, 60) } };
}

/* ---------- 호출한 사람 확인 ---------- */
async function staffCtx(ctx, b, o) {
  o = o || {}; const { admin, db, now } = ctx;
  const m = /^Bearer (.+)$/.exec(ctx.headers.authorization || ctx.headers.Authorization || '');
  if (!m) throw new HttpError(401, 'missing_token');
  let caller; try { caller = await admin.auth().verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
  const isAdmin = (await getv(db, `admins/${caller.uid}`)) === true;
  if (o.adminOnly) { if (!isAdmin) throw new HttpError(403, 'forbidden', '시스템 관리자만 쓸 수 있어요.'); return { caller, uid: caller.uid, isAdmin, name: str(caller.name || caller.email, 30) }; }
  const aid = String(b.aid || ''); if (!AID_RE.test(aid)) throw new HttpError(400, 'invalid_academy', '학원을 먼저 골라 주세요.');
  const mem = await getv(db, `palacademy/members/${aid}/${caller.uid}`);
  if (!mem && !isAdmin) throw new HttpError(403, 'not_member', '이 학원의 구성원만 쓸 수 있어요.');
  if (mem && !isAdmin) {
    const can = mem.role === 'owner' || (mem.perm && typeof mem.perm.students === 'boolean' ? mem.perm.students : ['manager', 'teacher', 'staff'].includes(mem.role));
    if (!can) throw new HttpError(403, 'no_permission', "'학생 관리' 권한이 있어야 출결 시스템을 쓸 수 있어요.");
    if (o.owner && mem.role !== 'owner') throw new HttpError(403, 'owner_only', '이용권 결제는 학원 대표만 할 수 있어요.');
  }
  const sub = await subOf(db, aid, now());
  if (o.needSub !== false && !sub.active && !isAdmin) throw new HttpError(402, 'subscription_required', '출결 시스템 이용권이 필요해요.');
  return { caller, aid, uid: caller.uid, isAdmin, member: mem, sub, name: str((mem && mem.name) || caller.name || caller.email || '직원', 30) };
}
async function parentCtx(ctx, b, o) {
  const { db, env, now, subtle } = ctx; const t = now();
  const ph = tokenKind(b.token);
  let p;
  if (ph) {
    p = await readPh(ctx, b.token, t);
    const st = await getv(db, `palacademy/data/${p.a}/students/${p.s}`);
    let ok = false; if (st && st.status !== 'left') { for (const l4 of phonesOf(st)) if ((await phHash(ctx, p.s, l4)) === p.h) ok = true; }
    if (!ok) throw new HttpError(401, 'revoked', '등록된 전화번호가 바뀌었거나 학생 정보가 지워졌어요. 다시 로그인해 주세요.');
  } else {
    p = await pp.readToken(env, subtle, b.token, t);
    const hit = await getv(db, `palacademy/palno/${p.c}`);
    if (!hit || hit.aid !== p.a || hit.sid !== p.s) throw new HttpError(401, 'revoked', '학생번호가 바뀌었거나 지워졌어요. 새 번호로 다시 들어와 주세요.');
  }
  const sub = await subOf(db, p.a, t);
  if ((!o || o.needSub !== false) && !sub.active) throw new HttpError(402, 'subscription_required', '이 학원은 아직 출결 알림 서비스를 쓰고 있지 않아요.');
  return { aid: p.a, sid: p.s, sub };
}

/* ---------- 출결 기록 (키오스크 · 직원 공용) ---------- */
async function doCheck(db, aid, sid, cfg, by, t, force) {
  const D = `palacademy/data/${aid}`, L = `palacademy/lab/${aid}`;
  const st = await getv(db, `${D}/students/${sid}`);
  if (!st) throw new HttpError(404, 'student_gone', '학생을 찾지 못했어요.');
  const day = dayKey(t), nm = minOfDay(t), dow = dowOf(t);
  const cur = await getv(db, `${L}/checkins/${day}/${sid}`);
  let kind = force || '';
  if (!kind) {
    if (!cur || !cur.in) kind = 'in';
    else if (cur.out && cur.out >= cur.in) kind = t - cur.out < 3 * 60e3 ? 'again-out' : 'in';
    else kind = t - cur.in < 10 * 60e3 ? 'again' : 'out';
  }
  const res = { kind, name: str(st.name, 30), grade: str(st.grade, 20), t, marks: [] };
  if (kind === 'again') { res.at = cur.in; return res; }
  if (kind === 'again-out') { res.at = cur.out; return res; }
  const cids = Object.keys(st.classes || {}).filter((c) => KEY_RE.test(c) && st.classes[c]).slice(0, 10);
  const classes = await Promise.all(cids.map((c) => getv(db, `${D}/classes/${c}`)));
  const sess = [];
  cids.forEach((c, i) => { const x = classes[i]; if (!x || x.archived) return; (Array.isArray(x.sched) ? x.sched : []).forEach((s) => { if (s && num(s.d) === dow) sess.push({ cid: c, name: str(x.name, 40), s: toMin(s.s), e: toMin(s.e) }); }); });
  const att = (await getv(db, `${L}/attend/${day}/${sid}`)) || {};
  const up = {}; const both = (rel, v) => { up[`lab/${aid}/${rel}`] = v; if (cfg.mirror) { const m = /^attend\/([^/]+)\/([^/]+)\/(.+)$/.exec(rel); if (m) up[`data/${aid}/attend/${m[2]}/${m[1]}/${m[3]}`] = v; } };
  if (kind === 'in') {
    for (const x of sess) {
      if (x.s === null || x.e === null || x.e <= nm || x.s - nm > cfg.before) continue;
      const ex = att[x.cid]; if (ex && ex.st) { res.marks.push({ cls: x.name, st: ex.st, min: ex.min, kept: true }); continue; }
      const late = nm - x.s, r = late > cfg.grace ? { st: 'late', min: late } : { st: 'in' };
      both(`attend/${day}/${sid}/${x.cid}`, Object.assign({ cid: x.cid, at: t, by, kiosk: true }, r)); res.marks.push(Object.assign({ cls: x.name }, r));
    }
    const ci = { in: t, n: num(cur && cur.n) + 1, by }; up[`lab/${aid}/checkins/${day}/${sid}`] = ci; if (cfg.mirror) up[`data/${aid}/checkins/${day}/${sid}`] = ci;
    res.text = `${hm(t)} 등원했어요` + (res.marks.length ? ' · ' + res.marks.map((m) => `${m.cls} ${m.st === 'late' ? '지각' + (m.min ? ' ' + m.min + '분' : '') : '출석'}`).join(', ') : '');
    res.feed = res.marks.some((m) => m.st === 'late') ? 'late' : 'in';
  } else {
    for (const x of sess) {
      const r = att[x.cid]; if (!r || x.s === null || x.e === null) continue;
      if (x.s > nm) { if (r.kiosk && cur && cur.in && num(r.at) >= cur.in) { both(`attend/${day}/${sid}/${x.cid}`, null); res.marks.push({ cls: x.name, st: 'cleared' }); } continue; }
      if (cfg.early && x.e - nm > 10 && (r.st === 'in' || r.st === 'late')) {
        const note = [r.st === 'late' && r.min ? `지각 ${r.min}분` : '', `${hm(t)} 하원 (${x.e - nm}분 일찍)`].filter(Boolean).join(' · ');
        both(`attend/${day}/${sid}/${x.cid}`, Object.assign({}, r, { st: 'early', note, out: t, at: t, by, cid: x.cid })); res.marks.push({ cls: x.name, st: 'early', left: x.e - nm });
      }
    }
    const co = Object.assign({}, cur || { in: t, n: 1, by }, { out: t }); up[`lab/${aid}/checkins/${day}/${sid}`] = co; if (cfg.mirror) up[`data/${aid}/checkins/${day}/${sid}`] = co;
    const early = res.marks.filter((m) => m.st === 'early');
    res.text = `${hm(t)} 하원했어요` + (early.length ? ` · ${early.map((m) => m.cls).join(', ')} 조퇴` : ''); res.feed = 'out';
  }
  await db.ref('palacademy').update(up);
  const notify = kind === 'in' ? cfg.notifyIn : cfg.notifyOut;
  if (notify) {
    await db.ref(`palacademy/lab/${aid}/feed/${sid}`).push({ t: res.feed, text: res.text, at: t });
    if (cfg.mirror) await db.ref(`${D}/pfeed/${sid}`).push({ t: kind, text: res.text, at: t });
  }
  return res;
}

/* ---------- 액션: 직원 ---------- */
async function staffAction(action, b, ctx) {
  const { db, now } = ctx; const t = now();
  if (action === 'status' || action === 'pay') {
    const s = await staffCtx(ctx, b, { needSub: false, owner: action === 'pay' }); const cfg = await cfgOf(db);
    if (action === 'status') return { sub: s.sub, price: cfg.price, periodDays: cfg.periodDays, mode: cfg.mode, isAdmin: s.isAdmin, downloads: cfg.downloads };
    // 결제: 지금은 Google Pay 테스트 환경만 — 카드 청구 없이 이용권이 켜져요. 실제 결제는 결제대행사 연결 뒤에 열어요.
    const token = typeof b.token === 'string' ? b.token : '';
    if (!token || token.length > 30000) throw new HttpError(400, 'invalid_token', '결제 정보가 올바르지 않아요.');
    if (b.test !== true) throw new HttpError(409, 'live_disabled', '실제 결제는 아직 열리지 않았어요. (테스트 결제만 돼요)');
    const until = Math.max(s.sub.until, t) + cfg.periodDays * DAY;
    await db.ref(`palacademy/labsub/${s.aid}`).set({ until, plan: 'attend-addon', by: s.uid, at: t });
    const rec = { ts: t, uid: s.uid, amount: cfg.price, mode: 'test', until };
    await db.ref(`palacademy/laborders/${s.aid}`).push(rec);
    await base.logAudit(db, s.caller, 'attend.testpay', s.aid, `출결 시스템 테스트 결제 ${cfg.price}원 (청구 없음)`);
    return { charged: false, mode: 'test', sub: { until, active: true }, order: rec };
  }
  if (action === 'adminList') {
    const s = await staffCtx(ctx, b, { adminOnly: true });
    const [ac, subs, cfg] = await Promise.all([getv(db, 'palacademy/academies'), getv(db, 'palacademy/labsub'), cfgOf(db)]);
    const list = entries(ac).slice(0, 300).map(([id, a]) => ({ id, name: str(a.name, 60), owner: str(a.owner, 40), until: num(subs && subs[id] && subs[id].until), active: num(subs && subs[id] && subs[id].until) > t }));
    return { academies: list, cfg, now: t };
  }
  if (action === 'adminSetConfig' || action === 'adminGrant') {
    const s = await staffCtx(ctx, b, { adminOnly: true });
    const role = (await getv(db, `adminRoles/${s.uid}`)) || null;
    if (!Roles.resolve(role).perms.billing) throw new HttpError(403, 'forbidden', '요금 관리 권한이 필요해요.');
    if (action === 'adminSetConfig') {
      const cur = (await getv(db, 'palacademy/labcfg')) || {}; const dl = b.downloads || {};
      const next = { price: int(b.price, 100, 1000000, int(cur.price, 100, 1000000, 1000)), periodDays: int(b.periodDays, 1, 3650, int(cur.periodDays, 1, 3650, 30)), mode: 'test',
        ice: b.ice === undefined ? sanitizeIce(cur.ice) : sanitizeIce(b.ice), downloads: b.downloads === undefined ? (cur.downloads || {}) : { apk: str(dl.apk, 300), exe: str(dl.exe, 300), ios: str(dl.ios, 300) } };
      await db.ref('palacademy/labcfg').set(next); await base.logAudit(db, s.caller, 'attend.config', 'labcfg', `이용권 ${next.price}원 / ${next.periodDays}일`);
      return { cfg: await cfgOf(db) };
    }
    const aid = String(b.aid || ''); if (!AID_RE.test(aid)) throw new HttpError(400, 'invalid_academy');
    const days = int(b.days, 0, 3650, 0), sub = await subOf(db, aid, t);
    if (!days) await db.ref(`palacademy/labsub/${aid}`).remove();
    else await db.ref(`palacademy/labsub/${aid}`).set({ until: Math.max(sub.until, t) + days * DAY, plan: 'admin', by: s.uid, at: t });
    await base.logAudit(db, s.caller, 'attend.grant', aid, days ? `이용권 ${days}일 지급` : '이용권 회수');
    return { sub: await subOf(db, aid, t) };
  }
  const s = await staffCtx(ctx, b); const aid = s.aid, L = `palacademy/lab/${aid}`, D = `palacademy/data/${aid}`;
  switch (action) {
    case 'roster': {
      const day = dayKey(t);
      const [ac, stu, cls, ci, at, hb, set, shb, cfg0] = await Promise.all([softv(db, `palacademy/academies/${aid}`), softv(db, `${D}/students`), softv(db, `${D}/classes`), softv(db, `${L}/checkins/${day}`), softv(db, `${L}/attend/${day}`), softv(db, `${L}/hb`), settingsOf(db, aid).catch(() => Object.assign({}, SET_DEF)), softv(db, `${L}/staffHb`), cfgOf(db).catch(() => ({ ice: [], downloads: {} }))]);
      return {
        ice: cfg0.ice.length ? cfg0.ice : STUN_DEF, downloads: cfg0.downloads,
        academy: { name: str(ac && ac.name, 60), phone: str(ac && ac.phone, 30) }, sub: s.sub, isAdmin: s.isAdmin, settings: set, day, now: t,
        students: entries(stu).slice(0, 600).filter(([, x]) => x.status !== 'left').map(([id, x]) => ({ id, name: str(x.name, 30), grade: str(x.grade, 20), school: str(x.school, 40), palNo: pp.CODE_RE.test(x.palNo || '') ? x.palNo : '', classes: Object.keys(x.classes || {}).filter((c) => x.classes[c]).slice(0, 10) })),
        classes: entries(cls).filter(([, c]) => !c.archived).map(([id, c]) => ({ id, name: str(c.name, 40), sched: (Array.isArray(c.sched) ? c.sched : []).slice(0, 14).map((x) => ({ d: num(x && x.d), s: str(x && x.s, 5), e: str(x && x.e, 5) })) })),
        today: Object.fromEntries(Object.keys(Object.assign({}, ci, at)).map((sid) => [sid, { in: num(ci && ci[sid] && ci[sid].in), out: num(ci && ci[sid] && ci[sid].out), att: Object.fromEntries(entries(at && at[sid]).map(([c, r]) => [c, { st: str(r.st, 10), min: num(r.min) }])) }])),
        online: Object.fromEntries(entries(hb).filter(([, h]) => t - num(h.at) < 60e3).map(([sid]) => [sid, true])),
        staffOnline: entries(shb).filter(([, h]) => t - num(h.at) < ONLINE_MS).map(([uid, h]) => ({ uid, name: str(h.name, 30), rest: num(h.rest) > t })),
      };
    }
    case 'kiosk': {
      const set = await settingsOf(db, aid); let sid = String(b.sid || '');
      if (!sid && b.code) { const code = pp.normCode(b.code); if (!pp.CODE_RE.test(code)) throw new HttpError(400, 'bad_code', '학생번호는 영어 대문자와 숫자 8자리예요.'); const hit = await getv(db, `palacademy/palno/${code}`); if (!hit || hit.aid !== aid) throw new HttpError(404, 'not_found', '등록된 학생번호가 아니에요.'); sid = hit.sid; }
      if (!sid && /^\d{4}$/.test(String(b.phone4 || ''))) {
        const stu = (await getv(db, `${D}/students`)) || {}; const hit = entries(stu).filter(([, x]) => x.status !== 'left' && phonesOf(x).includes(b.phone4));
        if (!hit.length) throw new HttpError(404, 'not_found', '그 번호의 학생이 없어요.');
        if (hit.length > 1) return { candidates: hit.slice(0, 8).map(([id, x]) => ({ sid: id, name: str(x.name, 30), grade: str(x.grade, 20) })) };
        sid = hit[0][0];
      }
      if (!KEY_RE.test(sid)) throw new HttpError(400, 'invalid_student');
      return doCheck(db, aid, sid, set, b.by ? str(b.by, 20) : '키오스크', t, b.force === 'in' || b.force === 'out' ? b.force : '');
    }
    case 'mark': {
      const sid = String(b.sid || ''), cid = String(b.cid || 'x'), st = String(b.st || ''); if (!KEY_RE.test(sid) || !KEY_RE.test(cid)) throw new HttpError(400, 'invalid_student');
      if (b.day !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(b.day))) throw new HttpError(400, 'invalid_day');
      const day = b.day || dayKey(t), set = await settingsOf(db, aid);
      if (st !== 'clear' && !ST.includes(st)) throw new HttpError(400, 'invalid_status');
      const stu = await getv(db, `${D}/students/${sid}`); if (!stu) throw new HttpError(404, 'student_gone');
      const rec = st === 'clear' ? null : { st, cid, at: t, by: s.name, note: str(b.note, 80) };
      const up = { [`lab/${aid}/attend/${day}/${sid}/${cid}`]: rec }; if (set.mirror && cid !== 'x') up[`data/${aid}/attend/${sid}/${day}/${cid}`] = rec;
      await db.ref('palacademy').update(up);
      if (rec && b.notify !== false && day === dayKey(t)) { const W = { in: '출석', late: '지각', early: '조퇴', absent: '결석', excused: '사유 결석' }; const text = `${W[st]} 처리됐어요${rec.note ? ' · ' + rec.note : ''}`; await db.ref(`${L}/feed/${sid}`).push({ t: st === 'absent' || st === 'excused' ? 'absent' : 'note', text, at: t }); }
      return { marked: { sid, day, st } };
    }
    case 'setSettings': {
      const x = b.settings || {}; const v = { before: int(x.before, 0, 600, SET_DEF.before), grace: int(x.grace, 0, 60, SET_DEF.grace), early: x.early !== false, mirror: x.mirror === true, notifyIn: x.notifyIn !== false, notifyOut: x.notifyOut !== false };
      await db.ref(`${L}/settings`).set(v); return { settings: v };
    }
    case 'arsGet': { const ac = await getv(db, `palacademy/academies/${aid}`); const cur = await getv(db, `${L}/ars`); return { ars: sanitizeArs(cur, str(ac && ac.name, 60)), defaults: sanitizeArs(null, str(ac && ac.name, 60)) }; }
    case 'arsSet': { const ac = await getv(db, `palacademy/academies/${aid}`); const v = sanitizeArs(b.ars, str(ac && ac.name, 60)); await db.ref(`${L}/ars`).set(v); return { ars: v }; }
    case 'staffPoll': {
      const rest = b.rest === undefined ? undefined : int(b.rest, 0, 120, 0);
      const cur = (await getv(db, `${L}/staffHb/${s.uid}`)) || {}; const restUntil = rest === undefined ? num(cur.rest) : (rest ? t + rest * 60e3 : 0);
      await db.ref(`${L}/staffHb/${s.uid}`).set({ at: t, name: s.name, rest: restUntil });
      const q = await getv(db, `${L}/queue`);
      return { now: t, rest: restUntil > t ? restUntil : 0, queue: restUntil > t ? [] : entries(q).filter(([, c]) => t - num(c.at) < RING_MS).map(([id, c]) => ({ id, sid: str(c.sid, 64), name: str(c.name, 30), kind: c.kind === 'video' ? 'video' : 'voice', dept: str(c.dept, 20), at: num(c.at) })) };
    }
    case 'vmList': { const v = await getv(db, `${L}/vm`); return { items: entries(v).sort((a, c) => num(c[1].at) - num(a[1].at)).slice(0, 30).map(([id, x]) => ({ id, sid: str(x.sid, 64), name: str(x.name, 30), text: str(x.text, 500), secs: num(x.secs), hasAudio: !!x.audio, at: num(x.at), read: !!x.read })) }; }
    case 'vmGet': { const id = String(b.id || ''); if (!KEY_RE.test(id)) throw new HttpError(400, 'invalid_id'); const x = await getv(db, `${L}/vm/${id}`); if (!x) throw new HttpError(404, 'not_found'); await db.ref(`${L}/vm/${id}/read`).set(true); return { audio: typeof x.audio === 'string' ? x.audio : '' }; }
    case 'vmDel': { const id = String(b.id || ''); if (!KEY_RE.test(id)) throw new HttpError(400, 'invalid_id'); await db.ref(`${L}/vm/${id}`).remove(); return { deleted: id }; }
    case 'incidents': { const v = await getv(db, `${L}/incidents`); return { items: entries(v).sort((a, c) => num(c[1].at) - num(a[1].at)).slice(0, 50).map(([id, x]) => ({ id, at: num(x.at), sid: str(x.sid, 64), name: str(x.name, 30), step: num(x.step), note: str(x.note, 200), by: str(x.by, 30) })) }; }
    case 'warn': return callWarn(ctx, b, s);
    case 'callStart': return callStart(ctx, b, { staff: s });
    case 'callPoll': case 'callAccept': case 'callEnd': case 'signal': return callAction(action, ctx, b, { staff: s });
    default: throw new HttpError(400, 'unknown_action');
  }
}

/* ---------- 통화 (WebRTC 신호 교환) ----------
 * 통화 한 건 = lab/{aid}/calls/{id}. 건 사람이 'a', 받는 사람이 'b'.  offer/answer = {seq, by, sdp} (영상 켜기 같은 재협상은 seq 가 올라가요)
 * 상태: queue(ARS → 상담원 대기) · ringing(직원이 학부모에게 거는 중) · active · ended */
async function loadCall(db, aid, id) {
  if (!KEY_RE.test(String(id || ''))) throw new HttpError(400, 'invalid_id');
  const c = await getv(db, `palacademy/lab/${aid}/calls/${id}`); if (!c) throw new HttpError(404, 'call_gone', '통화를 찾지 못했어요.'); return c;
}
const sideOf = (c, who) => (who === 'staff' ? (c.dir === 's2p' ? 'a' : 'b') : (c.dir === 'p2s' ? 'a' : 'b'));
async function endCall(db, aid, id, c, by, reason, t) {
  const up = { [`lab/${aid}/calls/${id}/state`]: 'ended', [`lab/${aid}/calls/${id}/endBy`]: by, [`lab/${aid}/calls/${id}/reason`]: reason, [`lab/${aid}/calls/${id}/endAt`]: t, [`lab/${aid}/queue/${id}`]: null };
  await db.ref('palacademy').update(up);
  const ring = await getv(db, `palacademy/lab/${aid}/ring/${c.sid}`); if (ring && ring.id === id) await db.ref(`palacademy/lab/${aid}/ring/${c.sid}`).remove();
  if (c.dir === 's2p' && c.state === 'ringing' && (reason === 'noanswer' || reason === 'cancel')) await db.ref(`palacademy/lab/${aid}/feed/${c.sid}`).push({ t: 'call', text: `${hm(num(c.at))} 학원에서 전화가 왔어요 (부재중)`, at: t });
}
async function callStart(ctx, b, who) {
  const { db, now } = ctx; const t = now(); const kind = b.kind === 'video' ? 'video' : 'voice';
  if (who.parent) {
    const { aid, sid } = who.parent; const L = `palacademy/lab/${aid}`;
    const shb = await getv(db, `${L}/staffHb`); const online = entries(shb).some(([, h]) => t - num(h.at) < ONLINE_MS && !(num(h.rest) > t));
    if (!online) return { queued: false, reason: 'no_staff' };
    const stu = await getv(db, `palacademy/data/${aid}/students/${sid}`);
    const id = (await db.ref(`${L}/calls`).push({ dir: 'p2s', state: 'queue', sid, name: str(stu && stu.name, 30) + ' 학부모', kind, dept: str(b.dept, 20), at: t })).key;
    await db.ref(`${L}/queue/${id}`).set({ sid, name: str(stu && stu.name, 30) + ' 학부모', kind, dept: str(b.dept, 20), at: t });
    return { queued: true, id, kind };
  }
  const s = who.staff, sid = String(b.sid || ''); if (!KEY_RE.test(sid)) throw new HttpError(400, 'invalid_student');
  const L = `palacademy/lab/${s.aid}`; const stu = await getv(db, `palacademy/data/${s.aid}/students/${sid}`); if (!stu) throw new HttpError(404, 'student_gone', '학생을 찾지 못했어요.');
  const hb = await getv(db, `${L}/hb/${sid}`);
  const id = (await db.ref(`${L}/calls`).push({ dir: 's2p', state: 'ringing', sid, name: str(stu.name, 30) + ' 학부모', kind, at: t, staff: { uid: s.uid, name: s.name } })).key;
  await db.ref(`${L}/ring/${sid}`).set({ id, at: t });
  return { id, kind, parentOnline: !!hb && t - num(hb.at) < ONLINE_MS * 2 };
}
async function callAction(action, ctx, b, who) {
  const { db, now } = ctx; const t = now(); const aid = who.parent ? who.parent.aid : who.staff.aid; const me = who.parent ? 'parent' : 'staff';
  let c = await loadCall(db, aid, b.id); const id = String(b.id);
  if (who.parent && c.sid !== who.parent.sid) throw new HttpError(403, 'not_your_call');
  const mine = sideOf(c, me), other = mine === 'a' ? 'b' : 'a';
  if ((c.state === 'queue' || c.state === 'ringing') && t - num(c.at) > RING_MS) { await endCall(db, aid, id, c, 'system', 'noanswer', t); c = Object.assign({}, c, { state: 'ended', reason: 'noanswer' }); }
  const P = `palacademy/lab/${aid}/calls/${id}`;
  if (action === 'callAccept') {
    if (c.state !== 'queue' && c.state !== 'ringing') throw new HttpError(409, 'not_ringing', '이미 끝났거나 다른 직원이 받았어요.');
    if (mine === 'a') throw new HttpError(400, 'caller_cannot_accept');
    const up = { state: 'active', ansAt: t }; if (me === 'staff') up.staff = { uid: who.staff.uid, name: who.staff.name };
    await db.ref(P).update(up); await db.ref('palacademy').update({ [`lab/${aid}/queue/${id}`]: null });
    const ring = await getv(db, `palacademy/lab/${aid}/ring/${c.sid}`); if (ring && ring.id === id) await db.ref(`palacademy/lab/${aid}/ring/${c.sid}`).remove();
    return { accepted: true };
  }
  if (action === 'callEnd') { if (c.state !== 'ended') await endCall(db, aid, id, c, me, str(b.reason, 20) || 'hangup', t); return { ended: true }; }
  if (action === 'signal') {
    if (c.state === 'ended') throw new HttpError(409, 'call_ended');
    const type = String(b.type || ''), data = b.data;
    if (type === 'cand') { const s = JSON.stringify(data || null); if (s.length > 2000) throw new HttpError(400, 'too_big'); await db.ref(`${P}/c${mine}`).push({ d: s, at: t }); return { ok: true }; }
    if (type !== 'offer' && type !== 'answer') throw new HttpError(400, 'invalid_type');
    const sdp = str(data && data.sdp, 20000), seq = int(data && data.seq, 0, 1000, 0); if (!sdp) throw new HttpError(400, 'empty_sdp');
    await db.ref(`${P}/${type}`).set({ seq, by: mine, sdp }); return { ok: true };
  }
  // callPoll
  const other_c = c['c' + other] || {};
  return { state: c.state, kind: c.kind, dir: c.dir, name: str(c.name, 40), staff: c.staff ? str(c.staff.name, 30) : '', offer: c.offer || null, answer: c.answer || null, cands: Object.keys(other_c).map((k) => [k, other_c[k].d]), warn: num(c.warn), reason: str(c.reason, 20), endBy: str(c.endBy, 10), mine, now: t };
}
async function callWarn(ctx, b, s) {
  const { db, now } = ctx; const t = now(); const c = await loadCall(db, s.aid, b.id); const id = String(b.id);
  if (c.state !== 'active') throw new HttpError(409, 'not_active');
  const step = num(c.warn) + 1; const P = `palacademy/lab/${s.aid}/calls/${id}`;
  await db.ref(`palacademy/lab/${s.aid}/incidents`).push({ at: t, sid: str(c.sid, 64), name: str(c.name, 30), step: Math.min(step, 2), note: str(b.note, 200), by: s.name, uid: s.uid });
  if (step >= 2) { await db.ref(P).update({ warn: step }); await endCall(db, s.aid, id, c, 'staff', 'abuse', t); return { step: 2, ended: true }; }
  await db.ref(P).update({ warn: step, warnAt: t }); return { step, ended: false };
}

/* ---------- 액션: 학부모 ---------- */
async function parentAction(action, b, ctx) {
  const { db, now } = ctx; const t = now();
  const p = await parentCtx(ctx, b, { needSub: action !== 'config' }); const { aid, sid } = p; const L = `palacademy/lab/${aid}`, D = `palacademy/data/${aid}`;
  const today = async () => {
    const day = dayKey(t); const [ci, at, st] = await Promise.all([getv(db, `${L}/checkins/${day}/${sid}`), getv(db, `${L}/attend/${day}/${sid}`), getv(db, `${D}/students/${sid}`)]);
    const cl = await Promise.all(Object.keys((st && st.classes) || {}).filter((c) => at && at[c]).slice(0, 8).map((c) => getv(db, `${D}/classes/${c}/name`)));
    const ids = Object.keys((st && st.classes) || {}).filter((c) => at && at[c]).slice(0, 8);
    return { day, in: num(ci && ci.in), out: num(ci && ci.out), items: ids.map((c, i) => ({ cls: str(cl[i], 40), st: str(at[c].st, 10), min: num(at[c].min) })) };
  };
  switch (action) {
    case 'config': {
      const [ac, st, cur, cfg, shb] = await Promise.all([getv(db, `palacademy/academies/${aid}`), getv(db, `${D}/students/${sid}`), getv(db, `${L}/ars`), cfgOf(db), getv(db, `${L}/staffHb`)]);
      const name = str(ac && ac.name, 60);
      return { academy: { name, phone: str(ac && ac.phone, 30), address: str(ac && ac.address, 120) }, child: { name: str(st && st.name, 30), grade: str(st && st.grade, 20) }, sub: p.sub, ars: sanitizeArs(cur, name),
        ice: cfg.ice.length ? cfg.ice : STUN_DEF, downloads: cfg.downloads, staffOnline: entries(shb).some(([, h]) => t - num(h.at) < ONLINE_MS && !(num(h.rest) > t)), now: t };
    }
    case 'poll': {
      const since = num(b.since);
      const [hb, feed, ring] = await Promise.all([getv(db, `${L}/hb/${sid}`), (async () => { try { return (await db.ref(`${L}/feed/${sid}`).limitToLast(since ? 20 : 40).get()).val() || {}; } catch (e) { return (await getv(db, `${L}/feed/${sid}`)) || {}; } })(), getv(db, `${L}/ring/${sid}`)]);
      if (!hb || t - num(hb.at) > 15e3) await db.ref(`${L}/hb/${sid}`).set({ at: t });
      let incoming = null;
      if (ring && t - num(ring.at) < RING_MS) { const c = await getv(db, `${L}/calls/${ring.id}`); if (c && c.state === 'ringing') incoming = { id: ring.id, kind: c.kind === 'video' ? 'video' : 'voice', name: str(c.staff && c.staff.name, 30) || '학원', at: num(c.at) }; }
      const items = entries(feed).filter(([, f]) => num(f.at) > since).sort((x, y) => num(x[1].at) - num(y[1].at)).map(([id, f]) => ({ id, t: str(f.t, 10), text: str(f.text, 160), at: num(f.at) }));
      return { now: t, feed: items, incoming, today: b.today ? await today() : undefined };
    }
    case 'today': return { today: await today() };
    case 'callStart': return callStart(ctx, b, { parent: p });
    case 'callPoll': case 'callAccept': case 'callEnd': case 'signal': return callAction(action, ctx, b, { parent: p });
    case 'vm': {
      const audio = typeof b.audio === 'string' && /^data:audio\/[a-z0-9.+-]+(;[a-z0-9=.+-]+)*;base64,[A-Za-z0-9+/=]+$/i.test(b.audio) && b.audio.length < 400000 ? b.audio : '';
      const text = str(b.text, 500).trim(); if (!audio && !text) throw new HttpError(400, 'empty', '남길 메시지가 없어요.');
      const st = await getv(db, `${D}/students/${sid}`);
      const last = await getv(db, `${L}/vmLast/${sid}`); if (last && t - num(last) < 5000) throw new HttpError(429, 'too_fast', '조금 천천히 보내 주세요.');
      await db.ref(`${L}/vmLast/${sid}`).set(t);
      const id = (await db.ref(`${L}/vm`).push({ sid, name: str(st && st.name, 30) + ' 학부모', text, audio, secs: int(b.secs, 0, 120, 0), at: t, read: false })).key;
      return { id };
    }
    default: throw new HttpError(400, 'unknown_action');
  }
}

const STAFF = new Set(['status', 'pay', 'roster', 'kiosk', 'mark', 'setSettings', 'arsGet', 'arsSet', 'staffPoll', 'vmList', 'vmGet', 'vmDel', 'incidents', 'warn', 'adminList', 'adminSetConfig', 'adminGrant']);
const SHARED = new Set(['callStart', 'callPoll', 'callAccept', 'callEnd', 'signal']);
const PARENT = new Set(['config', 'poll', 'today', 'vm']);
const ipOf = (h) => String(h['cf-connecting-ip'] || h['x-real-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || '').trim();

function createHandler(getAdmin, getEnv, now, deps) {
  const envOf = getEnv || (() => process.env); const clock = now || (() => Date.now()); const d = deps || {};
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0'); res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization'); res.setHeader('Access-Control-Max-Age', '86400');
    const send = (s, b) => res.status(s).json(b);
    if (req.method === 'OPTIONS') return send(200, { ok: true });
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      const env = envOf(); const missing = base.missingEnv(env); if (missing.length) return send(500, { error: 'server_misconfigured', missing });
      const admin = getAdmin(env), db = admin.database();
      const subtle = d.subtle || (globalThis.crypto && globalThis.crypto.subtle);
      const b = (req.body && typeof req.body === 'object') ? req.body : {}; const action = String(b.action || '');
      const ctx = { admin, db, env, now: clock, subtle, headers: req.headers || {} }; ctx.ip = ipOf(ctx.headers);
      let out;
      if (action === 'login') out = await phoneLogin(ctx, b);
      else if (STAFF.has(action)) out = await staffAction(action, b, ctx);
      else if (SHARED.has(action)) out = b.token ? await parentAction(action, b, ctx) : await staffAction(action, b, ctx);
      else if (PARENT.has(action)) out = await parentAction(action, b, ctx);
      else throw new HttpError(400, 'unknown_action');
      send(200, Object.assign({ ok: true }, out));
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message });
      if (err && err.status && err.code) return send(err.status, { error: err.code, message: err.message });
      console.error('pal-attend error:', action_of(req), err && err.code, err && err.message, err && err.stack && err.stack.split('\n')[1]); send(500, { error: 'server_error', message: '서버 오류: ' + String((err && (err.code || err.name)) || 'unknown').slice(0, 40) + ' · ' + String((err && err.message) || '').replace(/[\r\n]+/g, ' ').slice(0, 140) });
    }
  };
}
const action_of = (req) => String((req && req.body && req.body.action) || '');
module.exports = { createHandler, defaultArs, sanitizeArs, LEGAL };
