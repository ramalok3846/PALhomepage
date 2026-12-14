// PAL 아카데미 × Realtime Database 도우미 — 홈페이지 공용 Firebase 앱(/js/firebase-init.js)을 이어받아 써요.
// window.acDb.get/set/update/push/remove/inc/on 으로 palacademy/ 아래 데이터를 다뤄요. 보안은 database.rules.all.json 의 palacademy 노드가 맡아요.
import { getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, get, set, update, push, remove, runTransaction, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

if (!window.__acDbMock) {
  const app = getApps()[0];
  if (app) {
    const db = getDatabase(app);
    window.acDb = {
      get: async (path) => { const s = await get(ref(db, path)); return s.exists() ? s.val() : null; },
      set: (path, v) => set(ref(db, path), v),
      update: (path, v) => update(ref(db, path), v),
      push: async (path, v) => (await push(ref(db, path), v)).key,
      key: (path) => push(ref(db, path)).key,
      remove: (path) => remove(ref(db, path)),
      inc: (path, d) => runTransaction(ref(db, path), (cur) => (Number(cur) || 0) + d),
      // 바뀔 때마다 cb(값) — 돌려준 함수를 부르면 그만 들어요 (메시지함 · 출석체크)
      on: (path, cb) => onValue(ref(db, path), (s) => cb(s.exists() ? s.val() : null), () => cb(null)),
    };
  }
}
window.dispatchEvent(new Event("acdb-ready"));
