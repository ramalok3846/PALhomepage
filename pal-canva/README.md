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
