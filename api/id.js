// Vercel 서버 함수 — PAL 아이디 (POST /api/id). 핵심 로직은 lib/id-core.js 에 있어요.
const core = require('../lib/id-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');

module.exports = core.createHandler(realAdmin);
module.exports.createHandler = core.createHandler;
