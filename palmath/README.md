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


## 문제은행 · 이중 검증 (v3)
- `/palmath/bank/` : 검증을 통과한 문제만 모아 둔 문제은행. 학교급·학년·단원·난이도·유형·정답률·검증 수준으로 찾고, 풀기·채점·쌍둥이 문제·담기(한꺼번에 풀고 채점)·오답 쌍둥이 재시험을 지원해요. 틀린 문제는 기존 오답노트에 쌓여요.
- **저장 방식**: `data/bank.json` 에는 문제 본문이 아니라 생성 조건(단원, 시드, 난이도, 유형, 스타일)과 지문 해시(fp)만 있어요. 같은 시드로 엔진이 문제를 다시 만들고 fp 가 다르면(엔진이 바뀌어 문제가 달라졌으면) 숨겨요. fp 는 문제별 통계 키(`palmath/qstats/{fp}`)로도 써요.
- **이중 검증**: ① Node 엔진이 문제와 정답을 만들고 → ② `tools/bank-verify.py` 가 엔진 코드를 쓰지 않고 지문(LaTeX)만 읽어 sympy 로 다시 풀어 정답과 비교해요. 일치(`verified`)한 것만 은행에 들어가고, 못 푸는 유형(`unsolved`)은 은행에서 빼요. 서술형은 구조 검증만 해서 따로 표시해요(`verified_structure`).
- 다시 만들기: `npm run palmath:bank` (또는 `bash palmath/tools/bank-run.sh [단원당 개수]`) — sympy 필요. 무결성 시험: `npm run test:palmath-bank` (재생성 일치·수식(KaTeX)·SVG 닫힘·보기 중복·정답 위치 분포).
- **풀이기 구성**: `tools/bank-verify.py`(식 계산·방정식·조합·수열 등 기본) + `bank-verify2~5.py`(그림 읽기: 막대/꺾은선 그래프·눈금자·시계·별 개수·도형 이름은 SVG 좌표를 직접 읽고, 중·고 단원별 공식 풀이기). 새 유형은 `@solver` 함수를 추가하면 돼요.
- **한계(솔직하게)**: 후보의 약 72% 만 독립 풀이기가 풀 수 있어서 은행에 들어가요. 나머지(그래프 그림에서 꼭짓점 읽기, 상자그림·산점도, "옳은 설명 모두 고르기" 등)는 아직 풀이기가 없어 은행에 없어요. 시험·학습 화면은 여전히 엔진이 그때그때 만든 문제를 쓰므로(검증 전), 검증된 문제만 쓰려면 문제은행을 이용해야 해요. 서술형은 구조 검증만 해요.
- **정답률**: 로그인한 사용자가 문제은행·오답노트에서 푼 결과가 `palmath/qstats/{fp}` 의 `{n, c}` 로 쌓여요(기기당 문제 1회만 반영). 5명 이상 풀면 정답률(%)을 보여 줘요. **규칙 변경(루트 `database.rules.all.json` 의 `palmath/qstats`) → 콘솔에 다시 게시해야 해요.**
