/* PALMath engine: topic registry + deterministic question generation.
 * 난이도 tier: 1 기본 · 2 표준 · 3 심화 · 4 최상(2단계 결합) · 5 킬러(3단계 결합)
 * style: single(기본) · many(보기 多: 보기 7개) · multi(정답 多: 같은 값인 보기를 모두 고르기)
 * kind: choice · multi · short · essay(서술형: 시험지에 풀이를 쓰고 교사가 채점) */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const topics = [];
  const byKey = {};
  const C = () => PAL.core;

  function defTopic(def) {
    if (byKey[def.key]) throw new Error('duplicate topic ' + def.key);
    def.gens = def.gens.map((x) => (typeof x === 'function' ? { w: 1, fn: x } : x));
    topics.push(def); byKey[def.key] = def;
  }
  const clean = (chapter) => String(chapter).replace(/\[[^\]]*\]\s*/g, '').replace(/^\d+\.\s*/, '').trim();
  function resolve(level, chapter) {
    for (const t of topics) { if (t.levels && !t.levels.includes(level)) continue; if (t.match.some((m) => m.test(chapter))) return t; }
    return null;
  }
  /** 문제 생성기가 어느 개념(중단원) 카드에 속하는지: gen 에 c 가 있으면 그것, 없으면 순서대로 고르게 나눠요 */
  const conceptOf = (t, gi) => { const gc = t.gens[gi].c; if (gc !== undefined) return gc; const n = t.concept.length; return Math.min(n - 1, Math.floor((gi * n) / t.gens.length)); };

  /* ---------- 해설: 격식체 + 구조화 ---------- */
  const FORMAL = [[/이에요/g, '이다'], [/예요/g, '이다'], [/했어요/g, '하였다'], [/해요/g, '한다'], [/돼요/g, '된다'], [/되어요/g, '된다'], [/있어요/g, '있다'], [/없어요/g, '없다'], [/같아요/g, '같다'], [/커져요/g, '커진다'], [/작아져요/g, '작아진다'], [/바뀌어요/g, '바뀐다'], [/바꿔요/g, '바꾼다'], [/나타내요/g, '나타낸다'], [/구해요/g, '구한다'], [/곱해요/g, '곱한다'], [/더해요/g, '더한다'], [/빼요/g, '뺀다'], [/나눠요/g, '나눈다'], [/써요/g, '쓴다'], [/세요/g, '센다'], [/만나요/g, '만난다'], [/가져요/g, '가진다'], [/가까워져요/g, '가까워진다'], [/않아요/g, '않다'], [/아니에요/g, '아니다'], [/이므로/g, '이므로'], [/보세요/g, '본다'], [/하세요/g, '한다'], [/이용해요/g, '이용한다'], [/이용하세요/g, '이용한다'], [/계산해요/g, '계산한다'], [/정리해요/g, '정리한다'], [/비교해요/g, '비교한다'], [/적어요/g, '적는다'], [/골라요/g, '고른다'], [/알아요/g, '안다'], [/찾아요/g, '찾는다'], [/세워요/g, '세운다'], [/풀어요/g, '푼다'], [/먼저 (\S+)해요/g, '먼저 $1한다'], [/(\S)해요/g, '$1한다'], [/(\S)에요/g, '$1이다'], [/(\S)어요/g, '$1는다']];
  const formalize = (s) => { let t = String(s); FORMAL.forEach(([a, b]) => (t = t.replace(a, b))); return t.replace(/\.\s*$/, '') + '.'; };
  const strip = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  function conceptPoints(slide) {
    const parts = String(slide.body).split(/<br\s*\/?>|(?<=\.)\s+(?=[가-힣A-Z$\\])/).map(strip).filter(Boolean);
    const withMath = parts.filter((p) => /\$/.test(p));
    return (withMath.length ? withMath : parts).slice(0, 3);
  }
  function structure(q, t, ci) {
    const slide = t.concept[ci] || t.concept[0];
    const steps = q.solution.map((x) => formalize(strip(x).length ? x : x));
    const rest = q.kind === 'choice' && q.choices ? q.choices.filter((_, i) => i !== q.correct) : [];
    const review = [];
    if (rest.length) review.push('나머지 보기 ' + rest.map((c) => strip(c).replace(/^\$|\$$/g, '') ? c : c).join(', ') + ' 은(는) 위에서 구한 값과 일치하지 않으므로 정답이 될 수 없다.');
    if (q.kind === 'multi') review.push('정답으로 고른 보기는 모두 구한 값과 같고, 나머지 보기는 값이 다르다.');
    if (q.unit) review.push('답의 단위는 ' + strip(q.unit) + ' 이다.');
    return { intent: `${t.name}(${slide.h})에 관한 문제이다. 문제의 조건을 정리한 뒤 해당 개념을 적용하여 해결한다.`, concept: { h: slide.h, points: conceptPoints(slide) }, steps, answer: q.answerText, review };
  }
  const NUM = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
  function solutionHtml(q, opts) {
    const s = q.sol; opts = opts || {};
    if (!s) return (q.solution || []).map((x) => `<p>${x}</p>`).join('');
    const ans = q.kind === 'choice' && q.choices ? `${NUM[q.correct]} ${q.choices[q.correct]}` : q.kind === 'multi' ? q.correctSet.map((i) => NUM[i]).join(', ') + ' — ' + q.correctSet.map((i) => q.choices[i]).join(', ') : s.answer;
    return `<div class="sol"><div class="sol-h">【출제 의도】</div><p>${s.intent}</p>
<div class="sol-h">【이용 개념】</div><p><b>${s.concept.h}</b></p><ul>${s.concept.points.map((p) => `<li>${p}</li>`).join('')}</ul>
<div class="sol-h">【풀이】</div><ol class="sol-steps">${s.steps.map((x, i) => `<li><b>[${i + 1}단계]</b> ${x}</li>`).join('')}</ol>
<div class="sol-h">【정답】</div><p class="sol-ans">${ans}</p>${s.review.length ? `<div class="sol-h">【검토】</div><ul>${s.review.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}</div>`;
  }

  /* ---------- 단일 문제 생성 ---------- */
  function ctxFor(info, topic, rng, o) {
    return Object.assign({ rng, fmt: o.fmt, diff: o.diff, topic: topic.key, nChoices: o.style === 'many' ? 7 : (info.level === 'elementary' && Number(info.grade) <= 3 ? 4 : 5), chapterClean: clean(info.chapter) }, info);
  }
  function genOne(info, topic, seed, o) {
    const rng = PAL.Rng(seed);
    const ctx = ctxFor(info, topic, rng, o);
    ctx.ext = /^[XYZW]/.test(String(seed)); ctx.ext2 = /^[YZW]/.test(String(seed)); ctx.ext3 = /^[ZW]/.test(String(seed)); ctx.ext4 = /^W/.test(String(seed)); // 시드가 X 로 시작하면 새로 추가한 문제 틀(addExt)도 쓰고, 그 밖의 시드는 예전과 똑같이 만들어요
    let idx = topic.gens.map((x, i) => i).filter((i) => { const x = topic.gens[i]; return !x.when || x.when(ctx); });
    if (o.concepts && o.concepts.length) { const f = idx.filter((i) => o.concepts.includes(conceptOf(topic, i))); if (f.length) idx = f; }
    const total = idx.reduce((a, i) => a + (topic.gens[i].w || 1), 0);
    let r = rng.next() * total, pick = idx[0];
    for (const i of idx) { r -= topic.gens[i].w || 1; if (r <= 0) { pick = i; break; } }
    const q = topic.gens[pick].fn(ctx);
    if (q) { q.ci = conceptOf(topic, pick); q.topic = topic.key; }
    return q;
  }
  const toF = (a) => (a.k === 'int' ? C().F(a.v, 1) : a.k === 'dec' ? C().F(Math.round(a.v * Math.pow(10, a.d || 1)), Math.pow(10, a.d || 1)) : C().F(a.n, a.d));
  const texOf = (a) => (a.k === 'int' ? String(a.v) : a.k === 'dec' ? C().dec(a.v) : a.k === 'mixed' ? C().T.mixed(C().F(a.n, a.d)) : C().T.f(C().F(a.n, a.d)));
  const OPN = { '+': '+', '-': '-', '×': '\\times', '÷': '\\div' };

  /** 최상/킬러: 같은 단원의 문제 2~3개를 풀어 그 정답으로 한 번 더 계산하게 하는 결합형 */
  function composite(info, topic, seed, o, steps) {
    const rng = PAL.Rng(seed + '|comp'), subs = [], seen = new Set();
    for (let k = 0; k < 60 && subs.length < steps; k++) {
      let q; try { q = genOne(info, topic, `${seed}|s${k}`, Object.assign({}, o, { fmt: 'short', diff: o.diff || 2, style: 'single' })); } catch (e) { continue; }
      if (!q || !q.ans || q.kind !== 'short' || !['int', 'dec', 'frac', 'mixed'].includes(q.ans.k) || seen.has(q.stem)) continue;
      const f = toF(q.ans); if (Math.abs(f.n / f.d) > 5000) continue;
      seen.add(q.stem); subs.push({ q, f });
    }
    if (subs.length < steps) return null;
    const allInt = subs.every((s) => s.f.d === 1 && Math.abs(s.f.n) <= 60);
    const nm = ['가', '나', '다'], vars = ['a', 'b', 'c'];
    let expr, val; const [A, B, Cc] = subs.map((s) => s.f);
    const fa = C().F;
    if (steps === 2) {
      const ops = allInt ? ['+', '-', '×'] : ['+', '-'], op = rng.pick(ops);
      let x = A, y = B, xv = 'a', yv = 'b';
      if (op === '-' && A.n / A.d < B.n / B.d) { x = B; y = A; xv = 'b'; yv = 'a'; }
      val = op === '+' ? fa.add(x, y) : op === '-' ? fa.sub(x, y) : fa.mul(x, y);
      if (op === '×' && Math.abs(val.n) > 2500) return null;
      expr = `${xv} ${OPN[op]} ${yv}`;
    } else {
      const forms = allInt ? ['a+b-c', 'a*b-c', '(a+b)*c', 'a+b+c'] : ['a+b-c', 'a+b+c'], form = rng.pick(forms);
      if (form === 'a+b-c') { val = fa.sub(fa.add(A, B), Cc); expr = 'a + b - c'; }
      else if (form === 'a*b-c') { val = fa.sub(fa.mul(A, B), Cc); expr = 'a \\times b - c'; }
      else if (form === '(a+b)*c') { val = fa.mul(fa.add(A, B), Cc); expr = '(a + b) \\times c'; }
      else { val = fa.add(fa.add(A, B), Cc); expr = 'a + b + c'; }
      if (Math.abs(val.n / val.d) > 4000) return null;
    }
    if (val.n / val.d <= 0 && !allInt) return null;
    const blocks = subs.map((s, i) => `<div class="sub"><b>[${nm[i]}]</b> ${s.q.stem}${s.q.figure ? `<div class="subfig">${s.q.figure}</div>` : ''}</div>`).join('');
    const stem = `다음 ${nm.slice(0, steps).map((x) => `[${x}]`).join(', ')}의 정답을 각각 $${vars.slice(0, steps).join('$, $')}$ 라 할 때, $${expr}$ 의 값을 구하시오.<br>${blocks}`;
    const ans = val.d === 1 ? { k: 'int', v: val.n } : { k: 'frac', n: val.n, d: val.d };
    const ctx = ctxFor(info, topic, PAL.Rng(seed + '|cm'), Object.assign({}, o, { diff: steps + 2 }));
    ctx.fmt = o.fmt === 'short' ? 'short' : 'choice'; ctx.nChoices = o.style === 'many' ? 7 : 5;
    const sol = [];
    subs.forEach((s, i) => { sol.push(`[${nm[i]}] ` + s.q.solution.join(' ') + ` 따라서 $${vars[i]} = ${texOf(s.q.ans)}$ 이다.`); });
    sol.push(`$${expr}$ 에 ${vars.slice(0, steps).map((v, i) => `$${v} = ${texOf(subs[i].q.ans)}$`).join(', ')} 를 대입하면 $${texOf(ans)}$ 이다.`);
    const q = C().make(ctx, { stem, answer: ans, solution: sol, diff: steps + 2 });
    q.tier = steps + 2; q.ci = subs[0].q.ci; q.topic = topic.key; q.diff = steps + 2;
    q.sub = subs.map((x) => ({ stem: x.q.stem, figure: x.q.figure || null, ans: x.q.ans })); q.expr = expr;
    return q;
  }
  const T = () => PAL.core.T;

  /** 정답 多: 같은 값을 나타내는 보기를 모두 고르게 */
  function toMulti(q, rng) {
    const a = q.ans; if (!a || !['int', 'dec', 'frac', 'mixed'].includes(a.k) || q.kind === 'essay') return null;
    const U = a.unit ? ' ' + a.unit : '';
    const right = [], wrong = [];
    const push = (arr, s) => { if (!right.includes(s) && !wrong.includes(s)) arr.push(s); };
    if (a.k === 'int' && Math.abs(a.v) <= 999) {
      const v = a.v, av = Math.abs(v), sg = v < 0 ? '-' : '';
      const ds = []; for (let d = 2; d <= Math.min(av, 30); d++) if (av % d === 0) ds.push(d);
      if (ds.length) { const d = rng.pick(ds); push(right, `$${sg}(${d} \\times ${av / d})$`); }
      const x = rng.int(2, 20); push(right, `$${v + x} - ${x}$`.replace('$-', '$-'));
      push(right, `$${v - x} + ${x}$`.replace(/\+ -/, '- '));
      if (av >= 4) push(right, `$${v * 2} \\div 2$`);
      [1, 2, 3, 10].forEach((k) => { push(wrong, `$${v + k}$`); push(wrong, `$${v - k}$`); });
      push(wrong, `$${v * 10}$`); push(wrong, `$${rng.int(2, 9)} \\times ${rng.int(2, 9)} + ${v + 2}$`);
    } else if (a.k === 'frac' || a.k === 'mixed') {
      const f = C().F(a.n, a.d);
      [2, 3, 4].forEach((k) => push(right, `$${T().frac(f.n * k, f.d * k)}$`));
      let dd = f.d, c2 = 0, c5 = 0; while (dd % 2 === 0) { dd /= 2; c2++; } while (dd % 5 === 0) { dd /= 5; c5++; }
      if (dd === 1) push(right, `$${C().dec(f.n / f.d, 6)}$`);
      push(wrong, `$${T().frac(f.n + 1, f.d)}$`); push(wrong, `$${T().frac(f.n, f.d + 1)}$`); push(wrong, `$${T().frac(f.d, f.n)}$`); push(wrong, `$${T().frac(f.n * 2, f.d * 3)}$`); push(wrong, `$${T().frac(f.n + 1, f.d + 1)}$`);
    } else if (a.k === 'dec') {
      const sc = Math.pow(10, a.d || 1), n = Math.round(a.v * sc);
      push(right, `$${T().frac(n, sc)}$`); const ds = C().dec(a.v, 6); push(right, '$' + (ds.indexOf('.') >= 0 ? ds + '0' : ds + '.0') + '$'); const f = C().F(n, sc); push(right, `$${T().frac(f.n, f.d)}$`);
      [0.1, 0.01, 1].forEach((k) => { push(wrong, `$${C().dec(a.v + k, 4)}$`); push(wrong, `$${C().dec(Math.max(0, a.v - k), 4)}$`); });
    } else return null;
    const R = right.slice(0, 3), W = wrong.slice(0, 6 - R.length);
    if (R.length < 2 || W.length < 2) return null;
    const items = rng.shuffle(R.map((t) => ({ t: t + U, ok: true })).concat(W.map((t) => ({ t: t + U, ok: false }))));
    const out = Object.assign({}, q, { kind: 'multi', stem: q.stem + '<br><b>위 문제의 답과 같은 값인 것을 모두 고르시오.</b>', choices: items.map((x) => x.t), correctSet: items.map((x, i) => (x.ok ? i : -1)).filter((i) => i >= 0), correct: undefined, answer: undefined });
    out.answerText = out.correctSet.map((i) => NUM[i]).join(', '); out.answerPlain = out.correctSet.map((i) => i + 1).join(',');
    out.solution = q.solution.concat([`보기를 각각 계산하거나 간단히 하여 구한 값 ${q.answerText} 와 비교한다. 같은 값인 보기는 ${out.correctSet.map((i) => NUM[i]).join(', ')} 이다.`]);
    out.style = 'multi';
    return out;
  }
  const toEssay = (q) => (q.kind === 'essay' ? q : Object.assign({}, q, { kind: 'essay', stem: q.stem + '<br><b>(서술형)</b> 풀이 과정과 답을 쓰시오.', choices: null, correct: undefined, correctSet: undefined, tier: q.tier }));

  /** 한 문항: opts {seed, tier(1~5), kind:'choice'|'short'|'essay', style, concepts, diff} */
  function make1(info, o) {
    const topic = resolve(info.level, info.chapter); if (!topic) throw new Error('no topic for ' + info.chapter);
    const tier = o.tier || (o.diff && o.diff !== 'mix' ? Number(o.diff) : 2);
    const wantKind = o.kind || 'choice', style = o.style || 'single';
    for (let attempt = 0; attempt < 40; attempt++) {
      const seed = `${o.seed}|${attempt}`, base = { fmt: wantKind === 'essay' || wantKind === 'short' ? 'short' : 'choice', diff: Math.min(tier, 3), concepts: o.concepts, style: style === 'many' ? 'many' : 'single' };
      let q = null;
      try {
        if (tier >= 4) q = composite(info, topic, seed, Object.assign({}, base, { fmt: base.fmt }), tier === 4 ? 2 : 3);
        else q = genOne(info, topic, seed, base);
        if (q && style === 'multi' && wantKind === 'choice') { const m = toMulti(q, PAL.Rng(seed + '|m')); if (m) q = m; }
        if (q && wantKind === 'essay') q = toEssay(q);
      } catch (e) { if (!e.skip && o.strict) throw e; q = null; }
      if (!q) continue;
      if (style === 'many' && wantKind === 'choice' && q.choices && q.choices.length < 6 && attempt < 30) continue; // 보기 多 는 보기가 6개 이상일 때만
      q.tier = tier; q.diff = tier; q.topic = topic.key; q.style = q.style || style;
      q.sol = structure(q, topic, q.ci || 0);
      return q;
    }
    return null;
  }

  /** (호환) 한 단원에서 여러 문제: opts {seed, count, fmt:'mixed'|'choice'|'short', diff:1|2|3|'mix', strict} */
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
      let q;
      try { q = make1(info, { seed: seedBase + '|' + info.chapter + '|' + i, tier: diff, kind: fmt === 'short' ? 'short' : 'choice', concepts: opts.concepts, strict: opts.strict }); } catch (e) { if (opts.strict && !e.skip) throw e; continue; }
      if (!q) continue;
      const key = q.stem + '|' + (q.figure ? q.figure.length : 0);
      if (seen.has(key)) continue;
      seen.add(key); q.id = out.length + 1; out.push(q);
    }
    return out;
  }

  /* ---------- 개념 학습 구성 ---------- */
  function splitPoints(body) { return String(body).split(/<br\s*\/?>/).map(strip).filter((x) => x && x.length > 1); }
  /** 대단원 > 중단원(개념 카드/차시) > 소단원(알아볼 것) > 개념(핵심 문장) */
  function outline(info) {
    const t = resolve(info.level, info.chapter); if (!t) return null;
    return { key: t.key, name: t.name, chapter: info.chapter, sections: t.concept.map((s, i) => ({ idx: i, title: s.h, goals: [`${s.h}의 뜻과 성질을 알아본다.`, `${s.h}을(를) 이용하여 문제를 해결한다.`], points: splitPoints(s.body).slice(0, 6), count: t.gens.filter((_, gi) => conceptOf(t, gi) === i).length })) };
  }
  /** 개념 슬라이드: 카드마다 '알아볼 것' + 개념 + 예제(풀이 포함) */
  function lesson(info, opts) {
    opts = opts || {};
    const t = resolve(info.level, info.chapter); if (!t) return null;
    const nEx = opts.examples === undefined ? 2 : opts.examples, slides = [];
    const o = outline(info);
    slides.push({ kind: 'intro', h: '이 단원에서 알아볼 내용', body: `<p>${t.name} 단원에서는 다음을 차례로 알아본다.</p><ol class="goal-list">${o.sections.map((s) => `<li><b>${s.title}</b></li>`).join('')}</ol>`, fig: '', goals: o.sections.map((s) => s.title) });
    t.concept.forEach((s, i) => {
      slides.push({ kind: 'concept', idx: i, h: s.h, body: s.body, fig: typeof s.fig === 'function' ? s.fig(info) : (s.fig || ''), goals: o.sections[i].goals, points: o.sections[i].points });
      const ex = [];
      for (let k = 0; k < nEx; k++) { try { const q = make1(info, { seed: `${t.key}|ex|${i}|${k}`, tier: k === 0 ? 1 : 2, kind: 'choice', concepts: [i] }); if (q && !ex.some((e) => e.stem === q.stem)) ex.push(q); } catch (e) { /* 예제 없이 진행 */ } }
      if (ex.length) slides.push({ kind: 'example', idx: i, h: `예제 — ${s.h}`, examples: ex });
    });
    const forms = []; t.concept.forEach((s) => conceptPoints(s).forEach((p) => forms.push(p)));
    slides.push({ kind: 'summary', h: '정리하기', body: `<ul class="sum-list">${forms.slice(0, 12).map((p) => `<li>${p}</li>`).join('')}</ul>`, fig: '' });
    return { key: t.key, name: t.name, slides, formulas: forms, outline: o };
  }

  /** 새 문제 틀을 추가해요. 시드가 'X' 로 시작할 때만 뽑히므로, 이전 시드로 은행에 들어간 문제는 그대로 다시 만들어져요. */
  function addExt(key, fns, w, gen) { // gen 2 = 시드가 'Y'·'Z' 로 시작할 때(2세대 틀), gen 3 = 'Z'·'W', gen 4 = 'W' 로 시작할 때만(4세대 틀) — 이미 'X' 시드로 은행에 들어간 문제가 달라지지 않도록 틀 묶음을 세대로 나눠요
    const t = byKey[key]; if (!t) throw new Error('no topic ' + key);
    const n = Math.max(1, t.concept.length); // 개념 필터에서 새 틀이 모두 '1번 개념'으로 몰리지 않도록, 추가한 순서대로 개념에 고르게 나눠 붙여요
    fns.forEach((fn, i) => t.gens.push({ w: w || 3, c: Math.min(n - 1, Math.floor((i * n) / fns.length)), when: gen === 4 ? (ctx) => ctx.ext4 : gen === 3 ? (ctx) => ctx.ext3 : gen === 2 ? (ctx) => ctx.ext2 : (ctx) => ctx.ext, fn }));
  }
  PAL.engine = { addExt, defTopic, resolve, generate, make1, lesson, outline, topics, byKey, clean, solutionHtml, formalize, conceptOf, strip };
})(typeof window !== 'undefined' ? window : globalThis);
