# PAL플레이스 앱 (안드로이드)

화면은 https://m.ramalok.kr/palplace/ (저장소의 `palplace/`)를 그대로 열어요. 앱 안에서도 서비스 워커(`palplace/sw.js`)가 화면을 저장해서 **인터넷이 없어도(비행기 모드) 열려요**. (처음 한 번은 인터넷 필요 — `www/index.html` 이 안내해요.)
아이폰(iOS)은 이번에 만들지 않아요. Windows 앱(EXE)은 `apps/pal-desktop`(PAL_APP=place)이에요.

## APK 받기
- `palplace/` 나 이 폴더를 고쳐서 push 하면 GitHub Actions **pal-place-app** 이 APK 를 만들어요 → Actions 실행 화면 아래 **Artifacts > PAL-place-android**
- main 에 올라가면 사이트(Firebase Storage `releases/apps/PAL-place.apk`)와 릴리스 **pal-place-latest** 에 올라가요. PAL플레이스 화면의 "앱 설치"에서 받을 수 있어요.
- 설치: 폰에서 APK 열기 → “출처를 알 수 없는 앱” 허용 → 설치.
- 정식 서명 키(Secrets `PAL_KEYSTORE_BASE64` 등)는 `apps/pal-parents/README.md` 와 같아요.

## 내 컴퓨터에서 (Node 24 이상)
```bash
npm install
npm run android   # android/ 만들기 → Android Studio 로 열기: npx cap open android
```
`android/` `www/` 는 매번 새로 만들어서 저장소에 넣지 않아요. 앱 이름·주소는 `capacitor.config.json`, 아이콘·시작 화면은 `assets/`(PAL플레이스 서비스 아이콘), 버전은 `package.json` 의 version 이에요.
