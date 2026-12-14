# palacademy/vendor — 자동 복사(고치지 마세요). npm run build:academy

- pdfjs-dist 6.5.438 (Apache-2.0, Mozilla) — pdfjs/LICENSE
- pdf-lib 1.17.1 (MIT, Andrew Dillon) — pdf-lib/LICENSE.md
- qrcode-generator 2.0.4 (MIT, Kazuhiko Arase)
- jsQR 1.4.0 (Apache-2.0, Cosmo Wolfe) — jsqr/LICENSE
- rhwp-studio 0.9.2 + rhwp-editor SDK (MIT, Edward Kim — github.com/edwardkim/rhwp) — 한글 편집기를 통째로 내장(손으로 갱신, 아래 설명 · 글꼴 라이선스는 rhwp-studio/fonts/licenses). wasm 은 25MB 한도 때문에 gzip(assets/rhwp_bg-*.wasm.gz.bin)으로 두고 편집기 코드의 wasm 주소를 그 파일을 풀어 쓰게 고쳤어요. 갱신: 저장소 rhwp-studio 에서 RHWP_WITHOUT_HWPCTRL=1 RHWP_WITHOUT_AI=1 RHWP_DISABLE_EXTERNAL_WEBFONTS=1 vite build --base /palacademy/vendor/rhwp-studio/ → samples · sw · canvaskit wasm 지우고 wasm gzip + 코드 패치 (docs/HWP-EDITOR.md)
- @eigenpal/docx-editor-react 1.9.0 (Apache-2.0, EigenPal) — 워드 편집기. docx-editor/ 는 npm run build:academy 가 만든 번들(palacademy/src/docx-ed.jsx · docx-ko.js 한국어)
- mammoth 1.13.1 (BSD-2-Clause, Michael Williamson) — mammoth/LICENSE
