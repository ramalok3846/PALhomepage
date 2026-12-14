// PAL 아카데미 편집기 번들: palacademy/src/index.jsx → palacademy/js/editors.js
// 실행: npm run build:academy (저장소 루트)
import * as esbuild from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const opts = {
  entryPoints: [path.join(root, 'palacademy/src/index.jsx')],
  outfile: path.join(root, 'palacademy/js/editors.js'),
  bundle: true, format: 'iife', minify: true, target: ['es2019'], jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none',
  nodePaths: [path.join(root, 'tools/palacademy-build/node_modules')],
  banner: { js: '/* PAL 아카데미 편집기 — 자동 생성 파일(고치지 마세요). 원본: palacademy/src · 빌드: npm run build:academy */' },
  logLevel: 'info',
};
// PDF 도구(pdf.js · pdf-lib) · QR 코드(만들기 · 읽기) — 번들하지 않고 palacademy/vendor/ 에 그대로 복사해서 필요할 때만 불러요.
import fs from 'node:fs';
import zlib from 'node:zlib';
function vendor() {
  const nm = path.join(root, 'tools/palacademy-build/node_modules'), out = path.join(root, 'palacademy/vendor');
  const cp = (from, to) => { fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true }); fs.cpSync(path.join(nm, from), path.join(out, to), { recursive: true }); };
  // rhwp-studio · rhwp-editor 는 이미 만들어 둔 한글 편집기(손으로 갱신 — palacademy/vendor/README.md)라 지우지 않아요
  fs.mkdirSync(out, { recursive: true });
  for (const n of fs.readdirSync(out)) if (!/^(rhwp-(studio|editor)|docx-editor)$/.test(n)) fs.rmSync(path.join(out, n), { recursive: true, force: true });
  cp('pdfjs-dist/build/pdf.min.mjs', 'pdfjs/pdf.min.mjs');
  cp('pdfjs-dist/build/pdf.worker.min.mjs', 'pdfjs/pdf.worker.min.mjs');
  cp('pdfjs-dist/cmaps', 'pdfjs/cmaps');
  cp('pdfjs-dist/standard_fonts', 'pdfjs/standard_fonts');
  cp('pdfjs-dist/iccs', 'pdfjs/iccs');
  for (const w of ['openjpeg.wasm', 'openjpeg_nowasm_fallback.js', 'jbig2.wasm', 'jbig2_nowasm_fallback.js', 'qcms_bg.wasm', 'LICENSE_OPENJPEG', 'LICENSE_JBIG2', 'LICENSE_QCMS', 'LICENSE_PDFJS_OPENJPEG', 'LICENSE_PDFJS_JBIG2', 'LICENSE_PDFJS_QCMS']) cp('pdfjs-dist/wasm/' + w, 'pdfjs/wasm/' + w);
  cp('pdfjs-dist/LICENSE', 'pdfjs/LICENSE');
  cp('pdf-lib/dist/pdf-lib.min.js', 'pdf-lib/pdf-lib.min.js');
  cp('pdf-lib/LICENSE.md', 'pdf-lib/LICENSE.md');
  cp('qrcode-generator/dist/qrcode.js', 'qrcode/qrcode.js');
  cp('jsqr/dist/jsQR.js', 'jsqr/jsQR.js'); // 출석체크 키오스크: 카메라로 QR 학생 카드 읽기 (BarcodeDetector 가 없는 아이패드 등)
  cp('jsqr/LICENSE', 'jsqr/LICENSE');
  // 워드(DOCX) 읽기 mammoth
  cp('mammoth/mammoth.browser.min.js', 'mammoth/mammoth.browser.min.js');
  cp('mammoth/LICENSE', 'mammoth/LICENSE');
  const v = (p) => JSON.parse(fs.readFileSync(path.join(nm, p, 'package.json'), 'utf8')).version;
  fs.writeFileSync(path.join(out, 'README.md'), `# palacademy/vendor — 자동 복사(고치지 마세요). npm run build:academy\n\n- pdfjs-dist ${v('pdfjs-dist')} (Apache-2.0, Mozilla) — pdfjs/LICENSE\n- pdf-lib ${v('pdf-lib')} (MIT, Andrew Dillon) — pdf-lib/LICENSE.md\n- qrcode-generator ${v('qrcode-generator')} (MIT, Kazuhiko Arase)\n- jsQR ${v('jsqr')} (Apache-2.0, Cosmo Wolfe) — jsqr/LICENSE\n- rhwp-studio 0.9.2 + rhwp-editor SDK (MIT, Edward Kim — github.com/edwardkim/rhwp) — 한글 편집기를 통째로 내장(손으로 갱신, 아래 설명 · 글꼴 라이선스는 rhwp-studio/fonts/licenses). wasm 은 25MB 한도 때문에 gzip(assets/rhwp_bg-*.wasm.gz.bin)으로 두고 편집기 코드의 wasm 주소를 그 파일을 풀어 쓰게 고쳤어요. 갱신: 저장소 rhwp-studio 에서 RHWP_WITHOUT_HWPCTRL=1 RHWP_WITHOUT_AI=1 RHWP_DISABLE_EXTERNAL_WEBFONTS=1 vite build --base /palacademy/vendor/rhwp-studio/ → samples · sw · canvaskit wasm 지우고 wasm gzip + 코드 패치 (docs/HWP-EDITOR.md)\n- @eigenpal/docx-editor-react ${v('@eigenpal/docx-editor-react')} (Apache-2.0, EigenPal) — 워드 편집기. docx-editor/ 는 npm run build:academy 가 만든 번들(palacademy/src/docx-ed.jsx · docx-ko.js 한국어)\n- mammoth ${v('mammoth')} (BSD-2-Clause, Michael Williamson) — mammoth/LICENSE\n`);
}
vendor();
if (process.argv.includes('--watch')) { const ctx = await esbuild.context(opts); await ctx.watch(); }
else {
  await esbuild.build(opts);
  // 워드 편집기(별도 번들, 필요할 때만 불러옴)
  fs.mkdirSync(path.join(root, 'palacademy/vendor/docx-editor'), { recursive: true });
  await esbuild.build({ ...opts, entryPoints: [path.join(root, 'palacademy/src/docx-ed.jsx')], outfile: path.join(root, 'palacademy/vendor/docx-editor/docx-editor.js'),
    banner: { js: '/* @eigenpal/docx-editor (Apache-2.0) 번들 — 자동 생성(고치지 마세요) */' }, loader: { '.css': 'css', '.svg': 'dataurl', '.png': 'dataurl', '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl' } });
}
