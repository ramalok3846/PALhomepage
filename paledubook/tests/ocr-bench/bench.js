// 사용: node bench.js <ocr.js 경로> <결과.json>   — 합성 교재 이미지 30장을 읽어 글자 정확도를 재요
const { chromium } = require('playwright'); const fs = require('fs');
const OCR = process.argv[2], OUT = process.argv[3], truth = JSON.parse(fs.readFileSync('truth.json', 'utf8'));
const lev = (a, b) => { const m = a.length, n = b.length; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; };
const norm = (s) => s.replace(/\s+/g, ' ').trim();
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.route('http://localhost:8765/ocr-test.html', (r) => r.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' }));
  await p.goto('http://localhost:8765/ocr-test.html');
  await p.evaluate(() => { window.PEB = { el() {}, mount() {}, toast() {}, modal() {}, arr: (x) => x || [] }; });
  await p.addScriptTag({ content: fs.readFileSync(OCR, 'utf8') });
  const res = {}; let tot = 0, n = 0;
  for (const fn of Object.keys(truth)) {
    const b64 = fs.readFileSync(fn).toString('base64');
    const text = await p.evaluate(async (b) => { const im = new Image(); await new Promise((r) => { im.onload = r; im.src = 'data:image/png;base64,' + b; }); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); return await window.PEB.ocr.read(c, () => {}); }, b64);
    const t = norm(truth[fn].text), o = norm(text); const acc = Math.max(0, 1 - lev(o, t) / t.length);
    res[fn] = { acc: Number(acc.toFixed(4)), text }; tot += acc; n++; process.stdout.write(`${fn} ${(acc * 100).toFixed(1)}\n`);
  }
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); console.log('평균', (tot / n * 100).toFixed(2)); await b.close();
})();
