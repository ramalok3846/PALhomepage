/* PaLMath engine: topic registry + deterministic question generation. */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const topics = [];
  const byKey = {};

  /** def: { key, name, match: RegExp[], levels?: ['elementary'..], concept: [{h, body, fig?: ()=>svg}], gens: [{w, fn, when?}] , formulas?: [] } */
  function defTopic(def) {
    if (byKey[def.key]) throw new Error('duplicate topic ' + def.key);
    def.gens = def.gens.map((x) => (typeof x === 'function' ? { w: 1, fn: x } : x));
    topics.push(def); byKey[def.key] = def;
  }

  const clean = (chapter) => String(chapter).replace(/\[[^\]]*\]\s*/g, '').replace(/^\d+\.\s*/, '').trim();
  function resolve(level, chapter) {
    for (const t of topics) {
      if (t.levels && !t.levels.includes(level)) continue;
      if (t.match.some((m) => m.test(chapter))) return t;
    }
    return null;
  }

  /** ctx: {level, grade, semester, chapter, revision}  opts: {seed, count, fmt:'mixed'|'choice'|'short', diff: 1|2|3|'mix'} */
  function generate(info, opts) {
    opts = opts || {};
    const topic = resolve(info.level, info.chapter);
    if (!topic) throw new Error('no topic for ' + info.chapter);
    const count = opts.count || 10, seedBase = String(opts.seed || Date.now());
    const out = [], seen = new Set();
    let attempt = 0;
    while (out.length < count && attempt < count * 40) {
      const i = attempt++;
      const rng = PAL.Rng(seedBase + '|' + info.chapter + '|' + i);
      const diff = opts.diff && opts.diff !== 'mix' ? Number(opts.diff) : (out.length < count * 0.4 ? 1 : out.length < count * 0.8 ? 2 : 3);
      let fmt = opts.fmt || 'mixed';
      if (fmt === 'mixed') fmt = rng.chance(0.65) ? 'choice' : 'short';
      const ctx = Object.assign({ rng, fmt, diff, topic: topic.key, nChoices: info.level === 'elementary' && Number(info.grade) <= 3 ? 4 : 5, chapterClean: clean(info.chapter) }, info);
      const pool = topic.gens.filter((x) => !x.when || x.when(ctx));
      const total = pool.reduce((a, x) => a + (x.w || 1), 0);
      let r = rng.next() * total, pick = pool[0];
      for (const x of pool) { r -= x.w || 1; if (r <= 0) { pick = x; break; } }
      let q;
      try { q = pick.fn(ctx); } catch (e) { if (opts.strict && !e.skip) throw e; continue; }
      if (!q) continue;
      const key = q.stem + '|' + (q.figure ? q.figure.length : 0);
      if (seen.has(key)) continue;
      seen.add(key);
      q.id = out.length + 1; q.topic = topic.key;
      out.push(q);
    }
    return out;
  }

  /** concept slides for chapter */
  function lesson(info) {
    const t = resolve(info.level, info.chapter);
    if (!t) return null;
    return { key: t.key, name: t.name, slides: t.concept.map((s) => ({ h: s.h, body: s.body, fig: typeof s.fig === 'function' ? s.fig(info) : (s.fig || '') })), formulas: t.formulas || [], tips: t.tips || [] };
  }

  PAL.engine = { defTopic, resolve, generate, lesson, topics, byKey, clean };
})(typeof window !== 'undefined' ? window : globalThis);
