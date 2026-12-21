// Vercel 서버 함수 — PALbrowser 앱·설치 프로그램용 API (POST /api/pal-browser). 핵심 로직은 lib/pal-browser-core.js 에 있어요.
const core = require('../lib/pal-browser-core.js');
const { realAdmin } = require('../lib/firebase-admin-node.js');
const { webcrypto } = require('crypto');

module.exports = core.createHandler(realAdmin, undefined, undefined, { crypto: webcrypto });
module.exports.createHandler = core.createHandler;