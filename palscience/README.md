# PALScience (`/palscience`)

초·중·고 맞춤 과학 학습 서비스. PALEnglish(`/edu-palbank/english`)와 같은 구조(정적 사이트 + PAL 통합 로그인 + Firebase RTDB)예요.

- 화면: `index`(소개) · `home`(단원 고르기·복습 알림) · `study`(용어 카드/핵심 정리/자료 읽기 → 연습) · `words`(용어집) · `review`(복습·오답) · `streak`(기록·배지)
- 내용은 `js/content.js` 한 파일이에요. 단원 종류: 용어(vocab) · 개념(grammar) · 탐구(reading). 단원 id 는 기록 키라 바꾸지 않아요.
- 기록 저장: 이 기기 `localStorage` `palscience:v1:{uid}` + Realtime Database `palscience/users/{uid}/doc`. **규칙은 루트 `database.rules.all.json` 의 `palscience` 노드 — 콘솔에 다시 게시해야 해요.**
- 아직 없는 것: 문제은행(PALEnglishBank 같은 자동 확장), 그림·그래프 문제.
