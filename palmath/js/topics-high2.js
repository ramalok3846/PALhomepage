/* High-school topics part 2: 대수·확률과 통계·기하·미적분·선택과목 */
(function (g) {
  'use strict';
  const PAL = g.PAL, { core, Fig, engine } = PAL, { make, multi, T, F, gcd, lcm, round, fact, comb, perm } = core;
  const N = (v, unit) => ({ k: 'int', v, unit });
  const D = (v, d, unit) => ({ k: 'dec', v, d: d || 1, unit });
  const Fr = (n, d, unit) => { const f = F(n, d); return f.d === 1 ? { k: 'int', v: f.n, unit } : { k: 'frac', n: f.n, d: f.d, unit }; };
  const Tx = (v) => ({ k: 'text', v });
  const def = (d) => { d.levels = ['high']; engine.defTopic(d); };
  const tf = T.frac, fx = T.f, poly = T.poly;
  const mx1 = (b) => (Math.abs(b) === 1 ? (b < 0 ? '- ' : '+ ') : (b < 0 ? `- ${-b}` : `+ ${b}`));
  const fac = (a) => (a === 0 ? 'x' : `(x ${a < 0 ? '+' : '-'} ${Math.abs(a)})`);
  const P = (n) => (n < 0 ? `(${n})` : `${n}`);
  const sgn = (n) => (n < 0 ? `- ${-n}` : `+ ${n}`);
  const ct = (c) => (c === 1 ? '' : c === -1 ? '-' : String(c));
  const piTerm = (num, den) => { const f = F(num, den); if (f.n === 0) return '0'; const n = f.n === 1 ? '' : f.n; return f.d === 1 ? `${n}\\pi` : `\\frac{${n}\\pi}{${f.d}}`; };
  const texFrac = (f) => fx(f);
  /** polynomial distractors as strings */
  function polyOpts(rng, cs, v) {
    const seen = new Set([poly(cs, v)]), out = []; let guard = 0;
    while (out.length < 6 && guard++ < 80) {
      const d = cs.slice(); const i = rng.int(0, d.length - 1); d[i] += rng.pick([-3, -2, -1, 1, 2, 3]);
      const s = poly(d, v); if (!seen.has(s)) { seen.add(s); out.push('$' + s + '$'); }
    }
    return out;
  }
  /** generic text distractors: from a list of tex strings */
  const wrapAll = (arr) => arr.map((x) => `$${x}$`);
  const circlePts = (cx, cy, r) => Array.from({ length: 73 }, (_, i) => [cx + r * Math.cos((i * Math.PI) / 36), cy + r * Math.sin((i * Math.PI) / 36)]);

  /* ===== 지수와 로그 ===== */
  def({
    key: 'h_explog', name: '지수와 로그', match: [/\[대수\]\s*\d+\.\s*지수와 로그/],
    concept: [
      { h: '거듭제곱근과 지수법칙', body: '$a^m a^n = a^{m+n}$, $(a^m)^n = a^{mn}$, $a^{\\frac{m}{n}} = \\sqrt[n]{a^m}$ ($a>0$), $a^{-n} = \\frac{1}{a^n}$.' },
      { h: '로그의 정의와 성질', body: '$a^x = b \\iff x = \\log_a b$ ($a>0, a \\ne 1, b>0$). $\\log_a xy = \\log_a x + \\log_a y$, $\\log_a \\frac{x}{y} = \\log_a x - \\log_a y$, $\\log_a x^k = k\\log_a x$.' },
      { h: '밑의 변환과 상용로그', body: '$\\log_a b = \\frac{\\log_c b}{\\log_c a}$, $\\log_{a^m} b^n = \\frac{n}{m}\\log_a b$. 상용로그는 밑이 10: $\\log 2 \\approx 0.3010$ 으로 다른 값을 구해요.' }
    ],
    gens: [
      (c) => { const m = c.rng.int(2, 5), n = c.rng.pick([2, 3]), r = c.rng.int(1, 3); return make(c, { stem: `$${m ** n}^{\\frac{${r}}{${n}}}$ 의 값은?`, answer: N(m ** r), solution: [`$${m ** n} = ${m}^{${n}}$ 이므로 $(${m}^{${n}})^{\\frac{${r}}{${n}}} = ${m}^{${r}} = ${m ** r}$`] }); },
      (c) => { const a = c.rng.pick([2, 3, 5]), k = c.rng.int(2, 5); return make(c, { stem: `$\\log_{${a}} ${a ** k}$ 의 값은?`, answer: N(k), solution: [`$${a}^{${k}} = ${a ** k}$ 이므로 $\\log_{${a}} ${a ** k} = ${k}$`] }); },
      (c) => { const a = c.rng.pick([2, 3]), x = c.rng.int(1, 3), y = c.rng.int(1, 3); return make(c, { stem: `$\\log_{${a}} ${a ** (x + 2)} - \\log_{${a}} ${a ** y}$ 의 값은?`, answer: N(x + 2 - y), solution: [`$${x + 2} - ${y} = ${x + 2 - y}$`] }); },
      (c) => { const a = c.rng.pick([2, 3]), p = c.rng.int(1, 3), q = c.rng.int(1, 3); return make(c, { stem: `$\\log_{${a}} ${a ** p * 2 ** 0} + \\log_{${a}} ${a ** q}$ 의 값은?`, answer: N(p + q), solution: [`$\\log_{${a}} (${a ** p} \\times ${a ** q}) = \\log_{${a}} ${a ** (p + q)} = ${p + q}$`] }); },
      (c) => { const a = c.rng.pick([2, 3]), m = c.rng.int(2, 3), n = c.rng.int(3, 6); const f = F(n, m); return make(c, { stem: `$\\log_{${a ** m}} ${a ** n}$ 의 값은?`, answer: Fr(n, m), solution: [`$\\log_{${a}^{${m}}} ${a}^{${n}} = \\frac{${n}}{${m}}\\log_{${a}} ${a} = ${fx(f)}$`] }); },
      (c) => { const k = c.rng.int(2, 5); const v = round(0.301 * k, 3); return make(c, { stem: `$\\log 2 = 0.301$ 일 때 $\\log ${2 ** k}$ 의 값은?`, answer: D(v, 3), solution: [`$\\log 2^{${k}} = ${k}\\log 2 = ${k} \\times 0.301 = ${v}$`] }); },
      (c) => { const b = c.rng.int(2, 5), x = c.rng.int(2, 4); return make(c, { stem: `$\\sqrt[${x}]{${b ** x}}$ 의 값은?`, answer: N(b), solution: [`$${b ** x} = ${b}^{${x}}$ 이므로 $${x}$ 제곱근은 $${b}$`] }); }
    ]
  });
  def({
    key: 'h_explogfn', name: '지수함수와 로그함수', match: [/지수함수와 로그함수/],
    concept: [
      { h: '지수함수의 그래프', body: '$y = a^x$ ($a>0, a \\ne 1$): $a>1$ 이면 증가, $0<a<1$ 이면 감소. 점근선 $y = 0$, 항상 점 $(0, 1)$ 을 지나요.', fig: () => Fig.plane({ xmin: -3, xmax: 4, ymin: -1, ymax: 9, fns: [{ f: (x) => 2 ** x, eq: 'y = 2ˣ' }, { f: (x) => 0.5 ** x, color: Fig.C.red, eq: 'y = (1/2)ˣ' }], width: 280, height: 280 }) },
      { h: '로그함수의 그래프', body: '$y = \\log_a x$ 는 $y = a^x$ 의 역함수. $x>0$ 에서 정의, 점근선 $x = 0$, 점 $(1, 0)$ 을 지나요. $y = x$ 에 대하여 대칭.', fig: () => Fig.plane({ xmin: -1, xmax: 9, ymin: -3, ymax: 4, fns: [{ f: (x) => Math.log2(x), from: 0.12, eq: 'y = log₂ x' }], width: 280, height: 260 }) },
      { h: '방정식·부등식', body: '지수방정식: 밑을 같게 → 지수 비교. 로그방정식: 진수 조건($>0$)을 꼭 확인! $a>1$ 이면 부등호 방향 유지, $0<a<1$ 이면 방향이 바뀌어요.' }
    ],
    gens: [
      (c) => { const a = c.rng.pick([2, 3, 5]), k = c.rng.int(1, 4), m = c.rng.int(k + 2, k + 5); return make(c, { stem: `방정식 $${a}^{x ${sgn(k)}} = ${a ** m}$ 의 해는?`, answer: N(m - k), solution: [`$x ${sgn(k)} = ${m}$ → $x = ${m - k}$`] }); },
      (c) => { const a = c.rng.pick([2, 3]), m = c.rng.int(2, 4), k = c.rng.int(1, 5); return make(c, { stem: `방정식 $\\log_{${a}}(x ${sgn(k)}) = ${m}$ 의 해는?`, answer: N(a ** m - k), solution: [`$x ${sgn(k)} = ${a}^{${m}} = ${a ** m}$ → $x = ${a ** m - k}$`] }); },
      (c) => { const a = c.rng.pick([2, 3]), t = c.rng.int(2, 5); return make(c, { stem: `함수 $y = a^x$ 의 그래프가 점 $(${t}, ${a ** t})$ 을 지날 때 상수 $a$ 의 값은? ($a > 0$)`, figure: Fig.plane({ xmin: -1, xmax: t + 1, ymin: -1, ymax: a ** t + 2, fns: [{ f: (x) => a ** x, eq: 'y = aˣ' }], pts: [{ x: t, y: a ** t, label: `(${t}, ${a ** t})` }], width: 280, height: 260, noTicks: true }), answer: N(a), solution: [`$a^{${t}} = ${a ** t}$ 이므로 $a = ${a}$`] }); },
      (c) => { const q = c.rng.nz(-4, 4), a = c.rng.pick([2, 3]); return make(c, { stem: `함수 $y = ${a}^x ${sgn(q)}$ 의 그래프의 점근선의 방정식은?`, figure: Fig.plane({ xmin: -3, xmax: 4, ymin: q - 3, ymax: q + 8, fns: [{ f: (x) => a ** x + q, eq: 'y = ' + a + 'ˣ' + (q < 0 ? ' − ' + (-q) : ' + ' + q) }], segs: [{ x1: -3, y1: q, x2: 4, y2: q, dash: '4 3', color: Fig.C.mute, w: 1.5 }], width: 280, height: 260, noTicks: true }), answer: Tx(`$y = ${q}$`), distract: [`$y = ${-q}$`, `$x = ${q}$`, `$y = 0$`, `$x = 0$`, `$y = ${q + 1}$`].filter((s) => s !== `$y = ${q}$`), forceChoice: true, solution: [`$y = a^x$ 의 점근선 $y = 0$ 을 $y$ 축 방향으로 $${q}$ 만큼 평행이동 → $y = ${q}$`] }); },
      (c) => { const a = 2, m = c.rng.int(3, 6); return make(c, { stem: `부등식 $2^x < ${2 ** m}$ 을 만족하는 자연수 $x$ 의 개수는?`, answer: N(m - 1, '개'), solution: [`$2^x < 2^{${m}}$ → $x < ${m}$ → 자연수 $1, \\dots, ${m - 1}$ ($${m - 1}$ 개)`] }); },
      (c) => { const k = c.rng.int(-3, 3), a = c.rng.pick([2, 3]); return make(c, { stem: `함수 $y = \\log_{${a}}(x ${sgn(-k)})$ 의 정의역은?`, answer: Tx(`$x > ${k}$`), distract: [`$x \\ge ${k}$`, `$x > ${-k}$`, `$x < ${k}$`, `$x \\ne ${k}$`], forceChoice: true, solution: [`진수 조건 $x ${sgn(-k)} > 0$ → $x > ${k}$`] }); }
    ]
  });

  /* ===== 삼각함수 ===== */
  def({
    key: 'h_trig', name: '삼각함수', match: [/삼각함수/],
    concept: [
      { h: '호도법', body: '$180^\\circ = \\pi$ (라디안). 반지름 $r$, 중심각 $\\theta$ (라디안)인 부채꼴: 호의 길이 $l = r\\theta$, 넓이 $S = \\frac{1}{2}r^2\\theta = \\frac{1}{2}rl$.', fig: () => Fig.sector(6, 60) },
      { h: '삼각함수의 값과 그래프', body: '$\\sin^2\\theta + \\cos^2\\theta = 1$, $\\tan\\theta = \\frac{\\sin\\theta}{\\cos\\theta}$. $y = \\sin x$ 와 $y = \\cos x$ 의 주기는 $2\\pi$, $y = \\tan x$ 의 주기는 $\\pi$. $y = a\\sin(bx)$ 의 주기 $\\frac{2\\pi}{|b|}$, 최댓값 $|a|$.', fig: () => Fig.plane({ xmin: -1, xmax: 7, ymin: -2, ymax: 2, fns: [{ f: Math.sin, eq: 'y = sin x' }, { f: Math.cos, color: Fig.C.red, eq: 'y = cos x' }], width: 300, height: 220, noTicks: true }) },
      { h: '사인법칙·코사인법칙', body: '$\\frac{a}{\\sin A} = \\frac{b}{\\sin B} = \\frac{c}{\\sin C} = 2R$, $a^2 = b^2 + c^2 - 2bc\\cos A$.' }
    ],
    gens: [
      (c) => { const d = c.rng.pick([30, 45, 60, 90, 120, 135, 150, 210, 225, 240, 270, 300, 315, 330, 360]); return make(c, { stem: `$${d}^\\circ$ 를 호도법(라디안)으로 나타내면?`, answer: Tx(`$${piTerm(d, 180)}$`), distract: wrapAll([piTerm(d, 90), piTerm(d + 30, 180), piTerm(d, 360), piTerm(d * 2 + 30, 180), piTerm(d - 15, 180)].filter((s) => s !== piTerm(d, 180))), forceChoice: true, solution: [`$${d}^\\circ \\times \\frac{\\pi}{180^\\circ} = ${piTerm(d, 180)}$`] }); },
      (c) => { const r = c.rng.int(2, 9), k = c.rng.pick([2, 3, 4, 6]); return make(c, { stem: `반지름이 $${r}$, 중심각이 $\\frac{\\pi}{${k}}$ 인 부채꼴의 호의 길이는?`, answer: Tx(`$${piTerm(r, k)}$`), distract: wrapAll([piTerm(r, k * 2), piTerm(r * 2, k), piTerm(r * r, k), piTerm(r + 1, k)].filter((s) => s !== piTerm(r, k))), forceChoice: true, solution: [`$l = r\\theta = ${r} \\times \\frac{\\pi}{${k}} = ${piTerm(r, k)}$`] }); },
      (c) => { const r = c.rng.int(2, 8) * 2, k = c.rng.pick([2, 3, 4, 6]); return make(c, { stem: `반지름이 $${r}$, 중심각이 $\\frac{\\pi}{${k}}$ 인 부채꼴의 넓이는?`, answer: Tx(`$${piTerm(r * r, 2 * k)}$`), distract: wrapAll([piTerm(r * r, k), piTerm(r, 2 * k), piTerm(r * r * 2, k), piTerm(r * r, 4 * k)].filter((s) => s !== piTerm(r * r, 2 * k))), forceChoice: true, solution: [`$S = \\frac{1}{2}r^2\\theta = \\frac{1}{2} \\times ${r * r} \\times \\frac{\\pi}{${k}} = ${piTerm(r * r, 2 * k)}$`] }); },
      (c) => { const t = c.rng.pick([['\\sin\\frac{\\pi}{6}', '\\frac{1}{2}'], ['\\cos\\frac{\\pi}{3}', '\\frac{1}{2}'], ['\\sin\\frac{\\pi}{4}', '\\frac{\\sqrt{2}}{2}'], ['\\cos\\frac{\\pi}{6}', '\\frac{\\sqrt{3}}{2}'], ['\\tan\\frac{\\pi}{4}', '1'], ['\\sin\\frac{\\pi}{2}', '1'], ['\\cos\\pi', '-1'], ['\\sin\\frac{5\\pi}{6}', '\\frac{1}{2}'], ['\\cos\\frac{2\\pi}{3}', '-\\frac{1}{2}'], ['\\tan\\frac{\\pi}{3}', '\\sqrt{3}'], ['\\sin\\frac{7\\pi}{6}', '-\\frac{1}{2}']]); return make(c, { stem: `$${t[0]}$ 의 값은?`, answer: Tx(`$${t[1]}$`), distract: wrapAll(['\\frac{1}{2}', '\\frac{\\sqrt{2}}{2}', '\\frac{\\sqrt{3}}{2}', '1', '-1', '-\\frac{1}{2}', '\\sqrt{3}', '0'].filter((x) => x !== t[1])), forceChoice: true, solution: ['단위원 위의 좌표 또는 특수각의 삼각비를 이용해요.'] }); },
      (c) => { const [s, co] = c.rng.pick([[3, 4], [5, 12], [8, 15]]); const h = Math.hypot(s, co); const neg = c.rng.chance(); return make(c, { stem: `$\\theta$ 가 제${neg ? '2' : '1'}사분면의 각이고 $\\sin\\theta = \\frac{${s}}{${h}}$ 일 때 $\\cos\\theta$ 의 값은?`, answer: Fr(neg ? -co : co, h), solution: [`$\\cos^2\\theta = 1 - \\left(\\frac{${s}}{${h}}\\right)^2 = \\frac{${co * co}}{${h * h}}$ → $\\cos\\theta = ${neg ? '-' : ''}\\frac{${co}}{${h}}$ (제${neg ? 2 : 1}사분면에서 $\\cos$ 은 ${neg ? '음' : '양'})`] }); },
      (c) => { const a = c.rng.int(2, 4), b = c.rng.int(2, 5); return make(c, { stem: `함수 $y = ${a}\\sin ${b}x$ 의 주기는?`, answer: Tx(`$${piTerm(2, b)}$`), distract: wrapAll([piTerm(2, 1), piTerm(2 * a, b), piTerm(1, b), piTerm(b, 2), piTerm(4, b)].filter((x) => x !== piTerm(2, b))), forceChoice: true, solution: [`주기 $= \\frac{2\\pi}{${b}} = ${piTerm(2, b)}$`] }); },
      (c) => { const a = c.rng.int(1, 4), b = c.rng.nz(-3, 3); return make(c, { stem: `함수 $y = ${ct(a)}\\sin x ${sgn(b)}$ 의 최댓값과 최솟값의 합은?`, figure: Fig.plane({ xmin: -1, xmax: 7, ymin: b - a - 1, ymax: b + a + 1, fns: [{ f: (x) => a * Math.sin(x) + b, eq: 'y = ' + (a === 1 ? '' : a) + 'sin x' + (b < 0 ? ' − ' + (-b) : ' + ' + b) }], width: 300, height: 220, noTicks: true }), answer: N(2 * b), solution: [`최댓값 $${a + b}$, 최솟값 $${b - a}$ → 합 $${2 * b}$`] }); },
      (c) => { const [b, cc, a] = c.rng.pick([[3, 8, 7], [5, 8, 7], [8, 15, 13], [7, 15, 13]]); return make(c, { stem: `삼각형 ABC 에서 $b = ${b}$, $c = ${cc}$, $A = 60^\\circ$ 일 때 $a$ 의 값은?`, figure: Fig.triangle(cc, b, a, { la: 'c=' + cc, lb: 'b=' + b, lc: 'a', names: ['A', 'B', 'C'].map(() => '') }), answer: N(a), solution: [`$a^2 = ${b}^2 + ${cc}^2 - 2 \\times ${b} \\times ${cc} \\times \\cos 60^\\circ = ${a * a}$ → $a = ${a}$`] }); },
      (c) => { const R = c.rng.int(2, 9), A = c.rng.pick([30, 150]); return make(c, { stem: `삼각형 ABC 의 외접원의 반지름이 $${R}$ 이고 $A = ${A}^\\circ$ 일 때 $a$ 의 값은? (사인법칙)`, answer: N(R), solution: [`$a = 2R\\sin A = 2 \\times ${R} \\times \\frac{1}{2} = ${R}$`] }); }
    ]
  });

  /* ===== 수열 ===== */
  def({
    key: 'h_seq', name: '수열', match: [/^\[(대수|수학Ⅰ)\]\s*\d+\.\s*수열$/],
    concept: [
      { h: '등차수열과 등비수열', body: '등차: $a_n = a + (n-1)d$, $S_n = \\frac{n(2a + (n-1)d)}{2}$. 등비: $a_n = ar^{n-1}$, $S_n = \\frac{a(r^n - 1)}{r - 1}$ ($r \\ne 1$). 등차중항 $2b = a + c$, 등비중항 $b^2 = ac$.' },
      { h: '합의 기호 $\\Sigma$', body: '$\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}$, $\\sum_{k=1}^{n} k^2 = \\frac{n(n+1)(2n+1)}{6}$, $\\sum_{k=1}^{n} c = cn$, $\\sum (a_k + b_k) = \\sum a_k + \\sum b_k$.' },
      { h: '점화식과 귀납법', body: '$a_{n+1} = a_n + d$ (등차), $a_{n+1} = ra_n$ (등비), $a_{n+1} = pa_n + q$ 는 $a_{n+1} - \\alpha = p(a_n - \\alpha)$ 로 변형. 수학적 귀납법: ① $n=1$ 일 때 성립 ② $n=k$ 일 때 성립한다고 가정하고 $n=k+1$ 일 때도 성립.' }
    ],
    gens: [
      (c) => { const a = c.rng.nz(-5, 8), d = c.rng.nz(-4, 5), n = c.rng.int(5, 15); return make(c, { stem: `첫째항이 $${a}$, 공차가 $${d}$ 인 등차수열의 제 $${n}$ 항은?`, answer: N(a + (n - 1) * d), solution: [`$a_{${n}} = ${a} + ${n - 1} \\times ${P(d)} = ${a + (n - 1) * d}$`] }); },
      (c) => { const a = c.rng.int(1, 6), d = c.rng.int(1, 5), n = c.rng.int(5, 12); const s = (n * (2 * a + (n - 1) * d)) / 2; return make(c, { stem: `첫째항이 $${a}$, 공차가 $${d}$ 인 등차수열의 첫째항부터 제 $${n}$ 항까지의 합은?`, answer: N(s), solution: [`$S_{${n}} = \\frac{${n}(2 \\times ${a} + ${n - 1} \\times ${d})}{2} = ${s}$`] }); },
      (c) => { const a = c.rng.int(1, 4), r = c.rng.pick([2, 3, -2]), n = c.rng.int(3, 6); return make(c, { stem: `첫째항이 $${a}$, 공비가 $${r}$ 인 등비수열의 제 $${n}$ 항은?`, answer: N(a * r ** (n - 1)), solution: [`$a_{${n}} = ${a} \\times ${P(r)}^{${n - 1}} = ${a * r ** (n - 1)}$`] }); },
      (c) => { const a = c.rng.int(1, 3), r = c.rng.pick([2, 3]), n = c.rng.int(3, 6); const s = (a * (r ** n - 1)) / (r - 1); return make(c, { stem: `첫째항이 $${a}$, 공비가 $${r}$ 인 등비수열의 첫째항부터 제 $${n}$ 항까지의 합은?`, answer: N(s), solution: [`$S_{${n}} = \\frac{${a}(${r}^{${n}} - 1)}{${r} - 1} = ${s}$`] }); },
      (c) => { const n = c.rng.int(5, 12), p = c.rng.int(1, 3), q = c.rng.int(0, 4); const v = (p * n * (n + 1)) / 2 + q * n; return make(c, { stem: `$\\sum_{k=1}^{${n}} (${ct(p)}k ${sgn(q)})$ 의 값은?`, answer: N(v), solution: [`$${p} \\times \\frac{${n} \\times ${n + 1}}{2} + ${q} \\times ${n} = ${v}$`] }); },
      (c) => { const n = c.rng.int(3, 10); return make(c, { stem: `$\\sum_{k=1}^{${n}} k^2$ 의 값은?`, answer: N((n * (n + 1) * (2 * n + 1)) / 6), solution: [`$\\frac{${n} \\times ${n + 1} \\times ${2 * n + 1}}{6} = ${(n * (n + 1) * (2 * n + 1)) / 6}$`] }); },
      (c) => { const p = c.rng.int(2, 3), q = c.rng.int(0, 2), a1 = c.rng.int(1, 3); const seq = [a1]; for (let i = 1; i < 5; i++) seq.push(p * seq[i - 1] + q); return make(c, { stem: `수열 $\\{a_n\\}$ 이 $a_1 = ${a1}$, $a_{n+1} = ${p}a_n ${q ? '+ ' + q : ''}$ 을 만족할 때 $a_4$ 의 값은?`, answer: N(seq[3]), solution: [`$a_2 = ${seq[1]}$, $a_3 = ${seq[2]}$, $a_4 = ${seq[3]}$`] }); },
      (c) => { const d = c.rng.int(2, 5), a = c.rng.int(1, 6); return make(c, { stem: `세 수 $${a}$, $x$, $${a + 2 * d}$ 가 이 순서대로 등차수열을 이룰 때 $x$ 의 값은?`, answer: N(a + d), solution: [`등차중항: $x = \\frac{${a} + ${a + 2 * d}}{2} = ${a + d}$`] }); }
    ]
  });

  /* ===== 확률 ===== */
  def({
    key: 'h_prob', name: '확률', match: [/\[확률과 통계\]\s*\d+\.\s*확률$/],
    concept: [
      { h: '확률의 덧셈정리와 여사건', body: '$P(A \\cup B) = P(A) + P(B) - P(A \\cap B)$, $P(A^c) = 1 - P(A)$.' },
      { h: '조건부확률과 독립', body: '$P(B|A) = \\frac{P(A \\cap B)}{P(A)}$. 독립: $P(A \\cap B) = P(A)P(B)$. 곱셈정리 $P(A \\cap B) = P(A)P(B|A)$.' },
      { h: '독립시행', body: '확률이 $p$ 인 시행을 $n$ 번 반복할 때 $r$ 번 일어날 확률: $_nC_r p^r (1-p)^{n-r}$.' }
    ],
    gens: [
      (c) => { const d = c.rng.pick([10, 12, 20]), a = c.rng.int(3, d - 2), b = c.rng.int(1, Math.min(a - 1, d - 3)); return make(c, { stem: `$P(A) = ${fx(F(a, d))}$, $P(A \\cap B) = ${fx(F(b, d))}$ 일 때 $P(B|A)$ 는?`, answer: Fr(b, a), solution: [`$P(B|A) = \\frac{P(A \\cap B)}{P(A)} = \\frac{${b}/${d}}{${a}/${d}} = ${fx(F(b, a))}$`] }); },
      (c) => { const [pa, pb] = [F(c.rng.int(1, 3), c.rng.int(4, 6)), F(c.rng.int(1, 3), c.rng.int(4, 7))]; const v = F.mul(pa, pb); return make(c, { stem: `두 사건 $A, B$ 가 서로 독립이고 $P(A) = ${fx(pa)}$, $P(B) = ${fx(pb)}$ 일 때 $P(A \\cap B)$ 는?`, answer: v.d === 1 ? N(v.n) : Fr(v.n, v.d), solution: [`독립이므로 $P(A \\cap B) = P(A)P(B) = ${fx(v)}$`] }); },
      (c) => { const d = 20, a = c.rng.int(8, 13), b = c.rng.int(6, 12), i = c.rng.int(2, Math.min(a, b) - 1); const v = F(a + b - i, d); return make(c, { stem: `$P(A) = ${fx(F(a, d))}$, $P(B) = ${fx(F(b, d))}$, $P(A \\cap B) = ${fx(F(i, d))}$ 일 때 $P(A \\cup B)$ 는?`, answer: Fr(a + b - i, d), solution: [`$P(A \\cup B) = ${fx(F(a, d))} + ${fx(F(b, d))} - ${fx(F(i, d))} = ${fx(v)}$`] }); },
      (c) => { const n = c.rng.int(3, 6), k = c.rng.int(1, n - 1); const v = F(comb(n, k), 2 ** n); return make(c, { stem: `동전을 $${n}$ 번 던질 때 앞면이 정확히 $${k}$ 번 나올 확률은?`, answer: Fr(comb(n, k), 2 ** n), solution: [`$_{${n}}C_{${k}} \\left(\\frac{1}{2}\\right)^{${n}} = \\frac{${comb(n, k)}}{${2 ** n}} = ${fx(v)}$`] }); },
      (c) => { const w = c.rng.int(3, 6), r = c.rng.int(2, 5); const t = w + r; const v = F(w * (w - 1), t * (t - 1)); return make(c, { stem: `흰 공 $${w}$ 개, 빨간 공 $${r}$ 개가 들어 있는 주머니에서 공을 한 개씩 두 번 꺼낼 때(꺼낸 공은 다시 넣지 않는다) 모두 흰 공일 확률은?`, answer: v.d === 1 ? N(v.n) : Fr(v.n, v.d), solution: [`$\\frac{${w}}{${t}} \\times \\frac{${w - 1}}{${t - 1}} = ${fx(v)}$`] }); },
      (c) => { const k = c.rng.int(2, 5); return make(c, { stem: `서로 다른 주사위 2개를 동시에 던질 때 눈의 합이 $${k * 2 - 1 > 12 ? 7 : k + 4}$ 이상일 확률은?`.replace(/이상일/, '이상일'), answer: (() => { const m = k + 4; let cnt = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b >= m) cnt++; const f = F(cnt, 36); return f.d === 1 ? N(f.n) : Fr(f.n, f.d); })(), solution: ['눈의 수의 합이 조건을 만족하는 경우의 수를 세어 36으로 나눠요.'] }); }
    ]
  });

  /* ===== 통계 ===== */
  def({
    key: 'h_stat', name: '확률분포와 통계적 추정', match: [/\[확률과 통계\]\s*\d+\.\s*통계$/],
    concept: [
      { h: '이산확률변수', body: '$E(X) = \\sum x_i p_i$, $V(X) = E(X^2) - \\{E(X)\\}^2$, $\\sigma(X) = \\sqrt{V(X)}$. $E(aX + b) = aE(X) + b$, $V(aX + b) = a^2V(X)$.' },
      { h: '이항분포', body: '$X \\sim B(n, p)$ 이면 $E(X) = np$, $V(X) = np(1-p)$, $\\sigma = \\sqrt{np(1-p)}$.' },
      { h: '정규분포와 표본평균', body: '$X \\sim N(m, \\sigma^2)$ 이면 $Z = \\frac{X - m}{\\sigma} \\sim N(0, 1)$. 모평균 $m$, 모표준편차 $\\sigma$ 인 모집단에서 크기 $n$ 인 표본의 평균 $\\overline{X}$: $E(\\overline{X}) = m$, $\\sigma(\\overline{X}) = \\frac{\\sigma}{\\sqrt{n}}$.', fig: () => Fig.plane({ xmin: -3.5, xmax: 3.5, ymin: -0.1, ymax: 0.5, fns: [{ f: (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI), eq: '표준정규분포 N(0, 1)' }], width: 300, height: 200, noTicks: true }) }
    ],
    gens: [
      (c) => { const d = c.rng.pick([4, 5, 6, 8]); const xs = [0, 1, 2]; const ps = [c.rng.int(1, d - 2), 0, 0]; ps[1] = c.rng.int(1, d - ps[0] - 1); ps[2] = d - ps[0] - ps[1]; if (ps[2] < 1) return null; const E = F(ps[1] + 2 * ps[2], d); return make(c, { stem: `이산확률변수 $X$ 의 확률분포가 다음과 같을 때 $E(X)$ 는?<br>$P(X=0) = \\frac{${ps[0]}}{${d}}$, $P(X=1) = \\frac{${ps[1]}}{${d}}$, $P(X=2) = \\frac{${ps[2]}}{${d}}$`, answer: E.d === 1 ? N(E.n) : Fr(E.n, E.d), solution: [`$E(X) = 0 \\times \\frac{${ps[0]}}{${d}} + 1 \\times \\frac{${ps[1]}}{${d}} + 2 \\times \\frac{${ps[2]}}{${d}} = ${fx(E)}$`] }); },
      (c) => { const n = c.rng.pick([10, 12, 20, 30, 36]), p = c.rng.pick([F(1, 2), F(1, 3), F(1, 4), F(2, 3), F(1, 6)]); const E = F.mul(F(n, 1), p); if (E.d !== 1) return null; return make(c, { stem: `확률변수 $X$ 가 이항분포 $B\\left(${n}, ${fx(p)}\\right)$ 을 따를 때 $E(X)$ 는?`, answer: N(E.n), solution: [`$E(X) = np = ${n} \\times ${fx(p)} = ${E.n}$`] }); },
      (c) => { const n = c.rng.pick([12, 18, 24, 36]), p = c.rng.pick([F(1, 2), F(1, 3), F(1, 6)]); const E = F.mul(F(n, 1), p), q = F.sub(F(1, 1), p); const V = F.mul(E, q); return make(c, { stem: `확률변수 $X$ 가 이항분포 $B\\left(${n}, ${fx(p)}\\right)$ 을 따를 때 $V(X)$ 는?`, answer: V.d === 1 ? N(V.n) : Fr(V.n, V.d), solution: [`$V(X) = np(1-p) = ${n} \\times ${fx(p)} \\times ${fx(q)} = ${fx(V)}$`] }); },
      (c) => { const m = c.rng.int(50, 80), s = c.rng.pick([5, 10]), k = c.rng.int(1, 3); return make(c, { stem: `확률변수 $X$ 가 정규분포 $N(${m}, ${s}^2)$ 을 따를 때 $X = ${m + k * s}$ 를 표준화한 $Z$ 의 값은?`, figure: Fig.plane({ xmin: -3.5, xmax: 3.5, ymin: -0.1, ymax: 0.5, fns: [{ f: (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI), eq: '표준정규분포 N(0, 1)' }], width: 280, height: 190, noTicks: true }), answer: N(k), solution: [`$Z = \\frac{X - m}{\\sigma} = \\frac{${m + k * s} - ${m}}{${s}} = ${k}$`] }); },
      (c) => { const s = c.rng.pick([6, 8, 12, 15, 20]), n = c.rng.pick([4, 9, 16, 25, 36]); if ((s / Math.sqrt(n)) % 1 !== 0 && s % Math.sqrt(n) !== 0) return null; return make(c, { stem: `모표준편차가 $${s}$ 인 모집단에서 크기가 $${n}$ 인 표본을 임의추출할 때 표본평균 $\\overline{X}$ 의 표준편차는?`, answer: Fr(s, Math.sqrt(n)), solution: [`$\\sigma(\\overline{X}) = \\frac{\\sigma}{\\sqrt{n}} = \\frac{${s}}{${Math.sqrt(n)}} = ${fx(F(s, Math.sqrt(n)))}$`] }); },
      (c) => { const E = c.rng.int(2, 6), a = c.rng.int(2, 5), b = c.rng.nz(-4, 5); return make(c, { stem: `$E(X) = ${E}$ 일 때 $E(${ct(a)}X ${sgn(b)})$ 의 값은?`, answer: N(a * E + b), solution: [`$E(aX + b) = aE(X) + b = ${a} \\times ${E} ${sgn(b)} = ${a * E + b}$`] }); }
    ]
  });

  /* ===== 이차곡선 ===== */
  const ellipsePts = (a, b) => Array.from({ length: 73 }, (_, i) => [a * Math.cos((i * Math.PI) / 36), b * Math.sin((i * Math.PI) / 36)]);
  def({
    key: 'h_conic', name: '이차곡선', match: [/이차곡선/],
    concept: [
      { h: '포물선', body: '초점 $F$ 와 준선까지의 거리가 같은 점의 자취. $y^2 = 4px$ 의 초점 $(p, 0)$, 준선 $x = -p$.', fig: () => Fig.plane({ xmin: -3, xmax: 8, ymin: -6, ymax: 6, curves: [{ pts: Array.from({ length: 61 }, (_, i) => { const y = -6 + i * 0.2; return [y * y / 8, y]; }) }], pts: [{ x: 2, y: 0, label: 'F' }], segs: [{ x1: -2, y1: -6, x2: -2, y2: 6, dash: '4 3', color: Fig.C.red }], width: 300, height: 280 }) },
      { h: '타원', body: '두 초점까지의 거리의 합이 일정($=2a$). $\\frac{x^2}{a^2} + \\frac{y^2}{b^2} = 1$ ($a > b > 0$): 장축 $2a$, 단축 $2b$, 초점 $(\\pm c, 0)$, $c = \\sqrt{a^2 - b^2}$.', fig: () => Fig.plane({ xmin: -6, xmax: 6, ymin: -5, ymax: 5, curves: [{ pts: ellipsePts(5, 3) }], pts: [{ x: 4, y: 0, label: 'F' }, { x: -4, y: 0, label: "F'" }], width: 300, height: 260 }) },
      { h: '쌍곡선', body: '두 초점까지의 거리의 차가 일정($=2a$). $\\frac{x^2}{a^2} - \\frac{y^2}{b^2} = 1$: 초점 $(\\pm c, 0)$, $c = \\sqrt{a^2 + b^2}$, 점근선 $y = \\pm\\frac{b}{a}x$.' }
    ],
    gens: [
      (c) => { const p = c.rng.int(1, 5); return make(c, { stem: `포물선 $y^2 = ${4 * p}x$ 의 초점의 좌표는?`, figure: Fig.plane({ xmin: -p - 1, xmax: 4 * p + 2, ymin: -3 * p - 1, ymax: 3 * p + 1, curves: [{ pts: Array.from({ length: 61 }, (_, i) => { const y = -3 * p + i * (6 * p / 60); return [y * y / (4 * p), y]; }) }], pts: [{ x: p, y: 0, label: 'F', color: Fig.C.red }], width: 280, height: 260, noTicks: true }), answer: Tx(`$(${p}, 0)$`), distract: [`$(${-p}, 0)$`, `$(0, ${p})$`, `$(${4 * p}, 0)$`, `$(${2 * p}, 0)$`], forceChoice: true, solution: [`$y^2 = 4px$ 에서 $4p = ${4 * p}$ → $p = ${p}$, 초점 $(${p}, 0)$`] }); },
      (c) => { const [a, b, cc] = c.rng.pick([[5, 4, 3], [13, 12, 5], [5, 3, 4], [10, 8, 6], [15, 9, 12]]); return make(c, { stem: `타원 $\\frac{x^2}{${a * a}} + \\frac{y^2}{${b * b}} = 1$ 의 두 초점 사이의 거리는?`, figure: a <= 6 ? Fig.plane({ xmin: -a - 1, xmax: a + 1, ymin: -b - 1, ymax: b + 1, curves: [{ pts: ellipsePts(a, b) }], pts: [{ x: cc, y: 0, label: 'F' }, { x: -cc, y: 0, label: "F'" }], width: 280, height: 240, noTicks: true }) : null, answer: N(2 * cc), solution: [`$c = \\sqrt{${a * a} - ${b * b}} = ${cc}$ → 초점 사이의 거리 $2c = ${2 * cc}$`] }); },
      (c) => { const [a, b, cc] = c.rng.pick([[5, 4, 3], [13, 12, 5], [5, 3, 4]]); return make(c, { stem: `타원 $\\frac{x^2}{${a * a}} + \\frac{y^2}{${b * b}} = 1$ 위의 점에서 두 초점까지의 거리의 합은?`, answer: N(2 * a), solution: [`타원에서 두 초점까지의 거리의 합은 장축의 길이 $2a = ${2 * a}$`] }); },
      (c) => { const [a, b, cc] = c.rng.pick([[3, 4, 5], [4, 3, 5], [5, 12, 13], [12, 5, 13]]); return make(c, { stem: `쌍곡선 $\\frac{x^2}{${a * a}} - \\frac{y^2}{${b * b}} = 1$ 의 한 초점의 $x$ 좌표 (양수)는?`, answer: N(cc), solution: [`$c = \\sqrt{a^2 + b^2} = \\sqrt{${a * a} + ${b * b}} = ${cc}$`] }); },
      (c) => { const a = c.rng.int(1, 4), b = c.rng.int(1, 5); if (a === b) return null; const f = F(b, a); return make(c, { stem: `쌍곡선 $\\frac{x^2}{${a * a}} - \\frac{y^2}{${b * b}} = 1$ 의 점근선의 방정식은?`, figure: Fig.plane({ xmin: -8, xmax: 8, ymin: -8, ymax: 8, fns: [{ f: (x) => (b / a) * x, dash: '5 4', color: Fig.C.mute, eq: '점근선' }, { f: (x) => -(b / a) * x, dash: '5 4', color: Fig.C.mute }], curves: [{ pts: Array.from({ length: 61 }, (_, i) => { const t = -2 + i * (4 / 60); return [a * Math.cosh(t), b * Math.sinh(t)]; }) }, { pts: Array.from({ length: 61 }, (_, i) => { const t = -2 + i * (4 / 60); return [-a * Math.cosh(t), b * Math.sinh(t)]; }) }], width: 280, height: 260, noTicks: true }), answer: Tx(`$y = \\pm ${fx(f)}x$`), distract: wrapAll([`y = \\pm ${fx(F(a, b))}x`, `y = \\pm ${fx(F(b * b, a * a))}x`, `y = \\pm ${a * b}x`, `y = \\pm ${fx(F(b + 1, a))}x`].filter((x) => x !== `y = \\pm ${fx(f)}x`)), forceChoice: true, solution: [`점근선: $y = \\pm\\frac{b}{a}x = \\pm ${fx(f)}x$`] }); }
    ]
  });

  /* ===== 평면벡터 ===== */
  def({
    key: 'h_vector', name: '평면벡터', match: [/평면벡터/],
    concept: [
      { h: '벡터의 성분과 크기', body: '$\\vec{a} = (a_1, a_2)$, $|\\vec{a}| = \\sqrt{a_1^2 + a_2^2}$. 덧셈·뺄셈·실수배는 성분끼리: $\\vec{a} + \\vec{b} = (a_1 + b_1, a_2 + b_2)$.', fig: () => Fig.vector([{ x: 3, y: 1, label: 'a' }, { x: 1, y: 3, label: 'b', color: Fig.C.green }]) },
      { h: '내적', body: '$\\vec{a} \\cdot \\vec{b} = |\\vec{a}||\\vec{b}|\\cos\\theta = a_1b_1 + a_2b_2$. 수직 $\\iff \\vec{a}\\cdot\\vec{b} = 0$, 평행 $\\iff \\vec{b} = k\\vec{a}$.' },
      { h: '위치벡터와 내분점', body: 'A, B 의 위치벡터가 $\\vec{a}, \\vec{b}$ 일 때 $m:n$ 내분점의 위치벡터는 $\\frac{m\\vec{b} + n\\vec{a}}{m+n}$.' }
    ],
    gens: [
      (c) => { const a = [c.rng.int(-3, 4), c.rng.int(-3, 4)], b = [c.rng.int(-3, 4), c.rng.int(-3, 4)], k = c.rng.int(2, 3); const r = [k * a[0] + b[0], k * a[1] + b[1]]; return make(c, { stem: `$\\vec{a} = (${a[0]}, ${a[1]})$, $\\vec{b} = (${b[0]}, ${b[1]})$ 일 때 $${k}\\vec{a} + \\vec{b}$ 의 성분은?`, answer: Tx(`$(${r[0]}, ${r[1]})$`), distract: [`$(${r[0] + 1}, ${r[1]})$`, `$(${r[0]}, ${r[1] - 1})$`, `$(${k * a[0] - b[0]}, ${k * a[1] - b[1]})$`, `$(${a[0] + b[0]}, ${a[1] + b[1]})$`, `$(${r[1]}, ${r[0]})$`].filter((s) => s !== `$(${r[0]}, ${r[1]})$`), forceChoice: true, solution: [`$(${k} \\times ${P(a[0])} + ${P(b[0])}, ${k} \\times ${P(a[1])} + ${P(b[1])}) = (${r[0]}, ${r[1]})$`] }); },
      (c) => { const t = c.rng.pick([[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17]]); const s1 = c.rng.sign(), s2 = c.rng.sign(); return make(c, { stem: `$\\vec{a} = (${s1 * t[0]}, ${s2 * t[1]})$ 일 때 $|\\vec{a}|$ 는?`, figure: Fig.vector([{ x: s1 * Math.min(t[0], 5), y: s2 * Math.min(t[1], 5), label: 'a' }], { range: 6 }), answer: N(t[2]), solution: [`$\\sqrt{${t[0] ** 2} + ${t[1] ** 2}} = ${t[2]}$`] }); },
      (c) => { const a = [c.rng.int(-3, 4), c.rng.int(-3, 4)], b = [c.rng.int(-3, 4), c.rng.int(-3, 4)]; return make(c, { stem: `$\\vec{a} = (${a[0]}, ${a[1]})$, $\\vec{b} = (${b[0]}, ${b[1]})$ 일 때 내적 $\\vec{a} \\cdot \\vec{b}$ 의 값은?`, answer: N(a[0] * b[0] + a[1] * b[1]), solution: [`$${P(a[0])} \\times ${P(b[0])} + ${P(a[1])} \\times ${P(b[1])} = ${a[0] * b[0] + a[1] * b[1]}$`] }); },
      (c) => { const p = c.rng.int(1, 4), q = c.rng.pick([1, 2, 3, 4]), kk = c.rng.int(-4, 4); const r = q * kk; /* a=(p,q), b=(r', k): p*r' + q*k = 0 → choose r' = -q*m, k = p*m */ const m = c.rng.nz(-2, 2); return make(c, { stem: `$\\vec{a} = (${p}, ${q})$, $\\vec{b} = (${-q * m}, k)$ 가 서로 수직일 때 $k$ 의 값은?`, answer: N(p * m), solution: [`$\\vec{a} \\cdot \\vec{b} = ${p} \\times ${P(-q * m)} + ${q}k = 0$ → $k = ${p * m}$`] }); },
      (c) => { const items = [[[1, 0], [1, 1], 45], [[1, 0], [0, 1], 90], [[1, 1], [-1, 1], 90], [[2, 0], [2, 0], 0], [[1, 1], [2, 2], 0]]; const [a, b, th] = c.rng.pick(items); return make(c, { stem: `$\\vec{a} = (${a[0]}, ${a[1]})$, $\\vec{b} = (${b[0]}, ${b[1]})$ 가 이루는 각 $\\theta$ ($0^\\circ \\le \\theta \\le 180^\\circ$) 의 크기는?`, figure: Fig.vector([{ x: a[0], y: a[1], label: 'a' }, { x: b[0], y: b[1], label: 'b', color: Fig.C.green }], { range: 3 }), answer: N(th, '°'), solution: [`$\\cos\\theta = \\frac{\\vec{a}\\cdot\\vec{b}}{|\\vec{a}||\\vec{b}|}$ 를 계산하면 $\\theta = ${th}^\\circ$`] }); }
    ]
  });

  /* ===== 공간도형과 공간좌표 ===== */
  def({
    key: 'h_space', name: '공간도형과 공간좌표', match: [/공간도형과 공간좌표/],
    concept: [
      { h: '공간좌표', body: '점 $(a, b, c)$. 두 점 사이의 거리 $\\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2 + (z_2-z_1)^2}$, 중점 $\\left(\\frac{x_1+x_2}{2}, \\dots\\right)$. 구의 방정식 $(x-a)^2 + (y-b)^2 + (z-c)^2 = r^2$.' },
      { h: '대칭이동', body: '$xy$ 평면 대칭: $(a, b, -c)$, $x$ 축 대칭: $(a, -b, -c)$, 원점 대칭: $(-a, -b, -c)$.' },
      { h: '정사영', body: '평면 $\\alpha$ 위의 도형의 넓이 $S$ 이고 평면 $\\alpha$ 와 $\\beta$ 가 이루는 각이 $\\theta$ 이면 $\\beta$ 위로의 정사영의 넓이는 $S\\cos\\theta$.', fig: () => Fig.cuboid(4, 3, 3) }
    ],
    gens: [
      (c) => { const [a, b, d, h] = c.rng.pick([[1, 2, 2, 3], [2, 3, 6, 7], [4, 4, 7, 9], [2, 6, 9, 11], [1, 4, 8, 9]]); const p = [c.rng.int(-2, 2), c.rng.int(-2, 2), c.rng.int(-2, 2)]; return make(c, { stem: `두 점 $A(${p.join(', ')})$, $B(${p[0] + a}, ${p[1] + b}, ${p[2] + d})$ 사이의 거리는?`, answer: N(h), solution: [`$\\sqrt{${a}^2 + ${b}^2 + ${d}^2} = \\sqrt{${a * a + b * b + d * d}} = ${h}$`] }); },
      (c) => { const [a, b, d, h] = c.rng.pick([[1, 2, 2, 3], [2, 3, 6, 7], [4, 4, 7, 9], [2, 6, 9, 11]]); return make(c, { stem: `가로 $${a}$, 세로 $${b}$, 높이 $${d}$ 인 직육면체의 대각선의 길이는?`, figure: Fig.cuboid(a, b, d, { la: a, lb: b, lc: d }), answer: N(h), solution: [`$\\sqrt{${a}^2 + ${b}^2 + ${d}^2} = ${h}$`] }); },
      (c) => { const A = [c.rng.int(-4, 4) * 2, c.rng.int(-4, 4) * 2, c.rng.int(-4, 4) * 2], B = [c.rng.int(-4, 4) * 2, c.rng.int(-4, 4) * 2, c.rng.int(-4, 4) * 2]; const M = A.map((x, i) => (x + B[i]) / 2); return make(c, { stem: `두 점 $A(${A.join(', ')})$, $B(${B.join(', ')})$ 의 중점의 좌표는?`, answer: Tx(`$(${M.join(', ')})$`), distract: [`$(${M[1]}, ${M[0]}, ${M[2]})$`, `$(${M[0] + 1}, ${M[1]}, ${M[2]})$`, `$(${M[0]}, ${M[1]}, ${M[2] + 2})$`, `$(${A.map((x, i) => x - B[i]).join(', ')})$`, `$(${M.map((x) => -x).join(', ')})$`].filter((s) => s !== `$(${M.join(', ')})$`), forceChoice: true, solution: ['각 좌표의 평균을 구해요.'] }); },
      (c) => { const r = c.rng.int(2, 9), a = c.rng.int(-3, 3), b = c.rng.int(-3, 3), d = c.rng.int(-3, 3); return make(c, { stem: `구 $(x ${sgn(-a)})^2 + (y ${sgn(-b)})^2 + (z ${sgn(-d)})^2 = ${r * r}$ 의 반지름의 길이는?`, answer: N(r), solution: [`$r^2 = ${r * r}$ → $r = ${r}$`] }); },
      (c) => { const p = [c.rng.nz(-4, 4), c.rng.nz(-4, 4), c.rng.nz(-4, 4)]; const t = c.rng.pick([['$xy$ 평면', [p[0], p[1], -p[2]]], ['$x$ 축', [p[0], -p[1], -p[2]]], ['원점', [-p[0], -p[1], -p[2]]], ['$yz$ 평면', [-p[0], p[1], p[2]]]]); return make(c, { stem: `점 $(${p.join(', ')})$ 를 ${t[0]}에 대하여 대칭이동한 점의 좌표는?`, answer: Tx(`$(${t[1].join(', ')})$`), distract: [[p[0], p[1], -p[2]], [p[0], -p[1], -p[2]], [-p[0], -p[1], -p[2]], [-p[0], p[1], p[2]], [-p[0], p[1], -p[2]]].filter((q) => q.join() !== t[1].join()).map((q) => `$(${q.join(', ')})$`), forceChoice: true, solution: [`${t[0]} 대칭이동 → $(${t[1].join(', ')})$`] }); },
      (c) => { const S = c.rng.int(2, 8) * 4, th = c.rng.pick([[60, 2], [30, null], [45, null], [0, 1]]); const v = th[0] === 60 ? F(S, 2) : th[0] === 0 ? F(S, 1) : null; if (!v) return null; return make(c, { stem: `넓이가 $${S}$ 인 도형이 평면 $\\alpha$ 와 이루는 각이 $${th[0]}^\\circ$ 일 때, 이 도형의 평면 $\\alpha$ 위로의 정사영의 넓이는?`, answer: N(v.n), solution: [`$S\\cos${th[0]}^\\circ = ${S} \\times ${th[0] === 60 ? '\\frac{1}{2}' : '1'} = ${v.n}$`] }); }
    ]
  });

  /* ===== 함수의 극한과 연속 ===== */
  def({
    key: 'h_limit', name: '함수의 극한과 연속', match: [/함수의 극한과 연속/],
    concept: [
      { h: '함수의 극한', body: '$x \\to a$ 일 때 $f(x)$ 가 $L$ 에 가까워지면 $\\lim_{x \\to a} f(x) = L$. 좌극한과 우극한이 같을 때 극한이 존재해요. $\\frac{0}{0}$ 꼴은 인수분해로 약분!', fig: () => Fig.plane({ xmin: -3, xmax: 5, ymin: -2, ymax: 5, segs: [{ x1: -2, y1: -1, x2: 1, y2: 2 }, { x1: 1, y1: 1, x2: 4, y2: 4 }], pts: [{ x: 1, y: 2, label: '', color: Fig.C.amber }, { x: 1, y: 1, label: '', color: Fig.C.red }], width: 280, height: 240 }) },
      { h: '$\\infty$ 에서의 극한', body: '$\\lim_{x\\to\\infty} \\frac{ax^2 + bx + c}{dx^2 + ex + f} = \\frac{a}{d}$ (최고차항의 계수의 비). 분모의 차수가 더 크면 $0$.' },
      { h: '연속', body: '$f$ 가 $x = a$ 에서 연속 $\\iff$ $\\lim_{x \\to a} f(x) = f(a)$. 최대·최소 정리, 사잇값 정리.' }
    ],
    gens: [
      (c) => { const a = c.rng.nz(-5, 5); return make(c, { stem: `$\\lim_{x \\to ${a}} \\frac{x^2 - ${a * a}}{x ${sgn(-a)}}$ 의 값은?`, answer: N(2 * a), solution: [`$\\frac{(x - ${P(a)})(x + ${P(a)})}{x - ${P(a)}} = x + ${P(a)}$ → $${a} + ${P(a)} = ${2 * a}$`] }); },
      (c) => { const a = c.rng.int(1, 6), d = c.rng.int(1, 6), b = c.rng.int(-3, 5), e = c.rng.int(-3, 5); return make(c, { stem: `$\\lim_{x \\to \\infty} \\frac{${ct(a)}x^2 ${mx1(b)}x}{${ct(d)}x^2 ${sgn(e)}}$ 의 값은?`, answer: Fr(a, d), solution: [`최고차항의 계수의 비 $\\frac{${a}}{${d}} = ${fx(F(a, d))}$`] }); },
      (c) => { const q = c.rng.int(1, 6), a0 = c.rng.pick([1, 2, 3]); const aa = q - a0, bb = -a0 * q; /* x^2 + aa x + bb = (x - a0)(x + q) */ return make(c, { stem: `$\\lim_{x \\to ${a0}} \\frac{x^2 + ax + b}{x ${sgn(-a0)}} = ${a0 + q}$ 일 때 상수 $a + b$ 의 값은?`, answer: N(aa + bb), solution: [`분자가 $x = ${a0}$ 에서 $0$ → $(x ${sgn(-a0)})(x + q)$ 꼴. 극한값 $${a0} + q = ${a0 + q}$ → $q = ${q}$. 분자 $= x^2 ${sgn(aa)}x ${sgn(bb)}$ 이므로 $a + b = ${aa + bb}$`] }); },
      (c) => { const a = c.rng.nz(-5, 5); return make(c, { stem: `함수 $f(x) = \\begin{cases} \\frac{x^2 - ${a * a}}{x ${sgn(-a)}} & (x \\ne ${a}) \\\\ k & (x = ${a}) \\end{cases}$ 가 $x = ${a}$ 에서 연속일 때 $k$ 의 값은?`, answer: N(2 * a), solution: [`$\\lim_{x \\to ${a}} f(x) = ${2 * a}$ 이고 연속이므로 $k = f(${a}) = ${2 * a}$`] }); },
      (c) => { const L = c.rng.int(1, 4), R = c.rng.int(0, 3); if (L === R) return null; return make(c, { stem: '그림은 함수 $y = f(x)$ 의 그래프이다. $\\lim_{x \\to 1^-} f(x) + \\lim_{x \\to 1^+} f(x)$ 의 값은?', figure: Fig.plane({ xmin: -1, xmax: 4, ymin: -1, ymax: 6, segs: [{ x1: -1, y1: L - 2, x2: 1, y2: L }, { x1: 1, y1: R, x2: 4, y2: R + 3 }], pts: [{ x: 1, y: L, label: String(L), dx: -14, color: Fig.C.amber }, { x: 1, y: R, label: String(R), dx: 12, color: Fig.C.red }], width: 280, height: 260 }), answer: N(L + R), solution: [`좌극한 $${L}$, 우극한 $${R}$ → 합 $${L + R}$`] }); }
    ]
  });

  /* ===== 미분법 ===== */
  const polyVal = (cs, x) => cs.reduce((a, c2) => a * x + c2, 0);
  const polyDer = (cs) => cs.slice(0, -1).map((c2, i) => c2 * (cs.length - 1 - i));
  def({
    key: 'h_diff', name: '다항함수의 미분법', match: [/다항함수의 미분법/, /\[수학Ⅱ\]\s*\d+\.\s*미분법/],
    concept: [
      { h: '미분계수와 도함수', body: '$f\'(a) = \\lim_{h \\to 0}\\frac{f(a+h) - f(a)}{h}$ 는 $x = a$ 에서의 접선의 기울기. $(x^n)\' = nx^{n-1}$, $(cf)\' = cf\'$, $(f \\pm g)\' = f\' \\pm g\'$.' },
      { h: '접선의 방정식', body: '점 $(a, f(a))$ 에서의 접선: $y - f(a) = f\'(a)(x - a)$.', fig: () => Fig.plane({ xmin: -2, xmax: 4, ymin: -3, ymax: 6, fns: [{ f: (x) => x * x - 2 * x, eq: 'y = x² − 2x' }, { f: (x) => 2 * x - 4, dash: '5 4', color: Fig.C.red, eq: '접선 y = 2x − 4' }], pts: [{ x: 2, y: 0, label: '접점' }], width: 280, height: 260 }) },
      { h: '증감과 극값', body: '$f\'(x) > 0$ 이면 증가, $< 0$ 이면 감소. $f\'$ 의 부호가 $+ \\to -$ 이면 극대, $- \\to +$ 이면 극소.', fig: () => Fig.plane({ xmin: -3, xmax: 3, ymin: -4, ymax: 4, fns: [{ f: (x) => x ** 3 - 3 * x, eq: 'y = x³ − 3x' }], pts: [{ x: -1, y: 2, label: '극대' }, { x: 1, y: -2, label: '극소' }], width: 280, height: 260 }) }
    ],
    gens: [
      (c) => { const cs = [c.rng.int(1, 3), c.rng.int(-4, 4), c.rng.int(-5, 5), c.rng.int(-6, 6)], a = c.rng.int(-2, 3); const d = polyDer(cs); return make(c, { stem: `$f(x) = ${poly(cs)}$ 일 때 $f'(${a})$ 의 값은?`, answer: N(polyVal(d, a)), solution: [`$f'(x) = ${poly(d)}$ → $f'(${a}) = ${polyVal(d, a)}$`] }); },
      (c) => { const cs = [c.rng.int(1, 2), c.rng.int(-3, 3), c.rng.int(-4, 4)], a = c.rng.int(-2, 3); const y0 = polyVal(cs, a), m = polyVal(polyDer(cs), a); const tl = [m, y0 - m * a]; return make(c, { stem: `곡선 $y = ${poly(cs)}$ 위의 점 $(${a}, ${y0})$ 에서의 접선의 방정식은?`, figure: Fig.plane({ xmin: a - 4, xmax: a + 4, ymin: y0 - 6, ymax: y0 + 8, fns: [{ f: (x) => polyVal(cs, x), eq: Fig.eq(cs) }, { f: (x) => m * x + tl[1], eq: '접선 ' + Fig.eq(tl), dash: '5 4', color: Fig.C.red }], pts: [{ x: a, y: y0, label: '' }], width: 280, height: 260, noTicks: true }), answer: Tx(`$y = ${poly(tl)}$`), distract: polyOpts(c.rng, tl, 'x').map((s) => '$y = ' + s.slice(1)), forceChoice: true, solution: [`$f'(${a}) = ${m}$ → $y - ${P(y0)} = ${P(m)}(x ${sgn(-a)})$ → $y = ${poly(tl)}$`] }); },
      (c) => { const al = c.rng.int(-3, 0), be = al + c.rng.int(1, 3) * 2; /* f'(x)=3(x-al)(x-be) → f = x^3 - 3/2(al+be)x^2 + 3 al be x; al+be even */ if ((al + be) % 2) return null; const f = [1, (-3 * (al + be)) / 2, 3 * al * be, 0]; const mx = polyVal(f, al), mn = polyVal(f, be); return make(c, { stem: `함수 $f(x) = ${poly(f)}$ 의 극댓값은?`, figure: Fig.plane({ xmin: al - 3, xmax: be + 3, ymin: Math.min(mn, -2) - 4, ymax: Math.max(mx, 2) + 4, fns: [{ f: (x) => polyVal(f, x), eq: 'y = f(x) = ' + Fig.eq(f).slice(4) }], pts: [{ x: al, y: mx, label: '극대' }, { x: be, y: mn, label: '극소' }], width: 300, height: 260, noTicks: true }), answer: N(mx), solution: [`$f'(x) = ${poly(polyDer(f))} = 3${fac(al)}${fac(be)}$ → $x = ${al}$ 에서 극대, 극댓값 $f(${al}) = ${mx}$`] }); },
      (c) => { const cs = [c.rng.int(1, 3), c.rng.int(-3, 3), c.rng.int(-3, 3)], a = c.rng.int(-2, 2), b = a + c.rng.int(1, 3); const v = (polyVal(cs, b) - polyVal(cs, a)) / (b - a); return make(c, { stem: `함수 $f(x) = ${poly(cs)}$ 에서 $x$ 의 값이 $${a}$ 에서 $${b}$ 까지 변할 때의 평균변화율은?`, answer: N(v), solution: [`$\\frac{f(${b}) - f(${a})}{${b} - ${P(a)}} = \\frac{${polyVal(cs, b)} - ${P(polyVal(cs, a))}}{${b - a}} = ${v}$`] }); },
      (c) => { const a = c.rng.int(1, 3), p = c.rng.int(1, 3), t = c.rng.int(1, 4); const s = [a, -2 * p * a, 0]; /* s(t)=a t^2 - 2pa t */ const v = 2 * a * t - 2 * p * a; return make(c, { stem: `직선 위를 움직이는 점의 시각 $t$ 에서의 위치가 $x = ${ct(a)}t^2 ${sgn(-2 * p * a)}t$ 일 때, $t = ${t}$ 에서의 속도는?`, answer: N(v), solution: [`$v(t) = x'(t) = ${2 * a}t ${sgn(-2 * p * a)}$ → $v(${t}) = ${v}$`] }); }
    ]
  });

  /* ===== 적분법 ===== */
  def({
    key: 'h_integ', name: '다항함수의 적분법', match: [/다항함수의 적분법/, /\[수학Ⅱ\]\s*\d+\.\s*적분법/],
    concept: [
      { h: '부정적분', body: '$\\int x^n dx = \\frac{x^{n+1}}{n+1} + C$ ($n \\ne -1$). $F\'(x) = f(x)$ 이면 $\\int f(x)dx = F(x) + C$.' },
      { h: '정적분', body: '$\\int_a^b f(x)dx = F(b) - F(a)$. $\\int_a^b f + \\int_b^c f = \\int_a^c f$. 우함수는 $\\int_{-a}^{a} f = 2\\int_0^a f$, 기함수는 $0$.' },
      { h: '넓이', body: '곡선 $y = f(x)$ 와 $x$ 축 및 $x = a, x = b$ 로 둘러싸인 부분의 넓이 $\\int_a^b |f(x)|dx$. 두 곡선 사이의 넓이는 $\\int_a^b |f(x) - g(x)|dx$.', fig: () => Fig.plane({ xmin: -1, xmax: 4, ymin: -1, ymax: 5, fns: [{ f: (x) => x * (3 - x), eq: 'y = x(3 − x)' }], shade: { f: (x) => x * (3 - x), from: 0, to: 3 }, width: 280, height: 240 }) }
    ],
    gens: [
      (c) => { const cs = [c.rng.int(1, 3), c.rng.int(-3, 4), c.rng.int(-4, 5)], a = c.rng.int(1, 3); /* ∫0^a (cs0 x^2 + cs1 x + cs2) */ const v = F.add(F.add(F(cs[0] * a ** 3, 3), F(cs[1] * a ** 2, 2)), F(cs[2] * a, 1)); return make(c, { stem: `정적분 $\\int_0^{${a}} (${poly(cs)})\\,dx$ 의 값은?`, answer: v.d === 1 ? N(v.n) : Fr(v.n, v.d), solution: [`$\\left[\\frac{${cs[0]}}{3}x^3 ${sgn(cs[1])}\\cdot\\frac{x^2}{2} ${sgn(cs[2])}x\\right]_0^{${a}} = ${fx(v)}$`] }); },
      (c) => { const cs = [c.rng.int(1, 4) * 3, c.rng.int(-2, 2) * 2, c.rng.int(-3, 5)]; /* ∫ (3a x^2 + 2b x + c) dx = a x^3 + b x^2 + c x + C */ const F2 = [cs[0] / 3, cs[1] / 2, cs[2], 0]; return make(c, { stem: `$\\int (${poly(cs)})\\,dx$ 를 구하세요. (단, $C$ 는 적분상수)`, answer: Tx(`$${poly(F2)} + C$`), distract: polyOpts(c.rng, F2, 'x').map((s) => s.slice(0, -1) + ' + C$'), forceChoice: true, solution: [`항별로 $x^n \\to \\frac{x^{n+1}}{n+1}$: $${poly(F2)} + C$`] }); },
      (c) => { const a = c.rng.int(2, 6); const v = F(a ** 3, 6); return make(c, { stem: `곡선 $y = x(${a} - x)$ 와 $x$ 축으로 둘러싸인 부분의 넓이는?`, figure: Fig.plane({ xmin: -1, xmax: a + 1, ymin: -1, ymax: (a * a) / 4 + 2, fns: [{ f: (x) => x * (a - x), eq: 'y = x(' + a + ' − x)' }], shade: { f: (x) => x * (a - x), from: 0, to: a }, width: 280, height: 240, noTicks: true }), answer: v.d === 1 ? N(v.n) : Fr(v.n, v.d), solution: [`$\\int_0^{${a}} (${a}x - x^2)dx = \\frac{${a}^3}{2} - \\frac{${a}^3}{3} = ${fx(v)}$`] }); },
      (c) => { const k = c.rng.int(1, 3); const v = F(1, 6); return make(c, { stem: '곡선 $y = x^2$ 과 직선 $y = x$ 로 둘러싸인 부분의 넓이는?', figure: Fig.plane({ xmin: -1, xmax: 2, ymin: -1, ymax: 2, fns: [{ f: (x) => x * x, eq: 'y = x²' }, { f: (x) => x, color: Fig.C.red, eq: 'y = x' }], shade: { f: (x) => x, g: (x) => x * x, from: 0, to: 1 }, width: 260, height: 240, noTicks: true }), answer: Fr(1, 6), solution: [`교점 $x = 0, 1$. $\\int_0^1 (x - x^2)dx = \\frac{1}{2} - \\frac{1}{3} = \\frac{1}{6}$`] }); },
      (c) => { const a = c.rng.int(1, 4), b = c.rng.int(1, 3), t = c.rng.int(1, 3); /* v(t)= 2a t + b, x(0)=0 → x(t) = a t^2 + b t */ return make(c, { stem: `직선 위를 움직이는 점의 시각 $t$ 에서의 속도가 $v(t) = ${2 * a}t ${sgn(b)}$ 이다. $t = 0$ 에서 $t = ${t}$ 까지 점이 움직인 거리는? (속도는 항상 양수)`, answer: N(a * t * t + b * t), solution: [`$\\int_0^{${t}} (${2 * a}t ${sgn(b)})dt = ${a}t^2 + ${b}t \\Big|_0^{${t}} = ${a * t * t + b * t}$`] }); }
    ]
  });

  /* ===== 수열의 극한 ===== */
  def({
    key: 'h_seqlimit', name: '수열의 극한', match: [/수열의 극한/],
    concept: [
      { h: '수열의 극한', body: '$\\lim_{n\\to\\infty} a_n = L$. $\\frac{an+b}{cn+d} \\to \\frac{a}{c}$. 등비수열 $\\{r^n\\}$ 은 $-1 < r \\le 1$ 일 때 수렴 ($|r|<1$ 이면 $0$, $r=1$ 이면 $1$).' },
      { h: '급수', body: '$\\sum_{n=1}^{\\infty} a_n = \\lim_{n \\to \\infty} S_n$. 무한등비급수 $\\sum_{n=1}^{\\infty} ar^{n-1} = \\frac{a}{1-r}$ ($|r|<1$).' }
    ],
    gens: [
      (c) => { const a = c.rng.int(1, 6), cc = c.rng.int(1, 6), b = c.rng.int(-4, 5), d = c.rng.int(-3, 5); return make(c, { stem: `$\\lim_{n \\to \\infty} \\frac{${ct(a)}n ${sgn(b)}}{${ct(cc)}n ${sgn(d)}}$ 의 값은?`, answer: Fr(a, cc), solution: [`분자·분모를 $n$ 으로 나누면 $\\frac{${a} + \\frac{${b}}{n}}{${cc} + \\frac{${d}}{n}} \\to \\frac{${a}}{${cc}} = ${fx(F(a, cc))}$`] }); },
      (c) => { const m = c.rng.int(2, 6); return make(c, { stem: `수열 $\\left\\{\\left(\\frac{x}{${m}}\\right)^n\\right\\}$ 이 수렴하도록 하는 정수 $x$ 의 개수는?`, answer: N(2 * m, '개'), solution: [`$-1 < \\frac{x}{${m}} \\le 1$ → $-${m} < x \\le ${m}$ → 정수는 $${2 * m}$ 개`] }); },
      (c) => { const a = c.rng.int(1, 5), r = c.rng.pick([F(1, 2), F(1, 3), F(2, 3), F(1, 4), F(3, 4)]); const v = F.div(F(a, 1), F.sub(F(1, 1), r)); return make(c, { stem: `무한등비급수 $${a} + ${a}\\left(${fx(r)}\\right) + ${a}\\left(${fx(r)}\\right)^2 + \\cdots$ 의 합은?`, answer: v.d === 1 ? N(v.n) : Fr(v.n, v.d), solution: [`첫째항 $${a}$, 공비 $${fx(r)}$ → $\\frac{${a}}{1 - ${fx(r)}} = ${fx(v)}$`] }); },
      (c) => { const r = c.rng.pick([F(1, 2), F(1, 3), F(2, 5)]), a = c.rng.int(1, 4); const v = F.div(F(a, 1), F.sub(F(1, 1), r)); return make(c, { stem: `$\\sum_{n=1}^{\\infty} ${a}\\left(${fx(r)}\\right)^{n-1}$ 의 값은?`, answer: v.d === 1 ? N(v.n) : Fr(v.n, v.d), solution: [`$\\frac{${a}}{1 - ${fx(r)}} = ${fx(v)}$`] }); }
    ]
  });

  /* ===== 여러 가지 미분법 / 적분법 ===== */
  def({
    key: 'h_diff2', name: '여러 가지 미분법', match: [/여러 가지 미분법/, /\[미적분\]\s*\d+\.\s*미분법/],
    concept: [
      { h: '지수·로그·삼각함수의 도함수', body: '$(e^x)\' = e^x$, $(a^x)\' = a^x\\ln a$, $(\\ln x)\' = \\frac{1}{x}$, $(\\sin x)\' = \\cos x$, $(\\cos x)\' = -\\sin x$, $(\\tan x)\' = \\sec^2 x$.' },
      { h: '곱·몫·합성함수의 미분', body: '$(fg)\' = f\'g + fg\'$, $\\left(\\frac{f}{g}\\right)\' = \\frac{f\'g - fg\'}{g^2}$, $\\{f(g(x))\\}\' = f\'(g(x))g\'(x)$.' },
      { h: '음함수·매개변수', body: '음함수는 양변을 $x$ 로 미분하고 $\\frac{dy}{dx}$ 를 구해요. $x^2 + y^2 = 25$ → $2x + 2y\\frac{dy}{dx} = 0$.' }
    ],
    gens: [
      (c) => { const a = c.rng.int(2, 5), b = c.rng.int(1, 3); return make(c, { stem: `$f(x) = e^{${a}x} + \\ln(${b}x + 1)$ 일 때 $f'(0)$ 의 값은?`, answer: N(a + b), solution: [`$f'(x) = ${a}e^{${a}x} + \\frac{${b}}{${b}x + 1}$ → $f'(0) = ${a} + ${b} = ${a + b}$`] }); },
      (c) => { const n = c.rng.int(2, 4), a = c.rng.int(1, 2), x0 = c.rng.int(0, 1); /* f=(x^2+1)^n */ const v = n * (x0 * x0 + 1) ** (n - 1) * 2 * x0; if (v === 0) return null; return make(c, { stem: `$f(x) = (x^2 + 1)^{${n}}$ 일 때 $f'(${x0})$ 의 값은?`, answer: N(v), solution: [`합성함수의 미분: $f'(x) = ${n}(x^2+1)^{${n - 1}} \\cdot 2x$ → $f'(${x0}) = ${v}$`] }); },
      (c) => { const k = c.rng.int(1, 4); return make(c, { stem: `$f(x) = ${ct(k)}\\sin x + x^2$ 일 때 $f'(0)$ 의 값은?`, answer: N(k), solution: [`$f'(x) = ${ct(k)}\\cos x + 2x$ → $f'(0) = ${k}$`] }); },
      (c) => { const a = c.rng.int(1, 4); const v = F(1, (a + 1) ** 2); return make(c, { stem: `$f(x) = \\frac{x}{x + 1}$ 일 때 $f'(${a})$ 의 값은?`, answer: Fr(1, (a + 1) ** 2), solution: [`$f'(x) = \\frac{(x+1) - x}{(x+1)^2} = \\frac{1}{(x+1)^2}$ → $f'(${a}) = ${fx(v)}$`] }); },
      (c) => { const [x, y, r] = c.rng.pick([[3, 4, 5], [4, 3, 5], [5, 12, 13], [12, 5, 13]]); const v = F(-x, y); return make(c, { stem: `원 $x^2 + y^2 = ${r * r}$ 위의 점 $(${x}, ${y})$ 에서의 접선의 기울기는?`, figure: Fig.plane({ xmin: -r - 2, xmax: r + 2, ymin: -r - 2, ymax: r + 2, curves: [{ pts: circlePts(0, 0, r) }], pts: [{ x, y, label: '' }], segs: [{ x1: x - y, y1: y + x, x2: x + y, y2: y - x, dash: '4 3', color: Fig.C.red }], width: 260, height: 260, noTicks: true }), answer: Fr(-x, y), solution: [`양변을 $x$ 로 미분: $2x + 2y y' = 0$ → $y' = -\\frac{x}{y} = ${fx(v)}$`] }); },
      (c) => { const a = c.rng.int(2, 4); return make(c, { stem: `$f(x) = x e^{x}$ 일 때 $f'(${a - 1})$ 의 값은? (단, $e$ 는 자연로그의 밑)`, answer: Tx(`$${a}e^{${a - 1}}$`), distract: [`$${a - 1}e^{${a - 1}}$`, `$${a + 1}e^{${a - 1}}$`, `$e^{${a - 1}}$`, `$${a}e^{${a}}$`, `$${a * 2}e^{${a - 1}}$`].filter((s) => s !== `$${a}e^{${a - 1}}$`), forceChoice: true, solution: [`$f'(x) = e^x + xe^x = (x+1)e^x$ → $f'(${a - 1}) = ${a}e^{${a - 1}}$`] }); }
    ]
  });
  def({
    key: 'h_integ2', name: '여러 가지 적분법', match: [/여러 가지 적분법/, /\[미적분\]\s*\d+\.\s*적분법/],
    concept: [
      { h: '기본 적분', body: '$\\int e^x dx = e^x + C$, $\\int \\frac{1}{x}dx = \\ln|x| + C$, $\\int \\sin x\\,dx = -\\cos x + C$, $\\int \\cos x\\,dx = \\sin x + C$.' },
      { h: '치환적분', body: '$u = g(x)$ 로 치환: $\\int f(g(x))g\'(x)dx = \\int f(u)du$. 정적분은 적분 구간도 바꿔요.' },
      { h: '부분적분', body: '$\\int f g\'\\,dx = fg - \\int f\'g\\,dx$. 예: $\\int xe^x dx = xe^x - e^x + C$.' }
    ],
    gens: [
      (c) => { const a = c.rng.int(1, 3); return make(c, { stem: `$\\int_0^{${a}} e^x dx$ 의 값은?`, answer: Tx(`$e^{${a}} - 1$`), distract: [`$e^{${a}}$`, `$e^{${a}} + 1$`, `$${a}e^{${a}}$`, `$e^{${a + 1}} - 1$`, `$1 - e^{${a}}$`], forceChoice: true, solution: [`$[e^x]_0^{${a}} = e^{${a}} - 1$`] }); },
      (c) => { const t = c.rng.pick([['\\int_0^{\\frac{\\pi}{2}} \\cos x\\,dx', 1], ['\\int_0^{\\pi} \\sin x\\,dx', 2], ['\\int_0^{\\frac{\\pi}{2}} \\sin x\\,dx', 1], ['\\int_0^{2\\pi} \\sin x\\,dx', 0]]); return make(c, { stem: `$${t[0]}$ 의 값은?`, figure: t[1] === 2 ? Fig.plane({ xmin: -0.5, xmax: 4, ymin: -1.5, ymax: 1.5, fns: [{ f: Math.sin, from: 0, to: Math.PI, eq: 'y = sin x (0 ≤ x ≤ π)' }], shade: { f: Math.sin, from: 0, to: Math.PI }, width: 280, height: 200, noTicks: true }) : null, answer: N(t[1]), solution: ['삼각함수의 부정적분을 이용해 정적분을 계산해요.'] }); },
      (c) => { const n = c.rng.int(2, 4); const v = F(2 ** (n + 1) - 1, n + 1); return make(c, { stem: `치환적분을 이용하여 $\\int_0^1 2x(x^2 + 1)^{${n}}\\,dx$ 의 값을 구하세요.`, answer: v.d === 1 ? N(v.n) : Fr(v.n, v.d), solution: [`$u = x^2 + 1$, $du = 2x\\,dx$ → $\\int_1^2 u^{${n}}du = \\frac{2^{${n + 1}} - 1}{${n + 1}} = ${fx(v)}$`] }); },
      (c) => { return make(c, { stem: '부분적분을 이용하여 $\\int_0^1 xe^x\\,dx$ 의 값을 구하세요.', answer: N(1), solution: ['$\\int xe^x dx = xe^x - e^x$, $[xe^x - e^x]_0^1 = (e - e) - (0 - 1) = 1$'] }); },
      (c) => { const k = c.rng.int(2, 4); return make(c, { stem: `$\\int_1^{e} \\frac{${k}}{x}\\,dx$ 의 값은?`, answer: N(k), solution: [`$[${k}\\ln x]_1^{e} = ${k}(1 - 0) = ${k}$`] }); },
      (c) => { const a = c.rng.int(2, 5); return make(c, { stem: `$\\int e^{${a}x}\\,dx$ 를 구하세요. (단, $C$ 는 적분상수)`, answer: Tx(`$\\frac{1}{${a}}e^{${a}x} + C$`), distract: [`$e^{${a}x} + C$`, `$${a}e^{${a}x} + C$`, `$\\frac{1}{${a}}e^{x} + C$`, `$\\frac{1}{${a + 1}}e^{${a}x} + C$`], forceChoice: true, solution: [`$u = ${a}x$ 로 치환하면 $\\frac{1}{${a}}e^{${a}x} + C$`] }); }
    ]
  });

  /* ===== 인공지능 수학 · 경제수학 · 실용수학 ===== */
  const mat = (m) => `\\begin{pmatrix} ${m.map((r) => r.join(' & ')).join(' \\\\ ')} \\end{pmatrix}`;
  def({
    key: 'h_ai_data', name: '인공지능 수학: 데이터와 행렬', match: [/데이터와 행렬/],
    concept: [
      { h: '데이터를 행렬로', body: '여러 개체의 여러 특성을 <b>행 = 개체, 열 = 특성</b> 으로 배열하면 행렬이에요. 두 데이터 행렬의 합·차·상수배로 종합 데이터를 구할 수 있어요.' },
      { h: '가중치와 행렬의 곱', body: '특성마다 가중치를 곱해 점수를 합산하는 것은 <b>행렬과 열벡터의 곱</b>: $\\begin{pmatrix} a & b \\end{pmatrix}\\begin{pmatrix} w_1 \\\\ w_2 \\end{pmatrix} = aw_1 + bw_2$.' },
      { h: '전치행렬', body: '행과 열을 바꾼 행렬 $A^T$. $(i, j)$ 성분이 $(j, i)$ 성분이 돼요.' }
    ],
    gens: [
      (c) => { const A = [[c.rng.int(60, 100), c.rng.int(60, 100)], [c.rng.int(60, 100), c.rng.int(60, 100)], [c.rng.int(60, 100), c.rng.int(60, 100)]]; const w = c.rng.pick([[0.4, 0.6], [0.3, 0.7], [0.5, 0.5]]); const i = c.rng.int(0, 2); const v = round(A[i][0] * w[0] + A[i][1] * w[1], 2); return make(c, { stem: `세 학생의 (수행평가, 지필평가) 점수가 행렬 $A = ${mat(A)}$ 이다. 반영 비율이 $(${w[0]}, ${w[1]})$ 일 때 ${i + 1}번째 학생의 최종 점수는?`, answer: D(v, 2), solution: [`$${A[i][0]} \\times ${w[0]} + ${A[i][1]} \\times ${w[1]} = ${v}$`] }); },
      (c) => { const A = [[c.rng.int(1, 9), c.rng.int(1, 9), c.rng.int(1, 9)], [c.rng.int(1, 9), c.rng.int(1, 9), c.rng.int(1, 9)]]; const T2 = [0, 1, 2].map((j) => [A[0][j], A[1][j]]); const i = c.rng.int(0, 2), j = c.rng.int(0, 1); return make(c, { stem: `$A = ${mat(A)}$ 의 전치행렬 $A^T$ 의 $(${i + 1}, ${j + 1})$ 성분은?`, answer: N(T2[i][j]), solution: [`$A^T = ${mat(T2)}$ 이므로 $(${i + 1}, ${j + 1})$ 성분은 $${T2[i][j]}$`] }); },
      (c) => { const A = [[c.rng.int(10, 40), c.rng.int(10, 40)], [c.rng.int(10, 40), c.rng.int(10, 40)]], B = [[c.rng.int(10, 40), c.rng.int(10, 40)], [c.rng.int(10, 40), c.rng.int(10, 40)]]; const S = A.map((r, i) => r.map((x, j) => x + B[i][j])); return make(c, { stem: `1월 판매량 $A = ${mat(A)}$, 2월 판매량 $B = ${mat(B)}$ (행: 지점, 열: 상품) 일 때, 두 달 동안 2번 지점의 상품 2의 총 판매량은?`, answer: N(S[1][1]), solution: [`$A + B$ 의 $(2, 2)$ 성분 $= ${A[1][1]} + ${B[1][1]} = ${S[1][1]}$`] }); }
    ]
  });
  def({
    key: 'h_optim', name: '인공지능 수학: 최적화와 의사결정', match: [/최적화와 의사결정/],
    concept: [
      { h: '선형계획법', body: '제약 조건(부등식)을 만족하는 영역의 <b>꼭짓점</b>에서 목적함수 $ax + by$ 가 최대·최소가 돼요.', fig: () => Fig.plane({ xmin: -1, xmax: 7, ymin: -1, ymax: 7, polys: [{ pts: [[0, 0], [4, 0], [2, 4], [0, 6]], fill: 'rgba(88,201,163,.28)' }], width: 260, height: 260 }) },
      { h: '경사하강법', body: '함수 $f(x)$ 의 최솟값을 찾기 위해 $x_{n+1} = x_n - \\eta f\'(x_n)$ 로 갱신해요. $\\eta$ 는 학습률.' },
      { h: '기댓값과 의사결정', body: '각 선택의 <b>기댓값</b> $= \\sum (\\text{결과} \\times \\text{확률})$ 을 비교하여 가장 유리한 선택을 해요.' }
    ],
    gens: [
      (c) => { const a = c.rng.int(4, 8), b = c.rng.int(2, a - 1), p = c.rng.int(1, 4), q = c.rng.int(1, 4); const verts = [[0, 0], [b, 0], [b, a - b], [0, a]]; const vals = verts.map(([x, y]) => p * x + q * y); const mx = Math.max(...vals); return make(c, { stem: `$x \\ge 0$, $y \\ge 0$, $x \\le ${b}$, $x + y \\le ${a}$ 일 때 $${ct(p)}x + ${ct(q)}y$ 의 최댓값은?`, figure: Fig.plane({ xmin: -1, xmax: a + 1, ymin: -1, ymax: a + 1, polys: [{ pts: verts, fill: 'rgba(88,201,163,.28)' }], pts: verts.map(([x, y]) => ({ x, y, label: `(${x},${y})`, color: Fig.C.red })), width: 280, height: 280, noTicks: true }), answer: N(mx), solution: [`꼭짓점 $(0,0), (${b},0), (${b},${a - b}), (0,${a})$ 에서의 값: $${vals.join(', ')}$ → 최댓값 $${mx}$`] }); },
      (c) => { const x0 = c.rng.int(2, 8), eta = c.rng.pick([0.1, 0.2, 0.25]); const x1 = round(x0 - eta * 2 * x0, 3); return make(c, { stem: `$f(x) = x^2$ 에 경사하강법을 적용한다. $x_0 = ${x0}$, 학습률 $\\eta = ${eta}$ 일 때 $x_1$ 의 값은?`, answer: D(x1, 3), solution: [`$f'(x) = 2x$ → $x_1 = ${x0} - ${eta} \\times 2 \\times ${x0} = ${x1}$`] }); },
      (c) => { const A = [[c.rng.int(2, 6) * 100, F(1, 2)], [c.rng.int(2, 6) * 100, F(1, 4)]]; const p = c.rng.pick([[F(1, 2), F(1, 2)], [F(1, 4), F(3, 4)]]); const e1 = 100 * c.rng.int(3, 6), e2 = 100 * c.rng.int(1, 3) * 3; const probs = F(1, 5); const win = c.rng.int(4, 9) * 100, prob = c.rng.pick([F(1, 2), F(1, 4), F(3, 4), F(1, 5)]); const E = F.mul(F(win, 1), prob); if (E.d !== 1) return null; const safe = E.n + c.rng.pick([-100, 100]); if (safe === E.n) return null; return make(c, { stem: `선택 A: 확률 $${fx(prob)}$ 로 $${win}$ 만 원을 받고 아니면 0원. 선택 B: 확실히 $${safe}$ 만 원을 받는다. 기댓값이 더 큰 선택의 기댓값(만 원)은?`, answer: N(Math.max(E.n, safe), '만 원'), solution: [`A 의 기댓값 $${win} \\times ${fx(prob)} = ${E.n}$, B 의 기댓값 $${safe}$ → 더 큰 값 $${Math.max(E.n, safe)}$`] }); }
    ]
  });
  def({
    key: 'h_econ1', name: '경제수학: 수와 생활경제', match: [/수와 생활경제/],
    concept: [
      { h: '이자', body: '<b>단리</b>: 원금에만 이자. $A = P(1 + rn)$. <b>복리</b>: 이자에도 이자. $A = P(1 + r)^n$.' },
      { h: '비율과 환산', body: '환율, 할인율, 부가가치세(10%) 같은 비율 계산. 가격이 $a$ 원인 물건의 세금 포함 가격 $= a \\times 1.1$.' }
    ],
    gens: [
      (c) => { const P0 = c.rng.int(1, 9) * 100, r = c.rng.pick([2, 3, 4, 5]), n = c.rng.int(2, 5); return make(c, { stem: `원금 $${P0}$ 만 원을 연이율 $${r}\\%$ 단리로 $${n}$ 년 예금할 때 $${n}$ 년 후 원리합계(만 원)는?`, answer: N(P0 + (P0 * r * n) / 100, '만 원'), solution: [`$${P0}(1 + ${r / 100} \\times ${n}) = ${P0 + (P0 * r * n) / 100}$`] }); },
      (c) => { const P0 = c.rng.int(1, 5) * 1000, r = 5, n = c.rng.int(2, 3); const v = Math.round(P0 * 1.05 ** n); return make(c, { stem: `원금 $${P0}$ 만 원을 연이율 $5\\%$ 연복리로 $${n}$ 년 예금할 때 원리합계(만 원, 소수 첫째 자리에서 반올림)는? ($1.05^2 = 1.1025$, $1.05^3 = 1.157625$)`, answer: N(v, '만 원'), solution: [`$${P0} \\times 1.05^{${n}} = ${P0 * 1.05 ** n} \\approx ${v}$`] }); },
      (c) => { const p = c.rng.int(2, 9) * 1000, d = c.rng.pick([10, 20, 30]); return make(c, { stem: `정가 $${p}$ 원인 물건을 $${d}\\%$ 할인하고 부가가치세 $10\\%$ 를 더해 판매할 때 판매가는?`, answer: N(Math.round(p * (1 - d / 100) * 1.1), '원'), solution: [`$${p} \\times ${1 - d / 100} \\times 1.1 = ${Math.round(p * (1 - d / 100) * 1.1)}$ (원)`] }); },
      (c) => { const rate = c.rng.pick([1100, 1200, 1300, 1400]), usd = c.rng.int(2, 9) * 10; return make(c, { stem: `환율이 $1$ 달러 = $${rate}$ 원일 때 $${usd}$ 달러는 몇 원인가요?`, answer: N(rate * usd, '원'), solution: [`$${rate} \\times ${usd} = ${rate * usd}$ (원)`] }); }
    ]
  });
  def({
    key: 'h_econ2', name: '경제수학: 수열과 금융', match: [/수열과 금융/],
    concept: [
      { h: '적금(매년 일정액)', body: '매년 초 $a$ 원씩 연이율 $r$ 연복리로 $n$ 년 적립 → 만기 원리합계 $= \\frac{a(1+r)\\{(1+r)^n - 1\\}}{r}$ (등비수열의 합).' },
      { h: '대출 상환', body: '<b>원금균등상환</b>: 매달 원금 $\\frac{L}{n}$ 과 남은 원금에 대한 이자를 갚아요. 이자는 매달 줄어들어요(등차수열).' }
    ],
    gens: [
      (c) => { const a = c.rng.int(1, 5) * 100, n = c.rng.int(2, 3); const s = Array.from({ length: n }, (_, i) => a * 1.05 ** (n - i)).reduce((x, y) => x + y, 0); const v = Math.round(s * 100) / 100; return make(c, { stem: `매년 초 $${a}$ 만 원씩 연이율 $5\\%$ 연복리로 $${n}$ 년 동안 적립했을 때 $${n}$ 년 말의 원리합계(만 원)는? ($1.05^2 = 1.1025$, $1.05^3 = 1.157625$ 이용, 소수 둘째 자리에서 반올림)`, answer: D(round(v, 1), 1, '만 원'), solution: [`$${a}(1.05 + 1.05^2${n === 3 ? ' + 1.05^3' : ''}) = ${round(v, 1)}$`] }); },
      (c) => { const L = c.rng.pick([1200, 2400, 3600]), n = c.rng.pick([12, 24]), rr = c.rng.pick([1, 2]); const m1 = L / n + (L * rr) / 100; return make(c, { stem: `대출 $${L}$ 만 원을 $${n}$ 개월 원금균등상환으로 갚는다. 월 이자율이 $${rr}\\%$ 일 때 첫 달에 갚는 금액(만 원)은?`, answer: N(m1, '만 원'), solution: [`원금 $\\frac{${L}}{${n}} = ${L / n}$, 이자 $${L} \\times ${rr / 100} = ${(L * rr) / 100}$ → $${m1}$`] }); },
      (c) => { const a = c.rng.int(10, 30) * 10, r = c.rng.pick([2, 3]), n = c.rng.int(3, 5); return make(c, { stem: `첫해 수입이 $${a}$ 만 원이고 매년 $${r}$ 배씩 늘어나는 사업이 있다. $${n}$ 년째의 수입(만 원)은?`, answer: N(a * r ** (n - 1), '만 원'), solution: [`등비수열 $a_n = ${a} \\times ${r}^{${n - 1}} = ${a * r ** (n - 1)}$`] }); }
    ]
  });
  def({
    key: 'h_practical1', name: '실용수학: 식과 생활', match: [/식과 생활/],
    concept: [
      { h: '식 세우기', body: '생활 속 문제를 문자를 사용한 식으로 나타내고 풀어요. 요금제 비교: 두 일차식이 같아지는 지점을 구하면 유리한 구간을 알 수 있어요.' },
      { h: '비율과 속력', body: '속력 $=$ 거리 $\\div$ 시간. 왕복 평균 속력은 $\\frac{2v_1v_2}{v_1 + v_2}$ (조화평균). 농도 $= \\frac{\\text{용질}}{\\text{용액}} \\times 100$.' }
    ],
    gens: [
      (c) => { const b = c.rng.int(2, 6) * 1000, ca = c.rng.int(2, 5) * 100, d = ca + c.rng.int(2, 5) * 100; const x = b / (d - ca); if (!Number.isInteger(x)) return null; return make(c, { stem: `요금제 A 는 기본요금 $${b}$ 원에 분당 $${ca}$ 원, 요금제 B 는 기본요금 없이 분당 $${d}$ 원이다. 두 요금이 같아지는 사용 시간(분)은?`, answer: N(x, '분'), solution: [`$${b} + ${ca}x = ${d}x$ → $x = \\frac{${b}}{${d - ca}} = ${x}$`] }); },
      (c) => { const v1 = c.rng.pick([20, 30, 40, 60]), v2 = c.rng.pick([30, 40, 60, 120]); if (v1 === v2) return null; const f = F(2 * v1 * v2, v1 + v2); return make(c, { stem: `A 지점에서 B 지점까지 시속 $${v1}$ km 로 갔다가 같은 길을 시속 $${v2}$ km 로 돌아왔다. 왕복 평균 속력은? (km/h)`, answer: f.d === 1 ? N(f.n, 'km/h') : Fr(f.n, f.d, 'km/h'), solution: [`$\\frac{2 \\times ${v1} \\times ${v2}}{${v1} + ${v2}} = ${fx(f)}$`] }); },
      (c) => { const a = c.rng.pick([5, 10, 20]), b = c.rng.pick([15, 25, 30]), x = c.rng.int(2, 5) * 100, y = c.rng.int(1, 4) * 100; const v = (a * x + b * y) / (x + y); return make(c, { stem: `${a}% 소금물 ${x}g 과 ${b}% 소금물 ${y}g 을 섞으면 몇 % 소금물이 되는가?`, answer: D(round(v, 2), 2, '%'), solution: [`소금의 양 $${(a * x) / 100} + ${(b * y) / 100} = ${(a * x + b * y) / 100}$ g, 전체 $${x + y}$ g → $${round(v, 2)}\\%$`] }); }
    ]
  });
  def({
    key: 'h_practical2', name: '실용수학: 규칙과 기하', match: [/규칙과 기하/],
    concept: [
      { h: '규칙 찾기', body: '수의 배열에서 <b>차</b>(등차)나 <b>비</b>(등비)를 찾고, 일반항을 구해요. 삼각수 $1, 3, 6, 10, \\dots$ 의 일반항은 $\\frac{n(n+1)}{2}$.' },
      { h: '닮음과 축척', body: '축척 $1 : 50000$ 이면 지도에서 $1\\text{cm}$ 는 실제 $50000\\text{cm} = 500\\text{m}$. 피타고라스 정리로 사다리, 대각선, 최단 거리를 계산해요.', fig: () => Fig.rightTri(3, 4, { la: '3', lb: '4', lc: '5' }) }
    ],
    gens: [
      (c) => { const n = c.rng.int(6, 15); return make(c, { stem: `삼각수 $1, 3, 6, 10, 15, \\dots$ 의 제 $${n}$ 항은?`, answer: N((n * (n + 1)) / 2), solution: [`일반항 $\\frac{n(n+1)}{2}$ → $\\frac{${n} \\times ${n + 1}}{2} = ${(n * (n + 1)) / 2}$`] }); },
      (c) => { const k = c.rng.int(3, 9), n = c.rng.int(5, 12); return make(c, { stem: `성냥개비로 정사각형을 한 줄로 이어 붙여 만들 때 정사각형 $n$ 개를 만드는 데 필요한 성냥개비는 $3n + 1$ 개이다. $n = ${n}$ 일 때 필요한 개수는?`, answer: N(3 * n + 1, '개'), solution: [`$3 \\times ${n} + 1 = ${3 * n + 1}$`] }); },
      (c) => { const sc = c.rng.pick([25000, 50000, 100000]), cm = c.rng.int(2, 9); const km = (sc * cm) / 100000; return make(c, { stem: `축척이 $1 : ${sc}$ 인 지도에서 두 지점 사이의 거리가 $${cm}\\text{cm}$ 이다. 실제 거리는 몇 km 인가?`, answer: Number.isInteger(km) ? N(km, 'km') : D(km, 2, 'km'), solution: [`$${cm} \\times ${sc} = ${cm * sc}\\text{cm} = ${km}\\text{km}$`] }); },
      (c) => { const [a, b, h] = c.rng.pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [6, 8, 10]]); return make(c, { stem: `길이가 $${h}\\text{m}$ 인 사다리를 벽에서 $${a}\\text{m}$ 떨어진 바닥에 세웠을 때 사다리 끝이 닿는 벽의 높이는?`, figure: Fig.rightTri(a, b, { la: a + 'm', lb: '높이', lc: h + 'm' }), answer: N(b, 'm'), solution: [`$\\sqrt{${h}^2 - ${a}^2} = ${b}$`] }); }
    ]
  });
  /* ===== 새 문제 틀 (확장 시드 'X…' 에서만) ===== */
  engine.addExt('h_conic', [
    (c) => { const a = c.rng.int(3, 12), b = c.rng.int(2, a - 1); return make(c, { stem: `타원 $\\frac{x^2}{${a * a}} + \\frac{y^2}{${b * b}} = 1$ 의 장축의 길이는?`, answer: N(2 * a), solution: [`$a = ${a}$ → 장축의 길이 $2a = ${2 * a}$`] }); },
    (c) => { const a = c.rng.int(3, 12), b = c.rng.int(2, a - 1); return make(c, { stem: `타원 $\\frac{x^2}{${a * a}} + \\frac{y^2}{${b * b}} = 1$ 의 단축의 길이는?`, answer: N(2 * b), solution: [`$b = ${b}$ → 단축의 길이 $2b = ${2 * b}$`] }); },
    (c) => { const a = c.rng.int(1, 9), b = c.rng.int(1, 9); return make(c, { stem: `쌍곡선 $\\frac{x^2}{${a * a}} - \\frac{y^2}{${b * b}} = 1$ 의 두 꼭짓점 사이의 거리는?`, answer: N(2 * a), solution: [`꼭짓점은 $(\\pm ${a}, 0)$ → 거리 $${2 * a}$`] }); },
    (c) => { const p = c.rng.int(1, 9); return make(c, { stem: `포물선 $y^2 = ${4 * p}x$ 의 초점과 준선 사이의 거리는?`, answer: N(2 * p), solution: [`$y^2 = 4px$ 에서 $p = ${p}$, 초점 $(${p}, 0)$, 준선 $x = ${-p}$ → 거리 $${2 * p}$`] }); }
  ]);
  engine.addExt('h_diff2', [
    (c) => { const a = c.rng.int(1, 5), b = c.rng.int(1, 6), x0 = c.rng.int(0, 4); return make(c, { stem: `함수 $f(x) = \\ln(${ct(a)}x + ${b})$ 일 때 $f'(${x0})$ 의 값은?`, answer: Fr(a, a * x0 + b), solution: [`$f'(x) = \\frac{${a}}{${ct(a)}x + ${b}}$ → $f'(${x0}) = ${tf(a, a * x0 + b)}$`] }); },
    (c) => { const a = c.rng.int(2, 9); return make(c, { stem: `함수 $f(x) = \\sin(${a}x)$ 일 때 $f'(0)$ 의 값은?`, answer: N(a), solution: [`$f'(x) = ${a}\\cos(${a}x)$ → $f'(0) = ${a}$`] }); },
    (c) => { const a = c.rng.int(1, 3), b = c.rng.int(1, 4), n = c.rng.int(2, 4), x0 = c.rng.int(0, 2); return make(c, { stem: `함수 $f(x) = (${ct(a)}x + ${b})^{${n}}$ 일 때 $f'(${x0})$ 의 값은?`, answer: N(n * a * (a * x0 + b) ** (n - 1)), solution: [`$f'(x) = ${n} \\times ${a} (${ct(a)}x + ${b})^{${n - 1}}$ → $f'(${x0}) = ${n * a * (a * x0 + b) ** (n - 1)}$`] }); },
    (c) => { const a = c.rng.int(2, 7); return make(c, { stem: `함수 $f(x) = e^{${a}x}$ 일 때 $f'(0)$ 의 값은?`, answer: N(a), solution: [`$f'(x) = ${a}e^{${a}x}$ → $f'(0) = ${a}$`] }); },
    (c) => { const a = c.rng.int(1, 6), b = c.rng.int(1, 6); return make(c, { stem: `함수 $f(x) = ${ct(a)}\\cos x + ${b}x$ 일 때 $f'\\left(\\frac{\\pi}{2}\\right)$ 의 값은?`, answer: N(b - a), solution: [`$f'(x) = -${ct(a)}\\sin x + ${b}$ → $f'\\left(\\frac{\\pi}{2}\\right) = ${b - a}$`] }); }
  ]);
  engine.addExt('h_integ2', [
    (c) => { const a = c.rng.int(1, 5), k = c.rng.int(1, 6), m = c.rng.int(0, 6); return make(c, { stem: `$\\int_0^{${a}} (${ct(2 * k)}x + ${m})\\,dx$ 의 값은?`, answer: N(k * a * a + m * a), solution: [`$\\left[${k}x^2 + ${m}x\\right]_0^{${a}} = ${k * a * a + m * a}$`] }); },
    (c) => { const b = c.rng.int(1, 5); return make(c, { stem: `$\\int_0^{2} (3x^2 + ${b}x)\\,dx$ 의 값은?`, answer: N(8 + 2 * b), solution: [`$\\left[x^3 + \\frac{${b}}{2}x^2\\right]_0^{2} = 8 + ${2 * b}$`] }); },
    (c) => { const a = c.rng.int(2, 4), k = c.rng.int(1, 6); return make(c, { stem: `$\\int_1^{${a}} (${ct(k)}x^2)\\,dx$ 의 값은?`, answer: Fr(k * (a ** 3 - 1), 3), solution: [`$\\left[\\frac{${k}}{3}x^3\\right]_1^{${a}} = ${tf(k * (a ** 3 - 1), 3)}$`] }); },
    (c) => { const a = c.rng.int(1, 6), b = c.rng.int(1, 6); return make(c, { stem: `$\\int_0^{\\frac{\\pi}{2}} (${ct(a)}\\cos x + ${ct(b)}\\sin x)\\,dx$ 의 값은?`, answer: N(a + b), solution: [`$[${ct(a)}\\sin x - ${ct(b)}\\cos x]_0^{\\pi/2} = ${a} + ${b}$`] }); }
  ]);
  engine.addExt('h_practical2', [
    (c) => { const n = c.rng.int(5, 30); return make(c, { stem: `처음 $${n}$ 개의 자연수의 합 $1 + 2 + 3 + \\cdots + ${n}$ 의 값은?`, answer: N(n * (n + 1) / 2), solution: [`$\\frac{${n} \\times ${n + 1}}{2} = ${n * (n + 1) / 2}$`] }); },
    (c) => { const n = c.rng.int(4, 20); return make(c, { stem: `처음 $${n}$ 개의 홀수의 합 $1 + 3 + 5 + \\cdots$ 의 값은?`, answer: N(n * n), solution: [`처음 $n$ 개의 홀수의 합은 $n^2 = ${n * n}$`] }); },
    (c) => { const a = c.rng.int(2, 9), n = c.rng.int(3, 15); return make(c, { stem: `한 변의 길이가 $${a}\\text{cm}$ 인 정사각형을 한 줄로 $${n}$ 개 이어 붙여 만든 직사각형의 둘레는 몇 cm 인가요?`, answer: N(2 * a * (n + 1), 'cm'), solution: [`가로 $${a * n}$, 세로 $${a}$ → $2 \\times (${a * n} + ${a}) = ${2 * a * (n + 1)}$`] }); }
  ]);
  /* ===== 새 문제 틀 2차 (확장 시드 'X…') ===== */
  engine.addExt('h_explog', [
    (c) => { const a = c.rng.int(2, 5), n = c.rng.int(2, 5); return make(c, { stem: `$\\log_{${a}} ${a ** n}$ 의 값은?`, answer: N(n), solution: [`$${a}^{${n}} = ${a ** n}$ 이므로 $${n}$`] }); },
    (c) => { const a = c.rng.int(2, 4), m = c.rng.int(1, 4), n = c.rng.int(1, 4); return make(c, { stem: `$\\log_{${a}} ${a ** m} + \\log_{${a}} ${a ** n}$ 의 값은?`, answer: N(m + n), solution: [`$${m} + ${n} = ${m + n}$`] }); },
    (c) => { const a = c.rng.int(2, 4), n = c.rng.int(1, 5); return make(c, { stem: `$${a}^{x} = ${a ** n}$ 을 만족하는 $x$ 의 값은?`, answer: N(n), solution: [`$${a}^{${n}} = ${a ** n}$`] }); },
    (c) => { const a = c.rng.pick([2, 3, 5]), n = c.rng.int(2, 4); return make(c, { stem: `$(\\sqrt{${a}})^{${2 * n}}$ 의 값은?`, answer: N(a ** n), solution: [`$(\\sqrt{${a}})^{${2 * n}} = ${a}^{${n}} = ${a ** n}$`] }); }
  ]);
  engine.addExt('h_trig', [
    (c) => { const d = c.rng.pick([30, 45, 60, 90, 120, 135, 150, 180, 210, 270, 360]); const g = (a, b) => (b ? g(b, a % b) : a); const k = g(d, 180); return make(c, { stem: `$${d}^\\circ$ 를 호도법(라디안)으로 나타낸 값은 $\\frac{a}{b}\\pi$ 이다. $a + b$ 의 값은? (단, $a, b$ 는 서로소인 자연수)`, answer: N(d / k + 180 / k), solution: [`$${d}^\\circ = \\frac{${d / k}}{${180 / k}}\\pi$ → $a + b = ${d / k + 180 / k}$`] }); },
    (c) => { const a = c.rng.int(2, 5), b = c.rng.int(1, 4); return make(c, { stem: `함수 $y = ${a}\\sin x + ${b}$ 의 최댓값은?`, answer: N(a + b), solution: [`$\\sin x$ 의 최댓값 $1$ → $${a} + ${b} = ${a + b}$`] }); },
    (c) => { const a = c.rng.int(2, 5), b = c.rng.int(1, 4); return make(c, { stem: `함수 $y = ${a}\\cos x - ${b}$ 의 최솟값은?`, answer: N(-a - b), solution: [`$\\cos x$ 의 최솟값 $-1$ → $-${a} - ${b} = ${-a - b}$`] }); },
    (c) => { const k = c.rng.int(2, 8); return make(c, { stem: `함수 $y = \\sin(${k}x)$ 의 주기는 $\\frac{a}{b}\\pi$ 이다. (기약분수) $a + b$ 의 값은?`, answer: N(k % 2 === 0 ? 1 + k / 2 : 2 + k), solution: [`주기 $\\frac{2\\pi}{${k}}$ = $\\frac{${k % 2 === 0 ? 1 : 2}}{${k % 2 === 0 ? k / 2 : k}}\\pi$`] }); }
  ]);
  engine.addExt('h_econ2', [
    (c) => { const p = c.rng.pick([100, 200, 500]), r = c.rng.int(1, 5), n = c.rng.int(2, 6); return make(c, { stem: `원금 $${p}$ 만 원을 연이율 $${r}\\%$ 단리로 $${n}$ 년 예금할 때, 이자(만 원)는?`, answer: N((p * r * n) / 100), solution: [`$${p} \\times ${r / 100} \\times ${n} = ${(p * r * n) / 100}$`] }); },
    (c) => { const a = c.rng.int(2, 9), d = c.rng.int(1, 6), n = c.rng.int(5, 15); return make(c, { stem: `첫째 달에 $${a}$ 만 원을 저금하고 매달 $${d}$ 만 원씩 저금액을 늘릴 때, $${n}$ 번째 달의 저금액(만 원)은?`, answer: N(a + (n - 1) * d), solution: [`$${a} + ${n - 1} \\times ${d} = ${a + (n - 1) * d}$`] }); },
    (c) => { const a = c.rng.int(1, 5), r = c.rng.pick([2, 3]), n = c.rng.int(3, 6); return make(c, { stem: `첫째 해 수입이 $${a}$ 억 원이고 매년 $${r}$ 배씩 늘어나는 회사의 $${n}$ 년째 수입(억 원)은?`, answer: N(a * r ** (n - 1)), solution: [`$${a} \\times ${r}^{${n - 1}} = ${a * r ** (n - 1)}$`] }); }
  ]);
  /* ===== 4세대 문장형 문제 (시드 'W…'): 극장 좌석(등차수열)·복리 예금·조건부 확률·순간 속도 ===== */
  engine.addExt('h_seq', [
    (c) => { const a = c.rng.int(10, 30), d = c.rng.int(2, 5), n = c.rng.int(8, 20), v = (n * (2 * a + (n - 1) * d)) / 2; return make(c, { stem: `어느 극장의 첫째 줄에는 $${a}$ 석이 있고, 뒷줄로 갈수록 한 줄마다 $${d}$ 석씩 늘어납니다. 모두 $${n}$ 줄이 있을 때, 이 극장의 좌석은 모두 몇 석인가요?`, answer: N(v, '석'), solution: [`$k$ 번째 줄의 좌석 수는 $${a} + ${d}(k - 1)$ 이므로 첫째 항 $${a}$, 공차 $${d}$ 인 등차수열이에요`, `$S_{${n}} = \\frac{${n}(2 \\times ${a} + ${n - 1} \\times ${d})}{2} = ${v}$ 석`] }); }
  ], 3, 4);
  engine.addExt('h_explog', [
    (c) => { const n = c.rng.int(1, 3), P = Math.pow(10, n) * c.rng.int(10, 90), v = (P * Math.pow(11, n)) / Math.pow(10, n); return make(c, { stem: `원금 $${P}$ 원을 연이율 $10\\%$ 의 복리로 $${n}$ 년 동안 예금했습니다. $${n}$ 년 뒤의 원리합계는 얼마인가요? (이자는 1년마다 원금에 더해져요)`, answer: N(v, '원'), solution: [`복리이므로 해마다 $1.1$ 배가 돼요`, `$${P} \\times 1.1^{${n}} = ${v}$ 원`] }); }
  ], 3, 4);
  engine.addExt('h_prob', [
    (c) => { const a = c.rng.pick([60, 70, 40, 30, 50]), b = 100 - a, p = c.rng.int(1, 5), q = c.rng.int(1, 6); return make(c, { stem: `어느 공장에서 A 기계가 전체 제품의 $${a}\\%$, B 기계가 나머지 $${b}\\%$ 를 만듭니다. A 기계가 만든 제품의 불량률은 $${p}\\%$, B 기계가 만든 제품의 불량률은 $${q}\\%$ 입니다. 임의로 고른 제품이 불량품일 때, 이 제품이 A 기계에서 만들어졌을 확률은?`, answer: Fr(a * p, a * p + b * q), solution: [`불량품이면서 A 에서 만든 것: $${a} \\times ${p} = ${a * p}$, B 에서 만든 것: $${b} \\times ${q} = ${b * q}$ (퍼센트 단위)`, `A 에서 만들었을 확률은 $\\frac{${a * p}}{${a * p + b * q}} = ${tf(a * p, a * p + b * q)}$`], cat: 4 }); }
  ], 3, 4);
  engine.addExt('h_diff', [
    (c) => { const v = c.rng.int(8, 30), t0 = c.rng.int(1, 4); return make(c, { stem: `지면에서 위로 던진 공의 $t$ 초 후의 높이가 $h(t) = -5t^2 + ${v}t$ (m) 라고 합니다. 던진 지 $${t0}$ 초 후의 순간 속도는 몇 m/s 인가요? (위로 향하는 방향을 양수로 해요)`, answer: N(-10 * t0 + v, 'm/s'), solution: [`순간 속도는 높이의 미분 $h'(t) = -10t + ${v}$`, `$h'(${t0}) = -10 \\times ${t0} + ${v} = ${-10 * t0 + v}$ m/s`] }); }
  ], 3, 4);
})(typeof window !== 'undefined' ? window : globalThis);
