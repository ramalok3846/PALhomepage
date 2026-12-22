# PAL 로고 · 파비콘

## 파일
- `brand/pal-logo.svg` (마크+PAL, 남색·투명) · `brand/pal-logo-white.svg` (흰색·투명) · `brand/pal-logo-on-white.svg` / `brand/pal-logo-on-dark.svg` (바탕 포함)
- `brand/pal-mark.svg` · `brand/pal-mark-white.svg` (마크만)
- `favicon.svg` (남색 둥근 바탕 + 흰 마크). 예전 `favicon.png` · `favicon-16/32/192/512.png` · `favicon.ico` 는 그대로 남겨 뒀어요. (`favicon2.png` 는 지웠고 apple-touch-icon 은 `favicon-192.png`)
- 모두 벡터(SVG)이고 글자(PAL)도 도형이라 폰트 없이도 같게 보이고 아무리 키워도 깨지지 않아요. 로고 모양은 A 스타일(원본 손그림 모양 그대로, 각진 끝).

## 적용 시각 (2026-12-16 17:00 KST)
`js/pal-brand.js` 의 `AT` 시각이 되면 모든 PAL 페이지가 새 로고로 바뀌어요(`js/pal-analytics.js` 가 모든 페이지에 불러오고, 관리자·콘솔·홈은 직접 불러와요).
- 파비콘: `/favicon.svg` 를 첫 번째 아이콘으로, 예전 png 는 `alternate icon` 으로.
- 로고 칸(`.mark` · `.ax-mark` 안의 "P" 글자, PALbrowser 의 아이콘): 새 마크로 덮어요(`css/pal-brand.css`). 관리자가 직접 올린 로고 이미지(`.mark-img`)가 있으면 그대로 둬요.
- 열어 둔 페이지는 새로 고침 없이 그 시각에 바뀌어요.
- 미리보기·비교: 주소 뒤 `?brand=new` / `?brand=old` (이 탭에서만 기억).
- **서비스별 로고**: 서비스마다 그 서비스 색의 새 아이콘(`brand/svc/<서비스>.svg`, 홈 화면용 `<서비스>-180.png`)을 써요. 같은 시각에 탭 아이콘과 화면 속 로고(PALMath·PALEnglish·PurpleTalk·비례식당의 로고 그림, PAL Design의 "P" 칸, PAL 모니터·학부모 앱의 글자 로고 앞 마크)가 바뀌어요. 서비스 목록·색은 `js/pal-brand.js` 의 `SVC`, 아이콘 파일은 `brand/svc/`.
  - 설치형 앱 아이콘 PNG(PurpleTalk·도락실·학부모 앱)는 파일을 바로 새 것으로 바꿨어요(홈 화면에 추가할 때만 보여요).
  - 폴란드 퀴즈(zip 으로 갈아끼우는 폴더)는 파일을 건드리지 않고 스크립트로만 바꿔요. 빨드 AI·putreceipt 는 외부 서비스라 이 저장소에서 바꿀 수 없어요.
  - 서비스를 새로 만들면 `SVC` 목록과 `brand/svc/` 에 아이콘을 추가하고, 그 서비스 HTML 에 `pal-analytics.js` 나 `pal-brand.js` 를 넣어요.
- 서비스 자체 아이콘을 파비콘으로 쓰려면 그 페이지의 `<link rel="icon" … data-own-icon>` 에 `data-own-icon` 을 붙여요(예: `/palplace/`). `pal-brand.js` 가 그 파비콘은 PAL 아이콘으로 덮어쓰지 않아요. 화면 안 PAL 로고는 `/brand/pal-logo.svg` 를 그대로 참조해서 홈페이지 로고를 따라가요.
- 적용 후 정리: 시각이 지나면 `pal-brand.js` 의 분기를 없애고 각 페이지에 `<link rel="icon" type="image/svg+xml" href="/favicon.svg">` 를 직접 넣어도 돼요.

## 안내
공지 `new-logo`(관리자 > 통합 공지에서 고칠 수 있음) · 연말 정리 페이지 `/test` 의 "새 로고로 바뀌어요" 구역(구 로고/신 로고 비교).

## 적용 후 정리 (2026-12-16 저녁)
- 모든 HTML 의 기본 아이콘 링크를 `/favicon.png` 에서 `<link rel="icon" type="image/svg+xml" href="/favicon.svg">` 로 바꿨어요(png 파일은 그대로 보관). 홈 편집(관리자 > 홈 > 사이트 정보)의 파비콘 기본값도 `/favicon.svg` 예요. 파비콘을 따로 지정하면 그 값이 쓰이지만, 새 로고 적용 후에는 새 아이콘이 우선해요.
- 브라우저는 탭 아이콘을 오래 기억해요. 안 바뀌어 보이면 강력 새로 고침 후, 그래도 같으면 탭을 닫고 다시 열어야 할 수 있어요.
- 공지 `new-logo` 를 관리자에서 한 번이라도 저장했다면 저장된 문구가 기본 문구보다 우선해요. 새 문구로 되돌리려면 관리자 > 통합 공지 > 해당 공지 > "저장된 내용 지우고 기본으로".

## 관리자 '사이트 관리' (2026-12-16)
- 관리자 > 사이트 관리 (최고관리자 전용): 로고·파비콘 적용 방식(`settings/brand`: 시각 자동 / 지금 바로 새 로고 / 예전 유지), 연말 정리 `/test` 공개·구역 숨김·요약 문단(`settings/yearend`), 없는 주소 이동(`settings/redirects.list`, middleware·worker 가 404 일 때만 적용, 60초 캐시), 서비스 카드 연결 현황.
- 홈 서비스 카드 자동 추가: `npm run sync` 가 `js/connected-services.js`(config/site.json 의 서비스 주소 + 각 페이지 제목·설명·`brand/svc/*.svg`)를 만들고, 홈(PC·모바일)이 게시본에 없는 주소를 뒤에 자동으로 붙여요 (`settings/home.services.auto === false` 면 끔, 카드를 '숨김'으로 두면 다시 나타나지 않음). 홈 편집 > 바로가기 카드의 "연결된 서비스 가져오기" 버튼은 각 페이지를 읽어 카드로 추가해요.
- Firebase 규칙 변경 없음 (`settings/*` 공개 읽기 · 관리자 쓰기 그대로).

## 크리스마스 꾸미기 (2026-12-22 ~ 2027-01-31)
- 시안 8종: `brand/xmas/a~h.svg` (+ `-180.png` · `-512.png`) — A 보라+산타 모자 · B 밤하늘 · C 눈 쌓인 창 · D 빨강+금빛 별 · E 새해 불꽃 · F 트리 초록 · G 루돌프 뿔 · H 눈 쌓인 마크+사탕 지팡이. **마크 굵기·크기는 8종 모두 같아요**(favicon.svg 와 같은 scale 0.42, stroke 19.05).
- `js/pal-brand.js` 끝의 크리스마스 모듈이 기간·설정에 맞춰 켜요: 파비콘·홈 화면 아이콘 교체, 로고 칸(`.pal-newmark`)을 고른 시안 아이콘으로(`css/pal-xmas.css`), 눈 내리기(선택).
- 기본(설정 없음): 자동 · 시안은 날마다 A~H 를 돌려가며(`variant:'r'`) · 2026-12-22 00:00 ~ 2027-01-31 23:59(한국 시간) · 로고 칸 아이콘 켜짐 · 눈 꺼짐. 기간이 지나면 저절로 원래 아이콘으로 돌아와요(코드를 지우지 않아도 돼요).
- 관리자 > 사이트 관리 > 크리스마스(`settings/xmas`): 시안 선택 · 자동/항상 켜기/끄기 · 기간 · 모자 · 눈. 미리 보기: 주소 뒤에 `?xmas=a~h|off` (이 탭에서만).
- 서비스 폴더 자체의 로고(예: PALbrowser 안 이미지)는 바꾸지 않아요. 파비콘은 `data-own-icon` 이 붙은 페이지(PAL플레이스)를 빼고 모든 PAL 화면에 적용돼요.

## 홈 기본 화면 = 편집기 기본값 (2026-12)
- `site/index.html` · `mobile/index.html` 의 배너·`<main>`·푸터는 `js/landing-render.js` 의 `DEFAULT` 에서 `npm run sync` 가 자동으로 만들어요. 기본 화면을 바꾸려면 HTML 이 아니라 `DEFAULT` 를 고치고 sync 하세요. (정적 HTML 과 편집기 미리보기가 따로 놀던 문제를 없애요 — `npm run check` 가 어긋나면 알려 줘요.)

## 홈 화면 순서 자유 조정 (구역 "자리")
- 관리자 > 첫 화면 > 구역 목록에서 위아래로 옮겨 화면 순서를 정해요. 글·카드·단계·질문·버튼 구역 외에 **"맨 위 큰 화면 자리" · "큰 배너 자리" · "소개 영상 자리"** 를 넣어 같이 옮길 수 있어요(내용은 각자의 설정에서). 자리를 넣지 않으면 예전처럼 큰 화면이 맨 위, 배너는 "위치" 설정, 영상은 광고 설정의 위치를 따라요.
- 구현: `js/landing-render.js`(자리 구역 `data-ld-slot`), `js/landing.js`(큰 배너), `js/pal-promo.js`(영상).
