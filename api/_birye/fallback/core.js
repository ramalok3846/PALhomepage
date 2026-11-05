// 자체(Firebase) 백엔드 핵심: 요청 컨텍스트·세션·데이터 접근 도우미
const E = require('./engine.generated.js');
const U = require('./util.js');

const STUDENT_COOKIE = 'birye_fb_s';
const TEACHER_COOKIE = 'birye_fb_t';
const ENTRY_COOKIE = 'birye_fb_e';
const DAY = 86400000;

const P = {
  meta: (cid) => `birye/classes/${cid}/meta`,
  students: (cid) => `birye/classes/${cid}/students`,
  student: (cid, sid) => `birye/classes/${cid}/students/${sid}`,
  names: (cid) => `birye/classes/${cid}/names`,
  members: (cid) => `birye/classes/${cid}/members`,
  requests: (cid) => `birye/classes/${cid}/requests`,
  tplay: (cid, tid) => `birye/classes/${cid}/teacherPlay/${tid}`,
  cls: (cid) => `birye/classes/${cid}`,
  code: (code) => `birye/codes/${U.encKey(code)}`,
  teacher: (tid) => `birye/teachers/${tid}`,
  teacherName: (key) => `birye/teacherNames/${U.encKey(key)}`,
  teacherClasses: (tid) => `birye/teacherClasses/${tid}`,
  meta2: (k) => `birye/meta/${k}`,
};

function clampInt(v, lo, hi, d) {
  const n = Number(v);
  return Number.isInteger(n) && n >= lo && n <= hi ? n : d;
}
function settingsOf(meta) {
  const s = (meta && meta.settings) || {};
  return { maxStage: clampInt(s.maxStage, 0, E.mi.length - 1, 3), advanced: s.advanced !== false, ranking: s.ranking !== false };
}
function newStudentState(settings) {
  return E.Xi(E.Nr(E.Pi()), settings);
}
const parseState = (rec) => { try { return JSON.parse(rec.stateJson); } catch { return null; } };

function makeCtx({ req, store, env, now, body, query }) {
  const secure = String(req.headers['x-forwarded-proto'] || '').includes('https') || /^https/.test(String(req.headers.origin || ''));
  const cookies = U.parseCookies(req.headers.cookie);
  const out = [];
  const ctx = {
    req, store, env, body: body || {}, query: query || {}, cookies,
    method: (req.method || 'GET').toUpperCase(),
    now: now || Date.now,
    outCookies: out,
    setCookie(name, payload, maxAgeMs) {
      out.push(U.cookieString(name, U.sign(env, { ...payload, exp: ctx.now() + maxAgeMs }), { maxAge: Math.floor(maxAgeMs / 1000), secure }));
    },
    clearCookie(name) { out.push(U.cookieString(name, '', { maxAge: 0, secure })); },
    readToken(name, kind) {
      const p = U.verify(env, cookies[name], ctx.now());
      return p && p.k === kind ? p : null;
    },
    bearer() {
      const h = String(req.headers.authorization || '');
      return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
    },
  };
  return ctx;
}

// ---- 학급 만료 ----
function classExpired(meta, now) {
  return !!meta && typeof meta.expires === 'string' && U.kstDate(now) > meta.expires;
}

// ---- 학생 세션 ----
async function studentSession(ctx, { required = true } = {}) {
  const tok = ctx.readToken(STUDENT_COOKIE, 's');
  const none = () => {
    if (!required) return null;
    throw U.unauthorized('학급에 로그인하면 이용할 수 있어요.');
  };
  if (!tok) return none();
  const [meta, rec] = await Promise.all([ctx.store.get(P.meta(tok.cid)), ctx.store.get(P.student(tok.cid, tok.sid))]);
  if (!meta || !rec || rec.tokenVersion !== tok.v || rec.suspended) { ctx.clearCookie(STUDENT_COOKIE); return none(); }
  if (classExpired(meta, ctx.now())) { ctx.clearCookie(STUDENT_COOKIE); if (!required) return null; throw U.unauthorized('학급 이용 기간이 끝났어요. 선생님께 문의해 주세요.'); }
  return { cid: tok.cid, sid: tok.sid, meta, rec, settings: settingsOf(meta) };
}

// ---- 교사 진입 / 계정 세션 ----
function entryAllowed(ctx) { return !!ctx.readToken(ENTRY_COOKIE, 'e'); }
function requireEntry(ctx) {
  if (!entryAllowed(ctx)) throw U.unauthorized('교사 메뉴 진입 비밀번호를 입력해 주세요.', { entryRequired: true });
}
async function teacherSession(ctx, { required = true } = {}) {
  requireEntry(ctx);
  const tok = ctx.readToken(TEACHER_COOKIE, 't');
  const none = () => { if (!required) return null; throw U.unauthorized('교사 계정으로 로그인해 주세요.', { accountRequired: true }); };
  if (!tok) return none();
  const rec = await ctx.store.get(P.teacher(tok.tid));
  if (!rec || rec.tokenVersion !== tok.v) { ctx.clearCookie(TEACHER_COOKIE); return none(); }
  return { tid: tok.tid, rec };
}

// 교사가 학급의 담당자인지 (role: owner | co)
async function teacherRole(ctx, tid, cid) {
  if (!cid) throw U.bad('학급을 선택해 주세요.');
  const role = await ctx.store.get(`${P.teacherClasses(tid)}/${cid}`);
  if (!role) throw U.forbidden('이 학급을 관리할 권한이 없어요.');
  return role;
}

// ---- 운영 지표 카운터 ----
async function bump(store, key, delta) {
  await store.transaction(P.meta2(key), (v) => Math.max(0, (Number(v) || 0) + delta));
}

// ---- 요청 일괄 ----
const publicRequest = (id, r, studentName) => ({
  id, student_id: r.studentId, name: studentName || r.studentName || '', kind: r.kind, status: r.status,
  message: r.message || '', response: r.response || '', created: r.created, resolved: r.resolved || null,
});

module.exports = {
  E, U, P, DAY, STUDENT_COOKIE, TEACHER_COOKIE, ENTRY_COOKIE,
  clampInt, settingsOf, newStudentState, parseState, makeCtx, classExpired,
  studentSession, entryAllowed, requireEntry, teacherSession, teacherRole, bump, publicRequest,
};
