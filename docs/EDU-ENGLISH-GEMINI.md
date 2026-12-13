# PALEnglishBank — Gemini 로 독해 문제 채우기 (받은 편지함 방식)

Gemini 는 **palhomepage 저장소에 아무 권한도 갖지 않아요.** 사용자 계정의 공개 저장소(편지함) 하나에만 JSON 파일을 올리고,
GitHub Actions(`edu-english-inbox`)가 4시간마다 그 파일을 가져와 검사한 뒤 `ramalok3846` 이름으로 main 에 넣어요.

```
Gemini 예약 작업 ──(MCP, 편지함 저장소에만 쓰기)──▶ pal-english-inbox (공개)
                                                        │ 4시간마다
GitHub Actions edu-english-inbox ◀──────────────────────┘ clone(읽기만)
   └ inbox-pull → bank-add(규칙 검사·중복 거르기) → bank-check → main 커밋
```

## 1. 한 번만 하는 설정
1. **편지함 저장소 만들기** — 사용자 GitHub 계정에 빈 **공개** 저장소 `pal-english-inbox` (문제 데이터만 오가서 공개여도 괜찮아요).
2. **토큰 만들기** — GitHub → Settings → Developer settings → Fine-grained tokens → Generate.
   - Repository access: **Only select repositories → pal-english-inbox** (이것 하나만)
   - Permissions → Repository permissions → **Contents: Read and write** (다른 건 모두 No access)
   - 만료일을 정해 두세요. **토큰을 채팅·문서·코드에 붙여 넣지 마세요.**
3. **Gemini 에 연결** — Gemini → 맞춤설정 → 커넥터 → MCP 서버에 연결 → GitHub MCP 주소와 토큰(인증 방식은 화면 안내를 따라요).
   GitHub MCP 의 도구 중 **파일 만들기/수정(create_or_update_file 등)** 이 보이는지 확인해요.
4. **Actions 변수 넣기** — palhomepage 저장소 → Settings → Secrets and variables → Actions → **Variables** 탭 → New variable
   `INBOX_REPO` = `사용자이름/pal-english-inbox`. (변수가 없으면 워크플로가 아무것도 안 해요.)
5. **Gemini 예약 작업 만들기** — 4시간마다, 아래 "Gemini 지시문"을 붙여 넣어요. 실행 시각이 Actions(매시 40분 UTC)와 겹치지 않아도 상관없어요.
6. **시험** — Gemini 작업을 한 번 직접 돌린 뒤, Actions 탭 → `edu-english-inbox` → Run workflow. 로그에 `독해 N문항 추가` 가 보이면 성공이에요.

## 2. Gemini 지시문 (그대로 붙여 넣기)
```
너는 한국 학생용 영어 독해 문제 출제자야. 지금 한국 시간 기준으로 파일 하나를 만들어서 GitHub 저장소 [사용자이름]/pal-english-inbox 의 루트에 올려 줘.
파일 이름: reading-YYYYMMDD-HHMM.json (한국 시간, 예: reading-20261213-1400.json). 같은 이름이 이미 있으면 올리지 마.
먼저 그 저장소의 최근 파일 20개를 보고 주제·지문이 겹치지 않게 해(같은 소재 반복 금지).

[이번에 만들 것 — 지문 6개]
1. 수능 장문형 1개: lv "high", d 3, 지문 250~400 단어(2500~3500자 이내), 질문 3개(주제·요지 / 빈칸 추론 또는 문장 삽입 / 내용 일치·불일치 중 섞어서).
2. 고등 일반 1개: lv "high", d 2, 150~230 단어, 질문 2~3개.
3. 중등 1개: lv "middle", d 2, 90~150 단어, 질문 2~3개.
4. 초등 1개: lv "elementary", d 1, 40~90 단어, 질문 2~3개.
5. 짧은 독해 2개(질문 1개씩): 안내문·광고·이메일·메시지 같은 실용문, 40~80 단어. lv 는 middle 1개 + high 1개, d 1~2.
영역(tp): "r-story"(이야기) "r-info"(설명문) "r-dialog"(대화문) "r-essay"(논설문)만 써. 4가지를 골고루.

[파일 내용 — 아래 JSON 배열 하나만, 설명 글·코드블록 표시 없이]
[ { "lv":"high", "tp":"r-essay", "d":3, "p":"영어 지문", "qs":[ { "s":"질문(영어)", "c":["보기1","보기2","보기3","보기4"], "a":1, "why":"해설(한국어, 지문의 근거 문장을 짚어 줘)" } ] } ]
- a 는 정답 보기의 번호(0부터 3). 보기는 항상 4개, 정답은 정확히 1개, 오답은 그럴듯하되 분명히 틀려야 해.
- 지문은 반드시 새로 창작해. 실제 기사·책·교과서·수능 기출 문장을 베끼지 마.
- 실존 인물 사생활, 폭력·성인·정치 편향, 특정 상품 광고는 금지.
- 올리기 전에 정답을 보지 않은 채 질문만 다시 풀어서 내가 정한 정답과 같은지 확인하고, 다르거나 근거가 애매한 질문은 고치거나 지워.
- 완료되면 올린 파일 이름과 지문 6개의 소재만 한 줄로 보고해.
```

## 3. 알아 둘 점
- **한 번에 지문 6개 ≈ 문항 12~15개**. 4시간마다면 하루 70~90문항이에요. 첫 주에는 Actions 로그와 `bank/` 화면에서 문제가 이상하지 않은지 직접 읽어 보세요.
- **자동 검사가 걸러 주는 것**: 형식 오류, 보기 중복, 정답 범위, 같은 지문 중복. **문제 내용이 맞는지**는 못 걸러요. 그래서 처음엔 사람이 확인해요.
- **용량 보호**: 독해 파일 하나가 3MB 를 넘으면 `inbox-pull` 이 더 넣지 않고 로그로 알려요(고등 독해 기준 대략 한두 달). 그때 파일을 월별로 나누는 작업이 필요해요.
- **Claude 예약 작업과 같이 쓸 때**: 둘 다 독해 파일 끝에 줄을 붙여서 동시에 돌면 충돌할 수 있어요. Gemini 로 갈아탈 거면 Claude 예약 작업을 끄는 걸 권해요(어휘·문법 자동 생성 `edu-english-bank-grow` 는 그대로 돌아요).
- **검수(v=1 → ok/drop)** 는 이 방식에 없어요. Gemini 가 올리는 독해는 올릴 때부터 검수 통과(v=2) 로 들어가요. 어휘·문법 검수까지 Gemini 로 하려면 별도로 만들어야 해요.
- **끄는 방법**: Variables 에서 `INBOX_REPO` 를 지우면 바로 멈춰요. 토큰은 GitHub 에서 언제든 폐기할 수 있어요.
