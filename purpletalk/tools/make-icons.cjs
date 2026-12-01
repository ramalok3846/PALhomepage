// PNG 아이콘 · 공유 이미지를 img/icon.svg 에서 만들어요 (Playwright 의 Chromium 사용).  실행: node purpletalk/tools/make-icons.cjs
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const img = path.join(__dirname, '..', 'img'); const svg = fs.readFileSync(path.join(img, 'icon.svg'), 'utf8');
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage();
  async function shot(name, w, h, html) { await pg.setViewportSize({ width: w, height: h }); await pg.setContent('<style>html,body{margin:0;background:transparent}</style>' + html); const jpg = /\.jpg$/.test(name); await pg.screenshot(Object.assign({ path: path.join(img, name) }, jpg ? { type: 'jpeg', quality: 86 } : { omitBackground: true })); console.log('made', name); }
  const sized = (n) => svg.replace('<svg ', `<svg width="${n}" height="${n}" `);
  const fav = fs.readFileSync(path.join(img, 'favicon.svg'), 'utf8');
  await shot('favicon-32.png', 32, 32, fav.replace('<svg ', '<svg width="32" height="32" ')); await shot('favicon-16.png', 16, 16, fav.replace('<svg ', '<svg width="16" height="16" '));
  await shot('icon-192.png', 192, 192, sized(192)); await shot('icon-512.png', 512, 512, sized(512)); await shot('apple-touch-icon.png', 180, 180, svg.replace('rx="116"', 'rx="0"').replace('<svg ', '<svg width="180" height="180" '));
  // 마스커블: 가장자리까지 배경, 로고는 안전 영역(80%) 안
  await shot('icon-maskable-512.png', 512, 512, `<div style="width:512px;height:512px;background:linear-gradient(135deg,#A98CFF,#5B3FD9);display:grid;place-items:center"><div style="width:360px;height:360px">${svg.replace('<rect width="512" height="512" rx="116" fill="url(#g)"/>', '').replace('<svg ', '<svg width="360" height="360" ')}</div></div>`);
  await shot('og.jpg', 1200, 630, `<div style="width:1200px;height:630px;background:linear-gradient(135deg,#7C5CFC,#3d2a9a);display:flex;align-items:center;gap:48px;padding:0 96px;box-sizing:border-box;font-family:'Noto Sans KR','Malgun Gothic',sans-serif;color:#fff"><div style="width:240px;height:240px;flex:none">${svg.replace('<svg ', '<svg width="240" height="240" ')}</div><div><div style="font-size:30px;opacity:.85;font-weight:700;letter-spacing:.04em">PAL</div><div style="font-size:84px;font-weight:900;line-height:1.05">PurpleTalk</div><div style="font-size:34px;margin-top:20px;opacity:.92;line-height:1.4">친구 · 팀 · 오픈채팅<br>음성 · 영상 · 그룹 통화까지</div></div></div>`);
  await b.close();
})();
