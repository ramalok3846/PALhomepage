// 자체(Firebase) 백엔드 라우터 — 원본에 연결이 안 될 때만 호출됩니다(api/_birye/handler.js).
const C = require('./core.js');
const Store = require('./store.js');
const { studentHandler, gameHandler } = require('./student.js');
const { entryHandler, accountHandler, teacherHandler, teacherPlayHandler } = require('./teacher.js');
const { rankingHandler, nationalHandler, nationalSettingsHandler, housesHandler } = require('./rank.js');
const { operatorHandler, reconciliationHandler } = require('./operator.js');
const U = require('./util.js');

const ROUTES = {
  student: studentHandler,
  game: gameHandler,
  'teacher-entry': entryHandler,
  'teacher-account': accountHandler,
  teacher: teacherHandler,
  'teacher-play': teacherPlayHandler,
  ranking: rankingHandler,
  'national-ranking': nationalHandler,
  'national-ranking/settings': nationalSettingsHandler,
  'class-houses': housesHandler,
  operator: operatorHandler,
  'operator/hint-reconciliation': (c) => reconciliationHandler(c, 'hint-reconciliation'),
  'operator/debt-assets': (c) => reconciliationHandler(c, 'debt-assets'),
  'operator/answer-reconciliation': (c) => reconciliationHandler(c, 'answer-reconciliation'),
};

// 게임 엔진이 던지는 한국어 검증 오류(plain Error)는 사용자 입력 문제(400)로 취급
function normalize(e) {
  if (e instanceof U.HttpError) return e;
  if (e && e.constructor === Error && /[가-힣]/.test(e.message || '')) return new U.HttpError(400, e.message);
  return e;
}

async function handle(req, res, { sub, query, env, now }) {
  if (sub === 'build-version') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).send('firebase-fallback.1');
  }
  const route = ROUTES[sub];
  if (!route) throw new U.HttpError(404, '알 수 없는 요청이에요.');
  const ctx = C.makeCtx({ req, store: Store.open(env), env, now, body: req.body && typeof req.body === 'object' ? req.body : {}, query });
  let out;
  try {
    out = await route(ctx);
  } catch (e) {
    const err = normalize(e);
    if (ctx.outCookies.length) res.setHeader('Set-Cookie', ctx.outCookies); // 세션 정리 쿠키는 오류에도 전달
    throw err;
  }
  if (ctx.outCookies.length) res.setHeader('Set-Cookie', ctx.outCookies);
  return res.status(out.status).json(out.json);
}

module.exports = { handle };
