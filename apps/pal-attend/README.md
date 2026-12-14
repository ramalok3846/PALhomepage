# PALAttend 출결 앱 (안드로이드 APK)

입구 태블릿용 출결 앱이에요. 화면은 라이브 사이트(`https://www.ramalok.kr/palacademy/?mode=attend`)를 그대로 열고, 네이티브로는 아래 세 가지를 요청해요 (`apps/native/PalNativePlugin.java`).
- 알림 허용(안드로이드 13+ 허용 창) · 배터리 최적화 제외 · **앱 고정(화면 고정)** + 화면 켜 두기

`main`/브랜치에 push 하면 GitHub Actions 의 **pal-attend-app** 이 APK 를 만들어요 (Artifacts > PAL-attend-android, main 은 릴리스 `pal-attend-latest`).
받은 APK 를 파일 호스팅에 올리고, PAL 아카데미 › 출결 · 학부모 › 시스템 관리자 › “출결 앱 APK 주소(https)”에 넣으면 앱 받기 창에서 내려받을 수 있어요.

> 아직 Actions 에서 실제로 빌드해 보지 못했어요. 첫 실행에서 실패하면 로그를 알려 주세요. 앱 아이콘은 기본 아이콘이에요(`palacademy/img/attend-512.png` 를 `@capacitor/assets` 로 넣으면 바꿀 수 있어요).
> 로그인 팝업(Google 로그인)이 WebView 에서 막히면 PAL 계정(이메일) 로그인을 쓰거나 PWA 로 설치하세요.
