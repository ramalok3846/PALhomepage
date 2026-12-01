# PAL PurpleTalk — 운영 안내

주소: `/purpletalk/`(소개) · `/purpletalk/app/`(앱) · `/purpletalk/admin/`(관리자). 폰은 `m.` 주소로, PC는 `www` 로 자동 연결돼요(`config/site.json` 의 `slashDirs`·`nestedSlashDirs`, 앱은 `m.*`·`?view=`·화면 폭으로 배치를 골라요).

## PAL 연동
| 항목 | 방법 |
|---|---|
| 로그인(SSO) · 계정 | `js/pal-sso.js` 의 `PalSSO.login({popup:true, service:'purpletalk'})` — 서비스 목록(`js/pal-services.js`)에 `purpletalk` 등록. 이름·사진은 PAL 계정에서 시작, 서비스 안에서 따로 고칠 수 있어요 |
| 공통 테마 | 밝게/어둡게/자동 = PAL 공통 `localStorage.pal_theme` · `data-theme`, 색 토큰은 PAL Soft Purple. 노랑 포인트는 유료/⭐ 회원 |
| 요금제 · 크레딧 | `POST /api/billing {action:'me'}` 로 요금제 확인 → **free 가 아니고 기간이 남았으면 유료**. 한도(`js/env.js` `LIMITS`): 공간 3→20 · 그룹 5→30 · 오픈채팅 2→10 · 파일 400KB→1000KB · 통화 음성 6→8명/영상 4→6명. 소개·설정 화면은 PAL `plans` 를 그대로 보여 주고 `/billing`·`/account` 로 연결. 한도는 화면 기준이고 데이터 크기 상한은 규칙이 지켜요 |
| 콘솔 · 애널리틱스 | `js/pal-analytics.js` 의 `APPS` 에 `purpletalk` 추가(앱 이름 자동 판별). 이벤트: `pt-open` `pt-send-dm/ch/gr/open` `pt-call-voice|video-dm|gr|ch` `pt-space-create` `pt-group-create` `pt-open-create` `pt-cta-*`. **콘솔 → 앱 연결 → 앱 추가**에서 「PurpleTalk · /purpletalk/」를 한 번 등록하면 연결 상태가 표시돼요 |
| 관리자 | `/purpletalk/admin/` (PAL `admins/{uid}` 필요): 개요 · 신고함 · 사용자(정지) · 팀 공간 · 그룹 · 오픈채팅 · 메시지 점검(유해·도배) · 공지/점검 모드/금칙어/TURN · 감사 로그 |

## 데이터 (PAL 통합 DB 의 `pt/`)
`users` `mine` `spaces` `members` `channels` `codes` `cm`(채널 글) `open` `om` `openMembers` `obans` `mineOpen` `dm` `dms` `groups` `gm` `gmsg` `mineG` `calls` `ring` `reads` `friends` `blocks` `typing` `bans` `reports` `site/pub` `audit`.
- **규칙은 `database.rules.all.json` 의 `"pt"` 블록** — 고쳤으면 Firebase 콘솔에 다시 게시해야 해요(배포해도 게시 전에는 앱이 동작하지 않아요).
- 규칙은 `purpletalk/tools/gen-rules.py` 가 만들어요. `tools/test/` 에 에뮬레이터 테스트(규칙 174개 + 브라우저 종단 53개)가 있어요.
- 사진은 자동으로 줄여 데이터 URL 로 저장해요(채팅 사진 ≤ 약 220KB, 파일 ≤ 1MB). 트래픽이 커지면 Firebase Storage 로 옮기세요.

## 알아 둘 점 (솔직한 한계)
- **통화**: 브라우저끼리 직접 연결(메시 · STUN)이라 학교·회사 같은 엄격한 망에서는 연결이 안 될 수 있어요 → 관리자 → 공지·설정 → **TURN 서버(ICE)** 에 중계 서버를 넣으면 해결돼요(없으면 STUN 만). 그룹은 음성 8/영상 6명까지가 현실적이에요.
- **알림**: 창이 열려 있거나 가려진 상태에서만(바탕화면 알림). 앱이 완전히 닫힌 뒤의 푸시는 서버(Web Push/FCM) 연결이 필요해요 — `sw.js` 에 받는 자리만 준비돼 있어요.
- **개인정보**: 1:1·그룹 대화는 참여자만 읽어요(PAL 관리 화면은 열지 않고 신고된 내용만 봐요). 단 PAL **최고관리자의 콘솔 DB 탐색**은 기존 규칙상 전체를 볼 수 있어요. 팀 채널·오픈채팅은 안전 점검을 위해 PAL 관리자가 볼 수 있어요 → 개인정보처리방침·이용약관에 반영하세요. 사용자 목록(이름·사진·소개)은 로그인한 회원에게 보여요(검색 숨김 옵션 있음).
- **만 14세 미만**: 오픈채팅 사용을 앱에서 막아요(화면 기준). 
- 요금제별 한도는 화면(클라이언트) 기준이에요.
- 예약 전송은 이 창이 열려 있어야 "마지막 글/알림" 이 갱신돼요(상대 화면에는 시각이 되면 보여요).
- 서비스 워커는 네트워크 우선(4초) → 저장본이에요. 새 빌드 표시: `npm run purpletalk:stamp`.

## 배포 후 할 일
1. Firebase 콘솔 → Realtime Database → 규칙에 `database.rules.all.json` 게시.
2. 콘솔 → 앱 연결에 PurpleTalk 추가 · (원하면) TURN 서버 설정.
3. 개인정보처리방침/이용약관에 PurpleTalk 대화 열람 범위 반영.
