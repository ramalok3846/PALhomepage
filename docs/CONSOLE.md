# PAL 콘솔 (`/console`)

Firebase 콘솔처럼 PAL 서비스의 접속 통계·회원·데이터베이스·키를 보는 **관리자 전용** 화면이에요. 폴더: `pal-console/`

## 접속·권한
- 주소: `https://ramalok.kr/console` (미리보기 배포에서도 같은 경로)
- 로그인: **PAL SSO 팝업**(`PalSSO.login({popup:true})`). 홈페이지와 같은 Firebase Auth 세션·자동 로그아웃(관리자 세션 시간)을 그대로 써요.
- 입장 조건: RTDB `admins/{uid} === true`. 기능별 권한은 `adminRoles` 등급(`js/pal-roles.js`)을 따라요.

## 화면
| 화면 | 내용 | 필요한 권한 |
|---|---|---|
| 프로젝트 개요 · Analytics · 실시간 | 접속 추이(조회·방문자·앱별·화면별·유입·기기·시간대) | 관리자 |
| 앱 연결 | 앱 목록·연결 상태, 앱 추가(`consoleApps`) | 관리자 |
| Authentication | 회원 목록·상세·비활성·로그아웃·삭제 (`/api/admin-accounts` 재사용) | `accounts` |
| Realtime Database | 경로 탐색·값 편집·삭제·내보내기 | 전체 탐색은 최고관리자, 쓰기는 기존 규칙 |
| Firestore · Storage | 경로 조회 / 파일 목록 (읽기 전용 초안) | 보안 규칙 |
| 키 관리 | PAL API 키 발급·폐기(`apiKeys`), Firebase 웹 구성·앱별 구성 기록(`consoleKeys`) | `apikeys` (신규 권한) |
| 활동 로그 | `auditLog` | `roles` |

## 접속 기록 (`js/pal-analytics.js`)
- 서비스 페이지 `<head>` 에 `<script src="/js/pal-analytics.js" defer></script>` 한 줄. 홈·모바일·pal_monitor·poland-quiz·pal-canva·doraksil·birye-sikdang·jjedu-ms-canva 에 넣어 뒀어요.
- 저장: `analytics/ev/{YYYYMMDD(KST)}/{id}` = 시각·앱·경로·익명 방문ID(sessionStorage)·유입 도메인·기기·언어·화면 크기·(로그인 시) uid. 이름·이메일·IP·쿼리스트링은 저장하지 않아요.
- 앱 안 행동은 `PalAnalytics.event('이름')`.
- 한계: 하루 6,000건까지만 화면에 집계해요(초안). 트래픽이 늘면 서버 집계(일별 카운터)로 옮기세요.
- 외부 서비스(`/bbald_ai`, `/putreceipt`)는 해당 서비스 코드에 같은 스크립트를 넣어야 해요.

### 외부 서비스 연결 현황
| 서비스 | 저장소 | 연결 | 비고 |
|---|---|---|---|
| 빨드 AI (`/bbald_ai`) | `ramalok3846/bbald_ai` | ✅ 연결됨 | `public/index.html` `<head>`에 `<script src="/js/pal-analytics.js" defer></script>` 한 줄. 같은 `www.ramalok.kr` 주소 아래에서 서빙되므로 `/js/…` 경로가 그대로 통해요. 관리자 화면(`/bbald_ai/admin`)에는 넣지 않아요(기록 제외). |
| PaLMath (`/palmath`) | 이 저장소 `palmath/` 폴더 | 연결됨 | 공용 `js/pal-analytics.js` 가 첫 마디 `palmath` 로 자동 판별. 행동 이벤트(콘솔 > Analytics > 이벤트): `login-start` `login-done` `signup-start` `guest-start` `study-start` `study-card` `concept-done` `quiz-done` `practice-done` `exam-start` `exam-print` `exam-submit` `exam-code-join` `book-print` `suggestion` `donate` `omr-open` `omr-submit` `omr-result` `omr-graded` `student-login` `student-create` `org-create` `assign-create`. 데이터: 학습 기록 `palmath/users/{uid}/doc`, 단체 `palmath/orgs·students·stu·orgassign·codes·sub`, 기부 `palmath/donations`(관리자 검토)·`palmath/library`, 건의 `palmath/suggestions`, OMR `palmath/omr/{코드}` — 규칙은 루트 `database.rules.all.json` (게시 필요). 자체 관리 화면: `/palmath/admin/` |
| PurpleTalk (`/purpletalk`) | 이 저장소 `purpletalk/` 폴더 | 연결됨 | 공용 `js/pal-analytics.js` 가 첫 마디 `purpletalk` 로 자동 판별. 이벤트 `pt-open` `pt-send-*` `pt-call-*` `pt-space-create` `pt-group-create` `pt-open-create` `pt-cta-*`. 콘솔 > 앱 연결에서 앱 추가(`/purpletalk/`). 데이터는 `pt/` — 자세히는 `docs/PURPLETALK.md` |
| PAL 브라우저 (`/pal_browser`) | 이 저장소 `pal_browser/` 폴더 | 연결됨 | 공용 `js/pal-analytics.js` 가 첫 마디 `pal_browser` 로 자동 판별. 이벤트 `palbrowser-download-exe` · `palbrowser-download-apk` (다운로드 링크를 받은 횟수). 콘솔 > 앱 연결의 기본 앱이에요. 데이터베이스 규칙 변경은 없어요 |
| 푸트리시트 (`/putreceipt`) | 외부 | ⬜ 미연결 | 해당 서비스 `<head>`에 같은 한 줄을 넣으면 연결돼요. |

- 빨드 AI는 앱 이름 `bbald_ai` 로 기록돼요. 주소의 첫 마디(`/bbald_ai/…`)로 자동 판별(`js/pal-analytics.js`의 `APPS`).
- 앱 안 행동 이벤트(콘솔 > Analytics > 이벤트): `bbald-chat`(메시지 전송) · `bbald-image`(사진 첨부 전송) · `bbald-sticker`(스티커 보너스 받음).
- 빨드 AI 원본 주소(`bbald-origin.ramalok.kr`)는 직접 접속이 막혀 있어요(`BBALD_PROXY_SECRET`). 접속 기록은 항상 `www.ramalok.kr/bbald_ai` 로 들어온 방문만 쌓여요.
- 연결 확인: 콘솔 > **앱 연결** 에서 "빨드 AI" 카드가 **연결됨**(기록 있음)으로 바뀌면 정상이에요. "기록 없음"이면 ① `/bbald_ai/` 를 열어 한 번 방문(브라우저 '추적 안 함'을 끄고) ② Firebase 규칙(`analytics`)이 게시됐는지 확인하세요.
- 브라우저 '추적 안 함(DNT)'을 켠 방문자는 기록되지 않아요(의도된 동작).
- `poland-quiz/index.html` 은 zip 으로 교체하는 폴더라 교체 후 위 한 줄을 다시 넣어야 해요.

## PAL API 키
- 브라우저에서 `pal_live_…` 키를 만들고 **SHA-256 해시만** 저장해요(원문은 발급 때 한 번만 표시).
- 서버 검증(나중에 AI 연결 시): 받은 키를 해시 → `apiKeys/{id}/hash` 와 비교, `revoked`·`scopes`·`apps` 확인.
- Firebase **서비스 계정 비공개 키**는 콘솔에 저장하지 않아요(Firebase 콘솔에서 발급 → Vercel/Cloudflare 환경변수).

## 배포 후 해야 할 일
1. Firebase 콘솔 > Realtime Database > 규칙에 `database.rules.all.json` 다시 게시 (analytics · apiKeys · consoleKeys · consoleApps · 루트 읽기 규칙 추가됨)
2. 관리자 > 관리자 등급에서 키 발급을 맡길 사람에게 "PAL 콘솔 키 발급·관리" 권한 부여
3. (Firestore·Storage 화면을 쓰려면) 각 보안 규칙에 관리자 읽기 허용
