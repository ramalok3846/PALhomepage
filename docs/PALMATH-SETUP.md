# PALMath — 직접 해 주셔야 하는 설정 (체크리스트)

코드는 모두 저장소에 들어 있어요. 아래는 **콘솔·GitHub 화면에서만 할 수 있는 설정**이에요. 하나라도 빠지면 해당 기능이 멈추거나 조용히 건너뛰어요.
(이 문서는 작업할 때마다 갱신돼요. 마지막 갱신: 2026-12-01 · PALMathBank 개편)

## 1. Firebase 콘솔 — 데이터베이스 규칙 다시 게시 (필수)

저장소의 `database.rules.all.json` 전체를 Firebase 콘솔 → Realtime Database → 규칙에 붙여 넣고 **게시**하세요.
이번에 `palmath` 아래에 추가된 규칙:

| 경로 | 읽기 | 쓰기 | 용도 |
| --- | --- | --- | --- |
| `palmath/qstats/{지문해시}` | 누구나 | 로그인한 사용자 (풀 때마다 `n`, `c` 를 1씩만 증가) | 문제별 정답률 |
| `palmath/bankx` | 누구나 | 아무도 (서버 관리자 권한만) | 서버가 몇 분마다 올리는 새 검증 문제 (실시간 피드) |
| `palmath/reports/{id}` | 관리자만 | 로그인한 사용자 (본인 uid 로 1건씩) | 문제 신고 — 서로 다른 3명이 신고하면 서버가 자동 격리 |

게시하지 않으면: 정답률이 쌓이지 않고, 문제은행 화면이 실시간 피드를 읽지 못해요(파일에 합쳐진 문제만 보여요).

## 2. GitHub — 저장소 설정 (필수)

저장소 **Settings** 에서:

1. **Actions → General → Workflow permissions** 를 **Read and write permissions** 로 바꾸고 저장.
2. **main 브랜치 보호 규칙**이 있다면, 6시간마다 도는 `palmath-bank-grow` 의 푸시(작성자 `ramalok3846`)를 허용하세요. (없으면 할 일 없음)

## 3. GitHub — Secrets (실시간 피드용, 필수)

**Settings → Secrets and variables → Actions → New repository secret** 에서 Vercel 환경변수와 **같은 값**으로 3개를 추가:

| 이름 | 값 |
| --- | --- |
| `FIREBASE_PROJECT_ID` | Firebase 프로젝트 ID |
| `FIREBASE_CLIENT_EMAIL` | 서비스 계정 이메일 |
| `FIREBASE_PRIVATE_KEY` | 서비스 계정 비공개 키 (`-----BEGIN PRIVATE KEY-----…`, 줄바꿈은 `\n` 이어도 돼요) |

없으면: `palmath-bank-live`(10분마다)가 새 문제를 만들고 검증만 하고 피드에 **올리지 못해요**(로그에 안내가 남아요). 이 경우에도 6시간마다 `palmath-bank-grow` 가 문제은행 파일을 늘려요.

## 4. 처음 한 번 수동 실행해서 확인

GitHub **Actions** 탭에서 아래를 각각 **Run workflow**:

1. `palmath-bank-live` — 초록색으로 끝나고 로그에 "실시간 피드에 N개 올렸어요"가 보이면 정상.
2. `palmath-bank-grow` — "변경이 있으면 main 에 커밋" 단계에서 커밋이 올라오면 정상.

문제가 있으면 로그의 `::warning::` / `::notice::` 줄을 보세요(규칙 미게시, 비밀값 없음 등을 알려 줘요).

## 5. 자동으로 돌아가는 것 (참고)

| 워크플로 | 주기 | 하는 일 |
| --- | --- | --- |
| `palmath-bank-live` | **하루 2번**(한국 11:17·23:17) | 모자란 칸에 새 문제 생성 → Python 독립 검증 → 통과분을 실시간 피드에 올림 (커밋·재배포 없음) |
| `palmath-bank-grow` | **하루 1번**(한국 04:23) | 피드의 문제를 `palmath/data/bank-*.ndjson` 에 합침 → **잘못된 문제 감시**(신고·정답률) → **은행 재검증**(문제가 아주 많아 매번 1/4 씩 돌아가며, 4번이면 전체 한 바퀴) → 모자란 칸 채우기 + **이용 기록·개인 맞춤 신호로 더 만들 단원 정하기** → 테스트 → main 커밋 → 피드 정리 |
| `palmath-bank-grow-personal` | **하루 1번**(한국 17:53) | 이용 통계·회원 학습 기록(합계 신호)으로 많이 쓰는·약한 단원을 더 만들어 `palmath/data` 에 커밋 (계속 채우기 grow와 같은 큐라 동시에 돌지 않아요) |
| `palmath-donation-verify` | **하루 1번**(한국 20:41) | 기부된 문제(RTDB `palmath/problemdon`)를 독립 검증(Python/sympy) → 결과(통과·사람 확인 대기·반려+이유)를 기부자에게 기록 → 통과분만 `palmath/data/bank-donated.ndjson` 에 추가·커밋 |

- **개인 맞춤 생성**(grow): 회원들의 학습 기록(`palmath/users/{uid}/doc`)을 서버 관리자 권한으로 읽어 **단원별 합계**(약한 회원 수·많이 푸는 회원 수)만 세고, 그 단원·쉬운 단계의 새 문제를 더 만들어요. 개인별 값은 어디에도 저장하지 않아요. 비밀값(3번)이 없으면 이 신호는 건너뛰어요. 개인별 추천은 문제은행 화면의 "나에게 맞는 문제 10개"가 내 기록으로 바로 골라 줘요.
- 목표: **단원 × 난이도 × 유형 칸마다 200문제**(난이도 1~3은 합쳐서 600). 한 칸에 후보를 600개쯤 써도 못 채우면 "생성기 한계"로 표시하고 건너뛰어요 — 새 문제 틀(템플릿)을 추가해야 늘어나는 칸이에요.
- 실행 간격은 하루 1~2번이에요(양보다 다양성). 문제는 같은 틀 반복(숫자만 다른 것)이 칸마다 `SIGCAP`(기본 8)개를 넘으면 더 만들지 않아요 → 서술형·문장형·창의·사고 문제가 고르게 늘어요.
- GitHub Actions 의 cron 은 최소 5분 간격이고 부하가 많으면 몇 분 늦어질 수 있어요. "초 단위 상시 실행"이 아니라 주기적인 연속 작업이에요.
- 커밋 작성자는 `ramalok3846 <happynuri486@naver.com>` 으로 고정돼 있어요(Vercel Hobby 가 작성자가 다르면 Production 배포를 막기 때문).
- 이번 개편으로 **새로 필요한 설정은 없어요**(규칙·비밀값 모두 기존 그대로). 문제 파일은 학년별 조각(`bank-{학교급}-{학년}.ndjson`)으로 바뀌었어요.

## 6. 직접 돌려 보기 (선택)

```bash
npm run palmath:grow        # 모자란 칸을 채우고 검증해서 은행에 덧붙이기 (sympy 필요: pip install sympy)
node palmath/tools/bank-coverage.mjs   # 단원 × 난이도 × 유형 칸별 문제 수 보기
npm run test:palmath-bank   # 무결성 시험
```

## 7. 잘못된 문제가 의심될 때 (격리 목록)

- 문제은행의 **문제 신고** 버튼으로 서로 다른 3명이 신고하거나, 30명 이상이 풀었는데 정답률이 5% 이하인 문제는 서버가 자동으로 `palmath/data/bank-quarantine.json` 에 올려 화면에서 숨기고 다시 합치지 않아요.
- 사람이 확인해서 문제가 없다면 그 파일에서 해당 지문 해시(16자리)를 지우고 커밋하세요.
- 6시간마다 은행 전체를 다시 검증하다가 **한 번에 2% 넘게** 빠지면(검증기·엔진 회귀 의심) 아무것도 바꾸지 않고 워크플로가 실패해요 — Actions 로그의 `::error::` 를 확인하세요.


## 문제 기부 (자동 검증) — 처음 한 번 해야 할 일
- **Firebase 규칙을 다시 게시해야 해요.** `database.rules.all.json` 에 `palmath/problemdon` 규칙이 추가됐어요(기부자는 자기 기부만 만들고 읽을 수 있고, `result` 는 서버만 적어요). 콘솔 → Realtime Database → 규칙에 붙여 넣고 게시.
- 검증 워크플로는 기존 비밀값(FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY)을 그대로 써요.
- 스팸 기부를 막는 제한(횟수)은 규칙으로는 걸지 못해요. 필요하면 관리자가 `palmath/problemdon` 에서 지우면 돼요.
- 다른 PAL 서비스에 같은 방식을 붙이는 법: `docs/PAL-BANK-FRAMEWORK.md`
