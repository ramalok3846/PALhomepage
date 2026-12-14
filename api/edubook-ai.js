// Vercel 서버 함수 — PAL Edu Book AI 정리(Gemini) (POST /api/edubook-ai). 핵심 로직은 lib/edubook-ai-core.js 에 있어요.
const core = require('../lib/edubook-ai-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');

module.exports = core.createHandler(realAdmin);
module.exports.createHandler = core.createHandler;
