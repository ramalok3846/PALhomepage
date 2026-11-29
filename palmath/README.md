# PaLMath (`/palmath`)

초·중·고 전 단원(2015·2022 개정) 맞춤 수학 학습 서비스. 정적 사이트이고 PAL 통합 로그인(`/js/pal-sso.js`)·접속 기록(`/js/pal-analytics.js`)을 홈페이지 공용 스크립트로 써요.

- 문제 엔진: `js/core.js` `engine.js` `topics-*.js` (88개 토픽, 매번 새로 생성) · 그림 `js/figures.js` · 수식 `vendor/katex`
- 학습 기록: `js/store.js` → 기기 + 로그인 시 `palmath/users/{uid}/doc`
- **OMR**: 시험지(인쇄/화면)에 QR → 휴대폰 `/palmath/omr/` 에서 답안 제출 → 시험지 화면이 3초마다 확인해 원격 채점. `js/omr.js` · `js/examgen.js`
- 규칙: `database.rules.palmath.json` (= 홈페이지 `database.rules.all.json` 의 `palmath` 노드) — **바꾸면 Firebase 콘솔에 다시 게시**
- 테스트(홈페이지 `npm run dev` 켠 상태): `node palmath/tests/engine.test.js` (147개 단원 검증) · `NODE_PATH=$(npm root -g) node palmath/tests/smoke.js` · `... node palmath/tests/e2e.js` (로그인 화면 주소 정리 + QR/OMR 흐름)
- 모든 링크는 상대 경로예요(`/palmath/` 아래 어디서든 동작).
