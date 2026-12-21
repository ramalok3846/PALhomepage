// Vercel 서버 함수 — 계정 관리 (POST /api/admin-accounts). 핵심 로직은 lib/admin-accounts-core.js 에 있어요.
// 필요한 환경변수: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY  (선택: FIREBASE_DATABASE_URL)
const core = require('../lib/admin-accounts-core.js');
const mail = require('../lib/mail-core.js'); // action 이 "mail." 로 시작하면 메일 발송 API(lib/mail-core.js)가 처리해요
const { realAdmin } = require('../lib/firebase-admin-node.js');

module.exports = mail.withMail(core.createHandler)(realAdmin);
module.exports.createHandler = core.createHandler;
module.exports.userDataPaths = core.userDataPaths;
module.exports.missingEnv = core.missingEnv;
module.exports.logAudit = core.logAudit;
module.exports.realAdmin = realAdmin;
