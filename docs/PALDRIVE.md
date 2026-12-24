# PAL Drive (`/paldrive/`)

PAL 계정으로 파일을 올리고 내려받는 저장소예요. 지금은 2단계: 올리기(끌어다 놓기) · 내려받기 · 폴더 · 이름 바꾸기 · 휴지통 · 검색(이름) · 사진·PDF 미리보기 · 사용량.

## 한도 (`lib/paldrive-core.js` 의 `LIMIT`)
1인당 1GB · 파일 하나 100MB · 하루 업로드 2GB · 파일과 폴더 합쳐 1000개 · 폴더 10단계. 삭제하면 휴지통으로 가고 30일 뒤(그 사용자가 다시 들어올 때) 완전히 지워져요. 휴지통도 용량에 들어가요. 미리보기는 png · jpg · gif · webp · bmp · pdf 만 (SVG · HTML 은 막아요).

## 구성
- 화면 `paldrive/`, 서버 `lib/paldrive-core.js`(`/api/paldrive`, Vercel 은 `api/[ai].js`, Worker 는 `lib/worker-api.mjs`)
- 파일: Firebase Storage `paldrive/{uid}/{번호}` — 브라우저가 서명 링크로 직접 주고받아요(올리기 15분, 받기 60초)
- 목록: RTDB `paldrive/users/{uid}` — 서버만 읽고 써요. **규칙을 다시 게시하지 않아도 돼요.** (최고관리자는 규칙상 DB 전체를 읽을 수 있어 파일 이름은 볼 수 있어요)
- 끝내지 못한 업로드는 1시간 뒤, 그 사용자가 다시 들어올 때 정리해요. 탈퇴하면 파일까지 지워요.
- 테스트: `npm run test:paldrive` (가짜 DB · 저장소. 실제 Firebase 업로드는 아래 설정 뒤에 확인해야 해요)

## 설정
1. Firebase 가 Blaze 요금제인지 확인하고 예산 알림을 걸어요. (알림은 요금을 막지 않아요)
2. 환경변수(Vercel 은 **Preview 와 Production 둘 다**, Cloudflare Worker 도): `FIREBASE_PROJECT_ID` `FIREBASE_CLIENT_EMAIL` `FIREBASE_PRIVATE_KEY` `FIREBASE_STORAGE_BUCKET`
3. **CORS** — 없으면 업로드만 실패해요. Google Cloud Console 의 Cloud Shell 에서 (`버킷이름` 은 `FIREBASE_STORAGE_BUCKET` 값).
   이 명령은 기존 CORS 설정을 **덮어써요**. 먼저 확인하고, 이미 있으면 그 항목을 파일에 같이 넣어요.
   ```bash
   gcloud storage buckets describe gs://버킷이름 --format="default(cors_config)"
   ```
   ```bash
   echo '[{"origin":["*"],"method":["PUT"],"responseHeader":["Content-Type","x-goog-content-length-range"],"maxAgeSeconds":3600}]' > cors.json
   ```
   ```bash
   gcloud storage buckets update gs://버킷이름 --cors-file=cors.json
   ```
   `origin: *` 여도 서명 링크가 있어야 올릴 수 있어요.

## 정식 공개 전에
- 개인정보처리방침 · 이용약관에 파일 저장 항목 추가
- 공유(3단계)를 만들면 신고 · 차단 필요
