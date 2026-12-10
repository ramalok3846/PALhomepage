# PAL 자체 홍보(하우스 광고) · 소개 영상

> AdSense 광고(PC 홈 양옆·빨드 AI 전체화면)는 `js/pal-ads.js` · 관리자 > 광고가 따로 맡고, 이 문서의 자체 홍보는 `js/pal-promo.js` · 설정 키 `settings/promo` 예요. 서로 섞이지 않아요.

PAL 서비스끼리 서로 알리는 광고예요. 외부 광고·추적은 없어요. 광고에는 "광고" 표시가 붙어요.

| 위치 | 어디 | 동작 |
|---|---|---|
| 홈 상단 배너 | 홈(`/`, `m.` 홈 포함) | 4종이 6.5초마다 돌아가요. 닫으면 이 탭에서는 다시 안 나와요 |
| 홈 소개 영상 | 홈 배너(`.promo`) 아래 | 24초 MP4. 포스터만 먼저 보이고, 누를 때만 영상을 받아요 |
| 서비스 하단 슬롯 | PAL 모니터 · 폴란드 퀴즈 · 도락실 · 비례식당 · PALMath | 우하단(모바일은 하단) 작은 카드. 닫으면 그날은 안 나와요 |
| 서비스 전체화면 | 위와 같은 서비스 | 5초 뒤 "건너뛰기". 같은 사람에게 6시간에 한 번만. 닫은 뒤에 슬롯이 나와요 |

만 14세 미만 회원에게는 AdSense 와 같은 규칙(관리자 > 광고의 "만 14세 미만 숨기기", `settings/ads.hideMinor`)으로 숨겨요.

나오지 않는 곳: 로그인·가입·계정·요금제·고객지원·약관, 관리자·콘솔, PALbrowser 페이지, 메신저(PurpleTalk)·편집기(PAL Design)·쩨듀 캔바.

## 구성
- `js/pal-promo.js` 광고 소재(SVG)·표시 로직. `css/pal-promo.css` 스타일. `promo/pal-promo.mp4` · `promo/pal-promo.jpg` 영상과 포스터.
- 불러오기: `js/pal-analytics.js` 가 홈·위 서비스에서만 `pal-promo.js` 를 불러와요 (서비스 폴더에 따로 넣을 필요 없음 · poland-quiz 도 그대로).
- 켜기/끄기·횟수: 관리자 > 광고 > "PAL 자체 홍보" (`settings/promo`: enabled · home · video · slot · full · fullHours · skipSec). 설정을 못 읽으면 기본값으로 동작하고, 방문자 화면에는 최대 10분 뒤 반영돼요.
- 끄기(페이지 단위): `window.PAL_NO_ADS = true`.
- 클릭은 PAL 콘솔 통계에 `promo-click-<광고id>`, 영상 재생은 `promo-video-play` 로 남아요.
- 광고 추가·수정: `js/pal-promo.js` 의 `CR`(문구·주소)와 `ART`(그림). 서비스를 새로 넣을 때는 전체화면 대상 `FULL_APPS` 와 `pal-analytics.js` 의 주소 목록도 같이 고쳐요.
- 영상 다시 만들기: `node tools/promo-video/render.mjs` (장면은 `tools/promo-video/scene.html`, Playwright + ffmpeg 필요).

## 가볍게 하는 법
화면이 다 뜬 뒤(`load`+idle)에 불러와요 · 그림은 SVG(transform/opacity 만 움직임) · 화면에 안 보이면 멈춤 · "동작 줄이기" 설정이면 정지 · 영상은 클릭 전에는 받지 않음(약 0.4MB).
