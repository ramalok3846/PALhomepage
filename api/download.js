// Vercel 서버 함수 — GET: 로그인한 사람에게 잠깐만 유효한 다운로드 링크 (/api/download) · POST: PALbrowser 앱 API (같은 주소, 함수 개수 한도 때문에 합쳤어요).
// 핵심 로직은 lib/download-core.js · lib/pal-browser-core.js 에 있고 lib/app-api-core.js 가 GET/POST 를 나눠요. (실제 파일은 Firebase Storage releases/ — docs/DOWNLOAD.md)
const core = require('../lib/app-api-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');
const { webcrypto } = require('crypto');

module.exports = core.createHandler(realAdmin, undefined, undefined, { subtle: webcrypto.subtle, crypto: webcrypto });
module.exports.createHandler = core.createHandler;