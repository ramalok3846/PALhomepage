// 앱 아이콘(SVG) → 윈도우 .ico (16~256px, PNG 압축) 로 만들어 build/ 에 저장해요.  사용: node scripts/make-ico.cjs   (Playwright 의 Chromium 으로 그려요)
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../../..');
const SRC = { parent: path.join(root, 'palparents/img/icon.svg'), attend: path.join(root, 'palacademy/img/attend-icon.svg'), place: path.join(root, 'palplace/assets/logo.svg') };
const SIZES = [16, 24, 32, 48, 64, 128, 256];
function ico(pngs) { // pngs: [{size, buf}]
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = 6 + 16 * pngs.length; const dir = [], data = [];
  pngs.forEach(({ size, buf }) => { const e = Buffer.alloc(16); e.writeUInt8(size >= 256 ? 0 : size, 0); e.writeUInt8(size >= 256 ? 0 : size, 1); e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(buf.length, 8); e.writeUInt32LE(off, 12); off += buf.length; dir.push(e); data.push(buf); });
  return Buffer.concat([head, ...dir, ...data]);
}
(async () => {
  const b = await chromium.launch();
  for (const [kind, file] of Object.entries(SRC)) {
    if (process.argv[2] && process.argv[2] !== kind) continue; // 예: node scripts/make-ico.cjs place (그 앱 아이콘만 다시 만들어요)
    const svg = fs.readFileSync(file, 'utf8'); const pngs = [];
    for (const n of SIZES) { const p = await b.newPage({ viewport: { width: n, height: n } }); await p.setContent(`<body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${n}" height="${n}" `)}</body>`); pngs.push({ size: n, buf: await p.screenshot({ omitBackground: true }) }); await p.close(); }
    fs.writeFileSync(path.join(__dirname, '../build', `icon-${kind}.ico`), ico(pngs));
    fs.writeFileSync(path.join(__dirname, '../build', `icon-${kind}.png`), pngs[pngs.length - 1].buf); // 256px — 창 아이콘용
    console.log(kind, 'ok', pngs.length, '개 크기');
  }
  await b.close();
})();
