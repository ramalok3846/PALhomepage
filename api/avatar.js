// Vercel 서버 함수 — 직접 올린 프로필 사진 (GET /api/avatar?u=<uid>). 핵심 로직은 lib/account-core.js 에 있어요.
const core = require('../lib/account-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');

module.exports = core.createAvatarHandler(realAdmin);
