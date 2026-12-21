// /api/download 한 주소가 두 가지 일을 해요 (Vercel Hobby 는 서버리스 함수를 12개까지만 허용해서 새 파일을 늘릴 수 없어요):
//   GET  → 다운로드 링크 발급 (lib/download-core.js)
//   POST → PALbrowser 앱 API: 기기 연결 로그인 · 세션 · 이벤트 · 앱 설정 · 관리자 (lib/pal-browser-core.js)
const download = require('./download-core.js');
const palBrowser = require('./pal-browser-core.js');

function createHandler(getAdmin, getEnv, now, deps) {
  const get = download.createHandler(getAdmin, getEnv, now, deps);
  const post = palBrowser.createHandler(getAdmin, getEnv, now, deps);
  return function handler(req, res) { return req.method === 'POST' ? post(req, res) : get(req, res); };
}

module.exports = { createHandler };