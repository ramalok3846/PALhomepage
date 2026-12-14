# PALEnglish · PALEnglishBank (`/edu-palbank/english`)

초·중·고 맞춤 영어 학습 서비스 + **매일 새 문제가 쌓이는 문제은행**. PALMath/PALMathBank 와 같은 구조(정적 사이트 + PAL 통합 로그인 + Firebase RTDB)예요.

## 화면
`index`(소개·로그인·게스트) · `home`(기본 30단원·복습 알림) · `study`(단어 카드/핵심 정리/지문 → 연습) · `bank`(**PALEnglishBank** 조건 검색·풀기·오늘 추가분) · `words`(단어장·발음) · `review`(복습·오답노트) · `streak`(기록·배지)

## 데이터는 어디에 저장되나요?
**학습 기록(사용자별)** — PALMath 와 같은 방식
| 사용자 | 저장 위치 |
| --- | --- |
| 게스트 | 이 기기 `localStorage` 의 `edupalbank-en:v1:guest` 만 |
| PAL 로그인 | 기기 `localStorage` `edupalbank-en:v1:{uid}` + Realtime Database **`edupalbank/english/users/{uid}/doc`** = `{json, updatedAt, v}` (본인만 읽기·쓰기, 900KB 미만) |

**문제은행(모두 같은 데이터)** — 저장소 안 파일 `data/` (Firebase 아님)
- `bank-{elementary|middle|high}-{vocab|grammar|reading}.ndjson` : 한 줄에 문제 하나. 필드는 `tools/bank-io.mjs` 맨 위 설명 참고.
- `bank-quarantine.json` : 검수에서 빠진(화면에서 숨길) 문제 id · `bank-meta.json` : 화면용 집계(총계·날짜별 추가량).

## 매일 새 문제가 쌓이는 방법
| 언제(한국 시간) | 누가 | 무엇을 |
| --- | --- | --- |
| 03:17 | GitHub Actions `edu-english-bank-grow` | Tatoeba 영어 문장 + 단어 빈도표로 **어휘 빈칸·문법 빈칸** 자동 생성(하루 약 150~200문항, 검수 전 v=1) → main 커밋 |
| 05:17 | Claude 예약 작업 (`tools/DAILY-TASK.md`) | ① 자동 생성 문제를 읽고 모호한 것은 **격리**, 나머지는 **통과(v=2)** ② **독해 지문+문제 하루 18문항**을 새로 쓰고 눈 가리고 다시 풀어 검증 → main 커밋 |

- 어휘·문법 정답은 원문 그대로라 틀릴 수 없고, "다른 보기도 들어갈 수 있는지"는 Claude 가 검수해요. 화면에는 검수 전 문제에 '검수 전' 표시가 붙고, 기본은 **검수 통과분만** 보여요.
- 도구: `tools/bank-auto.mjs`(생성) · `bank-review.mjs`(검수) · `bank-add.mjs`(독해 추가) · `bank-check.mjs`(무결성) · `bank-seed.mjs`(처음 기본 218문항).

## 한계(솔직하게)
- 영어는 수학처럼 공식으로 정답을 증명할 수 없어요. 어휘·문법은 "원문 + Claude 검수", 독해는 "Claude 작성 + 눈 가리고 다시 풀기"예요. 그래서 오류 가능성이 0은 아니에요. 오답 신고·정답률 통계는 아직 없어요.
- 문법 자동 생성은 be동사·have/has·대명사·a/an·전치사만 해요. 시제·관계사 같은 구문 문제는 아직 자동으로 못 만들어요(기본 단원 `g-basic` 에 직접 쓴 문제만 있어요).
- 문장 출처 Tatoeba 는 CC BY 2.0 FR — 은행 화면 아래에 출처를 표시해요.
