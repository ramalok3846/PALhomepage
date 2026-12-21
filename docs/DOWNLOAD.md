# 파일 다운로드 (PALbrowser 등)

## 흐름
1. 페이지(`/pal_browser/download`)에서 PAL SSO 로그인 → 약관 동의(원형 체크 → 약관 3종을 끝까지 스크롤 → 동의) → 다운로드.
2. 동의하면 `users/{uid}/downloadConsent/pal_browser = { v: '2026-12-21', at }` 가 저장돼요.
3. `/api/download?file=이름` (Bearer 토큰)이 로그인·동의 기록·파일 존재를 확인하고, Firebase Storage 의 `releases/이름` 에 대한 **임시 서명 링크**(기본 60초)를 돌려줘요.
4. 화면은 링크로 자동 다운로드를 시작하고, "여기를 클릭하세요"(수동)와 남은 시간을 보여 줘요. 시간이 지나면 수동 링크 대신 "링크 갱신" 버튼이 나와요.
- `/api/download?status=pal_browser` 는 로그인 없이 파일 준비 여부를 알려 줘요(버튼의 "준비 중" 표시용).

## 해야 할 일
- Firebase Storage 의 `releases/` 에 `PALbrowserSetup.exe`, `PALbrowserSetup.apk`, `PALbrowser-update.zip` 업로드 (없으면 "준비 중" 안내가 나와요). 올리는 방법은 [PALBROWSER.md](PALBROWSER.md) (Actions `palbrowser-release`).
- 환경변수(Vercel · Cloudflare 둘 다): `FIREBASE_PROJECT_ID` `FIREBASE_CLIENT_EMAIL` `FIREBASE_PRIVATE_KEY` `FIREBASE_STORAGE_BUCKET`
- 유효시간 변경: 관리자 > 보안 > 다운로드 링크 유효시간 (`downloadConfig/ttlSec`, 10~600초). 규칙(`database.rules.all.json`) 게시 필요.
- 약관이 바뀌어 다시 동의받으려면 `lib/download-core.js` 의 `CONSENT_VERSION` 과 `pal_browser/download-page.js` 의 `CONSENT_V` 를 같이 올려요.

## 코드
`lib/download-core.js`(핵심) · `lib/gcs-sign.js`(V4 서명) · `api/download.js`(Vercel) · `lib/worker-api.mjs`(Worker). 테스트: `node scripts/worker-api-test.mjs`.

## PAL플레이스 앱 (Windows EXE · Android APK)
- 파일 이름: `PAL-place-setup.exe` (`pal-desktop-app` 워크플로, `apps/pal-desktop` 의 `PAL_APP=place`), `PAL-place.apk` (`pal-place-app` 워크플로, `apps/pal-place`, Capacitor). 아이폰은 만들지 않아요.
- main 에서 빌드되면 Firebase Storage `releases/apps/` 로 올라가고, `/api/download?file=<이름>&consent=<앱 이용약관 버전>`(로그인 없음)이 임시 링크를 줘요. 올라오기 전에는 "준비 중"으로 보여요. EXE 자동 업데이트는 `/api/app-update/place/…`.
- 화면: `palplace/` 의 "앱 설치" 창(설치 버튼을 누르면 앱 이용약관 동의로 봐요). APK 는 화면을 https://m.ramalok.kr/palplace/ 에서 불러오고 서비스 워커로 오프라인에서도 열려요.
