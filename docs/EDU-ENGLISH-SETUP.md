# PALEnglishBank — 직접 해 주셔야 하는 설정

1. **Firebase 콘솔 → Realtime Database → 규칙**: 저장소의 `database.rules.all.json` 전체를 붙여 넣고 **게시**하세요. (`edupalbank/english` 노드 추가 — 안 하면 로그인해도 학습 기록이 계정에 저장되지 않고 이 기기에만 남아요.)
2. **GitHub → Settings → Actions → General → Workflow permissions** 를 **Read and write permissions** 로. (`edu-english-bank-grow` 가 매일 새벽 main 에 문제를 커밋해요. main 보호 규칙이 있으면 이 푸시를 허용해야 해요.)
3. 첫 실행은 **Actions 탭 → edu-english-bank-grow → Run workflow** 로 한 번 눌러 확인하세요. (Tatoeba·단어표를 내려받는 곳이라 이 작업 환경에서는 직접 시험하지 못했어요.)
4. Claude 매일 작업(05:17 KST)은 예약 작업으로 등록돼 있어요. 지침은 `edu-palbank/english/tools/DAILY-TASK.md` — 바꾸고 싶으면 이 파일만 고치면 돼요.
5. 주소는 `ramalok.kr/edu-palbank/english` 예요.
