# PAL 로고 · 파비콘

## 파일
- `brand/pal-logo.svg` (마크+PAL, 남색·투명) · `brand/pal-logo-white.svg` (흰색·투명) · `brand/pal-logo-on-white.svg` / `brand/pal-logo-on-navy.svg` (바탕 포함)
- `brand/pal-mark.svg` · `brand/pal-mark-white.svg` (마크만)
- `favicon.svg` (남색 둥근 바탕 + 흰 마크). 예전 `favicon.png` · `favicon-16/32/192/512.png` · `favicon.ico` 는 그대로 남겨 뒀어요. (`favicon2.png` 는 지웠고 apple-touch-icon 은 `favicon-192.png`)
- 모두 벡터(SVG)이고 글자(PAL)도 도형이라 폰트 없이도 같게 보이고 아무리 키워도 깨지지 않아요. 로고 모양은 A 스타일(원본 손그림 모양 그대로, 각진 끝).

## 적용 시각 (2026-12-16 17:00 KST)
`js/pal-brand.js` 의 `AT` 시각이 되면 모든 PAL 페이지가 새 로고로 바뀌어요(`js/pal-analytics.js` 가 모든 페이지에 불러오고, 관리자·콘솔·홈은 직접 불러와요).
- 파비콘: `/favicon.svg` 를 첫 번째 아이콘으로, 예전 png 는 `alternate icon` 으로.
- 로고 칸(`.mark` · `.ax-mark` 안의 "P" 글자, PALbrowser 의 아이콘): 새 마크로 덮어요(`css/pal-brand.css`). 관리자가 직접 올린 로고 이미지(`.mark-img`)가 있으면 그대로 둬요.
- 열어 둔 페이지는 새로 고침 없이 그 시각에 바뀌어요.
- 미리보기·비교: 주소 뒤 `?brand=new` / `?brand=old` (이 탭에서만 기억).
- 서비스 자체 아이콘을 파비콘으로 쓰려면 그 페이지의 `<link rel="icon" … data-own-icon>` 에 `data-own-icon` 을 붙여요(예: `/palplace/`). `pal-brand.js` 가 그 파비콘은 PAL 아이콘으로 덮어쓰지 않아요. 화면 안 PAL 로고는 `/brand/pal-logo.svg` 를 그대로 참조해서 홈페이지 로고를 따라가요.
- 서비스마다 따로 가진 로고(PAL Design, 비례식당, PurpleTalk 등 자체 아이콘)는 그대로예요. 각 서비스에서 따로 바꿔야 해요.
- 적용 후 정리: 시각이 지나면 `pal-brand.js` 의 분기를 없애고 각 페이지에 `<link rel="icon" type="image/svg+xml" href="/favicon.svg">` 를 직접 넣어도 돼요.

## 안내
공지 `new-logo`(관리자 > 통합 공지에서 고칠 수 있음) · 연말 정리 페이지 `/test` 의 "새 로고로 바뀌어요" 구역(구 로고/신 로고 비교).
