# PurpleTalk 테스트 (개발용 · 배포되지 않음)

| 파일 | 내용 |
|---|---|
| `rules.test.mjs` | Firebase 규칙 233개 (공간·채널·DM·그룹·오픈채팅·통화·신고·정지·삭제 흐름) |
| `e2e.mjs` | 실제 브라우저 여러 명: 소개 페이지 · 공간/초대 · 메시지 · 리액션 · 답장 · 수정 · 삭제 · 예약 · 1:1 · **음성/영상 통화 · 그룹 영상통화(3명)** · 오픈채팅 · 프로필 · 모바일 배치 |
| `e2e2.mjs` | 관리자 화면 · 신고 → 삭제 · 유해/도배 감지 · 정지 · 공지/점검 모드 · 다크+노랑 테마 · 모바일 영상통화 |
| `stub-init.js` · `stub-sso.js` | 테스트에서만 쓰는 로그인 대역(에뮬레이터 Auth). 운영 코드는 건드리지 않아요 |

## 실행
```bash
# 한 번만: 도구 설치
mkdir -p /tmp/ptt && cd /tmp/ptt && npm i firebase-tools@13 @firebase/rules-unit-testing@3 firebase@10.12.2
cd <저장소>
bash purpletalk/tools/test/run.sh rules        # 규칙 233개
npm run dev &                                  # e2e 는 개발 서버(8765)가 필요해요
bash purpletalk/tools/test/run.sh e2e          # 브라우저 91개 (통화: 소리 조각·영상 프레임·키패드·녹음·자막·보류 …)
bash purpletalk/tools/test/run.sh e2e2         # 관리자·신고·정지·점검·모바일 통화 18개
```
`PTT=<폴더>` 로 도구 설치 위치를 바꿀 수 있고, `playwright`(Chromium)가 필요해요. 스크린샷은 `SHOT_DIR`(기본 /tmp/pt-shots)에 저장돼요.

## 정의되지 않은 이름 점검
`npm run check` 의 `tools/check-modules.mjs` 가 import 를 빠뜨린 이름(예: `TS is not defined`)을 자동으로 찾아요. 더 정밀하게 보려면 아래 eslint 를 선택적으로 쓰세요.
```bash
npx eslint@8 --no-eslintrc -c purpletalk/tools/eslintrc.json purpletalk/js/*.js     # no-undef: 빠뜨린 import 를 찾아 줘요
```
