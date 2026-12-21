# PALbrowser 배포 · 무결성 검사 · 자동 업데이트

PALbrowser(Windows exe · Android apk)의 소개·다운로드·약관 페이지는 `pal_browser/`, 서버 쪽 다운로드 발급은 `lib/download-core.js` 예요.
이 문서는 **새 버전을 내는 방법**과 **설치된 앱이 서버와 주고받는 것**을 정리해요.

## 서버에 있는 것
| 무엇 | 어디 | 공개 여부 |
|---|---|---|
| 서명된 파일 목록 `release.json` + 서명 `release.sig` | 이 저장소 `pal_browser/` (사이트가 `/pal_browser/release.json` 으로 내보내요) | 공개 (해시와 버전만 있어요) |
| 설치 파일 `PALbrowserSetup.exe` · 앱 `PALbrowserSetup.apk` · 업데이트 패키지 `PALbrowser-update.zip` | Firebase Storage `releases/` | **로그인 + 약관 동의한 계정에만** 임시 링크(`/api/download`) |
| 이전 파일 백업 | Storage `releases/backup/` | 비공개 |

`release.json` 에는 버전, 파일 이름·크기·SHA-256, 약관 버전(`terms`), 변경 내용, 사용 중지한 버전(`revoked`), 설치 파일·APK·패키지의 해시가 들어 있어요. 과거 버전의 파일 해시도 계속 남겨서, 업데이트를 끈 사람도 계속 검증돼요.

## 설치된 앱이 하는 일
- **런처(`PALbrowserLauncher.exe`)** 가 바로가기의 대상이에요. 실행할 때마다 `release.json`+`release.sig` 를 받아 **서명을 확인**(앱에 내장한 공개키)하고, 설치 폴더 파일의 SHA-256을 목록과 비교해요. 같을 때만 `PALbrowser.exe` 를 열어요. 모르는 `.exe`·`.dll` 이 폴더에 있어도 막아요.
- 실행 중에는 런처와 앱이 서로·자기 파일을 5분마다 다시 확인해요. 앱을 직접 실행해도 앱이 같은 검사를 해요.
- 서버에 연결하지 못하면 **열지 않아요**(확인 불가). 서명이 맞지 않거나, 이전에 본 것보다 오래된 목록(serial)이면 거절해요(되돌리기 공격 방지).
- 손상되면 서버에서 `PALbrowser-update.zip` 을 받아(로그인 필요) 서명된 목록의 해시와 맞는지 확인하고, 새 파일이 모두 확인된 뒤에만 이전 파일을 지워요.
- 업데이트 방식(자동 / 알림만 / 사용 안 함)은 앱 설정에서 골라요. 어느 쪽이든 무결성 검사는 꺼지지 않아요.
- 업데이트·복구 파일은 로그인 토큰이 필요해요. 앱 설정 › 보안·업데이트 › "PAL 로그인 연결"이 `/pal_browser/app-auth` 를 열어 로그인 갱신 토큰을 받아 Windows 계정 암호화(DPAPI)로 보관해요. 약관 동의 기록이 없거나 버전이 다르면 서버가 403(`consent_required`)으로 막아요.
- **업데이트 후 첫 실행**에서는 설치할 때처럼 이용약관을 다시 확인·동의해야 써요(Windows 는 앱이, Android 는 연결 확인 + 약관 화면이 다시 나와요).
- Android 앱은 **열 때마다** ① 서명 인증서가 PAL 공식 인증서와 같은지, ② 서버의 서명된 목록을 받아 서명·되돌리기 확인, ③ 설치된 버전이 목록의 버전이면 APK 파일 SHA-256 비교를 해요. 하나라도 어긋나거나 인터넷으로 확인하지 못하면 실행하지 않아요(사용 중에는 30분마다 다시 확인, 이때 인터넷만 끊긴 경우는 막지 않아요). 설치는 시스템 설치 창을 거쳐요.

## 새 버전 내는 방법 (한 번에)
1. 빌드: `.\build-release.ps1` (PALbrowser 소스 폴더). `release\` 에 아래가 만들어져요.
   `PALbrowserSetup.exe` · `PALbrowserSetup.apk` · `PALbrowser-update.zip` · `release.json` · `release.sig`
   - 버전은 `version.txt`, 약관 버전은 `terms-version.txt`, 변경 내용은 `release-notes.txt`, 사용 중지할 버전은 `revoked.txt`(한 줄에 하나).
   - 서명 개인키 `keys\release-private.xml` 이 필요해요. **밖으로 내보내지 말고, 안전한 곳에 백업**하세요. 잃으면 새 키를 만들어 앱을 다시 배포해야 해요.
2. 이 저장소에 `pal_browser/release.json`, `pal_browser/release.sig` 를 넣고 main 에 올려요 (사이트가 바로 보여 줘요).
3. 파일 3개를 이 저장소의 **비공개 GitHub Release** 자산으로 올려요: `gh release create palbrowser-v2.1.0 PALbrowserSetup.exe PALbrowserSetup.apk PALbrowser-update.zip`
4. Actions > **palbrowser-release** 를 태그와 함께 실행해요. 서명된 목록과 해시가 다르면 올리지 않고, 올리기 전에 기존 파일을 `releases/backup/` 으로 복사해요.
- `/api/download?status=pal_browser` 로 세 파일의 "준비됨" 상태를 볼 수 있어요.

## 업데이트 내역 페이지
- `/pal_browser/changelog` 가 `pal_browser/changelog.json`(최신이 위)을 읽어 보여줘요. 새 버전을 낼 때 PALbrowser 소스 폴더의 `changelog.json` 맨 위에 항목(`version` · `date` · `title` · `notes`)을 추가하고 이 저장소 `pal_browser/changelog.json` 으로 복사해요. 앱의 설정 › 보안·업데이트 › "업데이트 내역" 이 `?v=<설치된 버전>` 으로 열어서 "내가 쓰는 버전"을 표시해요.
- `release-notes.txt`(앱 업데이트 창·다운로드 페이지의 "이번 버전 변경 내용")는 최신 항목의 `notes` 와 같게 맞춰요.

## 로고 · 앱 아이콘
- 로고 4종(기본 · 브라우저 창 · 스파크 · 나이트): `tools\make-logos.ps1` 이 `icons\` 에 `.ico` · `.svg` · `.png` 로 만들어요(빌드 때 자동 실행). 앱 파일 아이콘 · 설치 프로그램 · 런처 · 안드로이드 아이콘 · `brand/svc/pal_browser.svg` 모두 PAL 마크로 만든 같은 모양이에요.
- 앱은 4종을 exe 안에 넣어 두고, 설정 › 앱 아이콘에서 고르거나 서명된 목록의 `logo`(서버 기본값, 소스 폴더의 `logo.txt`)를 따라요. **열 때마다** 지금 아이콘이 맞는지 확인하고 바뀌었으면 바로가기 아이콘을 고친 뒤 앱을 한 번 다시 시작해요. 기본값을 바꾸려면 `logo.txt` 를 고치고 새 버전을 서명해서 올려요.

## 약관이 바뀌면
`terms-version.txt`(앱) · `lib/download-core.js` 의 `CONSENT_VERSION` · `pal_browser/download-page.js` 의 `CONSENT_V` 를 **같은 값**으로 올려요. 다운로드는 다시 동의해야 받을 수 있고, 설치된 앱은 새 약관에 동의할 때까지 쓸 수 없게 안내해요.

## 한계 (알아 두세요)
- 설치 파일·앱에 **코드 서명(Authenticode)** 이 아직 없어요. SmartScreen 경고가 뜰 수 있고, 같은 계정 권한의 악성 프로그램이 런처와 목록 확인을 함께 바꾸는 것은 막지 못해요. (Program Files 에 설치하면 일반 권한으로는 폴더를 바꿀 수 없어요)
- 서명 개인키가 유출되면 가짜 업데이트가 만들어질 수 있어요. 키는 빌드하는 PC 밖으로 내보내지 마세요.
- 로그인 갱신 토큰을 앱이 보관하므로, 공용 PC에서는 "PAL 로그인 연결"을 쓰지 마세요(설정에서 해제 가능).
