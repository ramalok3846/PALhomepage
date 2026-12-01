// PALMath × Realtime Database 도우미 — 홈페이지 공용 Firebase 앱(/js/firebase-init.js)을 그대로 이어받아 써요.
// window.palDb.get/set/update/push 로 학습 기록(palmath/users/{uid})·건의함·OMR 답안(palmath/omr/{코드})을 다뤄요.
// 보안은 Realtime Database 규칙이 맡아요 (루트 database.rules.all.json 의 palmath 노드).
import { getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, get, set, update, push, runTransaction } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

if (!window.__palDbMock) { // (테스트에서 가짜 DB를 끼울 수 있게)
  const app = getApps()[0];
  if (app) {
    const db = getDatabase(app);
    window.palDb = {
      get: async (path) => { const s = await get(ref(db, path)); return s.exists() ? s.val() : null; },
      set: (path, v) => set(ref(db, path), v),
      update: (path, v) => update(ref(db, path), v),
      push: (path, v) => push(ref(db, path), v),
      // 문제 통계 카운터: {n: 푼 사람 수, c: 맞힌 사람 수} 를 트랜잭션으로 +1
      inc: (path, ok) => runTransaction(ref(db, path), (cur) => ({ n: ((cur && cur.n) || 0) + 1, c: ((cur && cur.c) || 0) + (ok ? 1 : 0) })),
    };
  }
}
window.dispatchEvent(new Event("palmath-db-ready"));
