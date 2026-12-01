// Vercel 서버 함수 — 로그인한 사람에게 잠깐만 유효한 다운로드 링크를 줘요 (GET /api/download).
// 핵심 로직은 lib/download-core.js 에 있어요. (실제 파일은 저장소가 아니라 Firebase Storage releases/ 에 두어요 — 올리는 방법은 core 파일 위쪽과 docs/DOWNLOAD.md)
const core = require('../lib/download-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');
const { webcrypto } = require('crypto');

module.exports = core.createHandler(realAdmin, undefined, undefined, { subtle: webcrypto.subtle });
module.exports.createHandler = core.createHandler;
