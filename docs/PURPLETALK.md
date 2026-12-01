# PAL PurpleTalk — 운영 안내

주소: `/purpletalk/`(소개) · `/purpletalk/app/`(앱) · `/purpletalk/admin/`(관리자). 폰은 `m.` 주소로, PC는 `www` 로 자동 연결돼요(`config/site.json` 의 `slashDirs`·`nestedSlashDirs`, 앱은 `m.*`·`?view=`·화면 폭으로 배치를 골라요).

## PAL 연동
| 항목 | 방법 |
|---|---|
| 로그인(SSO) · 계정 | `js/pal-sso.js` 의 `PalSSO.login({popup:true, service:'purpletalk'})` — 서비스 목록(`js/pal-services.js`)에 `purpletalk` 등록. 이름·사진은 PAL 계정에서 시작, 서비스 안에서 따로 고칠 수 있어요 |
| 공통 테마 | 밝게/어둡게/자동 = PAL 공통 `localStorage.pal_theme` · `data-theme`, 색 토큰은 PAL Soft Purple. 노랑 포인트는 유료/멤버십 회원 |
| 요금제 · 크레딧 | `POST /api/billing {action:'me'}` 로 요금제 확인 → **free 가 아니고 기간이 남았으면 유료**. 한도(`js/env.js` `LIMITS`): 공간 3→20 · 그룹 5→30 · 오픈채팅 2→10 · 파일 400KB→1000KB · 통화 음성 4→8명/영상 3→5명. 소개·설정 화면은 PAL `plans` 를 그대로 보여 주고 `/billing`·`/account` 로 연결. 한도는 화면 기준이고 데이터 크기 상한은 규칙이 지켜요 |
| 콘솔 · 애널리틱스 | `js/pal-analytics.js` 의 `APPS` 에 `purpletalk` 추가(앱 이름 자동 판별). 이벤트: `pt-open` `pt-send-dm/ch/gr/open` `pt-call-voice|video-dm|gr|ch` `pt-space-create` `pt-group-create` `pt-open-create` `pt-cta-*`. **콘솔 → 앱 연결 → 앱 추가**에서 「PurpleTalk · /purpletalk/」를 한 번 등록하면 연결 상태가 표시돼요 |
| 관리자 | `/purpletalk/admin/` (PAL `admins/{uid}` 필요): 개요 · 신고함 · 사용자(정지) · 팀 공간 · 그룹 · 오픈채팅 · 메시지 점검(유해·도배) · 공지/점검 모드/금칙어/TURN · 감사 로그 |

## 데이터 (PAL 통합 DB 의 `pt/`)
`users` `mine` `spaces` `members` `channels` `codes` `cm`(채널 글) `open` `om` `openMembers` `obans` `mineOpen` `dm` `dms` `groups` `gm` `gmsg` `mineG` `calls`(info·peers·au·vi·ev·cap) `ring` `reads` `hid`(나간 1:1 기록) `noinvite`(초대 차단) `bd`(톡게시판) `friends` `blocks` `typing` `bans` `reports` `site/pub` `audit`. 투표는 메시지의 `po`(질문·보기)와 `pv/{uid}`(표), 공지는 방 문서의 `pin` 에 저장돼요.
- **규칙은 `database.rules.all.json` 의 `"pt"` 블록** — 고쳤으면 Firebase 콘솔에 다시 게시해야 해요(배포해도 게시 전에는 앱이 동작하지 않아요).
- 규칙은 `purpletalk/tools/gen-rules.py` 가 만들어요. `tools/test/` 에 에뮬레이터 테스트(규칙 222개 + 브라우저 종단 87개)가 있어요.
- 사진은 자동으로 줄여 데이터 URL 로 저장해요(채팅 사진 ≤ 약 220KB, 파일 ≤ 1MB). 트래픽이 커지면 Firebase Storage 로 옮기세요.

## 알아 둘 점 (솔직한 한계)
- **통화 방식**: WebRTC·중계(TURN) 서버를 쓰지 않고 **Firebase DB 로 목소리(μ-law 조각, 0.16~0.2초)와 영상(JPEG 프레임, 초당 4~10장)을 계속 주고받아요**(`js/callmedia.js`). 지연은 약 0.5~1초, 전화 품질 음성·작은 영상이에요. 보내는 사람 1명당 음성 약 10~21KB/s, 영상 약 20~90KB/s 를 **다른 참가자 수만큼 받아서** Firebase 다운로드 사용량이 늘어요(조용하면 소리를 보내지 않고, 3명 이상이면 영상 프레임을 줄여요). 인원·시간이 많아지면 콘솔 사용량을 확인하세요.
- **알림**: 창이 열려 있거나 가려진 상태에서만(바탕화면 알림). 앱이 완전히 닫힌 뒤의 푸시는 서버(Web Push/FCM) 연결이 필요해요 — `sw.js` 에 받는 자리만 준비돼 있어요.
- **개인정보**: 1:1·그룹 대화는 참여자만 읽어요(PAL 관리 화면은 열지 않고 신고된 내용만 봐요). 단 PAL **최고관리자의 콘솔 DB 탐색**은 기존 규칙상 전체를 볼 수 있어요. 팀 채널·오픈채팅은 안전 점검을 위해 PAL 관리자가 볼 수 있어요 → 개인정보처리방침·이용약관에 반영하세요. 사용자 목록(이름·사진·소개)은 로그인한 회원에게 보여요(검색 숨김 옵션 있음).
- **만 14세 미만**: 오픈채팅 사용을 앱에서 막아요(화면 기준). 
- 요금제별 한도는 화면(클라이언트) 기준이에요.
- 예약 전송은 이 창이 열려 있어야 "마지막 글/알림" 이 갱신돼요(상대 화면에는 시각이 되면 보여요).
- 서비스 워커는 네트워크 우선(4초) → 저장본이에요. 새 빌드 표시: `npm run purpletalk:stamp`.

## 대화방 기능
나가기(1:1·그룹·오픈·공간, 그룹은 「다시 초대받지 않기」 선택 → 설정의 초대 차단 목록에서 해제) · 초대하기(그룹 멤버 누구나, 공간 코드/링크, 오픈채팅 링크, 1:1→그룹 만들기) · 공지(채널·그룹·오픈채팅, 운영자 등록·수정·내리기, 메시지에서 고정) · 투표(복수·익명·마감 시각, 실시간 집계, 투표자 보기) · 톡게시판(글·댓글·상단 고정, 방마다) · 예약 메시지 상세(목록·시간 변경·지금 보내기·취소).

## 통화 화면 기능 (삼성 통화 화면 참고)
스피커(큰 소리 모드) · 볼륨 · 내 소리 차단 · 녹음(참가자 모두에게 REC 표시, 파일은 내 기기에만 저장) · 통화 자막(상대가 허용하면 각자 자기 말을 브라우저 음성 인식으로 받아써서 공유) · 통화 어시스트(소음·에코 제거, 자동 볼륨, 작은 소리 키우기, 메모, 자막 기록 대화방에 남기기/저장) · 키패드(DTMF 소리 전달) · 더보기(통화 정보, 음질·화질, 마이크·스피커 선택, 참가자별 볼륨, 보류, 다시 부르기, 화면 공유, 거울 모드) · 영상 켜기/끄기·전환.
한계: 웹에서는 이어피스/스피커 전환을 못 해서 「스피커」는 소리를 더 크게 하는 기능이에요. 실시간 통역은 번역 서비스 연결이 필요해 아직 없어요. 통화 자막은 Chrome·Edge·Safari 에서만 받아쓰기가 돼요(음성이 브라우저 제공 음성 인식 서비스로 처리돼요).

## 배포 후 할 일
1. Firebase 콘솔 → Realtime Database → 규칙에 `database.rules.all.json` 게시.
2. 콘솔 → 앱 연결에 PurpleTalk 추가 · (원하면) TURN 서버 설정.
3. 개인정보처리방침/이용약관에 PurpleTalk 대화 열람 범위 반영.
