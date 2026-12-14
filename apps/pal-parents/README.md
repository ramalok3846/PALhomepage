# PAL edu 패런츠 앱 (안드로이드 · 아이폰)

학부모 앱의 화면은 저장소의 `palparents/`(웹앱, https://www.ramalok.kr/palparents/)를 그대로 써요.
이 폴더는 그 화면을 Capacitor 로 감싸서 안드로이드 APK 와 아이폰 앱을 만드는 곳이에요.
데이터는 `https://www.ramalok.kr/api/pal-parents` 에서 가져와요. (안 되면 palhomepage.vercel.app 으로 다시 시도)

## APK 받기
- `palparents/` 나 이 폴더를 고쳐서 push 하면 GitHub Actions 의 **pal-parents-app** 이 APK 를 만들어요.
- 결과: Actions 실행 화면 아래 **Artifacts > PAL-parents-android**
- main 에 올라가면 릴리스 **pal-parents-latest** 에도 최신 APK 가 올라가요.
- 저장소가 비공개라서 GitHub 에 로그인한 사람만 받을 수 있어요. 학부모에게는 APK 파일을 따로 전달하세요.
- 설치: 휴대폰에서 APK 열기 → '출처를 알 수 없는 앱' 허용 → 설치.

## 정식 서명 (권장)
Secrets 가 없으면 매번 다른 디버그 키로 서명돼서, 새 버전을 깔 때 예전 앱을 지워야 할 수 있어요.
한 번만 키를 만들어 Secrets 에 넣어 두면 계속 같은 서명으로 업데이트돼요.

```bash
keytool -genkeypair -v -keystore pal.keystore -alias palparents -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 pal.keystore   # 출력값을 PAL_KEYSTORE_BASE64 에
```
Secrets: `PAL_KEYSTORE_BASE64`, `PAL_KEYSTORE_PASSWORD`, `PAL_KEY_ALIAS`(palparents), `PAL_KEY_PASSWORD`(선택).
키 파일과 비밀번호는 잃어버리지 않게 따로 보관하세요. (저장소에는 넣지 않아요)

## 아이폰
- main 에 올라가거나 Actions 에서 직접 실행하면 macOS 에서 빌드해요.
- `PAL-parents-*-ios-simulator.zip`: Mac 시뮬레이터에서 실행해 보는 용도
- `PAL-parents-*-ios-unsigned.ipa`: 서명 안 한 앱. AltStore · Sideloadly 같은 도구로 본인 Apple ID 로 서명해서 깔 수 있어요.
- App Store · TestFlight 배포는 Apple Developer 계정(연 129,000원)과 서명 인증서가 있어야 해요.

## 내 컴퓨터에서 (Node 24 이상)
```bash
npm install
npm run android   # android/ 만들기 → Android Studio 로 열기: npx cap open android
npm run ios       # ios/ 만들기 (Mac + Xcode) → npx cap open ios
```
`android/` `ios/` `www/` 는 매번 새로 만들어서 저장소에 넣지 않아요. 앱 이름 · 아이디는 `capacitor.config.json`,
아이콘 · 시작 화면 그림은 `assets/`, 버전은 `package.json` 의 version 이에요.
