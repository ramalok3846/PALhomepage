# PAL Edu Book (`/paledubook/`)

교재를 등록하고 페이지를 카메라로 찍어 책처럼 반듯하게 저장한 뒤, AI(Gemini)로 단어장 · 리스닝 · 리딩 · 문제로 정리하는 서비스.
지금은 따로 떨어진 사이트이고, 나중에 **PAL 아카데미 > 문제지**에서 "Edu Book 에서 가져오기"로 항목을 골라 넣는 것이 목표예요.

## 흐름
1. 책 등록 — 과목(영어) · 과정·학년(TOEFL) · 영역(단어/리스닝/리딩/문제) · 표지 · 저자 · 출판사 (표지 사진을 AI로 읽어 채우기 가능)
2. 페이지 스캔 — `js/scan.js`
   - 카메라(getUserMedia, 후면) 실시간 모서리 표시 · 자동 촬영(테두리가 멈추면) · 사진 고르기(여러 장)
   - 모서리 찾기: **OpenCV.js** (`vendor/opencv`, Apache-2.0) — 후보 사각형을 윤곽선(Canny 두 가지 · Otsu)과 직선(Hough, 글자를 회색 닫기로 지운 그림) 네 개 조합에서 모아,
     네 변이 실제 경계선 위에 놓인 비율로 점수를 매겨 골라요(`detectFull` → `{q, score}`). 사진 밖으로 나간 변은 사진 테두리로 대신하되 그 안쪽이 종이 색이고 나란한 진짜 경계선이 없을 때만 (두 변까지).
     밝은 책상 · 손가락 · 책 안쪽 표/상자에 덜 속아요.
   - 바로 저장/자동 촬영도 찍은 큰 그림에서 모서리를 다시 찾고, 못 찾으면 화면 전체로 저장하지 않고 **표지처럼 손보기 화면**을 띄워요.
   - 사진: 카메라가 영상보다 큰 사진을 찍을 수 있으면 `ImageCapture.takePhoto()` (플래시 끔), 아니면 영상 프레임. 긴 변 3400px.
   - 펴기: 원근 변환(OpenCV `warpPerspective`, 없으면 JS 호모그래피) → 가장자리 1% 잘라내기
   - 보정: 칸별 종이 색(R·G·B) 지도로 나누기 → 그림자·누런 종이 제거, 글자 진하게. 깔끔하게 / 원본 색 / 회색 / 흑백
   - 쪽 나누기 `쪽: 자동 · 한 쪽 · 펼친 두 쪽` (카메라 · 손보기 화면 둘 다, `peb:split`): 자동은 펴 놓은 그림이 가로로 길면 가운데 30~70% 에서 가장 어두운 세로 띠(골)를 위 · 아래 따로 찾아 두 쪽으로 나눠요 (`gutterOf` · `splitQuad`).
   - 손가락 지우기(`handsData`): 쪽 가장자리에 닿은 살색 덩어리만 흰 종이로 (주황 · 분홍 디자인 색은 규칙과 "가장자리에 닿음"으로 걸러요)
   - 휜 쪽 펴기(`dewarpData`): 글줄 조각 기울기로 기울기 마당 s(x,y)=x의 3차식+y·(x의 2차식)을 맞추고 가운데 세로줄에서 출발한 곡선을 따라 줄마다 곧게. 글줄이 적거나 거의 곧으면 그대로 (원본 색 모드는 안 해요)
   - 손보기 화면 미리보기는 저장할 때와 같은 계산(`pagesData`), 휴대폰은 "결과 보기" 버튼
   - 회전, 돋보기로 모서리 맞추기
3. AI 정리 — **"AI 돌리기"를 누를 때만** (책 전체 · 세션 · 고른 쪽), 4쪽씩 동시에. `POST /api/edubook-ai` (`lib/edubook-ai-core.js`, 키·모델은 PAL 아카데미 AI 설정을 같이 씀, 사용자별 하루 한도)
4. 보기 · 고치기 — 단어장(뜻 가리기 · 암기 카드 · 발음 듣기 · 단어 시험지), 리스닝(대본 원문 · 화자별 읽어 주기 · 해석 · 문제), 리딩(지문 · 해석 · 어휘 · 문제)
5. 내보내기 — JSON(`paledubook/v1`) · 단어 CSV · 인쇄(단어장 · 시험지 · 문제지 · 답지)

- AI 수정: 보이는 항목(세션 · 영역 · 검색)이나 한 항목을 말로 고치기 (`revise`), 되돌리기 가능
- 스캔: "바로 저장"(모서리를 찾으면 손보기 없이 저장) · 올리기는 뒤에서 차례로 · 찍는 중에 "+ 새 세션"
- 보정 "깔끔하게" (`js/scan-core.js`, 화면 멈춤 없게 `scan-worker.js` 에서): 작은 칸(짧은 변 1/80)마다 종이 색 점의 밝은 쪽 90% 위치로 그림자 지도 →
  색 상자 · 제목 띠 안쪽은 2차 곡면 × 둘레 비율로 메움 → 종이 색으로 나눠 흰 종이로. 밝기 곡선은 글자(무채색)만 진하게, 색은 원래 색상 · 채도 그대로
- 로그인: PAL 계정(통합 로그인)만 — 학원 등록 · 선택 없이 내 책장이 계정에 저장돼요
- 자동 촬영: 찍은 뒤 화면이 움직였다가(쪽 넘김) 다시 멈추면 다음 쪽을 찍어요 (같은 쪽 반복 없음)

### 답지 등록 · 답 맞추기
- 책 화면 "답지 등록" → 답지 쪽은 특별 세션 `@ans` 에 저장, AI 는 언제나 `answer` 방식으로 읽어요 → `d = {label, list[{no, answer, explain}]}`
- "답 맞추기": 답지 구분(label)마다 세션을 골라(이름 · 번호로 자동 추천) 같은 번호의 문제(`grammar/reading/listening` 의 questions, `problem`)에 차례대로 정답 · 해설을 넣어요.
  번호가 단원마다 1부터 다시 시작해도 앞에서부터 순서대로 맞춰요. "이미 있는 정답은 그대로 두기" 선택.

### 좀 푼 책 (연필 풀이 · 답이 적힌 책)
- AI 정리 프롬프트는 언제나 손글씨(풀이 · 적어 넣은 답 · 체크 · 동그라미 · 밑줄)를 무시하고 인쇄된 내용만 옮겨요 → 가져오는 문제에는 손글씨가 없어요.
- 페이지 그림: "손글씨 지우기"(AI 그림 모델, `action: clean` — 관리자 콘솔 > PAL 아카데미 · AI 의 "그림 모델" `aiConfig.imageModel`, 기본 `gemini-2.5-flash-image`) — 전/후 비교 뒤 저장,
  "지우개"(칠해서 지우기 · 종이 색 고르기 · 되돌리기), "원래대로"(처음 고치기 전 원본을 `blobs/o_{pid}` 에 남겨 둬요).
- 책 정보 "좀 푼 책이에요" 를 켜면 페이지 탭에 "손글씨 지우기 (N쪽)" 이 보여요.
- 그림만으로 연필을 자동으로 지우는 방법(진하기 · 덩어리 크기)은 시험해 봤지만 작은 인쇄 글자까지 지워져서 쓰지 않아요.

### 수학 (개념 + 문제 · 수식)
- 수학 책의 정리 방식: **개념 + 문제**(`math` — 한 번 읽어 개념 · 문제로 나눠 담아요), 개념(`concept`), 문제(`problem`). 세션 기본 이름은 "단원 01".
- 수식은 모두 LaTeX(`$…$`, `$$…$$`)로 받아 KaTeX 로 그려요. 프롬프트가 `\frac`·`\sqrt`·`^{}` 등을 쓰고 유니코드 수학 기호(², √, ≤)는 쓰지 않게 해요.
- 그림(도형 · 그래프 · 표): AI가 영역 `fig:[ymin,xmin,ymax,xmax]`(0~1000)를 알려 주면 페이지에서 잘라 `blobs/f_{iid}` 에 저장. 문제 · 개념의 "그림" 버튼으로 직접 끌어서 자르거나 뺄 수 있어요.
- 수식 점검: KaTeX 로 그려 보고 안 되는 식은 "수식 오류 N" 표시 → "수식 오류 AI로 고치기". 고치기 창에는 수식 도우미(분수 · 루트 · Σ · lim · ∫ · 행렬 · 연립 …)와 실시간 미리보기가 있어요.
- 문제: 단원 · 유형 · 난이도(★) 고르기, 단계별 풀이(`steps`), AI 수정 묶음(단계별 풀이 채우기 · 유사 문제 만들기 · 유형 채우기 …).
- 개념 카드: 설명 · 꼭 외울 공식(상자) · 예제(풀이 보기) · 주의, "이 단원 문제 N개 보기 →".
- 인쇄: 시험지 만들기(2단/1단 · 문제 수 · 섞기 · 난이도 순 · 풀이 공간 · 빠른 정답 · 해설), 개념 정리, 공식 모음(2단). 인쇄 창의 수식은 앱에서 미리 그려 넣어요.

### 글자 읽기 (AI 없이 · OCR)
- 책 화면 "글자 읽기" · 페이지 탭에서 고른 쪽 · 페이지 화면 — Tesseract.js 5(`paledubook/vendor/tesseract`, Apache-2.0, 한국어 · 영어 `best_int` 데이터)로 브라우저 안에서 읽어요. 무료, AI 사용 횟수를 안 써요. 처음 한 번 약 8MB.
- `js/ocr.js` 가 읽은 글을 규칙으로 나눠요: 단어장("단어 [발음] 품사 뜻" 줄 + 예문 · 해석 줄), 번호 문제(`1.` `1)` `[1]` + 보기 ①~⑥ · (1)~(6), ©·®·@ 로 잘못 읽힌 보기 표시도),
  문법 · 리딩 · 리스닝(첫 문제 앞 글 = 설명 · 지문 · 대본), 답지("1 ③ 2 ④"). 쪽마다 나누는 방식을 고르고, 읽은 글을 고치면 결과가 바로 바뀌어요. 저장하면 쪽에 `ocr: true`.
- 수식 · 표 · 그림 · 손글씨는 잘 못 읽어요 → AI 정리.

### 공용 책장 (모두 함께 쓰는 책장) · 기록 · 신고 · 관리자
- 주소: `#/shared` · 책 `#/sbook/{bid}` · 쪽 `#/spage/{bid}/{pid}` · 새 책 `#/snew` — 내 책장과 같은 화면을 `paledubook/shared` 데이터로 열어요(`PEB.S.space`).
- PAL 계정이면 누구나 책을 올리고 고쳐요. 내 책장의 책은 "내보내기 > 공용 책장에 올리기"(복사), 공용 책은 "내 책장으로 복사".
- 기록: 공용 책장에 쓰는 모든 것(`core.js` 의 `shDb` → `recWrite`)이 고치기 전 · 후를 `shared/history/{bid}/{hid}` = `{at, uid, name, sum, note, ch[{p, b, a}]}` 로 남겨요
  (p = `books/{bid}` · `pages/{bid}/{pid}` · `items/{bid}/{iid}`). 책의 "기록" 탭: 시간 순 · 사람별 보기, 바뀐 칸(이전 → 지금), "이 변경 되돌리기", "이 시점으로"(책 전체).
  내용마다 "기록" 버튼: 버전 목록 · "이 버전으로". 되돌린 것도 기록에 남아요. 그림(blobs)은 기록하지 않고 공용 책장에서는 지우지 않아요(되돌릴 수 있게).
- 뒤에서 도는 일(업로드 · AI 정리)은 책이 있는 곳(`b.space`)에 써요 — 화면을 옮겨도 엉뚱한 책장에 쓰지 않아요.
- 신고: 공용 책의 "신고" → `paledubook/reports/{rid}` = `{bid, title, uid, name, reason, text, at, status: open|done|ok}`.
- 관리자 `/paledubook/admin` (→ `#/admin`): 신고 처리, 공용 책 숨기기 · 잠그기(관리자만 고침) · 내리기 · 되살리기 · 영구 삭제, 관리자 정하기.
  관리자 = 홈페이지 관리자(`admins/{uid}`) 또는 Edu Book 관리자(`paledubook/admins/{uid}`, 홈페이지 관리자만 정해요). `paledubook/people/{uid}` 에 이름 · 이메일(접속할 때 본인이 씀).
- 올린 사람과 관리자만 책을 내릴 수 있고(`deleted`), 숨김 · 잠금은 관리자만. 규칙은 Firebase 에뮬레이터로 40가지 경우를 확인했어요.

## 데이터 (Realtime Database, `paledubook/users/{uid}/` — 본인만 읽기·쓰기)
| 경로 | 내용 |
|---|---|
| `books/{bid}` | `{title, author, publisher, subject, level, area, memo, solved(좀 푼 책), cover, coverThumb, pages, items, pageSeq, createdAt, updatedAt}` |
| `books/{bid}/sessions/{sid}` | `{name, ord}` — Day · Chapter · Passage 처럼 책을 나눠요 |
| `pages/{bid}/{pid}` | `{ord, thumb, w, h, mode, session('@ans' = 답지), at, done, area, orig?, cleaned?, erased?}` |
| `items/{bid}/{iid}` | `{area, page, session, ord, at, d}` — 아래 |
| `blobs/{pid \| 'o_'+pid \| 'c_'+bid \| 'f_'+iid}/{i}` | JPEG base64 조각 (≤ 800,000자) — `o_` 는 손글씨 지우기 전 원본, `f_` 는 문제 · 개념 그림 |
| `paledubook/aiUsage/{uid}/{YYYYMMDD}` | AI 사용 횟수 (서버만 씀) |

`d` 모양 (영역별)
- `word` — `{word, pron, pos, meaning, example, exampleKo, etym(어원), syn[], ant[], unit}`
- `grammar` — `{title, point, explanation, table[[]], examples[{en, ko, wrong}], tips[], questions[Q]}`
- `listening` — `{title, kind: lecture|conversation|other, script(대본 원문, "Professor: …" 줄), scriptKo, keywords[{word, meaning, etym}], questions[Q]}`
- `reading` — `{title, passage(문단은 빈 줄), passageKo, keywords[], questions[Q]}`
- `problem` — `Q + {unit, difficulty, type(유형), steps[](단계별 풀이), fig?{box, key}}` (수식 `$…$`)
- `concept` — `{title, unit, body, formulas[](LaTeX, $ 없이), examples[{q, sol, answer}], tips[], fig?{box, key}}` (수학 개념)
- `answer` — `{label(단원 · 쪽 구분), list[{no, answer, explain}]}` (답지)
- `Q = {no, stem, choices[], answer(객관식은 1부터 번호), explain}`

## PAL 아카데미 연동 (다음 단계)
- 같은 PAL 계정(uid)이면 아카데미 화면에서 `paledubook/users/{uid}/books` → `items/{bid}` 를 읽어 골라 넣으면 돼요(규칙상 본인만 읽을 수 있음).
- 문제지(`data/{aid}/sets`)로 옮길 때: `Q.stem/choices/answer/explain` → 문제지 `stem/choices/answer/sols[0].body`, 리딩·리스닝은 지문을 `section`/개념 칸에.
- 단어는 단어 시험지(뜻 쓰기)로.

## PAL 아카데미 연동 (2026-12 완료: 문제은행 "내 Edu Book" 탭)
- 아카데미 문제지 · 한글 · 워드 편집기의 문제은행 창에 **내 Edu Book** 탭이 있어요. 내 책을 고르면 문제 · 문법 · 리딩 · 리스닝의 문항(지문 포함)이 나오고, 골라서 문제지에 넣어요(읽기만 해요, 본인 책장만).
- 변환: `palacademy/src/edubook-core.mjs` (`$수식$` 그대로 · 보기 있으면 객관식 · 단계별 풀이/해설 → 풀이). 시험: `node palacademy/tests/edubook.test.mjs`. 편집기 번들은 `npm run build:academy` 로 다시 만들어요.
- 단어: "단어" 영역을 고르면 시험 방식을 골라요 — 영어→뜻 쓰기 · 뜻→영어 쓰기 · 영어→뜻 고르기(같은 책의 다른 뜻으로 보기 만들기, 단어가 4개 이상일 때). 발음·품사는 문제에, 예문은 풀이에 들어가요. "무작위 N개 고르기" 지원.
- 문제 그림: 문제(problem)의 그림(`fig.key` → `blobs/f_{iid}`)이 목록에 작게 보이고, "그림도 가져오기"(기본 켜짐)로 문제지에 긴 변 900px JPEG 로 넣어요. 못 읽은 그림이 있으면 "그림 없이 넣을까요?" 하고 물어요. 리딩 지문 그림은 아직 없어요.

## 남은 일
- 수학 교재 (문제 영역은 이미 LaTeX 로 정리 가능 — 개념 · 단원 구조 · 그림 처리 다듬기)
- 글자 읽기 시험: `node paledubook/tests/ocr.test.js` (규칙 + 실제 읽기 결과 나누기 24가지). 정확도 재기: `paledubook/tests/ocr-bench/` (합성 교재 30장, 읽기 전 그림 손보기로 평균 93.5% → 95.8%).

- **전체 보기** 탭: PAL English + 내 Edu Book 통합 목록(`palacademy/src/allbank.jsx`). 팔매스 연동: `/palmath/edubook/` (palmath/README.md).
