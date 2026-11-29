/* PaLMath 문제은행: data/bank.json(검증 통과한 생성 조건) → 문제 재생성 · 쌍둥이 · 정답률 통계.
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
  function decode(d) {
    return d.entries.map((e) => ({ id: e[5], info: infoOf(d, e[0]), ii: e[0], seed: e[1], tier: e[2], kind: e[3], style: e[4], ci: e[6], lvl: e[7] }));
  }
  /** 항목 → 문제 (fp 가 다르면 null) */
  function regen(it) {
    let q = null;
    try { q = PAL.engine.make1(it.info, { seed: it.seed, tier: it.tier, kind: it.kind, style: it.style }); } catch (e) { return null; }
    if (!q || fp(q) !== it.id) return null;
    q.bankId = it.id; q.verified = it.lvl; return q;
  }
  /** 쌍둥이: 같은 단원·난이도·유형·스타일의 다른 검증 문제 (지문이 같은 문제는 제외) */
  function twins(list, it, n) {
    const pool = list.filter((x) => x.ii === it.ii && x.tier === it.tier && x.kind === it.kind && x.style === it.style && x.id !== it.id);
    const base = regen(it), out = [];
    for (const x of pool) { const q = regen(x); if (q && (!base || q.stem !== base.stem)) { out.push(x); if (out.length >= n) break; } }
    return out;
  }
  async function load(url) { const r = await fetch(url); if (!r.ok) throw new Error('bank'); const d = await r.json(); return { raw: d, list: decode(d) }; }

  /* ---------- 문제별 정답률 (palmath/qstats/{fp} = {n, c}) ---------- */
  const cache = {};
  async function stats(ids) {
    const db = g.palDb; const out = {};
    if (!db) return out;
    try { const all = await db.get('palmath/qstats'); if (all) ids.forEach((id) => { if (all[id]) out[id] = all[id]; }); } catch (e) { /* 읽기 실패는 조용히 */ }
    return out;
  }
  /** 풀이 결과를 통계에 반영 (같은 기기에서 같은 문제는 한 번만) */
  async function report(id, ok) {
    if (!id || !g.palDb || !g.palDb.inc) return;
    let seen = {}; try { seen = JSON.parse(localStorage.getItem('palmath:qseen') || '{}'); } catch (e) { /* 무시 */ }
    if (seen[id]) return; seen[id] = 1;
    try { localStorage.setItem('palmath:qseen', JSON.stringify(seen)); } catch (e) { /* 무시 */ }
    try { await g.palDb.inc('palmath/qstats/' + id, !!ok); } catch (e) { /* 무시 */ }
  }
  const pct = (s) => (s && s.n >= 5 ? Math.round((s.c / s.n) * 100) : null);

  PAL.bank = { LVL, fp, decode, regen, twins, load, stats, report, pct, cache };
})(typeof window !== 'undefined' ? window : globalThis);
