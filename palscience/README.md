# PALScience (`/palscience`)

초·중·고 맞춤 과학 학습 서비스. PALEnglish(`/edu-palbank/english`)와 같은 구조(정적 사이트 + PAL 통합 로그인 + Firebase RTDB)예요.

- 화면: `index`(소개) · `home`(단원 고르기·복습 알림) · `study`(용어 카드/핵심 정리/자료 읽기 → 연습) · `words`(용어집) · `review`(복습·오답) · `streak`(기록·배지)
- 내용은 `js/content.js` 한 파일이에요. 단원 종류: 용어(vocab) · 개념(grammar) · 탐구(reading). 단원 id 는 기록 키라 바꾸지 않아요.
- 기록 저장: 이 기기 `localStorage` `palscience:v1:{uid}` + Realtime Database `palscience/users/{uid}/doc`. **규칙은 루트 `database.rules.all.json` 의 `palscience` 노드 — 콘솔에 다시 게시해야 해요.**

## PALScienceBank (`/palscience/bank/`)
- 데이터: `data/bank-{초·중·고}-{vocab|grammar|reading}.ndjson` 한 줄에 문제 하나(`lv ty tp d s c a why src id`), `bank-meta.json`(집계), `bank-quarantine.json`(숨길 문제 id).
- 출처: ① **계산 문제**(밀도·속력·일·전압·몰·pH·반감기 등 25가지 틀, 식으로 정답을 계산 — 같은 씨앗이면 항상 같은 문제) ② 손으로 쓴 개념 문제(`tools/bank-concepts.mjs`) ③ `js/content.js` 의 용어·개념·탐구.
- 만들기: `node palscience/tools/bank-gen.mjs` · 점검: `node palscience/tools/bank-check.mjs` (보기 4개·중복·정답 번호·해설 일치·id 중복).
- 새 문제 넣기: 개념 문제는 `bank-concepts.mjs` 에 한 줄 추가, 계산 문제는 `bank-gen.mjs` 의 `T` 에 틀 추가 → 다시 만들기.
- **한계(솔직하게)**: PALEnglishBank 와 달리 매일 자동으로 늘지 않아요(자동 생성 작업 없음). 초등은 문항이 적고(계산 문제 없음), 그림·그래프 문제가 없어요. 개념 문제는 사람이 한 번 검수한 것이라 오류 가능성이 0은 아니에요.
