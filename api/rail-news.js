// Vercel 서버 함수 — 열차 안내 시뮬레이터의 뉴스 중계 (GET /api/rail-news). 핵심 로직은 lib/rail-news-core.js 에 있어요.
const core = require('../lib/rail-news-core.js');

module.exports = core.createHandler();
module.exports.createHandler = core.createHandler;
