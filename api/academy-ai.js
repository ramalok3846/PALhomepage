// Vercel 서버 함수 — PAL 아카데미 AI 도우미(Gemini) (POST /api/academy-ai). 핵심 로직은 lib/academy-ai-core.js 에 있어요.
const core = require('../lib/academy-ai-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');

module.exports = core.createHandler(realAdmin);
module.exports.createHandler = core.createHandler;
