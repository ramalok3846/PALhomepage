# PAL Design (pal-canva)

브라우저에서 동작하는 디자인 에디터. 페이지마다 `폴더/index.html` 구조입니다.

| 경로 | 설명 |
|---|---|
| `/pal-canva/` | 소개(랜딩) |
| `/pal-canva/login/` | 로그인 · 회원가입 (이메일 / Google) |
| `/pal-canva/dashboard/` | 내 디자인 목록, 새 디자인, 템플릿 시작 |
| `/pal-canva/editor/?id=…` | 에디터 |
| `/pal-canva/share/?id=…` | 공유 링크 보기 (로그인 불필요) |

공용 코드는 `assets/` (css, js 모듈). 별도 빌드 없이 정적 파일로 동작합니다.

## 배포 전 한 번만 할 일
1. Firebase 콘솔 > Realtime Database > 규칙에 `database.rules.json`의 `pal_canva` 블록을 **병합**하세요. (없으면 저장/공유가 permission denied로 실패합니다)
2. Firebase Authentication > 승인된 도메인에 사이트 도메인이 있는지 확인하세요.

## 데이터
`pal_canva/meta/{uid}/{id}` 목록용 정보, `pal_canva/data/{uid}/{id}` 본문, `pal_canva/shared/{shareId}` 공유 사본.
이미지는 압축한 data URL로 본문에 저장되며 디자인 하나당 약 9MB까지 저장됩니다.


## 파일 가져오기

`assets/js/importers.js` — 전부 브라우저 안에서 처리합니다(서버 전송 없음).

| 형식 | 가져오는 방식 |
|---|---|
| HWPX · HWP 5.x | 글(문단)과 그림을 텍스트 상자/이미지로. 표·글상자는 줄 단위 글로 풀림. 암호·배포용 문서는 불가. **.hwp로 다시 저장은 불가** (PNG/PDF/JPG 내보내기) |
| DOCX | 문단(제목 크기·굵게·정렬)·표(줄 단위)·그림·쪽나눔 |
| PPTX | 슬라이드를 위치·크기 그대로 텍스트/도형/그림 요소로 |
| XLSX | 시트를 줄 단위 글로 (시트당 400줄) |
| PDF | 쪽마다 그림으로 (pdf.js, 최대 30쪽) |
| TXT · MD · CSV · HTML … | 문단 |
| 이미지 · SVG | 이미지 요소 |
| 오디오 · 비디오 | 미디어 요소 (4.5MB까지, 공유 링크에서 재생) |

옛 `.doc/.ppt/.xls`는 지원하지 않습니다.

## PRO 요금제 (테스트 모드)

- 화면: `/pal-canva/pricing/` · `/pal-canva/checkout/` · `/pal-canva/account/`
- **실제 결제가 없습니다.** 카드번호 `0000-0000-0000-0000`, 유효기간 `00/00`, CVC `000` 으로만 통과하고 카드 정보는 저장하지 않습니다. Google Pay 는 `environment: 'TEST'`.
- 1개월 무료체험(계정당 1회) → 이후 월 ₩9,900 (가상).
- 회원가입 기념 쿠폰 2장: PRO 템플릿 3회 무료 사용권 / 멤버십 3개월 무료 쿠폰. 첫 방문 때 자동 지급.
- 구독 상태는 `pal_canva/billing/{uid}` 에 저장되며 **클라이언트에서 쓰는 값**이라 실제 과금용으로는 쓸 수 없습니다. 진짜 결제를 붙일 때는 서버(웹훅)에서 검증하도록 바꿔야 해요.
- PRO 템플릿 목록: `assets/js/billing.js` 의 `PRO_TEMPLATE_IDS`.
- Firebase 규칙에 `billing` 항목이 필요합니다 (`database.rules.merged.json` 에 포함).
