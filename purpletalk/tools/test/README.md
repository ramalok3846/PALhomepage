# PurpleTalk 테스트 (개발용 · 배포되지 않음)

| 파일 | 내용 |
|---|---|
| `rules.test.mjs` | Firebase 규칙 174개 (공간·채널·DM·그룹·오픈채팅·통화·신고·정지·삭제 흐름) |
| `e2e.mjs` | 실제 브라우저 여러 명: 소개 페이지 · 공간/초대 · 메시지 · 리액션 · 답장 · 수정 · 삭제 · 예약 · 1:1 · **음성/영상 통화 · 그룹 영상통화(3명)** · 오픈채팅 · 프로필 · 모바일 배치 |
| `e2e2.mjs` | 관리자 화면 · 신고 → 삭제 · 유해/도배 감지 · 정지 · 공지/점검 모드 · 다크+노랑 테마 · 모바일 영상통화 |
| `stub-init.js` · `stub-sso.js` | 테스트에서만 쓰는 로그인 대역(에뮬레이터 Auth). 운영 코드는 건드리지 않아요 |

## 실행
```bash
# 한 번만: 도구 설치 (저장소 밖 임시 폴더 권장)
mkdir -p /tmp/ptt && cd /tmp/ptt && npm i firebase-tools@13 @firebase/rules-unit-testing@3 firebase@10.12.2
cd <저장소>/purpletalk/tools/test
/tmp/ptt/node_modules/.bin/firebase emulators:exec --only database --project demo-pt "node rules.test.mjs"
# 브라우저 테스트: 다른 터미널에서 npm run dev (8765) 를 켜 두고
/tmp/ptt/node_modules/.bin/firebase emulators:exec --only auth,database --project demo-pt "node e2e.mjs"
/tmp/ptt/node_modules/.bin/firebase emulators:exec --only auth,database --project demo-pt "node e2e2.mjs"
```
`playwright`(Chromium)이 필요해요. 스크린샷은 `SHOT_DIR`(기본 /tmp/pt-shots)에 저장돼요.
