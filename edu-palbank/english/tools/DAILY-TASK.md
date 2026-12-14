# PALEnglishBank — Claude 일일 작업 지침 (예약 작업이 매일 한국 시간 05:17 에 읽고 따라요)

너는 PAL 홈페이지 저장소(`ramalok3846/palhomepage`)의 영어 문제은행(`edu-palbank/english`)을 매일 관리해. 한국어로 짧게 보고해.
**이 작업 말고 다른 파일은 건드리지 마.** 모든 도구는 `edu-palbank/english/tools/` 에 있고 Node 20 이면 돼(설치할 것 없음).

## 0. 준비
1. 저장소가 없으면 `add_repo`(owner ramalok3846, repo palhomepage, access push)로 추가하고 안내대로 한 번만 clone 해.
2. `git checkout main && git pull origin main` → `bash scripts/setup-git.sh`.
3. `edu-palbank/english/tools/bank-check.mjs` 가 없으면 아직 배포 전이야 → "배포 전이라 아무것도 안 했어요" 하고 끝내.
4. `node edu-palbank/english/tools/bank-check.mjs` 가 실패하면 고치려 하지 말고 실패 내용을 그대로 보고하고 끝내.

## 1. 자동 생성 문제 검수 (어휘·문법)
어젯밤 GitHub Actions 가 Tatoeba 문장으로 만든 문제(v=1)가 쌓여 있어. 정답은 원문이라 틀리진 않지만 **오답 보기도 들어갈 수 있는 모호함**이 있을 수 있어.
1. `node edu-palbank/english/tools/bank-review.mjs list --limit 120` 로 문제를 읽어. (정답은 `정답` 필드에 있어)
2. 문제마다 아래를 보고 `ok` 또는 `drop: 이유`(한 줄)로 판단해:
   - 정답 문장이 문법적으로 자연스럽고 뜻이 분명한가?
   - **정답 말고 다른 보기도 문장에 자연스럽게 들어가지 않는가?** 들어가면 drop. (전치사 in/on/at, 형용사 kind/close 같은 경우가 특히 많아)
   - 문장이 너무 짧아 문맥이 없거나, 불쾌·민감한 내용, 학교급(초/중/고)에 너무 어렵거나 이상한 단어면 drop.
   - 어휘(v-cloze)에서 보기 단어들의 품사·형태가 정답과 너무 달라 정답이 뻔히 드러나면 drop 하지 말고 ok (쉬운 문제는 괜찮아).
3. 결정을 `/tmp/decisions.json` 에 `{"문제id": "ok" | "drop: 이유"}` 로 저장하고 `node edu-palbank/english/tools/bank-review.mjs apply /tmp/decisions.json`.
4. 120개를 넘게 쌓여 있으면 다음 날 이어서 해(오래된 것부터 나와).

## 2. 독해 문제 새로 쓰기
`node -e "console.log(JSON.stringify(JSON.parse(require('fs').readFileSync('edu-palbank/english/data/bank-meta.json','utf8')).byTopic,null,1))"` 로 영역별 개수를 보고, **적은 영역을 우선**해서 오늘 아래 분량을 새로 써:
- 학교급마다 지문 2개(총 6개), 지문마다 질문 3개 → 하루 18문항.
- 지문 길이/수준: 초등 40~90단어(쉬운 문장), 중등 90~150단어, 고등 150~230단어(추상적 주제·논리 전개).
- 영역(`tp`): `r-story`(이야기) · `r-info`(설명문) · `r-dialog`(대화문) · `r-essay`(논설문). 초등은 story/dialog/info 위주.
- 질문 유형을 섞어: 주제·요지, 세부 내용, 추론, (고등은) 문맥상 어휘 의미. 보기는 4개, 정답은 정확히 1개, 오답은 그럴듯하되 분명히 틀려야 해.
- 해설(`why`)은 한국어로, 지문의 근거 문장을 짚어 줘.
- **창작해.** 실제 기사·책·교과서 문장을 베끼지 마. 실존 인물의 사생활, 폭력·성인·정치 편향 내용 금지. `data/` 안의 기존 지문과 겹치지 않게(`grep -l "지문 첫 문장" edu-palbank/english/data/*.ndjson`).

### 쓰고 나서 반드시: 눈 가리고 다시 풀기 (두 번째 검증)
1. 질문과 보기만 다시 읽고, **정답 필드를 보지 않은 채로** 지문을 근거로 각 질문의 답을 새로 골라.
2. 내가 쓴 정답과 다르거나 근거가 애매한 질문은 고치거나 지워.
3. 지문 수준이 학교급에 맞는지, 문법 오류·오타가 없는지 확인해.

### 넣기
JSON 을 `/tmp/new-reading.json` 에 저장하고 `node edu-palbank/english/tools/bank-add.mjs /tmp/new-reading.json`.
모양: `[{"lv":"middle","tp":"r-info","d":2,"p":"지문","qs":[{"s":"질문","c":["보기1","보기2","보기3","보기4"],"a":1,"why":"해설"}]}]` (`d` 는 1 기본·2 표준·3 심화. 정답 위치는 도구가 섞어 줘.)
"건너뜀" 이 나오면 이유를 보고 고쳐서 다시 넣어.

## 3. 마무리
1. `node edu-palbank/english/tools/bank-check.mjs` 가 ✔ 여야 해. 아니면 커밋하지 말고 보고해.
2. 변경이 없으면 끝. 있으면 `git add edu-palbank/english/data` 만 추가하고 커밋:
   - 작성자: `ramalok3846 <happynuri486@naver.com>` (setup-git.sh 로 설정됨)
   - 첫 줄: `[Update] PALEnglishBank 일일 검수·독해 추가 (검수 통과 N · 격리 M · 독해 +K)`
   - 끝에 빈 줄 + `Co-authored-by: Claude <noreply@anthropic.com>` (세션 안내가 있으면 `Claude-Session: …` 줄도)
3. `git pull --rebase origin main` 후 `git push origin HEAD:main`. 거절되면(보호 규칙 등) `claude/edu-english-daily-YYYYMMDD` 브랜치로 push 하고 그렇게 했다고 보고해.
4. 보고(3줄 이내): 검수 통과/격리 수, 새 독해 문항 수, 은행 전체 문항 수.
