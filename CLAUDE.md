# PAL 홈페이지 저장소 — Claude 작업 규칙

사용자(ramalok3846)는 한국어를 써요. 답변은 한국어로, 간결하게.

## 커밋 규칙 (중요)
커밋은 **ramalok3846 과 Claude 가 함께 한 것**으로 GitHub 에 보여야 해요.
- 작성자(author): `ramalok3846 <happynuri486@naver.com>`
  - 새 환경에서 처음 커밋하기 전에 한 번 실행: `bash scripts/setup-git.sh`
  - (직접: `git config user.name ramalok3846 && git config user.email happynuri486@naver.com`)
- 공동 작성자: 커밋 메시지 맨 끝에 빈 줄 + 아래 줄을 넣어요 (여러 줄 가능).
  ```
  Co-authored-by: Claude <noreply@anthropic.com>
  ```
  세션 안내(`Claude-Session: …`)가 따로 주어지면 그 줄도 같이 넣어요.
- 메시지 첫 줄 형식: `[Update] 요약` (앱 업데이트는 `[App-Update] v. X.Y.Z`)

## 브랜치 · 배포
- `main` → **Production** 배포(Vercel · Cloudflare). 그 외 모든 브랜치 → **Preview** 배포.
- 사용자가 요청하기 전에는 main 에 직접 올리지 않아요. (요청받으면 올려요)
- **Vercel(Hobby)은 작성자가 계정 주인(happynuri486@naver.com)이 아닌 커밋은 Production 배포를 막아요.**
  GitHub 도구로 PR을 '병합'하면 병합 커밋 작성자가 다른 계정으로 찍혀 배포가 안 돼요(2026-11-28, PR #26~#28).
  main 에 넣을 때는 작성자를 `ramalok3846 <happynuri486@naver.com>` 으로 둔 커밋이 main 끝에 오게 해요
  (예: 로컬에서 `git merge --no-ff` 후 push). 배포 확인: 사이트 HTML 의 `?v=` 버전 값이 바뀌었는지 봐요.

## 폴더 구조 (서비스별 폴더)
- `site/` 일반 도메인 페이지(홈·로그인·가입·약관·고객지원 등) / `admin/` 관리자 화면
- `pal_monitor/` · `poland-quiz/` · `pal-canva/` · `doraksil/`(도락실) · `birye-sikdang/`(비례식당) 서비스 폴더 (각 폴더에 index.html). `palmail/`(PAL Mail 화면 — 서버는 `lib/palmail-core.js`, 외부 메일 받기 Worker 는 `worker/palmail/`, 설정은 `docs/PALMAIL.md`). `putreceipt`·`bbald_ai` 는 외부 서비스(프록시)라 같은 이름의 폴더를 만들면 안 돼요.
- `css/` `js/` 공용 에셋, `api/` Vercel 서버 함수(얇은 래퍼), `lib/` 서버 핵심 로직(Vercel·Worker 공용: *-core.js, firebase-admin-node.js=Vercel용, firebase-rest.js=Worker용), `worker/` Cloudflare Worker, `config/site.json` 라우팅 원본, `scripts/` 도구, `docs/` 문서, `tools/` 개발 도구(배포 안 됨)
- `poland-quiz/` 는 사용자가 zip 으로 통째로 갈아끼우는 폴더예요. 구조를 바꾸지 않아요.

## 주소(라우트)를 바꿀 때
1. `config/site.json` 만 고쳐요 (페이지·옛 주소 이동·도메인·프록시).
2. `npm run sync` → vercel.json · middleware.js · worker/index.js · js/site-hosts.js 자동 생성
3. `npm run check` → 깨진 링크·라우트·호스팅 설정 점검 + 라우터 테스트 (CI도 같은 걸 돌려요)
- 도메인 4개: 일반 `ramalok.kr`·`palhomepage.vercel.app` / 관리자 `admin.ramalok.kr`·`adminpalhomepage.vercel.app`

## 개발·테스트
- `npm run dev` (포트 8765): 운영과 같은 라우터로 로컬 확인. 관리자 화면은 `/admin`.
- Firebase 규칙은 `database.rules.all.json` — 바꾸면 사용자가 콘솔에 다시 게시해야 하니 꼭 알려요.
- 비밀값(서비스 계정 키 등)은 코드에 넣지 않아요 (Vercel/Cloudflare 환경변수).

## 예정된 디자인 변경 (참고)
- **로고는 A 스타일 새 로고로 2026-12-16 17:00 KST 에 전체 적용돼요**(`docs/BRAND.md`, `js/pal-brand.js`). 아래는 그 전에 적어 둔 메모예요. **로고 디자인을 나중에 바꿀 예정이에요.** 로고·아이콘을 새로 그려 넣을 때는 한 곳에서 바꾸기 쉽게(공용 SVG·파일 하나) 두고, 여기저기 복사해 박아 넣지 않아요. (현재 PALbrowser 페이지 상단 로고, 파비콘, 자체 홍보 그림 등이 해당돼요.)
- **내 계정(`/account`)·홈페이지 등 화면 디자인도 수정할 예정이에요.** 관련 화면을 만질 때는 이 변경을 염두에 두고, 색·간격은 기존 토큰(CSS 변수)을 쓰고 개별 값을 하드코딩하지 않아요. 구체적인 방향은 사용자가 알려 주면 이 칸에 적어요.
