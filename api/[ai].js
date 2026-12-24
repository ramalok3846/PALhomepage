// Vercel 서버 함수 — AI 도우미(Gemini) · PAL Mail · PAL Drive 를 한 함수로 처리해요 (Hobby 요금제 함수 12개 제한 때문).
//   POST /api/academy-ai → PAL 아카데미 AI 도우미 (lib/academy-ai-core.js)
//   POST /api/edubook-ai → PAL Edu Book AI 정리 (lib/edubook-ai-core.js)
//   POST /api/palmail    → PAL Mail (lib/palmail-core.js)
//   POST /api/paldrive   → PAL Drive (lib/paldrive-core.js)
// 다른 /api/* 주소는 각자 파일이 먼저 잡고, 여기까지 오면 404 예요.
const academy = require('../lib/academy-ai-core.js');
const edubook = require('../lib/edubook-ai-core.js');
const palmail = require('../lib/palmail-core.js');
const paldrive = require('../lib/paldrive-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');

const HANDLERS = {
  'academy-ai': academy.createHandler(realAdmin),
  'edubook-ai': edubook.createHandler(realAdmin),
  palmail: palmail.createHandler(realAdmin),
  paldrive: paldrive.createHandler(realAdmin),
};

module.exports = (req, res) => {
  const name = (req.query && req.query.ai) || String(req.url || '').split('?')[0].split('/').pop();
  const h = HANDLERS[name];
  if (h) return h(req, res);
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error: 'not found' }));
};
