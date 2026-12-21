# PALbrowser 배포 · 무결성 검사 · 자동 업데이트

PALbrowser(Windows exe · Android apk)의 소개·다운로드·약관 페이지는 `pal_browser/`, 서버 쪽 다운로드 발급은 `lib/download-core.js` 예요.
이 문서는 **새 버전을 내는 방법**과 **설치된 앱이 서버와 주고받는 것**을 정리해요.

## 로그인 (PAL 로그인 필수 · 기기 연결)
앱(Windows · Android)과 설치 프로그램은 **PAL 로그인이 있어야** 열려요. 방식은 TV 앱 로그인처럼 "기기 연결"이에요.
1. 앱이 `POST /api/download (POST) {action:'link-start'}` 로 연결 코드(8자)와 비밀값을 받아 화면에 코드를 보여 주고, 브라우저로 `/pal_browser/link?code=…` 를 열어요.
2. 사용자가 그 페이지에서 PAL SSO 로그인(`/login`)을 하면 코드가 앱 화면의 것과 같은지 확인하고 **"이 기기 연결"** 을 눌러요 (`link-approve`).
3. 앱이 몇 초마다 `link-poll` 로 물어보고, 승인되면 1회용 커스텀 토큰을 받아 Firebase 로그인(refresh 토큰)으로 바꿔요. Windows 는 이 계정에서만 풀 수 있게 DPAPI 로, Android 는 Keystore(AES-GCM)로 암호화해 보관해요. 비밀번호는 앱이 보지 못하고, Google·2단계 인증도 브라우저에서 그대로 돼요.
4. 앱은 열 때마다 `session` 으로 계정 상태(비활성·만 14세 미만 동의 여부)와 요금제를 확인해요. 확인하지 못하면(오프라인 포함) 열지 않아요.
- 코드는 10분·1회용이고 비밀값은 해시로만 저장돼요. 서버 코드: `lib/pal-browser-core.js` (Vercel `api/pal-browser.js` · Worker 공용), 테스트는 `scripts/worker-api-test.mjs` 12번 구역.
- **Firebase 규칙 변경 없음**: 데이터는 `palBrowser/*`(links · users · feed · config)에 서버(관리자 SDK)만 읽고 써요. `database.rules.all.json` 의 기본 거부(`$other`) 규칙이 클라이언트 접근을 막아요.

## 이용내역 · 무결성 기록과 관리자 화면
- 앱은 로그인한 계정과 함께 **이용약관 제10조에 적은 항목만** 보내요: 앱 버전 · 실행/로그인/업데이트/복구 시각 · 무결성 검사 결과(파일이 달라짐 · 알 수 없는 파일 · 런처 없이 실행 시도 · 오래된 목록) · 아이콘 변경. 방문 주소·페이지 내용·AI 대화·비밀번호는 보내지 않아요. 로그인 전에 생긴 일(예: 런처가 막은 변조)은 기기에 잠깐 모아 두었다가 다음 로그인 뒤에 보내요. 한 계정은 한 시간에 40건까지만 받아요.
- **관리자 화면** `/pal_browser/admin` (최고관리자 전용, 서버가 다시 확인): **무결성 경고** · **이용자 → 계정별 내역**(요금제 · 실행/업데이트/경고 기록 · 계정 이용 제한/해제) · **앱 아이콘 정책**(기본 아이콘 지정 · 이용자가 고를 수 있는 목록 · 잠금 · 공지). 앱 설정 > 계정에서도 관리자 계정이면 "관리자 페이지"로 열려요.
- 탈퇴 시 `palBrowser/users/{uid}`(이용자 요약)와 `palBrowser/events/{uid}`(계정별 이벤트)가 지워져요. 무결성 경고 모음(`palBrowser/alerts`)은 uid 로만 남고 계정이 사라지면 어느 사람과도 연결되지 않아요. **개인정보처리방침(/privacy)에 이 수집 항목을 적어야 해요** — 법적 문구는 운영자가 확인해 주세요.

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
3. 파일 3개를 이 저장소의 **비공개 GitHub Release** 자산으로 올려요: `gh release create palbrowser-v3.1.0 PALbrowserSetup.exe PALbrowserSetup.apk PALbrowser-update.zip`
4. Actions > **palbrowser-release** 를 태그와 함께 실행해요. 서명된 목록과 해시가 다르면 올리지 않고, 올리기 전에 기존 파일을 `releases/backup/` 으로 복사해요.
- `/api/download?status=pal_browser` 로 세 파일의 "준비됨" 상태를 볼 수 있어요.

## 업데이트 내역 페이지
- `/pal_browser/changelog` 가 `pal_browser/changelog.json`(최신이 위)을 읽어 보여줘요. 새 버전을 낼 때 PALbrowser 소스 폴더의 `changelog.json` 맨 위에 항목(`version` · `date` · `title` · `notes`)을 추가하고 이 저장소 `pal_browser/changelog.json` 으로 복사해요. 앱의 설정 › 보안·업데이트 › "업데이트 내역" 이 `?v=<설치된 버전>` 으로 열어서 "내가 쓰는 버전"을 표시해요.
- `release-notes.txt`(앱 업데이트 창·다운로드 페이지의 "이번 버전 변경 내용")는 최신 항목의 `notes` 와 같게 맞춰요.

## 로고 · 앱 아이콘
- 로고 4종(기본 · 브라우저 창 · 스파크 · 나이트): `tools\make-logos.ps1` 이 `icons\` 에 `.ico` · `.svg` · `.png` 로 만들어요(빌드 때 자동 실행). 앱 파일 아이콘 · 설치 프로그램 · 런처 · 안드로이드 아이콘 · `brand/svc/pal_browser.svg` 모두 PAL 마크로 만든 같은 모양이에요.
- 앱은 4종을 exe 안에 넣어 두고, 설정 › 앱 아이콘에서 고르거나 서명된 목록의 `logo`(서버 기본값, 소스 폴더의 `logo.txt`)를 따라요. **열 때마다** 지금 아이콘이 맞는지 확인하고 바뀌었으면 바로가기 아이콘을 고친 뒤 앱을 한 번 다시 시작해요. 기본값을 바꾸려면 `logo.txt` 를 고치고 새 버전을 서명해서 올려요.

## 점검 주기 (앱을 켜 둔 동안에도 계속)
| 무엇을 | Windows | Android |
|---|---|---|
| 파일 무결성 · 알 수 없는 파일 (런처와 앱이 각각) | 2분마다 + 열 때 | 열 때, 10분마다 (서명 인증서 · APK 해시) |
| 서명된 서버 목록 (새 버전 · 사용 중지 · 약관 버전 · 되돌리기 방지) | 10분마다 | 10분마다 |
| 계정 상태 · 요금제 · 쌓인 이용 기록 전송 | 5분마다 — 제한되면 바로 닫힘, 로그인이 만료되면 다시 연결 | 5분마다 |
| 앱 설정 (아이콘 정책 · 자동 변경 · 공지) | 10분마다 | 10분마다 |
| 런처가 살아 있는지 | 15초마다 (꺼지면 확인된 런처로 앱 재시작) | — |
| 앱을 닫아 둔 동안 | — (앱이 꺼지면 점검도 멈춰요) | 15분마다 백그라운드 작업(JobScheduler, 재부팅 후에도 유지): 아이콘 정책 · 자동 변경 · 계정 · 무결성 · 새 버전 → 알림 |
- 자동 업데이트(방식 "자동"): 새 버전을 알게 되고 PC를 3분 넘게 쓰지 않을 때 적용해요. 창을 최소화해 둔 동안 새 버전이 나오면 Windows 알림(트레이 풍선)으로 알려 줘요.
- Android 는 **알림 권한(Android 13+)** 과 **배터리 최적화 제외**를 처음 한 번 묻고, 설정에서 다시 요청 · **알림 테스트** · **백그라운드 점검 지금 실행** 으로 확인할 수 있어요. (배터리 최적화 제외는 Play 스토어 정책 항목이라 스토어에 올릴 때는 다시 검토해야 해요.)
- 어디서나 같은 "업데이트" 화면: 앱 설정 › 업데이트 · 점검 · Android 메뉴 › 업데이트 · 관리자 › 업데이트 · 웹 /pal_browser/update.

## 앱 링크 (로그인 후 앱으로 자동 복귀)
연결 페이지(`/pal_browser/link`)가 끝나면 `palbrowser://signed-in` 을 열어요. 브라우저가 "PALbrowser를 열까요?"를 한 번 묻고(허용하면 앱이 앞으로 나와 바로 로그인돼요), 안 뜨면 페이지의 **[PALbrowser 열기]** 버튼을 눌러요.
- Windows: 설치할 때와 앱이 열릴 때마다 `HKCU\Software\Classes\palbrowser` 를 런처로 등록해요(제거하면 삭제). 앱이 켜져 있으면 런처가 그 창을 앞으로 가져오고, 꺼져 있으면 앱을 열어요. 시작한 로그인은 기기에 암호화해 보관해서 앱을 닫았다 열어도 이어져요(10분).
- Android: 앱의 `palbrowser://` 링크 설정(intent-filter)으로 열려요. `/login` 화면 자체는 건드리지 않고 연결 페이지에서만 처리해요.
- 코드 확인은 일부러 남겨 둬요: 앱에 보이는 코드와 같을 때만 "이 기기 연결"을 눌러야 남의 요청에 속지 않아요.

## 앱 아이콘 정책 (관리자)
- Windows 는 4종(내장)과 서명된 목록의 추가 아이콘(`icons-extra\*.ico` → `release.json` 의 `icons`, 해시 확인 후 사용), Android 는 4종(런처 별칭 `IconPal/Window/Spark/Night`)이에요.
- 서버 설정(`palBrowser/config`): `logoDefault`(기본) · `logoAllowed[]`(비우면 전부) · `logoLocked`(이용자 선택 금지). 앱은 열 때마다·30분마다 읽고, 바뀌었으면 Windows 는 바로가기(바탕화면·시작·작업 표시줄 고정) 아이콘을 고친 뒤 앱을 한 번 다시 시작해요. Android 는 앱을 닫지 않고 홈 화면 아이콘을 전환해요(런처에 따라 몇 초 걸려요).
- 우선순위: 잠금이면 관리자 설정 → 아니면 이용자가 고른 것(고정 아이콘 또는 자동 변경) → 관리자 설정 → 서명된 목록의 `logo` → 기본.
- **자동 변경** (`logoMode`): 시간별 · 일별 · 요일별 · 주별 · 월별. 순환하는 아이콘은 `logoAllowed`(비우면 전부)를 앱의 아이콘 순서대로 놓고 시계로 정해요 — 시간별: 시각(시간 단위)마다 한 칸 · 일별: 그해 며칠째 · 요일별: 월=1번째…일=7번째 · 주별: 그해 몇째 주(월요일 시작) · 월별: 몇 월. 자동 변경은 앱을 다시 시작하지 않고 바로가기·작업 표시줄 아이콘만 바꿔요. Windows 와 Android 가 같은 규칙을 써요. 이용자는 설정에서 직접 자동 변경을 켤 수 있고(잠금이면 관리자 설정만), 관리자 화면에서 방식 · 순환 목록 · 잠금을 배포해요.
- 마크 크기: 아이콘 높이의 약 64%(Android 적응형은 안전 영역 안)로 여백을 넉넉히 둬서 모서리·원형 마스크에 잘리지 않아요 — `tools\make-logos.ps1` 의 `sc` 값이에요.

## 웹 엔진
- Windows: 설정 › 브라우저 › 웹 엔진. 기본은 내장 Edge(WebView2). 설치돼 있으면 Chrome · Edge · Whale · Brave · Vivaldi · Opera · Firefox 의 **실제 창**으로 열 수 있고(Chromium 계열은 고른 프로필로), 설치되지 않은 브라우저는 목록에 나오지 않아요. 프로필(북마크 · 확장) 가져오기는 Chrome · Edge · Whale · Brave · Vivaldi. 다른 엔진으로 열면 AI 패널이 그 페이지를 읽을 수 없어요(내장 엔진에서만 돼요).
- Android: 설정 › 웹 엔진에서 "내장 (WebView)" 또는 설치된 브라우저 앱으로 열기를 골라요.

## 버전 번호 규칙 (대 · 중 · 소)
`대.중.소` — **대**: 구조가 바뀌거나 쓰는 방식이 달라질 때(로그인 필수, 런처 분리 …) · **중**: 새 기능 · **소**: 고침·다듬기. 새 버전을 낼 때마다 `version.txt` · `android/version-code.txt`(정수, 계속 증가) · `changelog.json` 맨 위 항목(`level`: major/minor/patch)을 같이 올려요. 이미 설치된 앱 위에 새 설치 파일을 실행하면 같은 폴더에 덮어써서 업데이트처럼 바뀌고, 설정·북마크·API 키는 그대로예요. Android 는 **같은 서명 키 + 더 큰 versionCode** 일 때만 덮어써서 설치돼요(키가 다르면 설치가 거절돼요).

## 약관이 바뀌면
`terms-version.txt`(앱) · `lib/download-core.js` 의 `CONSENT_VERSION` · `pal_browser/download-page.js` 의 `CONSENT_V` 를 **같은 값**으로 올려요. 다운로드는 다시 동의해야 받을 수 있고, 설치된 앱은 새 약관에 동의할 때까지 쓸 수 없게 안내해요.

## 한계 (알아 두세요)
- 설치 파일·앱에 **코드 서명(Authenticode)** 이 아직 없어요. SmartScreen 경고가 뜰 수 있고, 같은 계정 권한의 악성 프로그램이 런처와 목록 확인을 함께 바꾸는 것은 막지 못해요. (Program Files 에 설치하면 일반 권한으로는 폴더를 바꿀 수 없어요)
- 서명 개인키가 유출되면 가짜 업데이트가 만들어질 수 있어요. 키는 빌드하는 PC 밖으로 내보내지 마세요.
- 로그인 갱신 토큰을 앱이 보관하므로, 공용 PC에서는 "PAL 로그인 연결"을 쓰지 마세요(설정에서 해제 가능).
