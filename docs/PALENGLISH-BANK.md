# PAL English 문제은행 연결 (문제지 편집기 › 문제은행 › 영어)

PAL 아카데미 문제지에서 **문제은행** 버튼을 누르면 위쪽 탭에서 `수학 (PAL Math)` / `영어 (PAL English)` 를 고를 수 있어요. 문제지 과목이 "영어"이면 영어가 먼저 열려요.
외부 서버·API 없이 **사이트에 들어 있는 JSON 파일**을 읽어요.

## 파일 위치
- `palacademy/data/palenglish-bank.json` ← 이 파일을 PAL English 문제은행으로 바꿔 넣으세요. (지금은 12문항짜리 **예시**가 들어 있어요 — `"sample": true` 인 문항은 화면에 "예시"로 표시돼요)
- 문제가 많으면 `"parts": ["palenglish-bank-2.json", ...]` 로 나눠 같은 폴더에 두세요 (각 파일은 `{ "questions": [...] }`).
- 파일을 바꾼 뒤에는 `npm run check` 만 돌려 보면 돼요(별도 빌드 없음). 급하면 문제은행 창의 **JSON 파일 불러오기**로 그 창에서만 임시로 써 볼 수 있어요.

## 형식
```json
{ "name": "PAL English", "version": 1, "parts": [],
  "questions": [
    { "id": "e0001", "level": "middle", "grade": 2, "area": "문법", "unit": "현재완료", "tier": 2,
      "kind": "choice", "passage": "", "stem": "다음 빈칸에 알맞은 말을 고르시오.\nI have ____ this movie.",
      "choices": ["see", "saw", "seen", "seeing"], "answer": "3", "solution": "have + 과거분사" }
  ] }
```
| 칸 | 설명 |
|---|---|
| `id` | 문항 고유값(필수 권장 · 같은 문제를 문제지에 두 번 넣지 않게 확인하는 데 써요) |
| `level` / `grade` | `elementary`(초) · `middle`(중) · `high`(고) / 학년 숫자 |
| `area` | 어휘 · 문법 · 독해 · 듣기 · 쓰기 · 기타 |
| `unit` | 단원 이름(자유 글) — 단원 칸 목록이 여기서 만들어져요 |
| `tier` | 난이도 1~5 (기본 · 표준 · 심화 · 최상 · 킬러) |
| `kind` | `choice`(객관식) · `short`(단답형) · `essay`(서술형) |
| `passage` | 독해 지문(있으면 문제 위에 같이 들어가요) |
| `stem` / `choices` | 물음 / 보기(객관식만, 번호는 자동) |
| `answer` | 객관식은 **번호**(1부터, 여럿이면 `"1,3"`), 단답·서술은 글 |
| `solution` | 풀이·해설(선택) |

HTML 은 쓰지 않아요(글자만, 줄바꿈 `\n` 가능). 한 번에 문제지에 넣을 때 정답·풀이도 함께 들어가요.
