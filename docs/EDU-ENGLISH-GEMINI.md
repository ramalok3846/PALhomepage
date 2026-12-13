# PALEnglishBank — Gemini 문제 공장 (pal-english-inbox)

문제를 만들고 검수하는 일은 별도 저장소 **`lagem1535-create/pal-english-inbox`** (공개)가 해요. 이 저장소(Pal)는 매일 한국 시간 23:00 에
`.github/workflows/edu-english-inbox.yml` 로 그 저장소의 **검수 통과분만** 가져와 `ramalok3846` 이름으로 main 에 커밋해요(`tools/release-pull.mjs`).

- 공장의 시간표·흐름·Gemini 지시문·연결 방법은 공장 저장소의 `README.md` 와 `prompts/` 를 보세요.
- Pal 은 공장에 쓰지 않아요(읽기만). 공장의 Gemini 토큰은 공장 저장소 하나에만 권한이 있어요.
- 리스닝(`listening`) 문제는 공장에는 쌓이지만, Pal 화면(브라우저 음성으로 읽어 주는 풀이 화면)이 준비되기 전까지는 가져오지 않아요.
- 멈추려면 워크플로를 끄거나 Variables 의 `INBOX_REPO` 를 존재하지 않는 저장소로 바꾸세요.
- 기존 Claude 예약 작업(05:17)과 어휘·문법 자동 생성(03:17, `edu-english-bank-grow`)은 Gemini 쪽이 자리 잡을 때까지 그대로 둬요.
