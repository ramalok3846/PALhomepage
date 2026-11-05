# 호스팅 · 배포 · 도메인 가이드

같은 저장소가 **Vercel**(주)과 **Cloudflare Workers**(보조/이중화)에 그대로 배포돼요.
주소 판단은 `config/site.json` 하나에서 정하고, `npm run sync` 가 두 호스팅의 설정을 자동으로 만들어요.

## 1. 브랜치 → 배포 환경
| 브랜치 | Vercel | Cloudflare |
|---|---|---|
| `main` | **Production** (ramalok.kr 등 도메인에 연결) | `wrangler deploy` (운영) |
| 그 외 모든 브랜치 | **Preview** (브랜치별 미리보기 주소) | `wrangler versions upload` (브랜치별 미리보기) |

- Vercel: Project → Settings → Git → **Production Branch = main** (이미 설정됨). 별도 작업 없이 푸시하면 자동 배포.
- Cloudflare 는 아래 둘 중 **하나만** 쓰세요.
  - (A) 대시보드 **Workers Builds**(Git 연결): Build 설정에서 `Deploy command` = `npx wrangler deploy`, `Non-production branch deploy command` = `npx wrangler versions upload`
  - (B) GitHub Actions(`.github/workflows/cloudflare.yml`): 저장소 Secrets 에 `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` 를 넣으면 자동 동작 (없으면 건너뜀)

## 2. 도메인 4개
| 역할 | 도메인 | 보이는 것 |
|---|---|---|
| 일반 | `ramalok.kr`, `www.ramalok.kr`, `palhomepage.vercel.app` | 홈페이지 + 서비스. `/admin` 은 404 |
| 관리자 | `admin.ramalok.kr`, `adminpalhomepage.vercel.app` | 관리자 화면만. 다른 주소는 짝이 되는 일반 도메인으로 이동 |

연결 방법
- **Vercel**: Project → Settings → Domains 에 위 5개를 모두 추가(같은 프로젝트). `adminpalhomepage.vercel.app` 이 이미 다른 프로젝트에 있으면 먼저 거기서 빼야 해요.
- **Cloudflare**: Worker → Settings → Domains & Routes 에 `ramalok.kr`, `www.ramalok.kr`, `admin.ramalok.kr` 를 Custom Domain 으로 추가. (`*.vercel.app` 은 Vercel 전용)
- **Firebase 인증**: 콘솔 → Authentication → 설정 → **승인된 도메인**에 `ramalok.kr`, `www.ramalok.kr`, `admin.ramalok.kr`, `palhomepage.vercel.app`, `adminpalhomepage.vercel.app` (Cloudflare workers.dev 주소를 쓰면 그것도) 를 추가해야 Google 로그인이 돼요.
- 도메인을 늘리거나 바꾸려면 `config/site.json` 의 `hosts` 를 고치고 `npm run sync`.

미리보기 배포(브랜치 주소)에서는 확인용으로 일반 주소에서도 `/admin` 이 열려요(로그인 + admins 등록 계정만 사용 가능). 운영(Production)에서는 닫혀요.

## 3. 환경변수 / 비밀값
| 이름 | 어디서 | 용도 |
|---|---|---|
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Vercel **와** Cloudflare | 계정 관리 · 요금 · 로그인 연동 서버 기능, 파일 다운로드 서명 |
| `FIREBASE_DATABASE_URL` (선택) | 둘 다 | 기본값: pal-inte-db 의 asia-southeast1 주소 |
| `TOSS_SECRET_KEY` / `STRIPE_SECRET_KEY` 등 | 둘 다 | 실제 카드 결제 연동 시(나중에) |

- Vercel: Project → Settings → Environment Variables (Production · Preview 둘 다 체크하면 미리보기에서도 서버 기능이 동작)
- Cloudflare: Worker → Settings → Variables and Secrets (비밀값은 **Secret** 으로)

## 4. 새 서비스(폴더) 붙이는 법
1. `서비스이름/` 폴더를 만들고 `index.html` 을 넣어요 (예: `poland-quiz/`, `pal_monitor/`).
2. `config/site.json` 의 `assetPrefixes` 에 `"/서비스이름/"` 을 추가하고, 대표 주소를 `pages.general` 에 추가 (`"/서비스이름": "/서비스이름/index.html"`).
   - 폴더 안 상대경로를 쓰는 앱이면 `slashDirs` 에도 추가(슬래시 없는 주소를 `/서비스이름/` 으로 맞춰줘요).
3. `npm run sync && npm run check`.
4. 홈페이지 서비스 카드는 관리자 → 사이트 설정 → "바로가기 카드"에서 추가해요.
- 외부 서비스(프록시)는 `proxies` 에 `"/이름": { "origin": "https://…" }` 로 추가해요. 같은 이름의 폴더는 만들지 마세요(`npm run check` 가 막아줘요).

## 5. 배포 전 자동 점검 (`npm run check`)
- 자동 생성 파일(vercel.json · middleware.js · worker/index.js · js/site-hosts.js)이 `config/site.json` 과 같은지
- 모든 주소가 가리키는 파일 존재 · 페이지 안의 깨진 내부 링크 없음 · Cloudflare 에 올라가면 안 되는 파일 제외 여부
- 도메인 4개의 라우터 테스트(Vercel/Worker 결과 일치) · Cloudflare Worker 시뮬레이션 테스트
- GitHub Actions `ci` 가 모든 푸시/PR 에서 같은 점검을 돌려요.

## 6. 문제 해결
- 배포 후 옛 화면이 보이면: 파일 주소에 버전(`?v=`)이 붙어 있어요. 새 배포 후 새로고침하세요.
- 관리자 도메인에서 일반 페이지가 열리지 않는 것은 정상이에요(짝이 되는 일반 도메인으로 이동).
- Cloudflare 에서 서버 기능(API)이 `server_misconfigured` 로 답하면 환경변수(위 3번)가 없는 거예요. (Vercel 과 같은 핵심 로직 `lib/*-core.js` 를 REST 어댑터 `lib/firebase-rest.js` 로 실행해요 — `npm run check` 의 Worker API 테스트가 가짜 Firebase 서버로 검증해요)
