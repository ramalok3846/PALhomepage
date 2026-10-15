※ 이번 버전: Firebase 규칙을 poland-quiz/database.rules.json 내용으로 다시 게시해야 실시간 모니터링이 동작해요.
PaLhomepage 리포에 폴란드 퀴즈 추가하기 (이 zip 을 리포 맨 위에 그대로 덮어쓰기)

들어 있는 것
  poland-quiz/        새 폴더 (퀴즈 앱 + 오프라인 설치 파일 + 규칙 참고본)
  middleware.js       /poland-quiz/ 허용 + 슬래시 없는 주소 리다이렉트 추가 (Vercel용, 3줄 수준)
  worker/index.js     같은 내용 (Cloudflare Worker용)

순서
1) 위 3가지를 리포 루트에 덮어쓰고 commit/push  (Vercel 자동 배포, 나중에 Cloudflare 로 옮겨도 그대로 동작)
2) Firebase 콘솔 → Realtime Database → 규칙 → poland-quiz/database.rules.json 내용으로 교체 → 게시
   (기존 규칙 그대로 + pq 항목만 추가한 합본. $other 가 막고 있어서 pq 를 추가해야 해요)
3) https://www.ramalok.kr/poland-quiz/  을 각 기기에서 인터넷 연결된 상태로 한 번 열기 (끝의 / 포함)
4) 관리자: 우측 하단 3번 탭 → PIN → ☁ 클라우드 → '이미 로그인된 구글 가져오기' → 연결 테스트
   (www.ramalok.kr 에서 홈페이지 구글 로그인을 해 둔 브라우저면 바로 가져와져요)

Cloudflare 앞단 설정 팁
- Rocket Loader / Auto Minify(HTML·JS) 는 /poland-quiz/* 에서 끄기 (인라인 스크립트가 깨질 수 있어요)
- Bot Fight Mode / 챌린지는 /poland-quiz/* 에 걸지 않기 (학생 기기에서 인증창이 뜨면 곤란해요)
- Firebase(identitytoolkit·firebasedatabase.app)는 기기가 직접 호출하므로 Cloudflare 를 거치지 않아요

[이번 업데이트에서 추가된 것]
- 문제 수 / 섞기 / 문제 편집 (관리자 → 📝 문제·정답)
- 1문제 모드: 푼 뒤 제출하면 정답/오답이 큰 화면으로 바로 나와요
- 기능별 주소: /poland-quiz/admin/ monitor/ questions/ records/ settings/ cloud/ answers/ one/ reset/
  (?admin=mon, ?n=1&shuffle=1&mode=single 같은 파라미터도 직접 쓸 수 있어요)
- Firebase 규칙(poland-quiz/database.rules.json)은 live 항목 때문에 다시 게시해야 해요

[추가 반영] 이용 안내(설명서)·PDF(guide.pdf, /poland-quiz/guide/), 참가자 이름·학적 지정(이름만 가능),
모르겠어요 버튼 확대, 상단 진행 바. Firebase 규칙(live 포함)을 다시 게시하세요.
[추가] 버튼으로 이동하면 주소창이 같이 바뀜(?admin=탭, ?guide).

[추가] 시트 머리 국기·제목 중복 제거, ✕ 끝내기(확인창·참여 횟수 차감 없음, 횟수는 제출 결과 화면 기준),
문제 이미지(최대 4장), 🎲 출제 이력(참여 기록 탭·CSV).

[추가] 이모티콘 전체 제거, 담백한 단색 테마(그라데이션·글로우 제거), 휴대폰 화면 정리,
상단 진행 바가 계속 움직임, 결과 화면 '폭죽 다시 보기' 삭제 + N초 뒤 자동으로 처음 화면(기본 5초, 관리자 > 결과 모드에서 변경/0=끔).

[연동 기능 추가]
- 관리자 > 연동 탭: 문제 푸는 기기에서 "코드 받기", 정답 보는 기기에서 "코드 입력".
- 정답 보는 기기는 관리자 로그인이 필요하고, 오른쪽 패널로 일시정지/시간/메시지/문제 조작이 가능해요.
- Firebase 규칙을 다시 게시하세요 (database.rules.json 의 link 블록 추가됨).

[이번 변경]
- 안내 PDF: guide.pdf를 열면 앱 첫 화면이 나오던 문제 수정(sw.js pq-v5). 다운로드는 PDF/JPG/PNG 선택(기본 PDF). guide.pdf/png/jpg 포함.
- ?reset: 지울 항목을 번호로 고르고(키보드 1 3 Enter) 한 번 더 확인. ?reset=1,3 / ?reset=all 로 미리 선택 가능.
- 관리자: 클라우드 탭 처음 열 때 경고, '파라미터 안내' 탭 추가.
- 진행 바: 흰 트랙, 오른쪽이 옅어지는 빨간 그라데이션, 끝을 따라가는 화살표 라벨(푼 문제/전체 · %).
- Firebase 규칙은 지난번(link 블록)에서 바뀐 것이 없어요.

[이번 변경 2]
- 클라우드 탭: 진입 경고 제거. '앱 초기화'와 '서버 설정 다시 받기' 버튼을 누를 때 주의 팝업.
- ?reset / ?reset=all / ?reset=1,3 : 번호 선택(터치·클릭·키보드) → 주의 팝업 → 단계별 진행 화면 → 서버에서 최신 설정·앱 다시 받기.
- 관리자 > 참여·입력: 학년/반/번호/이름/서명을 항목별로 필수·선택·고정·사용 안 함으로 설정, 선택지 범위 지정, 프리셋 버튼.
- 모니터링·연동: 상대 화면을 직접 눌러(터치/클릭/입력) 조작 가능. 패널의 '터치' 체크로 끄고 켤 수 있어요.
- Firebase 규칙 변경 없음 (link 블록은 지난번 것 그대로).

[이번 업데이트 (v19)]
- Firebase 규칙을 poland-quiz/database.rules.json 내용으로 다시 게시하세요 (link + media 항목 추가됨. 안 하면 미디어 동기화가 막혀요).
- 관리자 하단 고정 저장 바, 결과 화면 플로팅 끝내기 바(자동 복귀 시간 조절, 터치하면 다시 셈),
  설정 업데이트 / 앱 업데이트 분리 (?update=settings, ?update=app, &force=1, &hard=1,
  /poland-quiz/update-settings/, /poland-quiz/update-app/),
  관리자 로그인 20분 세션 + 작은 타이머 + 갱신 버튼, 문제 미디어(이미지·GIF·영상·음성 최대 12개),
  문제 순서 변경, 정답 봉인(개발자도구 검색에 정답 안 나옴. 단, 난독화 수준이며 완전한 보안은 아님).

[v.10.4.5] 프로그램 내용은 같고 버전 표시만 올린 업데이트 테스트용 빌드예요.
앱 버전/빌드 날짜는 시작 화면 아래, 관리자 > 업데이트 탭, poland-quiz/version.json 에서 확인해요.

[v.10.4.6] 빠른 화면 전환(관리자 > 결과 모드 > 빠른 화면 전환, 기본 켜짐) + 연동 반응 속도 개선
(변화가 생기면 바로 전송, 명령 확인 0.9초, Firebase 실시간 신호로 즉시 갱신). 규칙은 이전 것 그대로 쓰면 돼요.

[v.10.4.7] 첫 화면(설명) 기능: 관리자 > 첫 화면(설명), 주소 /poland-quiz/front/ (편집: /poland-quiz/front-edit/).
화면 아무 곳이나 눌러 시작 -> 시작 화면(버튼) -> 시험. 이미지·GIF·노래·받을 파일, **굵게** 등 서식, 화이트 모드 기본.
기본은 꺼져 있어요. 관리자에서 "첫 화면 사용"을 켜세요. 규칙은 이전 것 그대로 쓰면 돼요.
