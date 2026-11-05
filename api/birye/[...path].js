// PAL 비례식당 API 진입점  →  /api/birye/*  (예: /api/birye/student, /api/birye/game ...)
// 실제 처리는 api/_birye/handler.js : "원본 백엔드 우선, 연결이 안 될 때만 자체(Firebase) 백엔드".
module.exports = require('../_birye/handler.js');
