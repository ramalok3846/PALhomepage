# GitHub Actions 사용량 줄이기 — 같이 쓰는 메모 (사람 + Claude 모두 편집)

> **쓰는 법**: 이 파일은 `ramalok3846`과 Claude가 같이 고쳐요. 결정하면 `[ ]` 를 `[x]` 로 바꾸고, 한 줄 메모를 남겨 주세요. 새 아이디어는 맨 아래 “메모”에 적으면 돼요. Claude 는 이 파일을 읽고 체크된 항목을 반영해요.
> 비밀값(키 · 비밀번호)은 이 파일에 쓰지 마세요.

마지막 수정: 2026-12-14 (Claude)

---

## 1. 지금 상황

- 무료 요금제 · 비공개 저장소 한도: **한 달 2,000분** (리눅스 ×1, 윈도우 ×2, macOS ×10). 매달 결제 주기에 맞춰 0 으로 초기화돼요 (정확한 날짜: GitHub › Settings › Billing and licensing › Usage).
- 2026-12-14 한도가 차서 모든 작업이 시작하자마자 실패했어요 (“recent account payments have failed or your spending limit needs to be increased”).
- 그래서 **저장소를 임시로 공개(Public)** 로 바꿨고(공개 저장소는 Actions 무료), 팔 어텐드 워크플로를 다시 돌렸어요.
- 결과: `pal-attend-app` 성공, `pal-desktop-app`/`pal-parents-app` 진행 · 성공. 사이트 `/api/download?status=pal_apps` 에 APK 2개 + 출결 EXE 가 올라온 것 확인. (학부모 EXE 이름 오류는 2026-12-14 에 고침 → main 에 합쳐진 뒤 다시 돌려야 올라가요)

### 12월 1일 이후 사용량 (실행 기록으로 추정 · 실제 청구는 더 커요)

| 워크플로 | 언제 도나 | 횟수 | 시간 |
|---|---|---|---|
| `palmath-bank-grow` | 2시간마다 자동 | 약 24 | 약 580분 |
| `cloudflare` | **모든 브랜치** push 마다 | 173 | 약 450분 |
| `palmath-bank-grow-personal` | 2시간마다 자동 | 약 25 | 약 200분 |
| `ci` | **모든 브랜치** push 마다 | 173 | 약 90분 |
| `palmath-bank-live` | 10분마다 자동 | 24 | 약 33분 |
| 앱 빌드(`pal-*-app`) | main push · 수동 | 일부 | 약 35분 (iOS 는 macOS ×10) |

---

## 2. 줄이는 방법 (결정해 주세요)

### A. 저장소 공개 여부
- [ ] **계속 공개** — Actions 무료 무제한. 단, 소스 코드 전체와 Actions 로그가 모두 공개돼요 (아래 “공개 점검” 참고).
- [ ] **다시 비공개로** — 아래 B~D 를 먼저 적용해서 한도 안에서 쓰기
- 결정/메모: 

### B. `cloudflare` · `ci` 는 main 과 PR 에서만 (권장, 제일 효과 큼)
지금은 모든 브랜치 push 마다 돌아요 (이번 달 173회 × 2개).
- [x] 적용(2026-12-14): `ci` · `cloudflare` 의 `on.push.branches` 를 `['main']` 으로 (ci 는 PR 도 유지, 둘 다 수동 실행 `workflow_dispatch` 가능). 브랜치 미리 점검은 로컬 `npm run check`.
- 메모: 브랜치 미리보기(Preview) 배포는 Vercel/Cloudflare Git 연결이 따로 해 주는 것이 있으면 그쪽을 쓰고, 이 워크플로의 미리보기는 수동 실행으로만 돼요.

### C. 학부모 앱 iOS 빌드는 수동으로만
main push 마다 macOS(×10)에서 돌아서 사용 시간을 크게 써요.
- [ ] 적용: `pal-parents-app.yml` 의 `ios` 작업을 `workflow_dispatch`(수동 실행)일 때만
- 메모: 

### D. 문제은행 자동 생성 주기 늘리기 (`palmath-bank-grow*`, `palmath-bank-live`)
지금: grow / grow-personal 각각 2시간마다, live 10분마다. (문제은행이 채워지는 속도가 달라져요)
- [ ] grow: 2시간 → ___ 시간마다
- [ ] grow-personal: 2시간 → ___ 시간마다
- [ ] live: 10분 → ___ 분마다 (또는 끄기)
- 메모: 

### E. 그 밖의 절약
- [ ] 같은 브랜치에서 새 push 가 오면 이전 실행 취소(`concurrency`) — 이미 앱 빌드 3개는 적용됨, `ci`/`cloudflare` 도?
- [ ] 변경 파일이 관련 없으면 건너뛰기(`paths`) — `ci`/`cloudflare` 에 추가?
- [ ] Actions 사용 한도(Spending limit)를 소액으로 올려서 한도 초과 때 멈추지 않게
- 메모: 

---

## 3. 공개 점검 (임시 공개 동안)

저장소가 공개되어 있는 동안 아래가 **누구에게나 보여요**. 되도록 짧게 공개하고, 끝나면 비공개로 되돌리세요 (Settings › General › Danger Zone › Change visibility).

- [x] 비밀키 · 서비스 계정 키 · 토큰이 코드에 들어 있는지 검색 → **없음** (Secrets 는 공개돼도 안 보여요)
- [x] Firebase 웹 `apiKey` (`AIza…`)와 DB 주소는 코드에 있어요 — 웹 앱용 공개 키라 원래 노출되는 값이고, 보호는 `database.rules.all.json` 규칙이 해요. (필요하면 Google Cloud 콘솔 › API 키에서 **HTTP 리퍼러 제한**을 걸어 두면 더 안전해요)
- [ ] `private-assets/korail-lcd/` 에 이미지 원본이 있고, README 에는 “사이트에 배포되지 않아요 / 음원은 저작 허락 확인”이라고 돼 있어요. **저장소가 공개되면 파일 자체는 누구나 받을 수 있어요** → 공개를 오래 둘 거면 이 폴더를 빼거나 비공개로 돌려야 해요.
- [ ] 공개 기간 동안 만들어진 **릴리스(APK · EXE)** 는 누구나 받을 수 있어요 (원래 사이트에서 약관 동의 후 받게 하려던 것). 비공개로 돌리면 릴리스 다운로드는 다시 막혀요 — 사이트 다운로드(`/api/download`)는 Firebase Storage 에서 내려주니 계속 돼요.
- [ ] Actions 로그가 공개돼요 (Secrets 값은 자동으로 가려져요).
- 메모: 

---

## 4. 앱 파일이 사이트에 올라가는 길 (참고)

main 에서 워크플로가 돌면 → Firebase Storage `releases/apps/` 에 `PAL-parents.apk` · `PAL-attend.apk` · `PAL-parents-setup.exe` · `PAL-attend-setup.exe` 를 올려요 → 앱 받기 창이 `/api/download?status=pal_apps` 로 확인해 버튼을 켜요.
필요한 Secrets: `FIREBASE_CLIENT_EMAIL` · `FIREBASE_PRIVATE_KEY` · `FIREBASE_PROJECT_ID` · `FIREBASE_STORAGE_BUCKET` (모두 등록됨).

---

## 5. 메모 (자유롭게)

- 
