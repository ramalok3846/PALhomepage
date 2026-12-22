/* PALMath core: seeded RNG, number/TeX helpers, question builder, answer checker.
   Works in browser (window.PAL) and Node (globalThis.PAL) so the engine can be unit-tested. */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};

  /* ---------- RNG ---------- */
  function hashSeed(str) {
    let h = 1779033703 ^ String(str).length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  }
  function Rng(seed) {
    let a = typeof seed === 'number' ? seed >>> 0 : hashSeed(String(seed));
    const next = () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const r = {
      next,
      int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
      pick: (arr) => arr[Math.floor(next() * arr.length)],
      chance: (p = 0.5) => next() < p,
      shuffle(arr) {
        const x = arr.slice();
        for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
        return x;
      },
      sample(arr, n) { return r.shuffle(arr).slice(0, n); },
      sign: () => (next() < 0.5 ? -1 : 1),
      nz(lo, hi) { let v = 0; while (v === 0) v = r.int(lo, hi); return v; }
    };
    return r;
  }
  PAL.Rng = Rng; PAL.hashSeed = hashSeed;

  /* ---------- number helpers ---------- */
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; };
  const lcm = (a, b) => Math.abs(a * b) / gcd(a, b);
  const round = (x, d = 0) => { const p = Math.pow(10, d); return Math.round((x + Number.EPSILON * Math.sign(x)) * p) / p; };
  const fix = (x, d) => { const s = round(x, d).toFixed(d); return d > 0 ? s : s; };
  /** decimal without trailing zeros */
  const dec = (x, d = 6) => { const s = String(round(x, d)); return s.indexOf('e') >= 0 ? round(x, d).toFixed(d) : s; };
  const comma = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  /** thousands separator that looks right inside KaTeX math */
  const tc = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '{,}');
  const fact = (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
  const perm = (n, r) => { let x = 1; for (let i = 0; i < r; i++) x *= (n - i); return x; };
  const comb = (n, r) => { if (r < 0 || r > n) return 0; r = Math.min(r, n - r); let x = 1; for (let i = 1; i <= r; i++) x = x * (n - r + i) / i; return Math.round(x); };
  const isPrime = (n) => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
  const primeFactors = (n) => { const m = {}; let d = 2; while (n > 1) { while (n % d === 0) { m[d] = (m[d] || 0) + 1; n /= d; } d++; if (d * d > n && n > 1) { m[n] = (m[n] || 0) + 1; break; } } return m; };
  const divisors = (n) => { const r = []; for (let i = 1; i <= n; i++) if (n % i === 0) r.push(i); return r; };

  /* fraction object {n,d} always reduced, d>0 */
  const F = (n, d = 1) => { if (d < 0) { n = -n; d = -d; } const k = gcd(n, d) || 1; return { n: n / k, d: d / k }; };
  F.add = (a, b) => F(a.n * b.d + b.n * a.d, a.d * b.d);
  F.sub = (a, b) => F(a.n * b.d - b.n * a.d, a.d * b.d);
  F.mul = (a, b) => F(a.n * b.n, a.d * b.d);
  F.div = (a, b) => F(a.n * b.d, a.d * b.n);
  F.val = (a) => a.n / a.d;
  F.eq = (a, b) => a.n === b.n && a.d === b.d;

  /* ---------- TeX helpers ---------- */
  const T = {
    frac: (n, d) => `\\frac{${n}}{${d}}`,
    f: (a) => (a.d === 1 ? String(a.n) : (a.n < 0 ? '-' : '') + `\\frac{${Math.abs(a.n)}}{${a.d}}`),
    /** mixed number tex from fraction object (improper) */
    mixed(a) {
      if (a.d === 1) return String(a.n);
      const neg = a.n < 0, n = Math.abs(a.n), w = Math.floor(n / a.d), r = n % a.d;
      if (w === 0) return (neg ? '-' : '') + `\\frac{${r}}{${a.d}}`;
      return (neg ? '-' : '') + `${w}\\frac{${r}}{${a.d}}`;
    },
    /** signed term for use inside expressions: +3 / -3 */
    sg: (n) => (n < 0 ? `- ${-n}` : `+ ${n}`),
    /** coefficient*var, omitting 1 */
    cv: (c, v) => (c === 1 ? v : c === -1 ? `-${v}` : `${c}${v}`),
    /** build polynomial from coefficients [a_n..a_0] in variable x */
    poly(cs, v = 'x') {
      const n = cs.length - 1; let s = '';
      cs.forEach((c, i) => {
        if (c === 0) return;
        const p = n - i, a = Math.abs(c);
        let term;
        if (p === 0) term = String(a);
        else term = (a === 1 ? '' : String(a)) + v + (p > 1 ? `^{${p}}` : '');
        s += s === '' ? (c < 0 ? '-' : '') + term : (c < 0 ? ' - ' : ' + ') + term;
      });
      return s === '' ? '0' : s;
    },
    /** (x + a) style factor: handles negative a */
    lin(v, a) { return a === 0 ? v : `${v} ${a < 0 ? '-' : '+'} ${Math.abs(a)}`; },
    /** ax+b */
    ax(a, b, v = 'x') { return T.poly([a, b], v); },
    sqrt: (n) => `\\sqrt{${n}}`,
    /** simplify sqrt(n) -> k sqrt(m) tex */
    sq(n) {
      let k = 1, m = n;
      for (let i = Math.floor(Math.sqrt(n)); i >= 2; i--) if (m % (i * i) === 0) { k = i; m = m / (i * i); break; }
      if (m === 1) return String(k);
      return (k === 1 ? '' : k) + `\\sqrt{${m}}`;
    },
    deg: (n) => `${n}^\\circ`
  };

  /* ---------- Question builder ---------- */
  /* answer kinds:
       {k:'int', v}  {k:'dec', v, d}  {k:'frac', n, d}  {k:'text', v}   (v shown as-is, may contain $)
       {k:'list', v:[..numbers]} (unordered set of numbers)
     ctx: { rng, fmt:'choice'|'short'|'any', nChoices, level, diff }
  */
  /** make '□' KaTeX-safe inside $..$ */
  const fixTex = (s) => {
    if (typeof s !== 'string') return s;
    // split on $...$ segments: math parts keep {,} and get \square; text parts turn {,} into plain commas
    return s.split(/(\$[^$]*\$)/).map((p) => (p[0] === '$' && p.length > 1 ? p.replace(/□/g, '\\square ') : p.replace(/\{,\}/g, ','))).join('');
  };
  const UNITS_IN_MATH = { '°': '^\\circ', '°C': '^\\circ\\text{C}', '%': '\\%' };
  function withUnit(body, unit) {
    if (!unit) return `$${body}$`;
    if (UNITS_IN_MATH[unit]) return `$${body}${UNITS_IN_MATH[unit]}$`;
    return `$${body}$ ${unit}`;
  }
  function ansText(a) {
    switch (a.k) {
      case 'int': return withUnit(Math.abs(a.v) >= 10000 ? (a.v < 0 ? '-' : '') + tc(Math.abs(a.v)) : a.v, a.unit);
      case 'dec': return withUnit(dec(a.v), a.unit);
      case 'frac': return withUnit(T.f(F(a.n, a.d)), a.unit);
      case 'mixed': return withUnit(T.mixed(F(a.n, a.d)), a.unit);
      case 'list': return `$${a.v.join(', ')}$`;
      default: return a.v;
    }
  }
  function ansPlain(a) {
    switch (a.k) {
      case 'int': return String(a.v);
      case 'dec': return dec(a.v);
      case 'frac': case 'mixed': { const f = F(a.n, a.d); return f.d === 1 ? String(f.n) : `${f.n}/${f.d}`; }
      case 'list': return a.v.join(', ');
      default: return String(a.v).replace(/\$/g, '');
    }
  }
  /** numeric distractors around a value */
  function numDistractors(rng, a) {
    const out = new Set();
    const key = (x) => ansText(x);
    const push = (x) => { if (x && key(x) !== key(a)) out.add(JSON.stringify(x)); };
    const mk = (nv) => {
      if (a.k === 'int') return { k: 'int', v: Math.round(nv), unit: a.unit };
      if (a.k === 'dec') return { k: 'dec', v: round(nv, a.d || 2), unit: a.unit };
      return null;
    };
    if (a.k === 'int' || a.k === 'dec') {
      const v = a.v, base = a.k === 'int' ? 1 : Math.pow(10, -(a.d || 1));
      const mag = Math.max(1, Math.pow(10, Math.floor(Math.log10(Math.abs(v) || 1))));
      let cands = [v + base, v - base, v + 2 * base, v - 2 * base, v * 2, v / 2, v + 10 * base, v - 10 * base, v + mag, v - mag, v * 10, v / 10, v + 3 * base, v - 3 * base, v * 3, v + 5 * base, Math.round(v * 1.5), Math.round(v * 0.75), v + 2 * mag, v - 2 * mag];
      if (v < 0) cands.push(-v);
      cands = cands.filter((c) => (v >= 0 ? c >= 0 : true) && !(a.positive && c <= 0) && !(a.unit === '°' && c > 360) && !(a.unit === '%' && c > 100));
      rng.shuffle(cands).forEach((c) => {
        if (a.k === 'int' && (!Number.isInteger(c))) return;
        if (c === v) return;
        push(mk(c));
      });
    } else if (a.k === 'frac' || a.k === 'mixed') {
      const f = F(a.n, a.d), n = f.n, d = f.d;
      const cands = [[n + 1, d], [n, d + 1], [d, n], [n + d, d], [Math.abs(n - 1), d + 1], [n + 2, d], [n * 2, d + 1], [n, d * 2], [n + 1, d + 2], [n - 1, d], [n, d - 1]];
      rng.shuffle(cands).forEach(([x, y]) => { if (y > 0 && x > 0) { const q = F(x, y); if (!F.eq(q, f)) push({ k: a.k, n: q.n, d: q.d, unit: a.unit }); } });
    }
    return Array.from(out).map((s) => JSON.parse(s));
  }

  /**
   * Make a question.
   * spec: { stem, figure, answer, distract:[answer|string], solution:[...], diff, topic, hint, unit, labels }
   *   - answer numeric kinds may be rendered as short-answer when ctx.fmt==='short'
   *   - for text answers pass distract as strings (>= n-1 items)
   */
  function make(ctx, spec) {
    const rng = ctx.rng;
    const ans = spec.answer;
    const numeric = ['int', 'dec', 'frac', 'mixed', 'list'].includes(ans.k);
    let fmt = ctx.fmt || 'any';
    if (fmt === 'any') fmt = 'choice';
    if (fmt === 'short' && !numeric) fmt = 'choice';
    if (spec.forceChoice) fmt = 'choice';
    const q = {
      stem: fixTex(spec.stem),
      figure: spec.figure || null,
      solution: (Array.isArray(spec.solution) ? spec.solution : [spec.solution]).map(fixTex),
      diff: spec.diff || ctx.diff || 1,
      topic: spec.topic || ctx.topic || '',
      hint: spec.hint || '',
      cat: spec.cat || 0, // 문제 성격 표시(4 = 창의·사고). 지문·정답이 아니라서 문제 지문 해시(fp)에는 영향 없어요
      ans: ans, unit: ans.unit || '',
      kind: fmt,
      explain: spec.explain || ''
    };
    if (fmt === 'short') {
      q.answer = ans;
      q.answerText = ansText(ans);
      q.answerPlain = ansPlain(ans);
      q.placeholder = ans.k === 'frac' || ans.k === 'mixed' ? '분수는 3/4 처럼 입력' : ans.k === 'list' ? '쉼표(,)로 구분하여 입력' : '정답 입력';
      q.unit = ans.unit || '';
      return q;
    }
    const n = ctx.nChoices || 5;
    let wrong = [];
    (spec.distract || []).forEach((d) => wrong.push(typeof d === 'string' ? d : ansText(d)));
    const correctText = ansText(ans);
    if (numeric && ans.k !== 'list') {
      numDistractors(rng, ans).forEach((d) => wrong.push(ansText(d)));
    }
    const seen = new Set([correctText]);
    wrong = wrong.filter((w) => (seen.has(w) ? false : (seen.add(w), true)));
    if (wrong.length < n - 1) {
      // guarantee enough choices with generic extras (kept sensible)
      const extras = spec.extras || [];
      extras.forEach((w) => { if (!seen.has(w)) { seen.add(w); wrong.push(w); } });
    }
    if (wrong.length < 3) { const er = new Error('not enough distractors for: ' + spec.stem); er.skip = true; throw er; }
    const numOf = (t) => { const m = String(t).match(/^\$(-?[\d{},]+(?:\.\d+)?)(?:\^\\circ(?:\\text\{C\})?|\\%)?\$/); return m ? parseFloat(m[1].replace(/[{},]/g, '')) : null; };
    const want = Math.min(n - 1, wrong.length);
    let picked = null;
    if (numeric && ans.k !== 'list') {
      // 숫자 보기는 오름차순으로 늘어놓아요. 정답이 가운데에만 몰리지 않도록, 정답보다 작은 보기 수를 0..n-1 중에서 고르게 뽑아요.
      const cv = numOf(correctText), wv = wrong.map(numOf);
      if (cv !== null && wv.every((x) => x !== null)) {
        const lo = wrong.filter((w, i) => wv[i] < cv), hi = wrong.filter((w, i) => wv[i] > cv);
        const tgt = rng.int(0, want), a = Math.min(tgt, lo.length), b = Math.min(want - a, hi.length), a2 = Math.min(want - b, lo.length);
        if (a2 + b === want) picked = rng.sample(lo, a2).concat(rng.sample(hi, b));
      }
    }
    wrong = picked || rng.sample(wrong, want); // 4 choices are acceptable when a 5th would be artificial
    let choices = rng.shuffle([correctText].concat(wrong));
    if (numeric && ans.k !== 'list') {
      // plain numbers are listed in ascending order, like real exam papers
      const nums = choices.map((t) => { const m = String(t).match(/^\$(-?[\d{},]+(?:\.\d+)?)(?:\^\\circ(?:\\text\{C\})?|\\%)?\$/); return m ? parseFloat(m[1].replace(/[{},]/g, '')) : null; });
      if (nums.every((x) => x !== null)) choices = choices.map((t, i) => [t, nums[i]]).sort((x, y) => x[1] - y[1]).map((x) => x[0]);
    }
    q.choices = choices.map(fixTex);
    q.correct = choices.indexOf(correctText);
    q.answerText = correctText;
    q.answerPlain = `${q.correct + 1}`;
    return q;
  }

  /** Multi-select question: correctIdx are indexes in options (1-based in display) */
  function multi(ctx, spec) {
    const rng = ctx.rng;
    const items = spec.options.map((t, i) => ({ t, ok: spec.correct.includes(i) }));
    const sh = rng.shuffle(items);
    return {
      stem: fixTex(spec.stem), figure: spec.figure || null, solution: [].concat(spec.solution || []).map(fixTex),
      diff: spec.diff || ctx.diff || 2, topic: spec.topic || ctx.topic || '', hint: spec.hint || '',
      kind: 'multi', choices: sh.map((x) => fixTex(x.t)),
      correctSet: sh.map((x, i) => (x.ok ? i : -1)).filter((i) => i >= 0),
      answerText: sh.map((x, i) => (x.ok ? `(${i + 1})` : '')).filter(Boolean).join(', ')
    };
  }

  PAL.core = { gcd, lcm, round, fix, dec, comma, tc, fact, perm, comb, isPrime, primeFactors, divisors, F, T, make, multi, ansText, ansPlain, numDistractors };

  /* ---------- Answer checking ---------- */
  function parseNum(s) {
    s = String(s).trim().replace(/[,\s]/g, '').replace(/[−–]/g, '-').replace(/×/g, '*');
    s = s.replace(/[^\d./\-+^eπ]/g, (c) => (c === 'π' ? c : ''));
    if (s === '') return NaN;
    // mixed: 1_1/2 not supported; allow "1 1/2" handled before strip
    if (/^-?\d+\/\d+$/.test(s)) { const [a, b] = s.split('/').map(Number); return b === 0 ? NaN : a / b; }
    const v = Number(s);
    return v;
  }
  function parseInput(raw) {
    raw = String(raw).trim().replace(/[−–]/g, '-');
    const m = raw.match(/^(-?\d+)\s+(\d+)\s*\/\s*(\d+)$/); // mixed number "1 1/2"
    if (m) { const w = Number(m[1]), n = Number(m[2]), d = Number(m[3]); return d ? (w < 0 ? w - n / d : w + n / d) : NaN; }
    return parseNum(raw);
  }
  /** returns true/false for a user's response to question q */
  PAL.check = function (q, resp) {
    if (resp === null || resp === undefined || resp === '') return false;
    if (q.kind === 'choice') return Number(resp) === q.correct;
    if (q.kind === 'multi') {
      const set = (Array.isArray(resp) ? resp : String(resp).split(',')).map(Number).filter((x) => !isNaN(x)).sort();
      const c = q.correctSet.slice().sort();
      return set.length === c.length && set.every((v, i) => v === c[i]);
    }
    const a = q.answer;
    if (a.k === 'list') {
      const arr = String(resp).split(/[,，、\s]+/).filter(Boolean).map(parseInput).filter((x) => !isNaN(x)).sort((x, y) => x - y);
      const c = a.v.slice().sort((x, y) => x - y);
      return arr.length === c.length && arr.every((v, i) => Math.abs(v - c[i]) < 1e-6);
    }
    const u = parseInput(resp);
    if (isNaN(u)) return false;
    const target = a.k === 'frac' || a.k === 'mixed' ? a.n / a.d : a.v;
    return Math.abs(u - target) < Math.max(1e-6, Math.abs(target) * 1e-9);
  };
  PAL.parseInput = parseInput;
})(typeof window !== 'undefined' ? window : globalThis);
