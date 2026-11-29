# PaLMath (`/palmath`)

초·중·고 전 단원(2015·2022 개정, 147개 단원) 맞춤 수학 학습 서비스. 정적 사이트이고 PAL 통합 로그인(`/js/pal-sso.js`)·접속 기록(`/js/pal-analytics.js`)은 홈페이지 공용 스크립트를 써요. 모든 링크는 상대 경로예요.

## 화면
`index`(소개·로그인) · `home`(학습) · `study`(개념→예제→퀴즈→연습) · `exam`(시험 만들기·코드 입장·인쇄) · `omr`(QR 답안지) · `review`(복습·오답) · `streak`(기록) · `curriculum-info`(교육과정 구조) · `book`(교재 PDF) · `org`(단체) · `student`(학생 코드 로그인) · `donate`(자료 기부) · `about`(기능 소개) · `admin`(PaLMath 자체 관리)

## 구조
- 문제 엔진 `js/core.js engine.js topics-*.js`: 88개 토픽. 난이도 5단계(기본·표준·심화·최상·킬러), 유형(객관식·단답·서술형·보기 多·정답 多), 구조화된 해설. `js/figures.js`: SVG 그림·그래프(식 범례 포함)
- 시험 `js/examgen.js`(cfg v2) · OMR `js/omr.js` · 단체 `js/org.js` · 기록 `js/store.js` · 화면 공통 `js/app.js`(키패드·분수 틀·수식 키보드·둘러보기)
- 규칙: 루트 `database.rules.all.json` 의 `palmath` 노드 — **바꾸면 Firebase 콘솔에 다시 게시**

## 테스트 (홈페이지 `npm run dev` 켠 상태)
`node palmath/tests/engine.test.js` · `engine2.test.js` (문제 생성 검증) · `NODE_PATH=$(npm root -g) node palmath/tests/smoke.js | e2e.js | mobile.js`
