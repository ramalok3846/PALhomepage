# Third-Party Notices (오픈소스 고지)

PAL은 아래에 나열된 오픈소스 소프트웨어의 도움을 받아 제작되었습니다. 각
구성 요소는 자체 라이선스 조건에 따라 자유롭게 사용·수정·재배포가 허용되는
소프트웨어이며, PAL은 해당 조건을 준수하여 이를 활용하고 있습니다. 각
라이선스의 정확한 원문은 해당 프로젝트의 공식 사이트 또는 저장소에서
확인하시기 바랍니다. 본 목록은 프로그램 업데이트에 따라 변경될 수
있습니다.

---

## PC판 (Python)

### Python
- **용도:** `main_client.py`, `auxiliary_server.py` 실행 환경
- **라이선스:** PSF License (Python Software Foundation License)
- **홈페이지:** https://www.python.org/

### Pillow
- **용도:** 화면 캡처 이미지 처리(인코딩/리사이즈)
- **라이선스:** HPND License (Historical Permission Notice and Disclaimer)
- **홈페이지:** https://python-pillow.org/

### pywin32
- **용도:** Windows 시스템 제어(전원, 레지스트리, 관리자 권한 실행 등)
- **라이선스:** PSF License / BSD 계열 라이선스
- **홈페이지:** https://github.com/mhammond/pywin32

### PyInstaller
- **용도:** PC판 exe 패키징(빌드 도구, 최종 실행 파일에는 부트로더만 포함)
- **라이선스:** GNU General Public License v2.0, 단 PyInstaller 자체가
  생성하는 부트로더 및 번들 코드에는 예외 조항이 적용되어 GPL이 최종
  사용자의 애플리케이션 코드로 전파(propagate)되지 않습니다.
- **홈페이지:** https://pyinstaller.org/

---

## 안드로이드판 (Kotlin)

### Kotlin
- **용도:** 안드로이드 메인/보조 앱 개발 언어
- **라이선스:** Apache License 2.0
- **홈페이지:** https://kotlinlang.org/

### AndroidX
- **용도:** 안드로이드 UI 및 시스템 API 호환 라이브러리
- **라이선스:** Apache License 2.0
- **홈페이지:** https://developer.android.com/jetpack/androidx

### Gradle
- **용도:** 안드로이드 앱 빌드 시스템
- **라이선스:** Apache License 2.0
- **홈페이지:** https://gradle.org/

---

## 라이선스 원문 요약

### Apache License 2.0
사용, 복제, 배포, 수정을 널리 허용하되, 원 저작권 및 라이선스 고지를
유지할 것을 요구하는 permissive 라이선스입니다. 특허 관련 조항이 포함되어
있습니다.

### PSF License
Python Software Foundation이 배포하는 permissive 라이선스로, BSD 라이선스와
유사하게 자유로운 사용·재배포를 허용합니다.

### HPND License
BSD 계열의 permissive 라이선스로, 저작권 고지 유지를 조건으로 자유로운
사용을 허용합니다.

### GNU General Public License v2.0 (+ PyInstaller 예외)
GPL v2는 원칙적으로 파생 저작물에 대해서도 소스 코드 공개를 요구하는
copyleft 라이선스이지만, PyInstaller 프로젝트는 부트로더 코드에 한해
별도의 예외 조항을 두어, PyInstaller로 패키징된 애플리케이션 자체는 GPL의
적용을 받지 않도록 하고 있습니다.

---

## 고지 및 문의

위 오픈소스 라이선스와 관련하여 정정 요청이나 문의사항이 있으시면
[고객지원 페이지](/support)를 통해 연락해 주세요.

---

관련 문서: [LICENSE.md](/LICENSE.md) · [COPYRIGHT.md](/COPYRIGHT.md) · [저작권 안내 페이지](/license)
