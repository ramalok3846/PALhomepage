// Vercel 서버 함수 — PALAttend 출결 시스템(테스트용) API (POST /api/pal-attend). 핵심 로직은 lib/pal-attend-core.js 에 있어요.
const core = require('../lib/pal-attend-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');

module.exports = core.createHandler(realAdmin);
module.exports.createHandler = core.createHandler;
