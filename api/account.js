// Vercel 서버 함수 — 회원 탈퇴 · 아이디 (POST /api/account). 핵심 로직은 lib/account-core.js · lib/id-core.js 에 있어요.
// (함수 개수를 늘리지 않으려고 한 함수에서 둘 다 처리해요: lib/account-id-dispatch.js)
const core = require('../lib/account-id-dispatch.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');

module.exports = core.createHandler(realAdmin);
module.exports.createHandler = core.createHandler;
