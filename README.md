# PAL 홈페이지

PAL 통합 홈페이지(일반 + 관리자)와 서비스들을 담은 저장소예요. **Vercel 과 Cloudflare Workers 두 곳에 같은 코드로** 배포돼요.

## 도메인 4개와 역할
| 역할 | 주소 | 보이는 것 |
|---|---|---|
| 일반 | `ramalok.kr` (`www.ramalok.kr`) · `palhomepage.vercel.app` | 홈페이지와 서비스 (`/admin` 은 닫힘) |
| 관리자 | `admin.ramalok.kr` · `adminpalhomepage.vercel.app` | 관리자 화면만 (그 밖의 주소는 짝이 되는 일반 도메인으로 이동) |

## 배포
- `main` 브랜치 → **Production**, 그 외 브랜치 → **Preview** (Vercel 은 Git 연결로 자동, Cloudflare 는 `.github/workflows/cloudflare.yml` 또는 Workers Builds)
- 자세한 설정과 도메인 연결 방법: [`docs/HOSTING.md`](docs/HOSTING.md)

## 폴더 (서비스별)
```
site/          일반 도메인 페이지 (홈 · 로그인 · 가입 · 약관 · 개인정보 · 환불 · 고객지원 …)
admin/         관리자 화면
pal_monitor/   PAL모니터 서비스 (다운로드 · 사용설명서 · 버전 기록 · 이용약관)
pal_browser/   PALbrowser 소개 · 다운로드(로그인 필요) · 이용약관
poland-quiz/   폴란드 퀴즈 (서비스)
doraksil/      도락실 (서비스)
birye-sikdang/ PAL 비례식당 (서비스)
pal-canva/     PAL Canva (서비스)
tools/         개발 도구 (배포 안 됨)
css/ js/       공용 스타일·스크립트
api/           Vercel 서버 함수 (계정 관리 · 요금 · 로그인 연동 · 다운로드) — 얇은 래퍼
lib/           서버 핵심 로직 (Vercel·Cloudflare 공용)
worker/        Cloudflare Worker (같은 라우터 + 같은 API)
config/        site.json — 도메인·주소(라우트)의 단일 원본
scripts/       sync · check · route-test · dev-server
docs/          문서
old-page/      예전 화면 보관 (배포 안 됨)
```
외부 서비스 `putreceipt`, `bbald_ai` 는 프록시로 연결돼요(같은 이름의 폴더를 만들지 마세요).

## 자주 쓰는 명령
```bash
npm run dev      # 로컬 확인 (http://localhost:8765, 관리자 화면은 /admin)
npm run sync     # config/site.json → vercel.json · middleware.js · worker/index.js 갱신
npm run check    # 배포 전 점검 (깨진 링크 · 라우트 · 설정 · 라우터 테스트)
```
새 서비스를 붙일 때: 폴더를 만들고 `config/site.json` 의 `pages` / `assetPrefixes` 에 추가 → `npm run sync && npm run check`.

## 커밋
작성자 `ramalok3846` + 공동 작성자 `Claude` (GitHub 에 "ramalok3846 and claude" 로 표시). 설정: `bash scripts/setup-git.sh`
