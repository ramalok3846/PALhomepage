/* PALMath 문제은행: data/bank.json(검증 통과한 생성 조건) → 문제 재생성 · 쌍둥이 · 정답률 통계.
 * 은행 항목 = [단원idx, 시드, 난이도, 유형, 스타일, fp, 개념idx, 검증수준]
 * 문제는 엔진이 같은 시드로 다시 만들고, 지문 해시(fp)가 다르면(엔진이 바뀌어 문제가 달라졌으면) 숨겨요. */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const LVL = { 2: 'Python 독립 풀이 일치', 1: '서술형 구조 검증' };

  /** 두 가지 FNV-1a 를 이어 16자리 16진수 지문 → 통계 키(Firebase 키로 안전) */
  function fp(q) {
    const s = JSON.stringify([q.stem, q.answerText, q.figure || '', q.kind, q.choices || null]);
    let a = 0x811c9dc5, b = 0x01000193 ^ 0x9747b28c;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x85ebca6b) >>> 0; b = (b ^ (b >>> 13)) >>> 0; }
    return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
  }
  const infoOf = (d, i) => { const x = d.infos[i]; return { level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] }; };
  const ckOf = (info) => `${info.level}|${info.grade}|${info.semester}|${info.chapter}`;
  function decode(d) {
    return d.entries.map((e) => { const info = infoOf(d, e[0]); return { id: e[5], info, ck: ckOf(info), seed: e[1], tier: e[2], kind: e[3], style: e[4], ci: e[6], lvl: e[7], cat: e[8] ? Number(String(e[8])[0]) || 0 : 0, sg: e[8] ? String(e[8]).slice(1) : '' }; });
  }
  /** 기부로 들어온 "고정 문제"(시드로 만들지 않고 글 그대로 저장) → 문제 */
  function staticQ(it) {
    const d = it.st; if (!d || !d.stem) return null;
    const q = { stem: d.stem, figure: null, kind: d.kind === 'choice' ? 'choice' : 'short', choices: d.choices || null, correct: d.correct == null ? null : d.correct, correctSet: null, ans: d.answer, answer: d.answer, answerText: d.answerText, answerPlain: String(d.answerText || '').replace(/[$]/g, ''), unit: '', solution: d.solution || [], tier: d.tier || 2, diff: d.tier || 2, ci: 0, topic: 'donated', donated: true, credit: d.credit || '' };
    q.bankId = it.id; q.verified = it.lvl; return q;
  }
  /** 기부 문제 파일(bank-donated.ndjson) → 항목 목록 */
  async function loadDonated(base) {
    try {
      const r = await fetch(`${base}bank-donated.ndjson`); if (!r.ok) return [];
      return (await r.text()).split('\n').filter(Boolean).map((l) => {
        try { const d = JSON.parse(l), info = { level: d.info[0], grade: d.info[1], semester: d.info[2], revision: d.info[3], chapter: d.info[4] }; return { id: d.id, info, ck: ckOf(info), seed: '', tier: d.tier || 2, kind: d.kind, style: 'single', ci: 0, lvl: 2, cat: Number(String(d.cat || '1')[0]) || 1, sg: String(d.cat || '').slice(1), st: d }; } catch (e) { return null; }
      }).filter(Boolean);
    } catch (e) { return []; }
  }
  /** 항목 → 문제 (fp 가 다르면 null) */
  function regen(it) {
    if (it && it.st) return staticQ(it);
    let q = null;
    try { q = PAL.engine.make1(it.info, { seed: it.seed, tier: it.tier, kind: it.kind, style: it.style }); } catch (e) { return null; }
    if (!q || fp(q) !== it.id) return null;
    q.bankId = it.id; q.verified = it.lvl; return q;
  }
  /** 쌍둥이: 같은 단원·난이도·유형·스타일의 다른 검증 문제 (지문이 같은 문제는 제외) */
  function twins(list, it, n) {
    const pool = list.filter((x) => x.ck === it.ck && x.tier === it.tier && x.kind === it.kind && x.style === it.style && x.id !== it.id);
    const base = regen(it), out = [];
    for (const x of pool) { const q = regen(x); if (q && (!base || q.stem !== base.stem)) { out.push(x); if (out.length >= n) break; } }
    return out;
  }
  /** 학교급·학년별 조각(bank-elementary-3.ndjson 등)을 필요한 것만 받아 합쳐요 */
  const shards = {}, GR = { elementary: 6, middle: 3, high: 3 };
  async function loadShard(base, lv, gr) {
    const key = `${lv}-${gr}`;
    if (!shards[key]) shards[key] = fetch(`${base}bank-${key}.ndjson`).then(async (r) => {
      if (!r.ok) return [];
      const lines = (await r.text()).split('\n'); const head = JSON.parse(lines[0]), entries = []; for (let i = 1; i < lines.length; i++) if (lines[i]) entries.push(JSON.parse(lines[i]));
      return decode({ infos: head.infos, entries });
    });
    return shards[key];
  }
  /** level ''=전체 학교급, grade ''=전체 학년 */
  async function loadSet(base, level, grade) {
    const lvs = level ? [level] : Object.keys(GR), jobs = [];
    lvs.forEach((lv) => { const gs = grade ? [Number(grade)] : Array.from({ length: GR[lv] }, (_, i) => i + 1); gs.forEach((g) => { if (g <= GR[lv]) jobs.push(loadShard(base, lv, g)); }); });
    return (await Promise.all(jobs)).reduce((a, x) => a.concat(x), []);
  }
  /** 서버가 몇 분마다 올리는 새 검증 문제(palmath/bankx) — 파일에 합쳐지기 전에도 바로 보여 줘요 */
  async function loadLive() {
    if (!g.palDb) return [];
    try {
      const f = (await g.palDb.get('palmath/bankx')) || {};
      return Object.keys(f).map((id) => { const v = f[id], info = { level: v[0], grade: v[1], semester: v[2], revision: v[3], chapter: v[4] }; return { id, info, ck: ckOf(info), seed: v[5], tier: v[6], kind: v[7], style: v[8], ci: v[9], lvl: v[10], live: true }; });
    } catch (e) { return []; }
  }
  /** 격리된(정답이 의심되는) 문제 목록 — 은행에서 숨겨요 */
  async function loadQuarantine(base) { try { const r = await fetch(`${base}bank-quarantine.json`); return r.ok ? new Set((await r.json()).ids || []) : new Set(); } catch (e) { return new Set(); } }
  /** 문제 신고(정답·문제가 이상해요): 서로 다른 3명 이상이 신고하면 서버가 자동으로 격리해요 */
  async function reportProblem(id, uid, why) {
    if (!g.palDb || !uid) return false;
    const seen = JSON.parse(localStorage.getItem('palmath:reported') || '{}'); if (seen[id]) return true;
    try { await g.palDb.push('palmath/reports', { id, uid, at: Date.now(), why: String(why || '').slice(0, 200) }); seen[id] = 1; localStorage.setItem('palmath:reported', JSON.stringify(seen)); return true; } catch (e) { return false; }
  }
  async function load(url) { const r = await fetch(url); if (!r.ok) throw new Error('bank'); const d = await r.json(); return { raw: d, list: decode(d) }; }

  /* ---------- 문제별 정답률 (palmath/qstats/{fp} = {n, c}) ---------- */
  const cache = {};
  /** 보이는 문제의 통계만 가져와요(문제 수가 많아도 가벼워요). 이미 가져온 것은 다시 받지 않아요. */
  async function stats(ids) {
    const db = g.palDb; if (!db) return {};
    await Promise.all(ids.filter((id) => !(id in cache)).map(async (id) => { try { cache[id] = (await db.get('palmath/qstats/' + id)) || null; } catch (e) { /* 읽기 실패는 조용히 */ } }));
    const out = {}; ids.forEach((id) => { if (cache[id]) out[id] = cache[id]; }); return out;
  }
  /** 전체 통계(정답률로 거르거나 정렬할 때만) */
  let allLoaded = false;
  async function statsAll() {
    if (allLoaded || !g.palDb) return cache; allLoaded = true;
    try { const all = (await g.palDb.get('palmath/qstats')) || {}; Object.keys(all).forEach((id) => { cache[id] = all[id]; }); } catch (e) { allLoaded = false; }
    return cache;
  }
  const seenSet = () => { try { return JSON.parse(localStorage.getItem('palmath:qseen') || '{}'); } catch (e) { return {}; } };
  /** 풀이 결과를 통계에 반영 (같은 기기에서 같은 문제는 한 번만). 푼 기록은 로그인 없이도 이 기기에 남겨 "안 푼 문제 추천"에 써요. */
  async function report(id, ok) {
    if (!id) return;
    const seen = seenSet(); if (seen[id]) return; seen[id] = 1;
    try { const k = Object.keys(seen); if (k.length > 6000) k.slice(0, k.length - 6000).forEach((x) => delete seen[x]); localStorage.setItem('palmath:qseen', JSON.stringify(seen)); } catch (e) { /* 무시 */ }
    if (!g.palDb || !g.palDb.inc) return;
    try { await g.palDb.inc('palmath/qstats/' + id, !!ok); } catch (e) { /* 무시 */ }
  }
  /** 내 풀이 기록으로 고르는 맞춤 문제: 약한 단원 우선 · 아직 안 푼 문제 · 내 정답률에 맞는 난이도 · 안 풀어 본 단원도 조금 섞어요 */
  function recommend(list, progress, wrongIds, n, rnd) {
    const seen = seenSet(), skip = new Set(Object.keys(seen).concat(wrongIds || []));
    const stat = {}; Object.values(progress || {}).forEach((p) => { if (p && p.info && p.total) stat[p.info.chapter] = { acc: p.correct / p.total, n: p.total }; });
    const pool = list.filter((x) => !skip.has(x.id) && x.kind !== 'essay');
    const score = (x) => {
      const s = stat[x.info.chapter]; let sc = Math.random() * 0.5;
      if (rnd) sc = rnd() * 0.5;
      if (!s) return sc + 0.6;                                   // 아직 안 해 본 단원: 조금 섞기
      sc += (1 - s.acc) * 2;                                      // 약할수록 먼저
      const want = s.acc < 0.5 ? 2 : s.acc < 0.8 ? 3 : 4;        // 정답률에 맞는 난이도
      sc -= Math.abs(x.tier - want) * 0.5;
      return sc;
    };
    return pool.map((x) => [score(x), x]).sort((a, b) => b[0] - a[0]).slice(0, n * 4).sort(() => (rnd ? rnd() : Math.random()) - 0.5).slice(0, n).map((a) => a[1]);
  }
  const pct = (s) => (s && s.n >= 5 ? Math.round((s.c / s.n) * 100) : null);

  PAL.bank = { LVL, fp, loadShard, loadDonated, staticQ, decode, regen, twins, load, loadSet, loadLive, loadQuarantine, reportProblem, stats, statsAll, report, recommend, seenSet, pct, cache };
})(typeof window !== 'undefined' ? window : globalThis);
