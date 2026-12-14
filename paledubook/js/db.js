// PAL Edu Book × Realtime Database — 홈페이지 공용 Firebase 앱(/js/firebase-init.js)을 이어받아 써요.
// window.pebDb.get/set/update/push/remove/key 로 paledubook/ 아래 데이터를 다뤄요. 보안은 database.rules.all.json 의 paledubook 노드가 맡아요.
import { getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, get, set, update, push, remove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

if (!window.__pebDbMock) {
  const app = getApps()[0];
  if (app) {
    const db = getDatabase(app);
    window.pebDb = {
      get: async (path) => { const s = await get(ref(db, path)); return s.exists() ? s.val() : null; },
      set: (path, v) => set(ref(db, path), v),
      update: (path, v) => update(ref(db, path), v),
      push: async (path, v) => (await push(ref(db, path), v)).key,
      key: (path) => push(ref(db, path)).key,
      remove: (path) => remove(ref(db, path)),
    };
  }
}
window.dispatchEvent(new Event("pebdb-ready"));
