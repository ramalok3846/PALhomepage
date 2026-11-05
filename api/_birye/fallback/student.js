// /api/student, /api/game  (학생 로그인·세션·개인정보·게임 저장)
const C = require('./core.js');
const { E, U, P } = C;

const MAX_FAILS = 8;
const LOCK_MS = 10 * 60 * 1000;
const KINDS = ['열람', '정정', '삭제', '처리정지'];

function studentPublic(cid, meta, sid, rec, state) {
  return { id: sid, name: rec.name, classId: cid, className: meta.name, nickname: E.ya(state, sid) };
}

async function respondState(ctx, s) {
  const state = C.parseState(s.rec);
  return { student: studentPublic(s.cid, s.meta, s.sid, s.rec, state), state, settings: s.settings, revision: s.rec.revision || 0 };
}

// ---- 학생 로그인 ----
async function login(ctx) {
  const { code, name, password } = ctx.body;
  const wrong = U.unauthorized('학급 코드, 이름 또는 비밀번호가 맞지 않아요.');
  const codeKey = U.nfkc(code).toUpperCase();
  if (!codeKey || !U.nfkc(name) || typeof password !== 'string') throw wrong;
  const cid = await ctx.store.get(P.code(codeKey));
  if (!cid) throw wrong;
  const meta = await ctx.store.get(P.meta(cid));
  if (!meta) throw wrong;
  const sid = await ctx.store.get(`${P.names(cid)}/${U.encKey(U.keyOf(name))}`);
  if (!sid) throw wrong;
  const rec = await ctx.store.get(P.student(cid, sid));
  if (!rec) throw wrong;
  if (rec.lockUntil && rec.lockUntil > ctx.now()) throw new U.HttpError(429, '비밀번호를 여러 번 틀렸어요. 잠시 후 다시 시도해 주세요.');
  if (!(await U.verifySecret(password, rec.pass))) {
    const fails = (rec.fails || 0) + 1;
    await ctx.store.update(P.student(cid, sid), { fails: fails >= MAX_FAILS ? 0 : fails, lockUntil: fails >= MAX_FAILS ? ctx.now() + LOCK_MS : 0 });
    throw wrong;
  }
  if (C.classExpired(meta, ctx.now())) throw U.forbidden('학급 이용 기간이 끝났어요. 선생님께 문의해 주세요.');
  if (rec.suspended) throw U.forbidden('이 계정은 처리가 중지되어 있어요. 선생님께 문의해 주세요.');
  if (rec.fails || rec.lockUntil) await ctx.store.update(P.student(cid, sid), { fails: 0, lockUntil: 0 });
  ctx.setCookie(C.STUDENT_COOKIE, { k: 's', cid, sid, v: rec.tokenVersion }, 12 * 3600 * 1000);
  return { status: 200, json: await respondState(ctx, { cid, sid, meta, rec, settings: C.settingsOf(meta) }) };
}

async function privacyView(ctx) {
  const s = await C.studentSession(ctx);
  const reqs = (await ctx.store.get(C.P.requests(s.cid))) || {};
  const mine = Object.entries(reqs).filter(([, r]) => r.studentId === s.sid)
    .map(([id, r]) => C.publicRequest(id, r, s.rec.name)).sort((a, b) => String(b.created).localeCompare(String(a.created)));
  const state = C.parseState(s.rec);
  return {
    status: 200,
    json: {
      profile: { name: s.rec.name, className: s.meta.name, expires: s.meta.expires },
      requests: mine,
      record: { name: s.rec.name, className: s.meta.name, registeredAt: s.rec.createdAt, state },
    },
  };
}

async function studentHandler(ctx) {
  if (ctx.method === 'GET') {
    if (ctx.query.view === 'privacy') return privacyView(ctx);
    if (ctx.query.view === 'session') {
      const s = await C.studentSession(ctx);
      return { status: 200, json: { student: { id: s.sid, name: s.rec.name } } };
    }
    const s = await C.studentSession(ctx, { required: false });
    return { status: 200, json: s ? await respondState(ctx, s) : { student: null } };
  }
  if (ctx.method !== 'POST') throw new U.HttpError(405, '지원하지 않는 요청이에요.');
  const action = ctx.body.action;
  if (!action) return login(ctx);

  if (action === 'logout') { ctx.clearCookie(C.STUDENT_COOKIE); return { status: 200, json: { ok: true } }; }

  const s = await C.studentSession(ctx);
  if (action === 'password') {
    const { current, password } = ctx.body;
    if (!(await U.verifySecret(current, s.rec.pass))) throw U.bad('현재 비밀번호가 맞지 않아요.');
    if (typeof password !== 'string' || !/^\d{4}$/.test(password)) throw U.bad('새 비밀번호는 숫자 4자리로 입력해 주세요.');
    await ctx.store.update(P.student(s.cid, s.sid), { pass: await U.hashSecret(password), tokenVersion: (s.rec.tokenVersion || 0) + 1 });
    ctx.clearCookie(C.STUDENT_COOKIE);
    return { status: 200, json: { ok: true } };
  }
  if (action === 'rights') {
    const kind = String(ctx.body.kind || '');
    if (!KINDS.includes(kind)) throw U.bad('요청 종류를 확인해 주세요.');
    const message = String(ctx.body.message || '').slice(0, 500);
    const existing = Object.values((await ctx.store.get(P.requests(s.cid))) || {}).filter((r) => r.studentId === s.sid && r.status !== '처리 완료');
    if (existing.length >= 10) throw U.bad('처리 중인 요청이 너무 많아요. 선생님의 답변을 기다려 주세요.');
    const id = U.newId(8);
    await ctx.store.set(`${P.requests(s.cid)}/${id}`, { studentId: s.sid, studentName: s.rec.name, kind, status: '접수', message, created: new Date(ctx.now()).toISOString() });
    return { status: 200, json: { ok: true, id } };
  }
  throw U.bad('알 수 없는 요청이에요.');
}

// ---- 게임 저장 (학생·교사 플레이 공통) ----
async function applyAction(ctx, recPath, revision, settings, action) {
  let err = null;
  let conflicted = null;
  const r = await ctx.store.transaction(recPath, (cur) => {
    err = null; conflicted = null;
    if (cur === null) return null;
    if (cur.suspended) { err = U.forbidden('이 계정은 처리가 중지되어 있어요.'); return undefined; }
    const rev = cur.revision || 0;
    if (Number.isInteger(revision) && revision !== rev) { conflicted = cur; return undefined; }
    let state = C.parseState(cur);
    try { state = E.ba(state, action, settings, ctx.now()); } catch (e) { err = U.bad(e && e.message ? e.message : '요청을 처리하지 못했어요.'); return undefined; }
    const json = JSON.stringify(state);
    if (json.length > 500000) { err = U.bad('저장할 기록이 너무 커요.'); return undefined; }
    return { ...cur, stateJson: json, revision: rev + 1, updatedAt: ctx.now() };
  });
  if (err) throw err;
  if (conflicted) {
    throw U.conflict('다른 화면에서 먼저 저장됐어요. 최신 기록으로 바꿨어요. 다시 해 주세요.',
      { code: 'REVISION_CONFLICT', state: C.parseState(conflicted), settings, revision: conflicted.revision || 0 });
  }
  if (!r.committed || !r.value) throw U.notFound('기록을 찾지 못했어요.');
  return { state: C.parseState(r.value), settings, revision: r.value.revision || 0 };
}

async function gameHandler(ctx) {
  if (ctx.method !== 'POST') throw new U.HttpError(405, '지원하지 않는 요청이에요.');
  const s = await C.studentSession(ctx);
  const rev = Number.isInteger(ctx.body.revision) ? ctx.body.revision : undefined;
  const out = await applyAction(ctx, P.student(s.cid, s.sid), rev, s.settings, ctx.body.action);
  return { status: 200, json: out };
}

module.exports = { studentHandler, gameHandler, applyAction, studentPublic };
