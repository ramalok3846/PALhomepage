// Vercel 서버 함수 — 요금제 · 크레딧 · 쿠폰 · 결제 (POST /api/billing). 핵심 로직은 lib/billing-core.js 에 있어요.
const core = require('../lib/billing-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');

module.exports = core.createHandler(realAdmin);
module.exports.createHandler = core.createHandler;
