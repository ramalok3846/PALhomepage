# 한글(HWP) 편집기 — rhwp-studio 내장

PAL 아카데미의 한글 편집기는 오픈소스(MIT) **rhwp-studio**(github.com/edwardkim/rhwp)를 `palacademy/vendor/rhwp-studio/` 에 그대로 내장한 거예요.
외부 서버·API를 쓰지 않아요 (웹폰트 CDN 도 빌드 때 꺼요). 글꼴(오픈소스)은 `rhwp-studio/fonts/` 에 함께 들어 있어요.

- 화면: `palacademy/js/v-hwp.js` — 위쪽 줄(저장·받기·삭제)만 PAL, 아래는 iframe(`vendor/rhwp-studio/index.html`)
- 연결: `vendor/rhwp-editor/*` (rhwp 의 @rhwp/editor SDK, postMessage) — `loadFile` · `exportHwp(x)` · `notifySaved` · `getDocumentState`
- 저장: 편집기 → `exportHwp/exportHwpx` → 폴더 파일(`AC.fileStore.replace`)

## 갱신하는 법
1. `git clone --depth 1 https://github.com/edwardkim/rhwp` 후 `rhwp-studio` 에서 `npm install`, 루트에 `pkg/`(= `@rhwp/core` 의 rhwp.js · rhwp_bg.wasm 등) 를 둬요.
2. `RHWP_WITHOUT_HWPCTRL=1 RHWP_WITHOUT_AI=1 RHWP_DISABLE_EXTERNAL_WEBFONTS=1 npx vite build --base /palacademy/vendor/rhwp-studio/ --outDir <임시> --emptyOutDir`
3. 결과에서 `samples/ sw.js workbox-*.js registerSW.js manifest.webmanifest rhwp.js rhwp*.d.ts assets/canvaskit-*.wasm` 삭제, index.html 에서 manifest·registerSW 줄 삭제.
4. `assets/rhwp_bg-*.wasm` 은 gzip → `…wasm.gz.bin` (Cloudflare 25MB 한도). `assets/index-*.js`, `assets/import-worker-*.js` 의 ``new URL(`…/rhwp_bg-….wasm`, …)`` 를 gzip 파일을 `fetch` → `DecompressionStream('gzip')` 로 푼 `Response` 로 바꿔요.
5. `npm/editor/{index,transport,document-agent-contract,password-save-contract}.js` 를 `vendor/rhwp-editor/` 에 복사.
