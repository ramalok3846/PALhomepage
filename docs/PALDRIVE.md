# PAL Drive (`/paldrive/`)

PAL 계정으로 파일을 올리고 내려받는 저장소예요. 올리기(끌어다 놓기 · 폴더째) · 내려받기 · 폴더 · 이름 바꾸기 · 옮기기(끌어서 폴더에 놓기) · 휴지통 · 검색(이름) · 미리보기 · 공유(링크 · PAL 아이디 · PAL Mail) · 사용량.

## 한도 (기본값은 `lib/paldrive-policy.js`, `/paldrive/admin` 에서 저장한 값이 먼저예요)
1인당 5GB · 파일 하나 500MB · 하루 업로드 10GB · 파일과 폴더 합쳐 5000개 · 폴더 10단계. 삭제하면 휴지통으로 가고 30일 뒤(그 사용자가 다시 들어올 때) 완전히 지워져요. 휴지통도 용량에 들어가요.

**관리자 계정**(`admins` 에 있는 계정, 등급 무관)은 파일 크기 · 저장 공간 · 하루 양 · 개수 제한이 없어요. 차단 확장자와 악성 파일 검사는 그대로예요. 저장소 요금은 쓴 만큼 나와요.

## 미리보기
| 종류 | 형식 | 비고 |
|---|---|---|
| 사진 | png jpg jpeg webp gif bmp svg | SVG 는 `<img>` 로만 (스크립트가 돌지 않게) |
| PDF | pdf | 휴대폰에서 안 보이면 "새 탭" |
| 동영상 · 오디오 | mp4 webm mkv · m4a aac mp3 | 브라우저가 못 푸는 코덱(특히 mkv)은 내려받기 |
| 한글 | hwp hwpx | 쪽 모양 그대로 (rhwp). 못 그리면 글만 |
| 워드 | docx | 모양 그대로 (docx-preview). 못 그리면 글만 |
| 표 | xlsx ods csv tsv | 시트별 표 |
| MCP | mcp.json .mcp · mcpb dxt | 서버 설정 · 묶음 정보를 카드로 |
| 압축 | zip | 안에 든 파일 목록만 |
| 글 · 코드 | txt md json yaml bat sh py js 등 | md 는 꾸며서, json 은 정리해서. 원문도 볼 수 있어요 |
| 그 밖의 문서 | doc pptx odt odp | 글만 (모양 · 그림 없음) |

문서는 50MB 까지, 스크립트가 돌지 않는 칸(sandbox iframe) 안에서 그려요. 쓰는 프로그램과 사용 조건: `paldrive/vendor/README.md`. **CORS 에 GET 이 필요해요.**

## 데스크톱 앱 (`apps/pal-drive-desktop/`, Rust · Windows)
받는 곳 `/paldrive/desktop`, 로그인 연결 `/paldrive/link` (PALbrowser 와 같은 기기 연결 방식).
- **창**: Windows 파일 탐색기 화면(IExplorerBrowser)을 그대로 넣었어요. 더블클릭 실행(exe · bat) · 드래그 · 오른쪽 클릭이 탐색기와 같아요.
- **열 때만 받기**(2.0.0~, `src/cloud.rs`): OneDrive 와 같은 Windows Cloud Files API 를 써요. 목록만 PC 에 두고 내용은 열 때 받아요. 남은 공간이 5GB 아래면 하루 넘게 안 연 파일부터 비워요([항상 이 장치에 유지]는 빼고). 이 기능이 없는 Windows 에서는 예전처럼 모두 받아요. 앱을 지우면 안 받은 파일은 PC 목록에서만 빠지고 드라이브에는 남아요.
- **시험**: `pal-drive-desktop` 워크플로의 `windows` 작업이 진짜 Windows 에서 `tests/sync.mjs` 를 두 방식으로 돌려요.
- **탐색기**: 왼쪽 목록에 PAL Drive 가 나오고, `%USERPROFILE%\PAL Drive` 를 `P:` 로 이어요(쓰는 중이면 다음 글자). 관리자 권한 터미널에서는 `P:` 가 안 보여요.
- **cmd**: `P:` 로 들어가 원래 명령(dir · copy · 파일이름.bat)을 그대로 써요. 앱의 [cmd] 버튼은 드라이브에서 cmd 를 열어요.
- **추가 명령**(안 써도 돼요): `paldrive run · install · sync · status · path · terminal · login · logout · help`. `install linux` 는 WSL, 나머지는 winget 이고 **PC 에** 설치돼요.
- **동기화**(`src/sync.rs`): 서버의 `rev` 가 바뀌었을 때만 목록을 받아요. 지운 것은 드라이브 휴지통 / PC 의 `.paldrive\removed` 에 30일. 양쪽에서 고치면 둘 다 남겨요. `*.tmp` · `~$*` 등은 안 올려요.
- **시험**: `cargo build --features dev && node tests/sync.mjs` (진짜 서버 코드 + 가짜 저장소). 화면은 `node scripts/paldrive-dev.mjs`.
- **배포**: main 에 올리면 `pal-drive-desktop` 워크플로가 만들어 Storage `releases/apps/PALDriveSetup.exe` 에 넣어요(GitHub Secrets 4개 필요). 새 버전은 `Cargo.toml` 과 `paldrive/desktop.json` 의 버전을 같이 올려요.
- 게시자 서명이 없어서 처음 열 때 SmartScreen 경고가 나올 수 있어요.

## 공유
- **링크**: 파일만, 1·7·30일. 로그인 없이 열려요(`paldrive/share.html#토큰`). 링크 하나는 하루 50번까지. 이메일 인증한 회원만.
- **PAL 아이디**: 파일 하나에 20명, 하루 30번. 받은 사람은 목록에서 빼거나 보낸 사람을 차단할 수 있어요.
- 만 14세 미만은 공유하거나 받을 수 없어요. 폴더 공유는 없어요. 휴지통에 넣으면 공유가 멈추고, 완전히 지우면 끊겨요.
- 문제 링크를 급히 막으려면 Firebase 콘솔에서 `paldrive/links/{토큰}` 을 지워요.

## 파일 검사 · 차단 · 경고 (`lib/paldrive-policy.js`)
- 관리자(보안 권한)는 **`/paldrive/admin`** 에서 차단·경고 확장자, 큰 파일 경고 크기, 파일 최대 크기, 1인당 용량을 바꿔요. 저장: `paldrive/config`.
- 차단: 기본 목록(scr vbs lnk ps1 등), 문서·사진으로 위장한 실행 파일, EICAR 시험 서명, (켰다면) VirusTotal 3곳 이상 악성.
- 경고(무시 가능): exe msi apk bat js 등, 암호 압축, 큰 파일, VirusTotal 일부 의심. exe · apk · zip · 7z 는 차단하지 않아요.
- **한계:** 백신 프로그램 수준의 검사가 아니에요. 새로 만든 악성코드와 압축 파일 안은 잡지 못해요.
- VirusTotal(선택): 환경변수 `VIRUSTOTAL_API_KEY`. 저장소가 알려 주는 MD5 만 보내요. **무료 공개 API 는 상업적 이용이 금지**이고 하루 500건이에요.
- 파일 확장자는 이름 바꾸기로 바꿀 수 없어요.

## 관리자 모드 (`/paldrive/admin`, `lib/paldrive-admin.js`)
- **설정·기록**은 보안 설정 권한, **사용자·파일·공유 링크**는 계정 관리 권한(`adminRoles`). 요청마다 로그인·관리자·등급을 서버가 확인해요.
- 바꾸는 작업은 12시간 안에 로그인한 상태에서만. 다른 관리자의 드라이브는 최고관리자만.
- 설정: 서비스/기능 켜기·끄기, 안내 문구, 용량·한도, 공유 한도, 차단·경고, VirusTotal(방식·기준·하루 한도·실패 처리). API 키는 화면이 아니라 환경변수 `VIRUSTOTAL_API_KEY`.
- 사용자: 이용 상태(정상·읽기 삭제만·차단), 개인 용량, 메모, 파일 삭제, 링크 끊기, 전체 삭제. **파일 내용은 관리자도 열 수 없어요.**
- 모든 변경과 사용자 목록 열람은 `auditLog` 에 남아요.

## 구성
- 화면 `paldrive/`, 서버 `lib/paldrive-core.js`(`/api/paldrive`, Vercel 은 `api/[ai].js`, Worker 는 `lib/worker-api.mjs`)
- 파일: Firebase Storage `paldrive/{uid}/{번호}` — 브라우저가 서명 링크로 직접 주고받아요(올리기 15분, 받기 60초)
- 목록: RTDB `paldrive/users/{uid}` — 서버만 읽고 써요. **규칙을 다시 게시하지 않아도 돼요.** (최고관리자는 규칙상 DB 전체를 읽을 수 있어 파일 이름은 볼 수 있어요)
- 끝내지 못한 업로드는 1시간 뒤, 그 사용자가 다시 들어올 때 정리해요. 탈퇴하면 파일까지 지워요.
- 테스트: `npm run test:paldrive` (가짜 DB · 저장소. 실제 Firebase 업로드는 아래 설정 뒤에 확인해야 해요)

## 설정
1. Firebase 가 Blaze 요금제인지 확인하고 예산 알림을 걸어요. (알림은 요금을 막지 않아요)
2. 환경변수(Vercel 은 **Preview 와 Production 둘 다**, Cloudflare Worker 도): `FIREBASE_PROJECT_ID` `FIREBASE_CLIENT_EMAIL` `FIREBASE_PRIVATE_KEY` `FIREBASE_STORAGE_BUCKET`
3. **CORS** — PUT 이 없으면 업로드가, GET 이 없으면 글·문서 미리보기가 실패해요. Google Cloud Console 의 Cloud Shell 에서 (`버킷이름` 은 `FIREBASE_STORAGE_BUCKET` 값).
   이 명령은 기존 CORS 설정을 **덮어써요**. 먼저 확인하고, 이미 있으면 그 항목을 파일에 같이 넣어요.
   ```bash
   gcloud storage buckets describe gs://버킷이름 --format="default(cors_config)"
   ```
   ```bash
   echo '[{"origin":["*"],"method":["PUT","GET"],"responseHeader":["Content-Type","x-goog-content-length-range"],"maxAgeSeconds":3600}]' > cors.json
   ```
   ```bash
   gcloud storage buckets update gs://버킷이름 --cors-file=cors.json
   ```
   `origin: *` 여도 서명 링크가 있어야 올릴 수 있어요.

## 정식 공개 전에
- 개인정보처리방침 · 이용약관에 파일 저장 항목 추가
- 공유 링크 신고 창구 (지금은 고객지원 링크)

## 자녀 보호 (만 14세 미만)
법정대리인이 `/guardian-mail?c=아이UID`(PAL Mail 설정에서 보호자에게 메일 발송)에서 가입 때와 같은 이메일 링크 확인 후 정해요.
기본(자기 파일만)·모두 허용·부분 허용(올리기/미리보기/내려받기/지우기/공유 받기·하기/링크, 파일 종류, 친구 아이디, 용량)·차단. 서버: `lib/paldrive-guardian.js`, `lib/palmail-guardian.js`.
