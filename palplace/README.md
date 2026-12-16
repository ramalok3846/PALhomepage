# PALplace
PAL플레이스 — 리뷰/장소 정보 서비스(초안). `index.html` 을 열면 동작해요(빌드 없음). 계획은 `docs/ROADMAP.md`.

- 설치형 웹앱(PWA) + 서비스 워커(오프라인): `manifest.webmanifest`, `sw.js` (https 또는 localhost 에서 동작)
- 로컬 확인: `python3 -m http.server 8800` → http://localhost:8800/
- EXE · APK 는 PAL 홈페이지 저장소(`apps/pal-desktop`, `apps/pal-place`)에서 GitHub Actions 로 만들어요.
