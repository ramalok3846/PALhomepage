// 테스트용 가짜 Realtime Database (PAL Mail 테스트가 써요): 키 규칙·빈 값 처리를 실제 DB 처럼 흉내 내요.
export function fakeDb(tree = {}) {
  const parts = (p) => String(p || '').split('/').filter(Boolean);
  const check = (v) => { if (v === undefined) throw new Error('undefined 는 저장할 수 없어요'); if (v && typeof v === 'object') Object.keys(v).forEach((k) => { if (/[.#$/[\]]/.test(k)) throw new Error('잘못된 키 ' + k); check(v[k]); }); };
  const norm = (v) => { if (v === null || typeof v !== 'object') return v; const o = {}; Object.keys(v).forEach((k) => { const x = norm(v[k]); if (x !== null) o[k] = x; }); return Object.keys(o).length ? (Array.isArray(v) ? Object.values(o) : o) : null; };
  const get = (p) => { const v = parts(p).reduce((n, k) => (n == null ? null : n[k]), tree); return v === undefined ? null : structuredClone(v); };
  const set = (p, v) => { check(v); v = norm(structuredClone(v)); const ks = parts(p); if (ks.some((k) => /[.#$[\]]/.test(k))) throw new Error('잘못된 경로 ' + p); const last = ks.pop(); let n = tree; for (const k of ks) n = n[k] = n[k] && typeof n[k] === 'object' ? n[k] : {}; if (v === null) delete n[last]; else n[last] = v; };
  const snap = (v) => ({ val: () => v, exists: () => v !== null });
  const ref = (p) => ({
    get: async () => snap(get(p)), set: async (v) => set(p, v), remove: async () => set(p, null),
    update: async (o) => { Object.keys(o).forEach((k) => set((p ? p + '/' : '') + k, o[k])); },
    push: async (v) => { const key = 'k' + String(Object.keys(get(p) || {}).length).padStart(6, '0'); if (v !== undefined) set(p + '/' + key, v); return { key }; },
    transaction: async (fn) => { const next = fn(get(p)); if (next === undefined) return { committed: false }; set(p, next); return { committed: true, snapshot: snap(next) }; },
    limitToLast: (n) => ({ get: async () => { const v = get(p); return snap(v ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-n)) : null); } }),
  });
  return { ref, tree };
}
