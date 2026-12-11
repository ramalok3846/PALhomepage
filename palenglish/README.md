# PALEnglish (`/palenglish`)

초·중·고 맞춤 영어 학습 서비스. PALMath 와 **같은 구조**(정적 사이트 + PAL 통합 로그인 + Firebase Realtime Database)로 만들었어요. 모든 링크는 상대 경로예요.

## 화면
`index`(소개·로그인·게스트) · `home`(단원 고르기·복습 알림) · `study`(단어 카드/핵심 정리/지문 → 연습) · `words`(단어장·발음 듣기) · `review`(복습·오답노트) · `streak`(기록·배지)

## 데이터는 어디에 저장되나요? (PALMath 와 동일한 방식)
| 사용자 | 저장 위치 |
| --- | --- |
| 게스트 | 이 기기 `localStorage` 의 `palenglish:v1:guest` 만 |
| PAL 로그인 | ① 이 기기 `localStorage` `palenglish:v1:{uid}` + ② Realtime Database **`palenglish/users/{uid}/doc`** = `{ json, updatedAt, v }` |

- `json` 은 학습 기록 한 덩어리(진도·단어 숙련·오답·스트릭·XP)를 문자열로 만든 것이에요 (`js/store.js`).
- 저장은 풀 때마다 1.5초 뒤(단원을 마치면 즉시), 페이지를 떠날 때도 해요. 800KB 가 넘으면 올리지 않아요.
- 로그인하면 기기 기록과 클라우드 기록 중 **더 최근 것**을 기준으로 합치고, 오답은 합집합이에요. 게스트 기록은 첫 로그인 때 한 번 계정으로 가져와요.
- 규칙: 루트 `database.rules.all.json` 의 `palenglish` 노드 — 본인(`auth.uid === $uid`)만 읽고 쓸 수 있고, `doc` 은 900KB 미만의 문자열만 허용해요. 그 밖의 경로는 모두 막혀 있어요. **규칙을 바꿨으니 Firebase 콘솔에 다시 게시해야 해요.**
- PALMath 와 달리 학생 코드 로그인·단체(org)·문제 통계(qstats)·건의함은 아직 없어요.

## 구조
- `js/content.js` 학습 내용(단계 3 × 어휘 5·문법 3·독해 2 = 30개 단원). 단원 `id` 는 기록의 키라서 바꾸지 않아요.
- `js/engine.js` 단원 → 문제(뜻 고르기·영단어 고르기·빈칸·직접 쓰기·문법·독해). 약한 단어를 먼저 내요.
- `js/store.js` 기록 저장(위 표) · Leitner 복습(1·3·7·14·30일) · 배지 · `js/db.js` Realtime DB 도우미 · `js/app.js` 로그인·내비·문제 카드·연습 진행기.
- 발음 듣기는 브라우저 음성합성(`speechSynthesis`)을 써요.

## 단원 추가하는 법
`js/content.js` 에 `vocab(...)` / `grammar(...)` / `reading(...)` 한 줄을 추가하면 홈·단어장·기록에 자동으로 나와요. 어휘 예문은 단어가 그대로 들어 있어야 빈칸 문제가 나와요(없으면 건너뛰고 다른 유형으로 나와요).
