// Vercel 서버 함수 — PAL 윈도우 앱 자동 업데이트 (GET /api/app-update/<parent|attend>/<파일>). 핵심 로직은 lib/app-update-core.js 에 있어요.
const core = require('../../../lib/app-update-core.js');
const { realAdmin } = require('../../../lib/firebase-admin-node.js');

module.exports = core.createHandler(realAdmin);
module.exports.createHandler = core.createHandler;
