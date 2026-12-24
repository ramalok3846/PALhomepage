# PAL Mail (`/palmail/`)

PAL 아이디가 메일 주소(`아이디@ramalok.kr`)가 되는 메일 서비스예요. **아래 설정이 없어도 PAL 회원끼리는 바로 주고받아요.** 외부(Gmail·네이버) 주고받기는 1·2번을 켜야 돼요. 둘은 따로 켤 수 있어요.

## 구성
| 파일 | 하는 일 |
|---|---|
| `palmail/` | 화면 |
| `lib/palmail-core.js` | 서버 기능 `/api/palmail` (Vercel 은 `api/[ai].js` 에 합쳐서 함수 12개 제한을 지켜요) |
| `worker/palmail/` | 외부 메일 받기 전용 Cloudflare Worker (홈페이지 Worker 와 별개) |
| `lib/vendor/postal-mime.js` | 받은 메일 해석기 (MIT-0) |
| `scripts/palmail-test.mjs` | 테스트 (`npm run test:palmail`, `npm run check` 에 포함) |

저장은 Realtime Database `palmail/…` 이고 서버만 읽고 써요. 규칙에 없는 경로는 원래 막혀 있어서 **Firebase 규칙을 다시 게시하지 않아도 돼요.** 최고관리자 계정은 규칙상 DB 전체를 읽을 수 있어서 메일 내용도 볼 수 있어요.

## 1. 외부로 보내기
1. SendGrid 또는 Resend 에서 **도메인 `ramalok.kr` 을 인증**해요. 알려 주는 DNS 기록을 Cloudflare DNS 에 넣어요. (보내는 주소 하나만 인증한 상태로는 안 돼요)
2. Vercel 환경변수(Production)
   - `SENDGRID_API_KEY` 또는 `RESEND_API_KEY` (관리자 메일 발송과 같은 키. 둘 다 있으면 **PAL Mail 은 Resend**, 관리자 메일은 SendGrid 를 써요)
   - `PALMAIL_EXTERNAL` = `on`
   - (선택) `PALMAIL_EXTERNAL_DAILY` = 하루 전체 외부 발송 한도. 기본 90. 발송 서비스 요금제에 맞춰요.
3. **Production** 배포를 다시 배포해요. (Preview 를 다시 배포하면 실제 사이트에 적용되지 않아요)

## 2. 외부에서 받기 (Cloudflare Email Routing)
> 켜면 `ramalok.kr` 의 메일 받는 서버(MX)가 Cloudflare 로 바뀌어요. **지금 `…@ramalok.kr` 로 다른 곳(네이버웍스·Google Workspace 등)에서 메일을 받고 있다면 켜지 마세요.** 그 메일이 끊겨요.

1. 24자 이상 무작위 비밀값을 만들어 Vercel 환경변수 `PALMAIL_INBOUND_SECRET` 에 넣고 다시 배포해요.
2. `ramalok.kr` 이 있는 Cloudflare 계정으로 Worker 를 배포하고 같은 값을 넣어요.
   ```bash
   cd worker/palmail && npx wrangler deploy
   ```
   ```bash
   cd worker/palmail && npx wrangler secret put PALMAIL_INBOUND_SECRET
   ```
3. Cloudflare → Email Routing 을 `ramalok.kr` 에 켜고, **Catch-all** 규칙을 "Send to a Worker → `palmail-inbound`" 로 정해요.
   - SPF(TXT) 기록은 도메인에 하나만 있어야 해요. 이미 있으면 합쳐요.
   - 동작을 Worker 로 바꾼 **다음에** 켜요. `Drop` 인 채로 켜면 메일이 반송 없이 사라져요.
   - `support0`~`support9` 도 회원이 메일 주소로 못 써요 (`support1`·`support2` 는 고객지원 전달 주소).
   - `admin@` · `postmaster@` 같은 관리용 주소는 회원이 가질 수 없고 거절돼요. 받아야 하면 Email Routing 에서 그 주소만 따로 전달 규칙을 만들어요(Catch-all 보다 먼저 적용돼요).
4. 외부에서 내 주소로 한 통 보내 확인해요. 안 오면 Worker `palmail-inbound` 의 로그를 봐요. (401: 비밀값이 다름, 503: Vercel 에 비밀값이 없음)

## 정책 (`lib/palmail-core.js` 의 `LIMIT`)
- 메일함 30MB · 첨부는 5개, 합쳐서 2MB(보내기) · 받는 메일 한 통 4MB · 한 번에 10명
- 하루 발송: 회원 100명, 외부 20명 · 하루 외부 수신 300통 · 휴지통 30일
- 외부 발송은 이메일 인증을 한 계정만. **만 14세 미만은 외부 메일을 보내지도 받지도 못해요.** 보호자 동의 대기 중이면 전체를 못 써요.
- 한 번 쓴 주소는 다른 회원이 못 가져요(아이디 변경·탈퇴 뒤에도). 탈퇴하면 메일함을 지우고, 관리자가 계정을 통합하면 메일·주소도 남는 계정으로 옮겨요.
- 외부 메일의 HTML 은 스크립트를 막은 iframe 에서만 보이고, 외부 그림은 눌러야 불러와요. 회원 주소를 흉내 낸 외부 메일은 스팸함에 경고와 함께 넣어요.

## 공개 전에 확인
- 개인정보 처리방침에 메일 내용·첨부의 저장, 외부 발송 업체(SendGrid/Resend)와 Cloudflare 처리를 추가해야 해요 (관리자 > 약관). 아직 넣지 않았어요.
- 첨부 파일도 Realtime Database 에 저장돼요. 이용자가 늘면 Firebase 사용량을 보고 `LIMIT.box` 를 조절하거나 Storage 로 옮겨요.

## 화면 기능 (palmail/js/app.js)
- 보내기 취소: 보내기를 누르면 임시 보관에 저장한 뒤 5초 기다렸다가 보내요. 다른 탭으로 가거나 화면을 닫으면 바로 보내요. 실패하면 쓰기 창이 다시 열려요.
- 휴지통·스팸으로 옮긴 뒤 6초 동안 '실행 취소'를 누를 수 있어요.
- 주소 추천은 불러온 메일에 나온 사람만 써요(서버에 따로 저장하지 않아요).
- 단축키: C 쓰기 · R 답장 · J/K 다음·이전 · / 검색 · Esc 닫기 · Ctrl(⌘)+Enter 보내기
- 보관함(E), 라벨(최대 20개, `palmail/boxes/{uid}/meta/labels`), 첨부 미리보기(그림·PDF·글), 인쇄, PAL Drive 에서 첨부(7일 링크).
- 설정의 화면 항목(목록 간격·보내기 취소 시간·새 메일 알림)은 그 기기의 브라우저에만 저장해요. 알림은 PAL Mail 탭이 열려 있을 때만 와요.
