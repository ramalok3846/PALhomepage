# PAL Edu Book (`/paledubook/`)

교재를 등록하고 페이지를 카메라로 찍어 책처럼 반듯하게 저장한 뒤, AI(Gemini)로 단어장 · 리스닝 · 리딩 · 문제로 정리하는 서비스.
지금은 따로 떨어진 사이트이고, 나중에 **PAL 아카데미 > 문제지**에서 "Edu Book 에서 가져오기"로 항목을 골라 넣는 것이 목표예요.

## 흐름
1. 책 등록 — 과목(영어) · 과정·학년(TOEFL) · 영역(단어/리스닝/리딩/문제) · 표지 · 저자 · 출판사 (표지 사진을 AI로 읽어 채우기 가능)
2. 페이지 스캔 — `js/scan.js`
   - 카메라(getUserMedia, 후면) 실시간 모서리 표시 · 자동 촬영(테두리가 멈추면) · 사진 고르기(여러 장)
   - 모서리 찾기: **OpenCV.js** (`vendor/opencv`, Apache-2.0) Canny → 윤곽선 → 볼록 껍질 → 사각형 근사 (실패하면 Otsu 이진화로 한 번 더)
   - 펴기: 원근 변환(OpenCV `warpPerspective`, 없으면 JS 호모그래피) → 가장자리 1% 잘라내기
   - 보정: 칸별 종이 색(R·G·B) 지도로 나누기 → 그림자·누런 종이 제거, 글자 진하게. 깔끔하게 / 원본 색 / 회색 / 흑백
   - 펼친 두 쪽 나누기, 회전, 돋보기로 모서리 맞추기
3. AI 정리 — **"AI 돌리기"를 누를 때만** (책 전체 · 세션 · 고른 쪽), 4쪽씩 동시에. `POST /api/edubook-ai` (`lib/edubook-ai-core.js`, 키·모델은 PAL 아카데미 AI 설정을 같이 씀, 사용자별 하루 한도)
4. 보기 · 고치기 — 단어장(뜻 가리기 · 암기 카드 · 발음 듣기 · 단어 시험지), 리스닝(대본 원문 · 화자별 읽어 주기 · 해석 · 문제), 리딩(지문 · 해석 · 어휘 · 문제)
5. 내보내기 — JSON(`paledubook/v1`) · 단어 CSV · 인쇄(단어장 · 시험지 · 문제지 · 답지)

- AI 수정: 보이는 항목(세션 · 영역 · 검색)이나 한 항목을 말로 고치기 (`revise`), 되돌리기 가능
- 스캔: "바로 저장"(모서리를 찾으면 손보기 없이 저장) · 올리기는 뒤에서 차례로 · 찍는 중에 "+ 새 세션"
- 보정 "깔끔하게": 종이 색인 곳만으로 조명 지도를 만들어 디자인(색 상자 · 표 · 그림) 색은 살리고 그림자만 지워요

## 데이터 (Realtime Database, `paledubook/users/{uid}/` — 본인만 읽기·쓰기)
| 경로 | 내용 |
|---|---|
| `books/{bid}` | `{title, author, publisher, subject, level, area, memo, cover, coverThumb, pages, items, pageSeq, createdAt, updatedAt}` |
| `books/{bid}/sessions/{sid}` | `{name, ord}` — Day · Chapter · Passage 처럼 책을 나눠요 |
| `pages/{bid}/{pid}` | `{ord, thumb, w, h, mode, session, at, done, area}` |
| `items/{bid}/{iid}` | `{area, page, session, ord, at, d}` — 아래 |
| `blobs/{pid \| 'c_'+bid}/{i}` | JPEG base64 조각 (≤ 800,000자) |
| `paledubook/aiUsage/{uid}/{YYYYMMDD}` | AI 사용 횟수 (서버만 씀) |

`d` 모양 (영역별)
- `word` — `{word, pron, pos, meaning, example, exampleKo, etym(어원), syn[], ant[], unit}`
- `grammar` — `{title, point, explanation, table[[]], examples[{en, ko, wrong}], tips[], questions[Q]}`
- `listening` — `{title, kind: lecture|conversation|other, script(대본 원문, "Professor: …" 줄), scriptKo, keywords[{word, meaning, etym}], questions[Q]}`
- `reading` — `{title, passage(문단은 빈 줄), passageKo, keywords[], questions[Q]}`
- `problem` — `Q + {unit, difficulty}` (수식 `$…$`)
- `Q = {no, stem, choices[], answer(객관식은 1부터 번호), explain}`

## PAL 아카데미 연동 (다음 단계)
- 같은 PAL 계정(uid)이면 아카데미 화면에서 `paledubook/users/{uid}/books` → `items/{bid}` 를 읽어 골라 넣으면 돼요(규칙상 본인만 읽을 수 있음).
- 문제지(`data/{aid}/sets`)로 옮길 때: `Q.stem/choices/answer/explain` → 문제지 `stem/choices/answer/sols[0].body`, 리딩·리스닝은 지문을 `section`/개념 칸에.
- 단어는 단어 시험지(뜻 쓰기)로.

## 남은 일
- 수학 교재 (문제 영역은 이미 LaTeX 로 정리 가능 — 개념 · 단원 구조 · 그림 처리 다듬기)
- PAL 아카데미 "Edu Book 에서 가져오기" 화면
