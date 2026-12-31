// 새해(2027 정미년) 아이콘 만들기: node tools/newyear-icons.js  → brand/newyear/ (SVG · 180/512 PNG)
// PAL 마크 굵기는 평소 아이콘과 같게 두고, 금색 불꽃과 "27" 을 더해요. 서비스 아이콘은 원래 그림에 불꽃만 더해요.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const out = path.join(root, 'brand/newyear');
fs.mkdirSync(path.join(out, 'svc'), { recursive: true });

const burst = (x, y, r, color, n = 8) => `<g transform="translate(${x} ${y})" stroke="${color}" stroke-width="${(r / 4.2).toFixed(2)}" stroke-linecap="round" fill="none">` +
  Array.from({ length: n }, (_, i) => { const a = (Math.PI * 2 * i) / n, c = Math.cos(a), s = Math.sin(a); return `<path d="M${(c * r * 0.42).toFixed(2)} ${(s * r * 0.42).toFixed(2)}L${(c * r).toFixed(2)} ${(s * r).toFixed(2)}"/>`; }).join('') +
  `<circle r="${(r / 7).toFixed(2)}" fill="${color}" stroke="none"/></g>`;
const MARK = '<path transform="translate(7.40 4.70) scale(0.4200)" d="M22.0 38.49 L32.07 15.0 L60.59 17.68 L23.68 99.9 L75.69 115.0 L95.15 66.34 L57.23 53.93" fill="none" stroke="#fff" stroke-width="19.05" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="10"/>';
const main = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512" role="img" aria-label="PAL 새해">' +
  '<defs><linearGradient id="ny" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C8243F"/><stop offset=".55" stop-color="#9B3A8E"/><stop offset="1" stop-color="#6A5AC8"/></linearGradient></defs>' +
  '<rect width="64" height="64" rx="14" fill="url(#ny)"/>' + MARK + burst(52, 14, 9, '#FFD666') + burst(11, 49, 5.5, '#FFE9A8', 6) + burst(12, 12, 3.6, '#FFF3CF', 6) +
  '<text x="50" y="57" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="12" fill="#FFE08A">27</text></svg>';

const files = { icon: main };
for (const f of fs.readdirSync(path.join(root, 'brand/svc'))) {
  if (!f.endsWith('.svg')) continue;
  const src = fs.readFileSync(path.join(root, 'brand/svc', f), 'utf8').trim();
  files['svc/' + f.slice(0, -4)] = src.replace(/<\/svg>$/, burst(53, 11, 8, '#FFD666') + burst(9, 55, 4.2, '#FFE9A8', 6) + '</svg>');
}

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, svg] of Object.entries(files)) {
    fs.writeFileSync(path.join(out, name + '.svg'), svg + '\n');
    for (const size of name === 'icon' ? [180, 512] : [180]) {
      await p.setViewportSize({ width: size, height: size });
      await p.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
      await p.screenshot({ path: path.join(out, `${name}-${size}.png`), omitBackground: true });
    }
  }
  await b.close();
  console.log('icons', Object.keys(files).length);
})();
