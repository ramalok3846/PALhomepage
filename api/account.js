// Vercel 서버 함수 — 회원 탈퇴 (POST /api/account). 핵심 로직은 lib/account-core.js 에 있어요.
const core = require('../lib/account-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');

module.exports = core.createHandler(realAdmin);
module.exports.createHandler = core.createHandler;
