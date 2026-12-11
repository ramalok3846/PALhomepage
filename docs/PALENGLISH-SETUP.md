# PALEnglish — 직접 해 주셔야 하는 설정

1. **Firebase 콘솔 → Realtime Database → 규칙**: 저장소의 `database.rules.all.json` 전체를 붙여 넣고 **게시**하세요. (이번에 `palenglish` 노드가 추가됐어요 — 안 하면 로그인해도 기록이 계정에 저장되지 않고 이 기기에만 남아요.)
2. 별도 환경변수·Secrets 는 필요 없어요. 주소는 `ramalok.kr/palenglish` 예요 (`config/site.json` 에 등록됨, 폰은 m 주소로 자동 연결).
3. 데이터 구조·저장 방식은 [`palenglish/README.md`](../palenglish/README.md) 를 보세요.
