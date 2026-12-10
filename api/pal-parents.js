// Vercel 서버 함수 — PAL edu 패런츠 학부모 앱 API (POST /api/pal-parents). 핵심 로직은 lib/pal-parents-core.js 에 있어요.
const core = require('../lib/pal-parents-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');

module.exports = core.createHandler(realAdmin);
module.exports.createHandler = core.createHandler;
