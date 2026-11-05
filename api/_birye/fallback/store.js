// 저장소: 운영은 Firebase Realtime Database(Admin SDK), 테스트·로컬은 메모리.
// 모든 비례식당 데이터는 DB 의 `birye/` 아래에만 저장합니다. (규칙상 클라이언트는 접근 불가 — 서버(Admin SDK)만 읽고 씁니다)
//
// 인터페이스: get(path) set(path,v) update(path,obj) remove(path) transaction(path,fn)
//   * transaction: fn(현재값) → 새 값, undefined 를 돌려주면 취소. { committed, value } 반환
const ROOT = 'birye';

class MemoryStore {
  constructor() { this.data = {}; }
  _walk(path, create) {
    const parts = path.split('/').filter(Boolean);
    let node = this.data;
    for (let i = 0; i < parts.length - 1; i++) {
      if (node[parts[i]] === undefined || node[parts[i]] === null || typeof node[parts[i]] !== 'object') {
        if (!create) return null;
        node[parts[i]] = {};
      }
      node = node[parts[i]];
    }
    return { node, key: parts[parts.length - 1] };
  }
  async get(path) {
    const w = this._walk(path, false);
    if (!w) return null;
    const v = w.key === undefined ? this.data : w.node[w.key];
    return v === undefined ? null : JSON.parse(JSON.stringify(v));
  }
  async set(path, value) {
    const w = this._walk(path, true);
    if (value === null || value === undefined) delete w.node[w.key];
    else w.node[w.key] = JSON.parse(JSON.stringify(value));
    this._prune(path);
  }
  _prune(path) { // RTDB 처럼 비어 있는 부모 노드는 사라지게
    const parts = path.split('/').filter(Boolean);
    for (let n = parts.length - 1; n > 0; n--) {
      const w = this._walk(parts.slice(0, n + 1).join('/'), false);
      if (w && w.node[w.key] && typeof w.node[w.key] === 'object' && !Object.keys(w.node[w.key]).length) delete w.node[w.key];
    }
  }
  async update(path, obj) {
    for (const [k, v] of Object.entries(obj)) await this.set(path + '/' + k, v);
  }
  async remove(path) { await this.set(path, null); }
  async transaction(path, fn) {
    const cur = await this.get(path);
    const next = fn(cur);
    if (next === undefined) return { committed: false, value: cur };
    await this.set(path, next);
    return { committed: true, value: next };
  }
}

class AdminStore {
  constructor(admin) { this.db = admin.database(); }
  _ref(path) { return this.db.ref(path); }
  async get(path) { return (await this._ref(path).get()).val(); }
  async set(path, v) { await this._ref(path).set(v === undefined ? null : v); }
  async update(path, obj) { await this._ref(path).update(obj); }
  async remove(path) { await this._ref(path).remove(); }
  async transaction(path, fn) {
    const r = await this._ref(path).transaction((cur) => fn(cur === undefined ? null : cur));
    return { committed: r.committed, value: r.snapshot.val() };
  }
}

let memory = null;
function open(env) {
  if (env.BIRYE_STORE === 'memory') {
    memory = memory || new MemoryStore();
    return memory;
  }
  const { realAdmin, missingEnv } = require('../../admin-accounts.js');
  const miss = missingEnv(env);
  if (miss.length) {
    const { HttpError } = require('./util.js');
    throw new HttpError(503, '자체 저장 서버 설정이 아직 없어요. (Vercel 환경변수: ' + miss.join(', ') + ')');
  }
  return new AdminStore(realAdmin(env));
}

module.exports = { open, MemoryStore, AdminStore, ROOT, _resetMemory: () => { memory = null; } };
