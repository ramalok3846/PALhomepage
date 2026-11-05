// Vercel 서버 함수 — 통합 로그인 이어받기용 커스텀 토큰 발급 (POST /api/sso-exchange). 핵심 로직은 lib/sso-exchange-core.js 에 있어요.
const core = require('../lib/sso-exchange-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');

module.exports = core.createHandler(realAdmin);
module.exports.createHandler = core.createHandler;
