/* Elementary topics part 2: fractions, decimals, geometry, data, ratio */
(function (g) {
  'use strict';
  const PAL = g.PAL, { core, Fig, engine } = PAL, { make, multi, T, F, gcd, lcm, tc, round, dec } = core;
  const N = (v, unit) => ({ k: 'int', v, unit });
  const D = (v, d, unit) => ({ k: 'dec', v, d: d || 1, unit });
  const Fr = (n, d, unit) => { const f = F(n, d); return f.d === 1 ? { k: 'int', v: f.n, unit } : { k: 'frac', n: f.n, d: f.d, unit }; };
  const Mx = (n, d) => ({ k: 'mixed', n, d });
  const Tx = (v) => ({ k: 'text', v });
  const def = engine.defTopic;
  const tf = (a, b) => T.frac(a, b);
  const fx = (f) => T.f(f);

  /* fraction / decimal intro (3학년) */
  def({
    key: 'e_frac_intro', name: '분수와 소수', levels: ['elementary'], match: [/^\d+\.\s*분수와 소수$/, /^\d+\.\s*분수$/],
    concept: [
      { h: '분수', body: '전체를 똑같이 나눈 것 중의 일부를 <b>분수</b>로 나타내요. 전체를 4로 나눈 것 중 3은 $\\frac{3}{4}$ (분모 4, 분자 3)이에요.', fig: () => Fig.fracBar(3, 4) },
      { h: '분수의 크기 비교', body: '분모가 같으면 <b>분자가 큰 쪽</b>이 커요: $\\frac{5}{7} > \\frac{3}{7}$.<br>단위분수는 분모가 작을수록 커요: $\\frac{1}{3} > \\frac{1}{5}$.', fig: () => Fig.fracBar(1, 3) + Fig.fracBar(1, 5) },
      { h: '소수', body: '$0.1$ 은 1을 10으로 나눈 것 중 하나, $\\frac{1}{10}$ 과 같아요. $0.7 = \\frac{7}{10}$ 이고 $1.3$ 은 1과 0.3이에요.' }
    ],
    gens: [
      (c) => { const d = c.rng.int(3, 9), n = c.rng.int(1, d - 1); return make(c, { stem: '색칠한 부분을 분수로 나타내세요.', figure: Fig.fracBar(n, d), answer: Fr(n, d), solution: [`전체를 $${d}$ 칸으로 나눈 것 중 $${n}$ 칸이 색칠되었으므로 $${tf(n, d)}$ 예요.`] }); },
      (c) => { const d = c.rng.int(4, 12), a = c.rng.int(1, d - 2), b = c.rng.int(a + 1, d - 1); return make(c, { stem: `$${tf(a, d)}$ 와 $${tf(b, d)}$ 중 더 큰 분수는?`, answer: Fr(b, d), solution: [`분모가 같으므로 분자가 큰 $${tf(b, d)}$ 가 더 커요.`] }); },
      (c) => { const a = c.rng.int(2, 6), b = c.rng.int(a + 2, 12); return make(c, { stem: `$${tf(1, a)}$ 과 $${tf(1, b)}$ 중 더 큰 분수는?`, answer: Fr(1, a), solution: [`단위분수는 분모가 작을수록 커요. $${tf(1, a)} > ${tf(1, b)}$`] }); },
      (c) => { const n = c.rng.int(1, 9); return make(c, { stem: `$${tf(n, 10)}$ 를 소수로 나타내세요.`, answer: D(n / 10, 1), solution: [`$${tf(n, 10)} = ${n / 10}$`] }); },
      (c) => { const a = c.rng.int(1, 9), b = c.rng.int(1, 9); if (a === b) return null; return make(c, { stem: `$0.${a}$ 와 $0.${b}$ 중 더 큰 수는?`, answer: D(Math.max(a, b) / 10, 1), solution: [`소수점 아래 수가 큰 쪽이 더 커요. $0.${Math.max(a, b)}$`] }); },
      (c) => { const d = c.rng.int(3, 9), k = c.rng.int(2, 4), n = c.rng.int(1, d - 1); return make(c, { stem: `사과 $${d * k}$ 개의 $${tf(n, d)}$ 는 몇 개인가요?`, answer: N(n * k, '개'), solution: [`$${d * k} \\div ${d} = ${k}$, $${k} \\times ${n} = ${n * k}$ (개)`] }); }
    ]
  });

  /* fraction add/sub (4~5학년) */
  def({
    key: 'e_frac_addsub', name: '분수의 덧셈과 뺄셈', levels: ['elementary'], match: [/분수의 덧셈과 뺄셈/],
    concept: [
      { h: '분모가 같은 분수', body: '분모는 그대로 두고 분자끼리 더하거나 빼요. $\\frac{2}{7} + \\frac{4}{7} = \\frac{6}{7}$', fig: () => Fig.fracBar(2, 7) + Fig.fracBar(4, 7) },
      { h: '대분수와 가분수', body: '$1\\frac{2}{5} = \\frac{7}{5}$ (가분수), 자연수 부분 × 분모 + 분자. 대분수끼리의 계산은 가분수로 바꾸면 편해요.' },
      { h: '분모가 다른 분수 (통분)', body: '분모의 <b>최소공배수</b>로 통분한 뒤 계산해요.<br>$\\frac{1}{2} + \\frac{1}{3} = \\frac{3}{6} + \\frac{2}{6} = \\frac{5}{6}$, 마지막에 약분!' }
    ],
    gens: [
      (c) => { if (Number(c.grade) > 4) return null; const d = c.rng.int(5, 12), a = c.rng.int(1, d - 3), b = c.rng.int(1, d - a - 1); const add = c.rng.chance(); const x = add ? a + b : a, y = add ? b : b; if (add) return make(c, { stem: `$${tf(a, d)} + ${tf(b, d)}$ 를 계산하세요.`, answer: Fr(a + b, d), solution: [`분모가 같으므로 분자끼리 더해요. $${tf(a + b, d)}$ ${F(a + b, d).d !== d ? '→ 약분하면 $' + fx(F(a + b, d)) + '$' : ''}`] }); const big = a + b; return make(c, { stem: `$${tf(big, d)} - ${tf(b, d)}$ 를 계산하세요.`, answer: Fr(a, d), solution: [`$${tf(big, d)} - ${tf(b, d)} = ${tf(a, d)}$`] }); },
      (c) => { if (Number(c.grade) > 4) return null; const d = c.rng.int(5, 9), w1 = c.rng.int(1, 4), n1 = c.rng.int(1, d - 1), w2 = c.rng.int(1, 3), n2 = c.rng.int(1, d - 1); const s = F(w1 * d + n1 + w2 * d + n2, d); return make(c, { stem: `$${w1}${tf(n1, d)} + ${w2}${tf(n2, d)}$ 를 계산하세요. (대분수로 나타내세요 — 예: 3/2 는 1 1/2)`, answer: s.d === 1 ? N(s.n) : Mx(s.n, s.d), solution: [`$${w1}${tf(n1, d)} = ${tf(w1 * d + n1, d)}$, $${w2}${tf(n2, d)} = ${tf(w2 * d + n2, d)}$ → 합은 $${tf(w1 * d + n1 + w2 * d + n2, d)} = ${T.mixed(s)}$`] }); },
      (c) => { if (Number(c.grade) < 5) return null; const pairs = [[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [2, 7], [3, 8], [5, 6], [4, 9], [6, 8]]; const [d1, d2] = c.rng.pick(pairs); const a = c.rng.int(1, d1 - 1), b = c.rng.int(1, d2 - 1); const r = F.add(F(a, d1), F(b, d2)); return make(c, { stem: `$${tf(a, d1)} + ${tf(b, d2)}$ 를 계산하세요.`, answer: r.d === 1 ? N(r.n) : Fr(r.n, r.d), solution: [`분모 $${d1}$ 과 $${d2}$ 의 최소공배수 $${lcm(d1, d2)}$ 로 통분: $${tf(a * lcm(d1, d2) / d1, lcm(d1, d2))} + ${tf(b * lcm(d1, d2) / d2, lcm(d1, d2))} = ${fx(r)}$`] }); },
      (c) => { if (Number(c.grade) < 5) return null; const pairs = [[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [3, 7], [5, 6], [4, 9], [6, 8], [3, 8]]; const [d1, d2] = c.rng.pick(pairs); let x = F(c.rng.int(1, d1 - 1), d1), y = F(c.rng.int(1, d2 - 1), d2); if (F.val(x) === F.val(y)) return null; if (F.val(x) < F.val(y)) [x, y] = [y, x]; const r = F.sub(x, y); return make(c, { stem: `$${fx(x)} - ${fx(y)}$ 를 계산하세요.`, answer: r.d === 1 ? N(r.n) : Fr(r.n, r.d), solution: [`통분하여 계산하면 $${fx(x)} - ${fx(y)} = ${fx(r)}$`] }); },
      (c) => { const d = c.rng.int(6, 12), a = c.rng.int(1, 4), b = c.rng.int(1, 4); return make(c, { stem: `주스가 $${tf(d - 1 + 0 * a, d)}$ L 있었어요. $${tf(b, d)}$ L 를 마셨다면 남은 주스는 몇 L 인가요?`, answer: Fr(d - 1 - b, d, 'L'), solution: [`$${tf(d - 1, d)} - ${tf(b, d)} = ${fx(F(d - 1 - b, d))}$ (L)`] }); }
    ]
  });

  /* decimal add/sub (4학년) & decimal mult/div & fraction mult/div */
  def({
    key: 'e_decimal_addsub', name: '소수의 덧셈과 뺄셈', levels: ['elementary'], match: [/소수의 덧셈과 뺄셈/],
    concept: [
      { h: '소수의 덧셈', body: '소수점의 자리를 맞추어 세로로 쓰고 같은 자리끼리 더해요. $2.4 + 1.85 = 4.25$.<br>소수점을 그대로 내려 찍어요.' },
      { h: '소수의 뺄셈', body: '자릿수가 다르면 <b>0을 채워</b> 자리를 맞춘 뒤 빼요. $5.3 - 2.48 = 5.30 - 2.48 = 2.82$' },
      { h: '크기 비교', body: '자연수 부분이 같으면 소수 첫째 자리부터 차례로 비교해요. $3.45 < 3.5$ (0.45 < 0.50)' }
    ],
    gens: [
      (c) => { const a = c.rng.int(11, 99) / 10, b = c.rng.int(11, 99) / 10; return make(c, { stem: `$${a} + ${b}$ 를 계산하세요.`, answer: D(round(a + b, 1), 1), solution: [`$${a} + ${b} = ${round(a + b, 1)}$`] }); },
      (c) => { const a = c.rng.int(300, 999) / 100, b = c.rng.int(100, Math.floor(a * 100) - 1) / 100; return make(c, { stem: `$${a} - ${b}$ 를 계산하세요.`, answer: D(round(a - b, 2), 2), solution: [`소수점 자리를 맞추어 계산하면 $${round(a - b, 2)}$`] }); },
      (c) => { const a = c.rng.int(101, 999) / 100, b = c.rng.int(11, 99) / 10; return make(c, { stem: `$${a} + ${b}$ 를 계산하세요.`, answer: D(round(a + b, 2), 2), solution: [`$${a} + ${b.toFixed(2)} = ${round(a + b, 2)}$`] }); },
      (c) => { const a = c.rng.int(11, 99) / 10, b = c.rng.int(11, 99) / 10; if (a === b) return null; const m = Math.max(a, b); return make(c, { stem: `$${a}$ 와 $${b}$ 중 더 큰 수는?`, answer: D(m, 1), solution: [`$${m}$ 가 더 커요.`] }); },
      (c) => { const a = c.rng.int(20, 90) / 10, b = c.rng.int(1, 19) / 10; return make(c, { stem: `리본 $${a}$ m 에서 $${b}$ m 를 잘라 썼어요. 남은 리본은 몇 m 인가요?`, answer: D(round(a - b, 1), 1, 'm'), solution: [`$${a} - ${b} = ${round(a - b, 1)}$ (m)`] }); }
    ]
  });
  def({
    key: 'e_frac_mult', name: '분수의 곱셈', levels: ['elementary'], match: [/분수의 곱셈/],
    concept: [
      { h: '(분수)×(자연수)', body: '분자에 자연수를 곱해요. $\\frac{3}{8} \\times 4 = \\frac{12}{8} = \\frac{3}{2}$. 약분을 먼저 하면 더 쉬워요: $\\frac{3}{8} \\times 4 = \\frac{3}{2}$', fig: () => Fig.fracBar(3, 8) },
      { h: '(분수)×(분수)', body: '분자는 분자끼리, 분모는 분모끼리 곱해요. $\\frac{2}{3} \\times \\frac{3}{5} = \\frac{6}{15} = \\frac{2}{5}$', fig: () => Fig.fracGrid(2, 3, 3, 5) },
      { h: '대분수의 곱셈', body: '대분수는 먼저 가분수로 바꾸어 곱해요. $1\\frac{1}{2} \\times 2 = \\frac{3}{2} \\times 2 = 3$' }
    ],
    gens: [
      (c) => { const d = c.rng.int(3, 12), n = c.rng.int(1, d - 1), k = c.rng.int(2, 9); const r = F(n * k, d); return make(c, { stem: `$${tf(n, d)} \\times ${k}$ 를 계산하세요.`, answer: r.d === 1 ? N(r.n) : Fr(r.n, r.d), solution: [`$${tf(n, d)} \\times ${k} = ${tf(n * k, d)} = ${fx(r)}$`] }); },
      (c) => { const d1 = c.rng.int(2, 9), d2 = c.rng.int(2, 9), n1 = c.rng.int(1, d1 - 1), n2 = c.rng.int(1, d2 - 1); const r = F(n1 * n2, d1 * d2); return make(c, { stem: `$${tf(n1, d1)} \\times ${tf(n2, d2)}$ 를 계산하세요.`, answer: r.d === 1 ? N(r.n) : Fr(r.n, r.d), solution: [`$${tf(n1, d1)} \\times ${tf(n2, d2)} = ${tf(n1 * n2, d1 * d2)} = ${fx(r)}$`], figure: d1 <= 6 && d2 <= 6 ? Fig.fracGrid(n1, d1, n2, d2) : null }); },
      (c) => { const d = c.rng.int(2, 6), w = c.rng.int(1, 3), n = c.rng.int(1, d - 1), k = c.rng.int(2, 6); const r = F((w * d + n) * k, d); return make(c, { stem: `$${w}${tf(n, d)} \\times ${k}$ 를 계산하세요.`, answer: r.d === 1 ? N(r.n) : Mx(r.n, r.d), solution: [`$${w}${tf(n, d)} = ${tf(w * d + n, d)}$ 이므로 $${tf(w * d + n, d)} \\times ${k} = ${T.mixed(r)}$`] }); },
      (c) => { const d = c.rng.int(3, 8), k = c.rng.int(2, 6), n = c.rng.int(1, d - 1); const r = F(n * k * 3, d); return make(c, { stem: `한 병에 물이 $${tf(n, d)}$ L 씩 들어 있어요. $${k * 3}$ 병이면 모두 몇 L 일까요?`.replace('$' + tf(n, d) + '$ L', '$' + tf(n, d) + '$ L'), answer: r.d === 1 ? N(r.n, 'L') : Fr(r.n, r.d, 'L'), solution: [`$${tf(n, d)} \\times ${k * 3} = ${fx(r)}$ (L)`] }); }
    ]
  });
  def({
    key: 'e_decimal_mult', name: '소수의 곱셈', levels: ['elementary'], match: [/소수의 곱셈/],
    concept: [
      { h: '(소수)×(자연수)', body: '소수점을 무시하고 곱한 뒤 소수점을 다시 찍어요. $0.4 \\times 3$: $4 \\times 3 = 12$ → $1.2$' },
      { h: '(소수)×(소수)', body: '곱의 소수점 아래 자릿수는 두 수의 소수점 아래 자릿수의 합이에요. $0.3 \\times 0.5 = 0.15$' },
      { h: '곱의 크기', body: '1보다 작은 수를 곱하면 곱이 <b>작아지고</b>, 1보다 큰 수를 곱하면 커져요.' }
    ],
    gens: [
      (c) => { const a = c.rng.int(11, 99) / 10, k = c.rng.int(2, 9); return make(c, { stem: `$${a} \\times ${k}$ 를 계산하세요.`, answer: D(round(a * k, 1), 1), solution: [`$${a * 10} \\times ${k} = ${a * 10 * k}$ 이므로 $${a} \\times ${k} = ${round(a * k, 1)}$`] }); },
      (c) => { const a = c.rng.int(2, 19) / 10, b = c.rng.int(2, 19) / 10; return make(c, { stem: `$${a} \\times ${b}$ 를 계산하세요.`, answer: D(round(a * b, 2), 2), solution: [`$${a * 10} \\times ${b * 10} = ${round(a * b * 100)}$ 이고 소수점 아래 두 자리이므로 $${round(a * b, 2)}$`] }); },
      (c) => { const a = c.rng.int(11, 99) / 10, b = c.rng.int(11, 59) / 10; return make(c, { stem: `$${a} \\times ${b}$ 를 계산하세요.`, answer: D(round(a * b, 2), 2), solution: [`$${a * 10} \\times ${b * 10} = ${round(a * b * 100)}$ → $${round(a * b, 2)}$`] }); },
      (c) => { const p = c.rng.pick([0.1, 0.01, 10, 100]); const a = c.rng.int(12, 99) / 10; return make(c, { stem: `$${a} \\times ${p}$ 의 값은?`, answer: D(round(a * p, 3), 3), solution: [`$${p}$ 를 곱하면 소수점이 ${p >= 1 ? '오른쪽' : '왼쪽'}으로 옮겨져요. $${round(a * p, 3)}$`] }); },
      (c) => { const a = c.rng.int(12, 40) / 10, k = c.rng.int(3, 9); return make(c, { stem: `1 m 의 무게가 $${a}$ kg 인 철근 $${k}$ m 의 무게는 몇 kg 일까요?`, answer: D(round(a * k, 1), 1, 'kg'), solution: [`$${a} \\times ${k} = ${round(a * k, 1)}$ (kg)`] }); }
    ]
  });
  def({
    key: 'e_frac_div', name: '분수의 나눗셈', levels: ['elementary'], match: [/분수의 나눗셈/],
    concept: [
      { h: '(분수)÷(자연수)', body: '$\\frac{a}{b} \\div c = \\frac{a}{b \\times c}$. 분자가 나누어떨어지면 분자를 나눠도 돼요. $\\frac{4}{5} \\div 2 = \\frac{2}{5}$', fig: () => Fig.fracBar(4, 5) },
      { h: '(분수)÷(분수)', body: '나누는 분수의 분모와 분자를 <b>바꾸어 곱해요</b>. $\\frac{3}{4} \\div \\frac{1}{2} = \\frac{3}{4} \\times \\frac{2}{1} = \\frac{3}{2}$' },
      { h: '나눗셈의 크기', body: '1보다 작은 수로 나누면 몫이 <b>커져요</b>. 나누는 수가 1보다 크면 몫은 작아져요.' }
    ],
    gens: [
      (c) => { const k = c.rng.int(2, 6), d = c.rng.int(3, 9), n = c.rng.int(1, d - 1) * k; if (n % d === 0) return null; const r = F(n, d * k); return make(c, { stem: `$${tf(n, d)} \\div ${k}$ 를 계산하세요.`, answer: r.d === 1 ? N(r.n) : Fr(r.n, r.d), solution: [`$${tf(n, d)} \\div ${k} = ${tf(n, d)} \\times ${tf(1, k)} = ${fx(r)}$`] }); },
      (c) => { const d1 = c.rng.int(2, 9), d2 = c.rng.int(2, 9), n1 = c.rng.int(1, d1 - 1), n2 = c.rng.int(1, d2 - 1); const r = F.div(F(n1, d1), F(n2, d2)); return make(c, { stem: `$${tf(n1, d1)} \\div ${tf(n2, d2)}$ 를 계산하세요.`, answer: r.d === 1 ? N(r.n) : Fr(r.n, r.d), solution: [`$${tf(n1, d1)} \\div ${tf(n2, d2)} = ${tf(n1, d1)} \\times ${tf(d2, n2)} = ${fx(r)}$`] }); },
      (c) => { const d = c.rng.int(3, 8), k = c.rng.int(2, 5); const r = F(1, d * k); return make(c, { stem: `리본 $${tf(1, d)}$ m 를 $${k}$ 명이 똑같이 나누어 가지면 한 명이 가지는 길이는 몇 m 인가요?`, answer: Fr(1, d * k, 'm'), solution: [`$${tf(1, d)} \\div ${k} = ${tf(1, d * k)}$ (m)`] }); },
      (c) => { const a = c.rng.int(2, 8), d = c.rng.int(2, 6), n = c.rng.int(1, d - 1); const r = F(a * d, n); return make(c, { stem: `$${a} \\div ${tf(n, d)}$ 를 계산하세요.`, answer: r.d === 1 ? N(r.n) : Mx(r.n, r.d), solution: [`$${a} \\div ${tf(n, d)} = ${a} \\times ${tf(d, n)} = ${T.mixed(r)}$`] }); }
    ]
  });
  def({
    key: 'e_decimal_div', name: '소수의 나눗셈', levels: ['elementary'], match: [/소수의 나눗셈/],
    concept: [
      { h: '(소수)÷(자연수)', body: '자연수처럼 나눈 뒤 몫의 소수점을 나누어지는 수의 소수점 위치에 맞춰 찍어요. $4.8 \\div 4 = 1.2$' },
      { h: '(소수)÷(소수)', body: '나누는 수와 나누어지는 수의 소수점을 <b>똑같이</b> 오른쪽으로 옮겨 자연수로 만든 뒤 나눠요. $3.6 \\div 0.4 = 36 \\div 4 = 9$' },
      { h: '몫을 반올림', body: '나누어떨어지지 않으면 몫을 구하려는 자리 바로 아래 자리에서 반올림해요. $10 \\div 3 = 3.33\\cdots \\approx 3.3$' }
    ],
    gens: [
      (c) => { const q = c.rng.int(12, 99) / 10, k = c.rng.int(2, 9); return make(c, { stem: `$${round(q * k, 1)} \\div ${k}$ 를 계산하세요.`, answer: D(q, 1), solution: [`$${round(q * k, 1)} \\div ${k} = ${q}$`] }); },
      (c) => { const q = c.rng.int(2, 25), b = c.rng.int(2, 9) / 10; return make(c, { stem: `$${round(q * b, 2)} \\div ${b}$ 를 계산하세요.`, answer: N(q), solution: [`소수점을 한 자리씩 옮겨 $${round(q * b * 10)} \\div ${b * 10} = ${q}$`] }); },
      (c) => { const q = c.rng.int(15, 99) / 10, b = c.rng.int(2, 9) / 10; return make(c, { stem: `$${round(q * b, 2)} \\div ${b}$ 의 값은?`, answer: D(q, 1), solution: [`$${round(q * b * 100)} \\div ${b * 100 / 10 * 1} $ 처럼 소수점을 옮겨 계산하면 $${q}$`.replace(/\$\d+ \\div [\d.]+ \$ 처럼/, '자연수로 바꿔')] }); },
      (c) => { const a = c.rng.int(2, 9), k = c.rng.pick([4, 5, 8]); return make(c, { stem: `$${a} \\div ${k}$ 의 몫을 소수로 나타내세요.`, answer: D(round(a / k, 3), 3), solution: [`$${a} \\div ${k} = ${round(a / k, 3)}$`] }); },
      (c) => { const q = c.rng.int(12, 60) / 10, k = c.rng.int(3, 8); return make(c, { stem: `끈 $${round(q * k, 1)}$ m 를 $${k}$ 도막으로 똑같이 나누면 한 도막의 길이는 몇 m 인가요?`, answer: D(q, 1, 'm'), solution: [`$${round(q * k, 1)} \\div ${k} = ${q}$ (m)`] }); }
    ]
  });

  /* 약수와 배수, 약분과 통분 */
  def({
    key: 'e_factors', name: '약수와 배수', levels: ['elementary'], match: [/약수와 배수/],
    concept: [
      { h: '약수와 배수', body: '$12 = 3 \\times 4$ 일 때 $3$ 과 $4$ 는 12의 <b>약수</b>, 12는 3의 <b>배수</b>예요. 12의 약수: $1, 2, 3, 4, 6, 12$' },
      { h: '공약수와 최대공약수', body: '두 수의 공통인 약수가 <b>공약수</b>, 그중 가장 큰 수가 <b>최대공약수</b>예요. $12$ 와 $18$ 의 최대공약수는 $6$.' },
      { h: '공배수와 최소공배수', body: '두 수의 공통인 배수가 <b>공배수</b>, 그중 가장 작은 수가 <b>최소공배수</b>예요. $4$ 와 $6$ 의 최소공배수는 $12$.' }
    ],
    gens: [
      (c) => { const n = c.rng.pick([12, 18, 20, 24, 28, 30, 36, 40, 42, 48]); const dv = core.divisors(n); return make(c, { stem: `$${n}$ 의 약수는 모두 몇 개인가요?`, answer: N(dv.length, '개'), solution: [`$${n}$ 의 약수: $${dv.join(', ')}$ → $${dv.length}$ 개`] }); },
      (c) => { const a = c.rng.int(2, 9) * c.rng.int(2, 6), b = c.rng.int(2, 9) * c.rng.int(2, 6); if (a === b) return null; return make(c, { stem: `$${a}$ 와 $${b}$ 의 최대공약수를 구하세요.`, answer: N(gcd(a, b)), solution: [`공약수 중 가장 큰 수는 $${gcd(a, b)}$ 예요.`] }); },
      (c) => { const a = c.rng.int(2, 12), b = c.rng.int(2, 12); if (a === b) return null; return make(c, { stem: `$${a}$ 와 $${b}$ 의 최소공배수를 구하세요.`, answer: N(lcm(a, b)), solution: [`공배수 중 가장 작은 수는 $${lcm(a, b)}$ 예요.`] }); },
      (c) => { const n = c.rng.int(3, 9), m = c.rng.int(3, 9); const lim = 100; const cnt = Math.floor(lim / n); return make(c, { stem: `$1$ 부터 $100$ 까지의 수 중에서 $${n}$ 의 배수는 모두 몇 개인가요?`, answer: N(cnt, '개'), solution: [`$100 \\div ${n} = ${cnt} \\cdots ${100 % n}$ 이므로 $${cnt}$ 개예요.`] }); },
      (c) => { const a = c.rng.pick([4, 6, 8, 9, 10, 12, 15]), b = c.rng.pick([6, 8, 10, 12, 14, 18, 20]); if (a === b) return null; const l = lcm(a, b); return make(c, { stem: `${a}분마다 오는 버스와 ${b}분마다 오는 버스가 오전 9시에 동시에 출발했어요. 두 버스가 다시 동시에 출발하는 것은 몇 분 후인가요?`, answer: N(l, '분'), solution: [`$${a}$ 와 $${b}$ 의 최소공배수 $${l}$ 분 후예요.`] }); },
      (c) => { const n = c.rng.pick([2, 3, 4, 5, 6, 8]); const k = c.rng.int(10, 30); const ok = n * k, bad = ok + c.rng.int(1, n - 1 || 1); return make(c, { stem: `다음 중 $${n}$ 의 배수는 어느 것인가요?`, answer: Tx(`$${ok}$`), distract: [`$${bad}$`, `$${ok + 1}$`, `$${ok - 1}$`, `$${ok + n + 1}$`].filter((x) => x !== `$${ok}$` && (parseInt(x.slice(1)) % n !== 0)), forceChoice: true, extras: [`$${ok + n - 1}$`, `$${ok + 2 * n + 1}$`], solution: [`$${ok} \\div ${n} = ${k}$ 로 나누어떨어지므로 $${ok}$ 가 ${n}의 배수예요.`] }); }
    ]
  });
  def({
    key: 'e_reduce', name: '약분과 통분', levels: ['elementary'], match: [/약분과 통분/],
    concept: [
      { h: '크기가 같은 분수', body: '분모와 분자에 같은 수를 곱하거나 나누어도 크기가 같아요. $\\frac{1}{2} = \\frac{2}{4} = \\frac{3}{6}$', fig: () => Fig.fracBar(1, 2) + Fig.fracBar(2, 4) },
      { h: '약분', body: '분모와 분자를 <b>공약수</b>로 나누는 것을 약분이라 해요. 최대공약수로 나누면 <b>기약분수</b>가 돼요. $\\frac{12}{18} = \\frac{2}{3}$' },
      { h: '통분과 크기 비교', body: '분모를 같게 만드는 것이 통분이에요. $\\frac{2}{3}$ 와 $\\frac{3}{4}$ → $\\frac{8}{12}, \\frac{9}{12}$ → $\\frac{2}{3} < \\frac{3}{4}$' }
    ],
    gens: [
      (c) => { const d = c.rng.int(2, 9), n = c.rng.int(1, d - 1); if (gcd(n, d) !== 1) return null; const k = c.rng.int(2, 6); return make(c, { stem: `$${tf(n * k, d * k)}$ 를 기약분수로 나타내세요.`, answer: Fr(n, d), solution: [`분모와 분자를 최대공약수 $${k}$ 로 나누면 $${tf(n, d)}$`] }); },
      (c) => { const d1 = c.rng.pick([2, 3, 4, 5, 6]), d2 = c.rng.pick([3, 4, 5, 6, 8]); if (d1 === d2) return null; const a = c.rng.int(1, d1 - 1), b = c.rng.int(1, d2 - 1); const x = a / d1, y = b / d2; if (x === y) return null; const big = x > y ? F(a, d1) : F(b, d2); return make(c, { stem: `$${tf(a, d1)}$ 와 $${tf(b, d2)}$ 중 더 큰 분수는?`, answer: Fr(big.n, big.d), solution: [`통분하면 $${tf(a * lcm(d1, d2) / d1, lcm(d1, d2))}$ 와 $${tf(b * lcm(d1, d2) / d2, lcm(d1, d2))}$ 이므로 $${fx(big)}$ 가 더 커요.`] }); },
      (c) => { const d = c.rng.int(3, 8), n = c.rng.int(1, d - 1), k = c.rng.int(2, 5); return make(c, { stem: `$${tf(n, d)} = ${tf('□', d * k)}$ 일 때 □ 에 알맞은 수는?`, answer: N(n * k), solution: [`분모에 $${k}$ 를 곱했으므로 분자에도 $${k}$ 를 곱해요. $${n} \\times ${k} = ${n * k}$`] }); },
      (c) => { const pairs = [[2, 3], [3, 4], [2, 5], [4, 6], [3, 5], [6, 8]]; const [d1, d2] = c.rng.pick(pairs); return make(c, { stem: `$${tf(1, d1)}$ 과 $${tf(1, d2)}$ 을 통분할 때 공통분모가 될 수 있는 가장 작은 수는?`, answer: N(lcm(d1, d2)), solution: [`두 분모 $${d1}$, $${d2}$ 의 최소공배수는 $${lcm(d1, d2)}$ 예요.`] }); },
      (c) => { const d = c.rng.int(4, 12) * 2, n = c.rng.int(1, d - 1); const k = gcd(n, d); if (k === 1) return null; return make(c, { stem: `$${tf(n, d)}$ 를 약분하여 기약분수로 나타내세요.`, answer: Fr(n / k, d / k), solution: [`최대공약수 $${k}$ 로 나누면 $${tf(n / k, d / k)}$`] }); },
      (c) => { const d = c.rng.int(3, 12), n = c.rng.int(1, d - 1), q = c.rng.int(2, 4); const dec2 = round(n / d, 2); if (![2, 4, 5, 8, 10, 20, 25].includes(d)) return null; return make(c, { stem: `$${tf(n, d)}$ 를 소수로 나타내세요.`, answer: D(round(n / d, 3), 3), solution: [`분모를 10, 100, 1000으로 바꾸거나 $${n} \\div ${d}$ 를 계산하면 $${round(n / d, 3)}$`] }); }
    ]
  });

  /* 도형: 원 · 각도 · 삼각형 · 사각형 · 다각형 */
  def({
    key: 'e_circle', name: '원', levels: ['elementary'], match: [/^\d+\.\s*원$/],
    concept: [
      { h: '원의 구성', body: '원의 <b>중심</b>, 원 위의 점과 중심을 이은 선분이 <b>반지름</b>, 원의 중심을 지나는 선분이 <b>지름</b>이에요.', fig: () => Fig.circle({ show: 'radius', label: 'r' }) },
      { h: '반지름과 지름', body: '지름은 반지름의 <b>2배</b>예요. $\\text{지름} = 2 \\times \\text{반지름}$. 한 원에서 반지름은 모두 같아요.', fig: () => Fig.circle({ show: 'diameter', label: 'd' }) },
      { h: '컴퍼스', body: '컴퍼스를 반지름만큼 벌려 중심에 침을 꽂고 한 바퀴 돌리면 원을 그릴 수 있어요.' }
    ],
    gens: [
      (c) => { const r = c.rng.int(2, 12); return make(c, { stem: `반지름이 $${r}\\text{cm}$ 인 원의 지름은 몇 cm 인가요?`, figure: Fig.circle({ show: 'radius', label: r + 'cm' }), answer: N(2 * r, 'cm'), solution: [`지름 $= 2 \\times$ 반지름 $= 2 \\times ${r} = ${2 * r}\\text{cm}$`] }); },
      (c) => { const d = c.rng.int(2, 12) * 2; return make(c, { stem: `지름이 $${d}\\text{cm}$ 인 원의 반지름은 몇 cm 인가요?`, figure: Fig.circle({ show: 'diameter', label: d + 'cm' }), answer: N(d / 2, 'cm'), solution: [`반지름 $= ${d} \\div 2 = ${d / 2}\\text{cm}$`] }); },
      (c) => { const r = c.rng.int(2, 9), n = c.rng.int(2, 4); return make(c, { stem: `반지름이 $${r}\\text{cm}$ 인 원 $${n}$ 개를 한 줄로 이어 붙였어요. 전체 길이는 몇 cm 인가요?`, answer: N(2 * r * n, 'cm'), solution: [`원 한 개의 지름은 $${2 * r}\\text{cm}$ 이므로 $${2 * r} \\times ${n} = ${2 * r * n}\\text{cm}$`] }); },
      (c) => { const a = c.rng.int(3, 9), b = c.rng.int(2, a - 1); const w = (a + b) * 2; return make(c, { stem: `큰 원의 반지름은 $${a}\\text{cm}$, 작은 원의 반지름은 $${b}\\text{cm}$ 예요. 두 원을 겹치지 않게 붙였을 때 두 원의 중심 사이의 거리는 몇 cm 인가요?`, answer: N(a + b, 'cm'), solution: [`중심 사이의 거리는 두 반지름의 합 $${a} + ${b} = ${a + b}\\text{cm}$`] }); }
    ]
  });
  def({
    key: 'e_angle', name: '각도', levels: ['elementary'], match: [/^\d+\.\s*각도$/],
    concept: [
      { h: '각도 재기', body: '각의 크기를 <b>각도</b>라 하고 단위는 도($^\\circ$)예요. 직각은 $90^\\circ$, 평각은 $180^\\circ$, 한 바퀴는 $360^\\circ$.', fig: () => Fig.angle(90, { label: '90°' }) },
      { h: '예각과 둔각', body: '$0^\\circ$ 보다 크고 $90^\\circ$ 보다 작으면 <b>예각</b>, $90^\\circ$ 보다 크고 $180^\\circ$ 보다 작으면 <b>둔각</b>이에요.', fig: () => Fig.angle(55, { label: '55°' }) + Fig.angle(125, { label: '125°' }) },
      { h: '삼각형·사각형의 각의 합', body: '삼각형의 세 각의 합은 $180^\\circ$, 사각형의 네 각의 합은 $360^\\circ$ 예요.', fig: () => Fig.triAngles(60, 60, 60) }
    ],
    gens: [
      (c) => { const a = c.rng.int(20, 160); const kind = a < 90 ? '예각' : a > 90 ? '둔각' : '직각'; const opts = ['예각', '직각', '둔각']; return make(c, { stem: '그림의 각은 예각, 직각, 둔각 중 어느 것인가요?', figure: Fig.angle(a, { label: '?' }), answer: Tx(kind), distract: opts.filter((x) => x !== kind).concat(['평각', '둔각과 예각']), forceChoice: true, solution: [`각의 크기가 $${a}^\\circ$ 이므로 ${kind}이에요.`] }); },
      (c) => { const a = c.rng.int(30, 100), b = c.rng.int(30, 140 - 20); if (a + b >= 175) return null; return make(c, { stem: '삼각형의 세 각 중 두 각이 $' + a + '^\\circ$, $' + b + '^\\circ$ 일 때 나머지 한 각의 크기는?', answer: N(180 - a - b, '°'), solution: [`$180^\\circ - ${a}^\\circ - ${b}^\\circ = ${180 - a - b}^\\circ$`] }); },
      (c) => { const a = c.rng.int(60, 120), b = c.rng.int(60, 120), d = c.rng.int(50, 110); const e = 360 - a - b - d; if (e <= 20) return null; return make(c, { stem: `사각형의 네 각 중 세 각이 $${a}^\\circ$, $${b}^\\circ$, $${d}^\\circ$ 일 때 나머지 한 각의 크기는?`, answer: N(e, '°'), solution: [`$360^\\circ - ${a}^\\circ - ${b}^\\circ - ${d}^\\circ = ${e}^\\circ$`] }); },
      (c) => { const a = c.rng.int(15, 85), b = c.rng.int(20, 85); const s = a + b; return make(c, { stem: `$${a}^\\circ + ${b}^\\circ$ 를 계산하세요.`, answer: N(s, '°'), solution: [`$${a} + ${b} = ${s}$ 이므로 $${s}^\\circ$`] }); },
      (c) => { const a = c.rng.int(40, 80), b = c.rng.int(40, 80); const cc = 180 - a - b; if (cc < 20) return null; return make(c, { stem: '삼각형에서 □ 의 크기를 구하세요.', figure: Fig.triAngles(a, b, cc, [a + '°', b + '°', '□°']), answer: N(cc, '°'), solution: [`$180^\\circ - ${a}^\\circ - ${b}^\\circ = ${cc}^\\circ$`] }); }
    ]
  });
  def({
    key: 'e_triangle', name: '삼각형', levels: ['elementary'], match: [/^\d+\.\s*삼각형$/],
    concept: [
      { h: '변의 길이로 분류', body: '두 변의 길이가 같으면 <b>이등변삼각형</b>, 세 변이 모두 같으면 <b>정삼각형</b>이에요. 정삼각형의 세 각은 모두 $60^\\circ$.', fig: () => Fig.triangle(6, 6, 6, { la: '', lb: '', lc: '' }) },
      { h: '각의 크기로 분류', body: '세 각이 모두 예각이면 <b>예각삼각형</b>, 한 각이 직각이면 <b>직각삼각형</b>, 한 각이 둔각이면 <b>둔각삼각형</b>이에요.', fig: () => Fig.rightTri(3, 4) },
      { h: '이등변삼각형의 성질', body: '이등변삼각형은 두 각의 크기가 같아요. 꼭지각을 알면 밑각 $= (180^\\circ - \\text{꼭지각}) \\div 2$.' }
    ],
    gens: [
      (c) => { const a = c.rng.int(4, 12); return make(c, { stem: `세 변의 길이가 $${a}\\text{cm}$, $${a}\\text{cm}$, $${a}\\text{cm}$ 인 삼각형의 이름은?`, figure: Fig.triangle(a, a, a), answer: Tx('정삼각형'), distract: ['이등변삼각형이지만 정삼각형은 아니다', '직각삼각형', '둔각삼각형', '부등변삼각형'], forceChoice: true, solution: ['세 변의 길이가 모두 같으므로 정삼각형이에요.'] }); },
      (c) => { const top = c.rng.int(20, 120); const base = (180 - top) / 2; if (!Number.isInteger(base)) return null; return make(c, { stem: `이등변삼각형의 꼭지각이 $${top}^\\circ$ 일 때, 한 밑각의 크기는?`, answer: N(base, '°'), solution: [`$(180^\\circ - ${top}^\\circ) \\div 2 = ${base}^\\circ$`] }); },
      (c) => { const a = c.rng.int(30, 80), b = c.rng.int(30, 80), d = 180 - a - b; const kind = Math.max(a, b, d) > 90 ? '둔각삼각형' : Math.max(a, b, d) === 90 ? '직각삼각형' : '예각삼각형'; if (d < 15) return null; return make(c, { stem: `세 각이 $${a}^\\circ$, $${b}^\\circ$, $${d}^\\circ$ 인 삼각형은 각의 크기에 따라 어떤 삼각형인가요?`, figure: Fig.triAngles(a, b, d), answer: Tx(kind), distract: ['예각삼각형', '직각삼각형', '둔각삼각형', '정삼각형', '이등변삼각형'].filter((x) => x !== kind), forceChoice: true, solution: [`가장 큰 각이 $${Math.max(a, b, d)}^\\circ$ 이므로 ${kind}이에요.`] }); },
      (c) => { const a = c.rng.int(4, 10), b = c.rng.int(4, 10); return make(c, { stem: `이등변삼각형의 두 변이 $${a}\\text{cm}$ 로 같고 나머지 한 변이 $${b}\\text{cm}$ 일 때 세 변의 길이의 합은?`, figure: Fig.triangle(b, a, a), answer: N(2 * a + b, 'cm'), solution: [`$${a} + ${a} + ${b} = ${2 * a + b}\\text{cm}$`] }); }
    ]
  });
  def({
    key: 'e_quadrilateral', name: '사각형·다각형', levels: ['elementary'], match: [/^\d+\.\s*사각형$/, /^\d+\.\s*다각형$/],
    concept: [
      { h: '수직과 평행', body: '두 직선이 만나서 이루는 각이 직각이면 <b>수직</b>, 서로 만나지 않는 두 직선은 <b>평행</b>이에요.' },
      { h: '여러 가지 사각형', body: '<b>사다리꼴</b>: 평행한 변이 한 쌍 이상. <b>평행사변형</b>: 마주 보는 두 쌍이 평행. <b>마름모</b>: 네 변의 길이가 같음. <b>직사각형·정사각형</b>: 네 각이 직각.', fig: () => Fig.shape('사다리꼴') + Fig.shape('평행사변형') + Fig.shape('마름모') },
      { h: '다각형과 대각선', body: '변이 $n$ 개인 도형을 $n$각형이라 해요. 서로 이웃하지 않는 두 꼭짓점을 이은 선분이 <b>대각선</b>이에요. 사각형은 대각선이 2개, 오각형은 5개.', fig: () => Fig.polygonRegular(5, { diagonals: true }) }
    ],
    gens: [
      (c) => { const names = ['사다리꼴', '평행사변형', '마름모', '직사각형', '정사각형']; const nm = c.rng.pick(names); return make(c, { stem: '그림과 같은 사각형의 이름은?', figure: Fig.shape(nm), answer: Tx(nm), distract: names.filter((x) => x !== nm).concat(['오각형']), forceChoice: true, solution: [`그림은 ${nm}이에요.`] }); },
      (c) => { const n = c.rng.int(4, 9); return make(c, { stem: `${n}각형에서 한 꼭짓점에서 그을 수 있는 대각선은 몇 개인가요?`, answer: N(n - 3, '개'), solution: [`한 꼭짓점에서 자기 자신과 이웃한 두 점을 뺀 $${n} - 3 = ${n - 3}$ (개)`] }); },
      (c) => { const n = c.rng.int(4, 9); return make(c, { stem: `${n}각형의 대각선은 모두 몇 개인가요?`, figure: n <= 8 ? Fig.polygonRegular(n, { diagonals: true }) : null, answer: N((n * (n - 3)) / 2, '개'), solution: [`한 꼭짓점에서 $${n - 3}$ 개씩, 중복을 제외하면 $${n} \\times ${n - 3} \\div 2 = ${(n * (n - 3)) / 2}$ (개)`] }); },
      (c) => { const a = c.rng.int(3, 12); return make(c, { stem: `한 변이 $${a}\\text{cm}$ 인 마름모의 네 변의 길이의 합은?`, answer: N(4 * a, 'cm'), solution: [`마름모는 네 변의 길이가 모두 같으므로 $${a} \\times 4 = ${4 * a}\\text{cm}$`] }); },
      (c) => { const a = c.rng.int(50, 130), b = 180 - a; return make(c, { stem: `평행사변형에서 한 각이 $${a}^\\circ$ 일 때, 이웃한 각의 크기는?`, answer: N(b, '°'), solution: [`평행사변형에서 이웃한 두 각의 합은 $180^\\circ$ 이므로 $180^\\circ - ${a}^\\circ = ${b}^\\circ$`] }); }
    ]
  });

  /* 이동 · 합동과 대칭 */
  def({
    key: 'e_transform', name: '도형의 이동·합동과 대칭', levels: ['elementary'], match: [/평면도형의 이동/, /합동과 대칭/],
    concept: [
      { h: '밀기·뒤집기·돌리기', body: '<b>밀기</b>: 모양이 같고 위치만 바뀌어요. <b>뒤집기</b>: 왼쪽·오른쪽(또는 위·아래)이 서로 바뀌어요. <b>돌리기</b>: 모양이 시계 방향 또는 반대로 돌아가요.' },
      { h: '합동', body: '모양과 크기가 같아서 완전히 포개어지는 두 도형을 <b>합동</b>이라 해요. 포개었을 때 겹치는 변·각을 <b>대응변·대응각</b>이라 하고 길이·크기가 같아요.' },
      { h: '선대칭·점대칭', body: '한 직선을 따라 접어 완전히 겹치면 <b>선대칭도형</b>, 한 점을 중심으로 $180^\\circ$ 돌렸을 때 겹치면 <b>점대칭도형</b>이에요.', fig: () => Fig.gridShape([[1, 2], [1, 3], [2, 3]], { n: 6, axisV: 3, twin: [[4, 2], [4, 3], [3, 3]] }) }
    ],
    gens: [
      (c) => { const a = c.rng.int(2, 8), b = c.rng.int(2, 8), d = c.rng.int(30, 70); return make(c, { stem: `두 삼각형 ㄱㄴㄷ 과 ㄹㅁㅂ 은 합동이에요. 변 ㄱㄴ 이 $${a}\\text{cm}$ 이면 대응변 ㄹㅁ 의 길이는 몇 cm 인가요?`, answer: N(a, 'cm'), solution: ['합동인 도형에서 대응변의 길이는 같아요.'] }); },
      (c) => { const a = c.rng.int(40, 100); return make(c, { stem: `합동인 두 사각형에서 각 ㄱ 이 $${a}^\\circ$ 일 때 대응각 ㄹ 의 크기는?`, answer: N(a, '°'), solution: ['합동인 도형에서 대응각의 크기는 서로 같아요.'] }); },
      (c) => { const items = [['선대칭도형이면서 점대칭도형인 도형', '정사각형'], ['선대칭도형이지만 점대칭도형은 아닌 도형', '이등변삼각형'], ['점대칭도형이지만 선대칭도형은 아닌 도형', '평행사변형']]; const [q, a] = c.rng.pick(items); return make(c, { stem: `다음 중 ${q}은 어느 것인가요?`, answer: Tx(a), distract: ['정사각형', '이등변삼각형', '평행사변형', '직사각형', '원'].filter((x) => x !== a && !(q.includes('이면서') && ['직사각형', '원'].includes(x)) ).concat(q.includes('이면서') ? [] : ['원']).slice(0, 4), forceChoice: true, extras: ['정삼각형', '사다리꼴'], solution: [`${a}이(가) 조건에 맞아요.`] }); },
      (c) => { const mirror = c.rng.pick([2, 3]); const cells = [[mirror - 1, 1], [mirror - 1, 2], [mirror - 2, 2]].filter((x) => x[0] >= 0); const twin = cells.map((x) => [2 * mirror - 1 - x[0], x[1]]); const ans = twin.length; return make(c, { stem: '대칭축(빨간 점선)을 따라 접었을 때 파란 도형과 겹치는 도형을 그렸어요. 초록색 칸은 모두 몇 칸인가요?', figure: Fig.gridShape(cells, { n: 6, axisV: mirror, twin }), answer: N(ans, '칸'), solution: ['대칭인 도형은 칸 수가 같아요.'] }); }
    ]
  });

  /* 다각형의 둘레와 넓이 */
  def({
    key: 'e_area', name: '다각형의 둘레와 넓이', levels: ['elementary'], match: [/다각형의 둘레와 넓이/],
    concept: [
      { h: '직사각형·정사각형', body: '둘레 $= (\\text{가로} + \\text{세로}) \\times 2$, 넓이 $= \\text{가로} \\times \\text{세로}$. 정사각형의 넓이는 한 변 $\\times$ 한 변.', fig: () => Fig.rect(8, 5) },
      { h: '평행사변형·삼각형', body: '평행사변형의 넓이 $= \\text{밑변} \\times \\text{높이}$. 삼각형의 넓이 $= \\text{밑변} \\times \\text{높이} \\div 2$.', fig: () => Fig.parallelogram(8, 5, 3) + Fig.triangle(8, 6, 7, { height: 'h' }) },
      { h: '마름모·사다리꼴', body: '마름모의 넓이 $= \\text{한 대각선} \\times \\text{다른 대각선} \\div 2$.<br>사다리꼴의 넓이 $= (\\text{윗변} + \\text{아랫변}) \\times \\text{높이} \\div 2$.', fig: () => Fig.rhombus(8, 6) + Fig.trapezoid(5, 9, 4) }
    ],
    gens: [
      (c) => { const a = c.rng.int(3, 15), b = c.rng.int(3, 15); return make(c, { stem: '직사각형의 둘레는 몇 cm 인가요?', figure: Fig.rect(a, b), answer: N((a + b) * 2, 'cm'), solution: [`$(${a} + ${b}) \\times 2 = ${(a + b) * 2}\\text{cm}$`] }); },
      (c) => { const a = c.rng.int(3, 15), b = c.rng.int(3, 15); return make(c, { stem: '직사각형의 넓이는 몇 $\\text{cm}^2$ 인가요?', figure: Fig.rect(a, b), answer: N(a * b, 'cm²'), solution: [`$${a} \\times ${b} = ${a * b}\\ (\\text{cm}^2)$`] }); },
      (c) => { const b = c.rng.int(4, 14), h = c.rng.int(3, 12), s = c.rng.int(2, 6); return make(c, { stem: '평행사변형의 넓이는 몇 $\\text{cm}^2$ 인가요?', figure: Fig.parallelogram(b, h, s), answer: N(b * h, 'cm²'), solution: [`밑변 $\\times$ 높이 $= ${b} \\times ${h} = ${b * h}\\ (\\text{cm}^2)$`] }); },
      (c) => { const b = c.rng.int(4, 16), h = c.rng.int(2, 6) * 2; const a = Math.hypot(b / 2, h), cc = a; return make(c, { stem: '삼각형의 넓이는 몇 $\\text{cm}^2$ 인가요?', figure: Fig.triangle(b, round(Math.hypot(b / 3, h), 1), round(Math.hypot((2 * b) / 3, h), 1), { la: b + 'cm', lb: '', lc: '', height: h + 'cm' }), answer: N((b * h) / 2, 'cm²'), solution: [`밑변 $\\times$ 높이 $\\div 2 = ${b} \\times ${h} \\div 2 = ${(b * h) / 2}\\ (\\text{cm}^2)$`] }); },
      (c) => { const a = c.rng.int(3, 9), b = c.rng.int(a + 2, 14), h = c.rng.int(2, 5) * 2; return make(c, { stem: '사다리꼴의 넓이는 몇 $\\text{cm}^2$ 인가요?', figure: Fig.trapezoid(a, b, h), answer: N(((a + b) * h) / 2, 'cm²'), solution: [`$(${a} + ${b}) \\times ${h} \\div 2 = ${((a + b) * h) / 2}\\ (\\text{cm}^2)$`] }); },
      (c) => { const a = c.rng.int(2, 8) * 2, b = c.rng.int(2, 8) * 2; return make(c, { stem: '마름모의 넓이는 몇 $\\text{cm}^2$ 인가요?', figure: Fig.rhombus(a, b), answer: N((a * b) / 2, 'cm²'), solution: [`$${a} \\times ${b} \\div 2 = ${(a * b) / 2}\\ (\\text{cm}^2)$`] }); },
      (c) => { const s = c.rng.int(2, 15); return make(c, { stem: `한 변이 $${s}\\text{cm}$ 인 정사각형의 넓이는 몇 $\\text{cm}^2$ 인가요?`, answer: N(s * s, 'cm²'), solution: [`$${s} \\times ${s} = ${s * s}\\ (\\text{cm}^2)$`] }); }
    ]
  });

  /* 수의 범위와 어림하기 */
  def({
    key: 'e_range', name: '수의 범위와 어림하기', levels: ['elementary'], match: [/수의 범위와 어림하기/],
    concept: [
      { h: '이상·이하·초과·미만', body: '<b>이상·이하</b>는 기준 수를 포함, <b>초과·미만</b>은 포함하지 않아요. 5 이상 8 이하: $5, 6, 7, 8$.', fig: () => Fig.numberLine({ min: 3, max: 10, ranges: [{ from: 5, to: 8 }] }) },
      { h: '올림·버림·반올림', body: '구하려는 자리 아래 수를 올림은 <b>올려서</b>, 버림은 <b>버려서</b>, 반올림은 5 이상이면 올리고 4 이하이면 버려서 나타내요. $3472$ 를 백의 자리까지 반올림 → $3500$.' }
    ],
    gens: [
      (c) => { const a = c.rng.int(10, 40), b = a + c.rng.int(3, 10); return make(c, { stem: `$${a}$ 이상 $${b}$ 미만인 자연수는 모두 몇 개인가요?`, answer: N(b - a, '개'), solution: [`$${a}$ 부터 $${b - 1}$ 까지이므로 $${b - a}$ 개예요.`] }); },
      (c) => { const a = c.rng.int(2, 6), b = a + c.rng.int(2, 4); return make(c, { stem: `수직선에 나타낸 수의 범위는? ($${a}$ 이상 $${b}$ 이하)에 해당하는 선택지를 고르세요.`.replace(/\(.*\)/, ''), figure: Fig.numberLine({ min: a - 2, max: b + 2, ranges: [{ from: a, to: b }] }), answer: Tx(`$${a}$ 이상 $${b}$ 이하`), distract: [`$${a}$ 초과 $${b}$ 이하`, `$${a}$ 이상 $${b}$ 미만`, `$${a}$ 초과 $${b}$ 미만`, `$${a}$ 이하 $${b}$ 이상`], forceChoice: true, solution: ['●는 그 수를 포함해요 (이상·이하).'] }); },
      (c) => { const n = c.rng.int(1000, 9999); const p = c.rng.pick([10, 100]); const mode = c.rng.pick(['올림', '버림', '반올림']); const f = mode === '올림' ? Math.ceil(n / p) * p : mode === '버림' ? Math.floor(n / p) * p : Math.round(n / p + 1e-9) * p; return make(c, { stem: `$${tc(n)}$ 를 ${p === 10 ? '십' : '백'}의 자리까지 나타내려고 합니다. ${mode}하면 얼마인가요?`, answer: N(f), solution: [`${p === 10 ? '일' : '십'}의 자리 이하를 ${mode}하여 $${tc(f)}$`] }); },
      (c) => { const a = c.rng.int(40, 70); return make(c, { stem: `키가 $${a}$ kg 이상 $${a + 10}$ kg 미만인 체급에 속하는 수는 다음 중 어느 것인가요?`.replace('키가', '몸무게가'), answer: Tx(`$${a + 5}$ kg`), distract: [`$${a - 1}$ kg`, `$${a + 10}$ kg`, `$${a + 12}$ kg`, `$${a - 5}$ kg`], forceChoice: true, solution: [`$${a}$ 이상 $${a + 10}$ 미만에 들어가는 수는 $${a + 5}$ 예요.`] }); }
    ]
  });

  /* 입체: 직육면체·각기둥/각뿔·공간과 입체·부피와 겉넓이·원기둥 원뿔 구 */
  def({
    key: 'e_solids', name: '직육면체와 입체도형', levels: ['elementary'], match: [/^\d+\.\s*직육면체$/, /각기둥과 각뿔/, /공간과 입체/],
    concept: [
      { h: '직육면체', body: '직사각형 6개로 둘러싸인 입체도형이에요. <b>면 6개, 모서리 12개, 꼭짓점 8개</b>. 정육면체는 모든 면이 정사각형이에요.', fig: () => Fig.cuboid(5, 4, 3) },
      { h: '각기둥과 각뿔', body: '<b>각기둥</b>은 위·아래 면이 평행하고 합동인 다각형, 옆면은 직사각형. $n$각기둥은 면 $n+2$개, 모서리 $3n$개, 꼭짓점 $2n$개. <b>각뿔</b>은 밑면이 하나이고 옆면이 삼각형. $n$각뿔은 면 $n+1$, 모서리 $2n$, 꼭짓점 $n+1$.', fig: () => Fig.prism(3) + Fig.pyramid(4) },
      { h: '쌓기나무', body: '쌓기나무로 쌓은 모양은 위·앞·옆에서 본 모양과 층별 개수를 이용해 사용한 쌓기나무의 개수를 구해요.' }
    ],
    gens: [
      (c) => { const t = c.rng.pick(['면', '모서리', '꼭짓점']); const v = { 면: 6, 모서리: 12, 꼭짓점: 8 }[t]; return make(c, { stem: `직육면체의 ${t}은 모두 몇 개인가요?`, figure: Fig.cuboid(5, 4, 3), answer: N(v, '개'), solution: [`직육면체는 면 6개, 모서리 12개, 꼭짓점 8개예요.`] }); },
      (c) => { const n = c.rng.int(3, 8), t = c.rng.pick(['면', '모서리', '꼭짓점']); const v = { 면: n + 2, 모서리: 3 * n, 꼭짓점: 2 * n }[t]; return make(c, { stem: `${n}각기둥의 ${t}은 모두 몇 개인가요?`, figure: n <= 6 ? Fig.prism(n) : null, answer: N(v, '개'), solution: [`${n}각기둥: 면 $${n + 2}$, 모서리 $${3 * n}$, 꼭짓점 $${2 * n}$ → ${t} $${v}$ 개`] }); },
      (c) => { const n = c.rng.int(3, 8), t = c.rng.pick(['면', '모서리', '꼭짓점']); const v = { 면: n + 1, 모서리: 2 * n, 꼭짓점: n + 1 }[t]; return make(c, { stem: `${n}각뿔의 ${t}은 모두 몇 개인가요?`, figure: n <= 6 ? Fig.pyramid(n) : null, answer: N(v, '개'), solution: [`${n}각뿔: 면 $${n + 1}$, 모서리 $${2 * n}$, 꼭짓점 $${n + 1}$ → ${t} $${v}$ 개`] }); },
      (c) => { const a = c.rng.int(3, 9), b = c.rng.int(3, 9), h = c.rng.int(3, 9); return make(c, { stem: '직육면체의 모든 모서리의 길이의 합은 몇 cm 인가요?', figure: Fig.cuboid(a, b, h), answer: N(4 * (a + b + h), 'cm'), solution: [`길이가 같은 모서리가 4개씩 있으므로 $4 \\times (${a} + ${b} + ${h}) = ${4 * (a + b + h)}\\text{cm}$`] }); },
      (c) => { const a = c.rng.int(2, 4), b = c.rng.int(2, 4), h = c.rng.int(2, 4); return make(c, { stem: `쌓기나무로 가로 $${a}$ 개, 세로 $${b}$ 개, $${h}$ 층으로 직육면체를 만들었어요. 사용한 쌓기나무는 모두 몇 개인가요?`, answer: N(a * b * h, '개'), solution: [`$${a} \\times ${b} \\times ${h} = ${a * b * h}$ (개)`] }); }
    ]
  });
  def({
    key: 'e_volume', name: '직육면체의 부피와 겉넓이', levels: ['elementary'], match: [/직육면체의 부피와 겉넓이/],
    concept: [
      { h: '부피', body: '직육면체의 부피 $= \\text{가로} \\times \\text{세로} \\times \\text{높이}$. 단위는 $\\text{cm}^3$, $\\text{m}^3$. $1\\text{m}^3 = 1{,}000{,}000\\text{cm}^3$.', fig: () => Fig.cuboid(5, 4, 3) },
      { h: '겉넓이', body: '여섯 면의 넓이의 합. $(\\text{가로}\\times\\text{세로} + \\text{세로}\\times\\text{높이} + \\text{가로}\\times\\text{높이}) \\times 2$.<br>정육면체는 $\\text{한 면의 넓이} \\times 6$.', fig: () => Fig.net(5, 4, 3) }
    ],
    gens: [
      (c) => { const a = c.rng.int(2, 12), b = c.rng.int(2, 12), h = c.rng.int(2, 12); return make(c, { stem: '직육면체의 부피는 몇 $\\text{cm}^3$ 인가요?', figure: Fig.cuboid(a, b, h), answer: N(a * b * h, 'cm³'), solution: [`$${a} \\times ${b} \\times ${h} = ${a * b * h}\\ (\\text{cm}^3)$`] }); },
      (c) => { const a = c.rng.int(2, 10), b = c.rng.int(2, 10), h = c.rng.int(2, 10); return make(c, { stem: '직육면체의 겉넓이는 몇 $\\text{cm}^2$ 인가요?', figure: Fig.cuboid(a, b, h), answer: N(2 * (a * b + b * h + a * h), 'cm²'), solution: [`$(${a}\\times${b} + ${b}\\times${h} + ${a}\\times${h}) \\times 2 = ${2 * (a * b + b * h + a * h)}\\ (\\text{cm}^2)$`] }); },
      (c) => { const a = c.rng.int(2, 12); return make(c, { stem: `한 모서리의 길이가 $${a}\\text{cm}$ 인 정육면체의 부피는 몇 $\\text{cm}^3$ 인가요?`, figure: Fig.cube(a), answer: N(a ** 3, 'cm³'), solution: [`$${a} \\times ${a} \\times ${a} = ${a ** 3}\\ (\\text{cm}^3)$`] }); },
      (c) => { const a = c.rng.int(2, 12); return make(c, { stem: `한 모서리의 길이가 $${a}\\text{cm}$ 인 정육면체의 겉넓이는 몇 $\\text{cm}^2$ 인가요?`, figure: Fig.cube(a), answer: N(6 * a * a, 'cm²'), solution: [`한 면의 넓이 $${a * a}$, 면이 6개이므로 $${6 * a * a}\\ (\\text{cm}^2)$`] }); },
      (c) => { const a = c.rng.int(2, 9), b = c.rng.int(2, 9), v = a * b * c.rng.int(2, 9); const h = v / (a * b); return make(c, { stem: `밑면의 가로가 $${a}\\text{cm}$, 세로가 $${b}\\text{cm}$ 이고 부피가 $${v}\\text{cm}^3$ 인 직육면체의 높이는 몇 cm 인가요?`, answer: N(h, 'cm'), solution: [`높이 $= ${v} \\div (${a} \\times ${b}) = ${h}\\text{cm}$`] }); }
    ]
  });
  def({
    key: 'e_round_solids', name: '원기둥, 원뿔, 구', levels: ['elementary'], match: [/원기둥, 원뿔, 구/],
    concept: [
      { h: '원기둥·원뿔·구', body: '<b>원기둥</b>은 밑면이 합동인 원 두 개, <b>원뿔</b>은 밑면이 원 하나이고 뾰족한 꼭짓점이 있어요. <b>구</b>는 어느 방향에서 봐도 원이에요.', fig: () => Fig.cylinder(3, 6) + Fig.cone(3, 6) + Fig.sphere(3) },
      { h: '전개도와 높이', body: '원기둥의 전개도에서 옆면은 직사각형이고, 가로는 밑면의 <b>둘레</b>, 세로는 <b>높이</b>예요. 원주 $= \\text{지름} \\times \\text{원주율}$' },
      { h: '회전체', body: '직사각형을 한 변을 축으로 돌리면 원기둥, 직각삼각형을 한 직각변을 축으로 돌리면 원뿔, 반원을 지름을 축으로 돌리면 구가 돼요.' }
    ],
    gens: [
      (c) => { const r = c.rng.int(2, 9), h = c.rng.int(3, 12); return make(c, { stem: `밑면의 반지름이 $${r}\\text{cm}$ 인 원기둥의 전개도에서 옆면의 가로 길이는 몇 cm 인가요? (원주율 $3.14$)`, figure: Fig.cylinder(r, h), answer: D(round(2 * r * 3.14, 2), 2, 'cm'), solution: [`옆면의 가로는 밑면의 둘레이므로 $2 \\times ${r} \\times 3.14 = ${round(2 * r * 3.14, 2)}\\text{cm}$`] }); },
      (c) => { const o = ['원기둥', '원뿔', '구']; const w = c.rng.pick([['직사각형을 한 변을 축으로 돌려 만든 입체도형', '원기둥'], ['직각삼각형을 한 직각변을 축으로 돌려 만든 입체도형', '원뿔'], ['반원을 지름을 축으로 돌려 만든 입체도형', '구']]); return make(c, { stem: `${w[0]}은 무엇인가요?`, answer: Tx(w[1]), distract: o.filter((x) => x !== w[1]).concat(['각기둥', '각뿔']), forceChoice: true, solution: [`${w[0]}은 ${w[1]}이에요.`] }); },
      (c) => { const r = c.rng.int(2, 9); return make(c, { stem: `반지름이 $${r}\\text{cm}$ 인 구를 위에서 본 모양의 넓이를 구하세요. (구의 반지름은 원의 반지름과 같아요, $\\pi = 3.14$)`, figure: Fig.sphere(r), answer: D(Math.round(314 * r * r) / 100, 2, 'cm²'), solution: [`위에서 본 모양은 반지름 $${r}\\text{cm}$ 인 원이므로 $3.14 \\times ${r} \\times ${r} = ${Math.round(314 * r * r) / 100}\\ (\\text{cm}^2)$`] }); },
      (c) => { const r = c.rng.int(2, 8), h = c.rng.int(2, 9); return make(c, { stem: `밑면의 반지름이 $${r}\\text{cm}$, 높이가 $${h}\\text{cm}$ 인 원기둥의 부피를 구하세요. (원주율 $3.14$)`, figure: Fig.cylinder(r, h), answer: D(Math.round(314 * r * r * h) / 100, 2, 'cm³'), solution: [`$3.14 \\times ${r}^2 \\times ${h} = ${Math.round(314 * r * r * h) / 100}\\ (\\text{cm}^3)$`] }); }
    ]
  });

  /* 비와 비율 / 비례식과 비례배분 / 원의 넓이 */
  def({
    key: 'e_ratio', name: '비와 비율', levels: ['elementary'], match: [/비와 비율/],
    concept: [
      { h: '비', body: '두 수를 나눗셈으로 비교하는 것이 <b>비</b>예요. $3 : 5$ 는 "3 대 5". 기준량은 <b>:</b> 뒤의 수, 비교하는 양은 앞의 수.', fig: () => Fig.ratioBar(3, 5) },
      { h: '비율', body: '$\\text{비율} = \\dfrac{\\text{비교하는 양}}{\\text{기준량}}$. $3:5$ 의 비율은 $\\frac{3}{5} = 0.6$.' },
      { h: '백분율', body: '비율에 $100$ 을 곱한 값에 %를 붙여 나타내요. $0.6 = 60\\%$. 할인율, 득표율, 농도 등에 써요.' }
    ],
    gens: [
      (c) => { const a = c.rng.int(1, 9), b = c.rng.int(2, 10); if (a === b) return null; return make(c, { stem: `비 $${a} : ${b}$ 의 비율을 분수로 나타내세요.`, figure: Fig.ratioBar(a, b), answer: Fr(a, b), solution: [`비율 $= ${tf(a, b)}$ ${gcd(a, b) > 1 ? '→ 약분하면 $' + fx(F(a, b)) + '$' : ''}`] }); },
      (c) => { const p = c.rng.pick([5, 10, 20, 25, 40, 50, 60, 75, 80]); const q = c.rng.pick([2, 4, 5, 10]); const base = c.rng.pick([20, 40, 50, 100, 200]); const cmp = (base * p) / 100; return make(c, { stem: `기준량이 $${base}$, 비교하는 양이 $${cmp}$ 일 때 비율을 백분율로 나타내세요.`, answer: N(p, '%'), solution: [`$${cmp} \\div ${base} = ${round(cmp / base, 3)}$ → $${p}\\%$`] }); },
      (c) => { const a = c.rng.int(1, 9) * 5, tot = c.rng.pick([20, 25, 40, 50]); const win = c.rng.int(5, tot - 5); const pct = round((win / tot) * 100, 1); return make(c, { stem: `${tot}번의 경기에서 ${win}번 이겼어요. 승률은 몇 %인가요?`, answer: D(pct, 1, '%'), solution: [`$${win} \\div ${tot} = ${round(win / tot, 4)}$ → $${pct}\\%$`] }); },
      (c) => { const price = c.rng.pick([2000, 5000, 8000, 10000, 20000]), rate = c.rng.pick([10, 15, 20, 25, 30]); return make(c, { stem: `정가가 $${tc(price)}$ 원인 물건을 $${rate}\\%$ 할인해서 팔아요. 할인된 가격은 몇 원인가요?`, answer: N(price - (price * rate) / 100, '원'), solution: [`할인 금액 $${tc(price)} \\times ${rate / 100} = ${tc((price * rate) / 100)}$, 판매 가격 $${tc(price - (price * rate) / 100)}$ 원`] }); },
      (c) => { const a = c.rng.int(10, 40), b = c.rng.int(2, 9); return make(c, { stem: `소금 ${a}g 을 녹인 소금물 ${a * b + a}g 의 진하기(농도)는 몇 %인가요?`, answer: D(round(100 / (b + 1), 1), 1, '%'), solution: [`$${a} \\div ${a * b + a} \\times 100 \\approx ${round(100 / (b + 1), 1)}\\%$`] }); }
    ]
  });
  def({
    key: 'e_proportion', name: '비례식과 비례배분', levels: ['elementary'], match: [/비례식과 비례배분/],
    concept: [
      { h: '비의 성질', body: '비의 앞項과 뒷項에 <b>같은 수를 곱하거나 나누어도</b> 비율이 같아요. $2:3 = 4:6$.', fig: () => Fig.ratioBar(2, 3) },
      { h: '비례식', body: '비율이 같은 두 비를 $a:b = c:d$ 로 나타낸 식이에요. <b>외항의 곱 = 내항의 곱</b>: $a \\times d = b \\times c$.' },
      { h: '비례배분', body: '전체를 주어진 비로 나누는 것이에요. $20$ 을 $2:3$ 으로 나누면 $20 \\times \\frac{2}{5} = 8$, $20 \\times \\frac{3}{5} = 12$.', fig: () => Fig.ratioBar(2, 3, { total: 20 }) }
    ],
    gens: [
      (c) => { const a = c.rng.int(1, 6), b = c.rng.int(2, 9), k = c.rng.int(2, 6); if (a === b) return null; return make(c, { stem: `비례식 $${a} : ${b} = □ : ${b * k}$ 에서 □ 에 알맞은 수는?`, answer: N(a * k), solution: [`뒷項이 $${k}$ 배가 되었으므로 앞項도 $${k}$ 배: $${a} \\times ${k} = ${a * k}$`] }); },
      (c) => { const a = c.rng.int(2, 8), b = c.rng.int(2, 8), k = c.rng.int(2, 5); if (a === b) return null; return make(c, { stem: `$${a} : ${b} = ${a * k} : □$ 에서 □ 에 알맞은 수는?`, answer: N(b * k), solution: [`내항의 곱 = 외항의 곱: $${b} \\times ${a * k} = ${a} \\times □$, □ $= ${b * k}$`] }); },
      (c) => { const a = c.rng.int(1, 5), b = c.rng.int(2, 6), t = (a + b) * c.rng.int(3, 12); if (a === b) return null; return make(c, { stem: `${t}개의 구슬을 지민이와 서준이가 $${a} : ${b}$ 로 나누어 가지려고 해요. 지민이는 몇 개를 가지나요?`, figure: Fig.ratioBar(a, b, { total: t }), answer: N((t * a) / (a + b), '개'), solution: [`$${t} \\times ${tf(a, a + b)} = ${(t * a) / (a + b)}$ (개)`] }); },
      (c) => { const a = c.rng.int(2, 5), b = c.rng.int(a + 1, 7), x = c.rng.int(2, 5); return make(c, { stem: `연필 $${a}$ 자루의 값이 $${a * 300}$ 원이에요. 같은 연필 $${b}$ 자루의 값은 얼마인가요?`, answer: N(b * 300, '원'), solution: [`$${a} : ${a * 300} = ${b} : □$ → □ $= ${b * 300}$ 원`] }); },
      (c) => { const a = c.rng.int(2, 4) * 2, b = c.rng.int(3, 9), k = c.rng.int(2, 5); const A = a * k; return make(c, { stem: `가로와 세로의 비가 $${a} : ${b}$ 인 직사각형에서 가로가 $${A}\\text{cm}$ 이면 세로는 몇 cm 인가요?`, answer: Fr(A * b, a, 'cm'), solution: [`$${a} : ${b} = ${A} : □$ → □ $= ${A} \\times ${b} \\div ${a} = ${fx(F(A * b, a))}$`] }); }
    ]
  });
  def({
    key: 'e_circle_area', name: '원의 넓이', levels: ['elementary'], match: [/원의 넓이/],
    concept: [
      { h: '원주와 원주율', body: '원의 둘레를 <b>원주</b>라 하고, 원주 ÷ 지름 $= \\pi$ (원주율, 약 $3.14$). 원주 $= 2\\pi r$.', fig: () => Fig.circle({ show: 'radius', label: 'r' }) },
      { h: '원의 넓이', body: '원의 넓이 $= \\pi r^2 = \\text{반지름} \\times \\text{반지름} \\times \\text{원주율}$. 반지름이 $10\\text{cm}$ 이면 $3.14 \\times 100 = 314\\text{cm}^2$.' },
      { h: '여러 가지 모양의 넓이', body: '색칠한 부분의 넓이는 큰 도형에서 작은 도형을 빼거나 합쳐서 구해요.' }
    ],
    gens: [
      (c) => { const r = c.rng.int(2, 15); return make(c, { stem: `반지름이 $${r}\\text{cm}$ 인 원의 원주를 구하세요. (원주율 $3.14$)`, figure: Fig.circle({ show: 'radius', label: r + 'cm' }), answer: D(round(2 * r * 3.14, 2), 2, 'cm'), solution: [`$2 \\times ${r} \\times 3.14 = ${round(2 * r * 3.14, 2)}\\text{cm}$`] }); },
      (c) => { const r = c.rng.int(2, 15); return make(c, { stem: `반지름이 $${r}\\text{cm}$ 인 원의 넓이를 구하세요. (원주율 $3.14$)`, figure: Fig.circle({ show: 'radius', label: r + 'cm' }), answer: D(round(r * r * 3.14, 2), 2, 'cm²'), solution: [`$${r} \\times ${r} \\times 3.14 = ${round(r * r * 3.14, 2)}\\ (\\text{cm}^2)$`] }); },
      (c) => { const d = c.rng.int(2, 10) * 2; return make(c, { stem: `지름이 $${d}\\text{cm}$ 인 원의 넓이를 구하세요. (원주율 $3.14$)`, figure: Fig.circle({ show: 'diameter', label: d + 'cm' }), answer: D(Math.round(314 * (d / 2) ** 2) / 100, 2, 'cm²'), solution: [`반지름은 $${d / 2}\\text{cm}$, 넓이 $= 3.14 \\times ${d / 2} \\times ${d / 2} = ${Math.round(314 * (d / 2) ** 2) / 100}\\ (\\text{cm}^2)$`] }); },
      (c) => { const C = c.rng.pick([31.4, 62.8, 18.84, 25.12, 12.56]); const r = round(C / 6.28, 2); return make(c, { stem: `원주가 $${C}\\text{cm}$ 인 원의 반지름은 몇 cm 인가요? (원주율 $3.14$)`, answer: D(r, 2, 'cm'), solution: [`$${C} \\div 3.14 \\div 2 = ${r}\\text{cm}$`] }); },
      (c) => { const R = c.rng.int(5, 12), r = c.rng.int(2, R - 2); return make(c, { stem: `반지름이 $${R}\\text{cm}$ 인 원 안에 반지름이 $${r}\\text{cm}$ 인 원을 같은 중심으로 그렸어요. 색칠한 부분의 넓이는? (원주율 $3.14$)`, answer: D(Math.round(314 * (R * R - r * r)) / 100, 2, 'cm²'), solution: [`$3.14 \\times (${R}^2 - ${r}^2) = 3.14 \\times ${R * R - r * r} = ${Math.round(314 * (R * R - r * r)) / 100}\\ (\\text{cm}^2)$`] }); }
    ]
  });

  /* 규칙과 대응 */
  def({
    key: 'e_pattern', name: '규칙 찾기와 대응', levels: ['elementary'], match: [/규칙 찾기/, /규칙과 대응/],
    concept: [
      { h: '규칙 찾기', body: '수나 모양이 어떻게 변하는지 살펴보고 <b>같은 만큼 커지는지</b>(덧셈), <b>몇 배씩 커지는지</b>(곱셈)를 찾아요. $2, 5, 8, 11$ 은 3씩 커져요.', fig: () => Fig.pattern(['c0', 's1', 'c0', 's1', '?']) },
      { h: '대응 관계', body: '두 양 사이의 관계를 식으로 나타내요. 탁자 한 개에 의자 4개 → (의자 수) $= (\\text{탁자 수}) \\times 4$.' }
    ],
    gens: [
      (c) => { const s = c.rng.int(1, 12), d = c.rng.int(2, 9); const seq = [0, 1, 2, 3].map((i) => s + d * i); return make(c, { stem: `규칙에 따라 수를 늘어놓았어요. $${seq.join(', ')}, □$ 에 알맞은 수는?`, answer: N(s + 4 * d), solution: [`$${d}$ 씩 커지므로 □ $= ${seq[3]} + ${d} = ${s + 4 * d}$`] }); },
      (c) => { const s = c.rng.int(1, 5), r = c.rng.int(2, 4); const seq = [0, 1, 2, 3].map((i) => s * r ** i); return make(c, { stem: `규칙에 따라 수를 늘어놓았어요. $${seq.join(', ')}, □$ 에 알맞은 수는?`, answer: N(s * r ** 4), solution: [`$${r}$ 배씩 커지므로 □ $= ${seq[3]} \\times ${r} = ${s * r ** 4}$`] }); },
      (c) => { const k = c.rng.int(2, 8), n = c.rng.int(5, 12); return make(c, { stem: `삼각형을 1개 만들 때 성냥개비가 3개 필요해요. 삼각형을 $${n}$ 개 만들면 성냥개비는 몇 개 필요한가요? (삼각형을 따로따로 만들어요)`, answer: N(3 * n, '개'), solution: [`$3 \\times ${n} = ${3 * n}$ (개)`] }); },
      (c) => { const k = c.rng.int(2, 8), x = c.rng.int(5, 15); return make(c, { stem: `□ 와 △ 사이에는 △ $= □ \\times ${k}$ 의 관계가 있어요. □ $= ${x}$ 일 때 △ 는?`, answer: N(k * x), solution: [`△ $= ${x} \\times ${k} = ${k * x}$`] }); },
      (c) => { const k = c.rng.int(2, 9), n = c.rng.int(4, 10); return make(c, { stem: `정사각형 모양의 타일을 $1$ 개, $2$ 개, $3$ 개, … 한 줄로 이어 붙였더니 둘레가 $4, 6, 8, \\dots$ 로 늘어났어요. 타일 $${n}$ 개를 붙였을 때 둘레는?`, answer: N(2 * n + 2, 'cm'), solution: [`타일이 1개 늘 때마다 둘레가 2씩 커지므로 $2 \\times ${n} + 2 = ${2 * n + 2}$`] }); }
    ]
  });

  /* 자료·그래프 */
  def({
    key: 'e_data', name: '표와 그래프', levels: ['elementary'], match: [/분류하기/, /표와 그래프/, /자료의 정리/, /막대그래프/],
    concept: [
      { h: '분류하기', body: '<b>기준</b>을 정해 같은 것끼리 모아요. 같은 대상도 기준에 따라 다르게 분류될 수 있어요.' },
      { h: '표와 막대그래프', body: '조사한 자료를 <b>표</b>로 나타내면 세기 쉽고, <b>막대그래프</b>는 막대의 길이로 수량의 많고 적음을 한눈에 보여 줘요.', fig: () => Fig.bar(['사과', '귤', '배', '포도'], [6, 9, 4, 7], { max: 10, step: 2, unit: '(명)', title: '좋아하는 과일' }) },
      { h: '그래프 읽기', body: '눈금 한 칸의 크기를 먼저 확인해요. 가장 긴 막대가 가장 많은 항목이에요.' }
    ],
    gens: [
      (c) => { const labels = c.rng.sample(['사과', '귤', '배', '포도', '딸기', '바나나'], 4), vals = [0, 1, 2, 3].map(() => c.rng.int(2, 10) * 1); const mx = Math.max(...vals); const unique = vals.filter((v) => v === mx).length === 1; if (!unique) return null; const ans = labels[vals.indexOf(mx)]; return make(c, { stem: '학급 학생들이 좋아하는 과일을 조사하여 막대그래프로 나타냈어요. 가장 많은 학생이 좋아하는 과일은?', figure: Fig.bar(labels, vals, { max: 12, step: 2, unit: '(명)', title: '좋아하는 과일' }), answer: Tx(ans), distract: labels.filter((x) => x !== ans).concat(['알 수 없다']), forceChoice: true, solution: [`막대가 가장 긴 ${ans}가 ${mx}명으로 가장 많아요.`] }); },
      (c) => { const labels = c.rng.sample(['월', '화', '수', '목', '금'], 4), vals = [0, 1, 2, 3].map(() => c.rng.int(2, 9)); const i = c.rng.int(0, 3); return make(c, { stem: `${labels[i]}요일에 읽은 책은 몇 권인가요?`, figure: Fig.bar(labels, vals, { max: 10, step: 2, unit: '(권)', title: '요일별 읽은 책' }), answer: N(vals[i], '권'), solution: [`${labels[i]}요일 막대의 높이는 $${vals[i]}$ 권이에요.`] }); },
      (c) => { const labels = ['가', '나', '다', '라'], vals = [0, 1, 2, 3].map(() => c.rng.int(3, 12)); const t = vals.reduce((a, b) => a + b, 0); return make(c, { stem: '네 모둠이 모은 재활용품 개수예요. 모두 몇 개인가요?', figure: Fig.bar(labels, vals, { max: 12, step: 2, unit: '(개)', showValues: true, title: '모둠별 재활용품' }), answer: N(t, '개'), solution: [`$${vals.join(' + ')} = ${t}$ (개)`] }); },
      (c) => { const a = c.rng.int(3, 9), b = c.rng.int(3, 9), d = c.rng.int(3, 9); return make(c, { stem: `표를 보고 알맞은 수를 구하세요. 빨강 ${a}명, 파랑 ${b}명, 노랑 ${d}명일 때 조사한 학생은 모두 몇 명인가요?`, answer: N(a + b + d, '명'), solution: [`$${a} + ${b} + ${d} = ${a + b + d}$ (명)`] }); }
    ]
  });
  def({
    key: 'e_linegraph', name: '꺾은선그래프', levels: ['elementary'], match: [/꺾은선그래프/],
    concept: [
      { h: '꺾은선그래프', body: '시간에 따라 변하는 양을 <b>점을 찍어 선분으로 이은</b> 그래프예요. 변화의 정도와 추세를 보기에 좋아요.', fig: () => Fig.lineChart(['1일', '2일', '3일', '4일'], [10, 14, 12, 18], { max: 20, step: 5, unit: '(°C)', title: '기온 변화' }) },
      { h: '그래프 읽기', body: '선이 가파를수록 많이 변한 거예요. 오른쪽 위로 올라가면 증가, 내려가면 감소.' }
    ],
    gens: [
      (c) => { const lb = ['1월', '2월', '3월', '4월', '5월'], v = [0, 1, 2, 3, 4].map(() => c.rng.int(4, 24)); const i = c.rng.int(0, 4); return make(c, { stem: `${lb[i]}의 기온은 몇 $^\\circ\\text{C}$ 인가요?`, figure: Fig.lineChart(lb, v, { max: 25, step: 5, unit: '(°C)', title: '월별 평균 기온' }), answer: N(v[i], '°C'), solution: [`${lb[i]}의 점이 가리키는 값은 $${v[i]}$ 예요.`] }); },
      (c) => { const lb = ['1일', '2일', '3일', '4일', '5일'], v = [0, 1, 2, 3, 4].map(() => c.rng.int(2, 18)); let best = 1, bd = -1; for (let i = 1; i < 5; i++) { const d = Math.abs(v[i] - v[i - 1]); if (d > bd) { bd = d; best = i; } } if (v.map((x, i) => (i ? Math.abs(x - v[i - 1]) : -1)).filter((x) => x === bd).length > 1) return null; return make(c, { stem: '앞 날과 비교하여 변화가 가장 큰 때는 언제인가요?', figure: Fig.lineChart(lb, v, { max: 20, step: 5, title: '식물 키(mm)' }), answer: Tx(`${lb[best - 1]}과 ${lb[best]} 사이`), distract: [1, 2, 3, 4].filter((i) => i !== best).map((i) => `${lb[i - 1]}과 ${lb[i]} 사이`), forceChoice: true, solution: [`선이 가장 가파른 구간은 ${lb[best - 1]}~${lb[best]} 이고 변화량은 $${bd}$ 예요.`] }); },
      (c) => { const lb = ['오전', '정오', '오후', '저녁'], v = [0, 1, 2, 3].map(() => c.rng.int(5, 20)); const mx = Math.max(...v); if (v.filter((x) => x === mx).length > 1) return null; const ans = lb[v.indexOf(mx)]; return make(c, { stem: '기온이 가장 높은 때는 언제인가요?', figure: Fig.lineChart(lb, v, { max: 20, step: 5, unit: '(°C)' }), answer: Tx(ans), distract: lb.filter((x) => x !== ans), forceChoice: true, extras: ['알 수 없다'], solution: [`꺾은선이 가장 높은 점은 ${ans}이에요.`] }); }
    ]
  });
  def({
    key: 'e_average', name: '평균과 가능성', levels: ['elementary'], match: [/평균과 가능성/],
    concept: [
      { h: '평균', body: '자료의 값을 모두 더해 자료의 수로 나눈 값이에요. $\\text{평균} = \\dfrac{\\text{자료의 합}}{\\text{자료의 수}}$. 예: $4, 6, 8$ 의 평균은 $18 \\div 3 = 6$.' },
      { h: '일이 일어날 가능성', body: '가능성은 <b>불가능하다 · 반반이다 · 확실하다</b> 등으로 표현하고, 수로는 $0$ (불가능)부터 $1$ (확실)까지로 나타내요. 동전을 던져 앞면이 나올 가능성은 $\\frac{1}{2}$.' }
    ],
    gens: [
      (c) => { const n = c.rng.int(3, 6); const m = c.rng.int(5, 20); const arr = Array.from({ length: n - 1 }, () => c.rng.int(m - 4, m + 4)); const last = m * n - arr.reduce((a, b) => a + b, 0); if (last < 1) return null; arr.push(last); return make(c, { stem: `다음 자료의 평균을 구하세요. $${c.rng.shuffle(arr).join(', ')}$`, answer: N(m), solution: [`합 $= ${m * n}$, 자료의 수 $= ${n}$ → $${m * n} \\div ${n} = ${m}$`] }); },
      (c) => { const n = c.rng.int(3, 5), m = c.rng.int(60, 90); const total = n * m; return make(c, { stem: `${n}명의 학생의 수학 점수의 평균이 $${m}$ 점이에요. 점수의 합은 몇 점인가요?`, answer: N(total, '점'), solution: [`자료의 합 $= \\text{평균} \\times \\text{자료의 수} = ${m} \\times ${n} = ${total}$`] }); },
      (c) => { const evs = [['동전을 던졌을 때 숫자 면이 나올 가능성', '반반이다'], ['주사위를 한 번 던졌을 때 7이 나올 가능성', '불가능하다'], ['해가 서쪽으로 질 가능성', '확실하다'], ['흰 공만 들어 있는 주머니에서 흰 공을 꺼낼 가능성', '확실하다'], ['주사위를 던졌을 때 짝수가 나올 가능성', '반반이다']]; const [q, a] = c.rng.pick(evs); const opts = ['불가능하다', '반반이다', '확실하다', '~일 것 같다']; return make(c, { stem: `${q}을 말로 나타내면?`, answer: Tx(a), distract: opts.filter((x) => x !== a).concat(['알 수 없다']), forceChoice: true, solution: [`${q}은 ${a}.`] }); },
      (c) => { const w = c.rng.int(1, 5), r = c.rng.int(1, 5), tot = w + r; return make(c, { stem: `주머니에 흰 공 ${w}개와 빨간 공 ${r}개가 들어 있어요. 하나를 꺼낼 때 흰 공일 가능성을 분수로 나타내면?`, answer: Fr(w, tot), solution: [`전체 $${tot}$ 개 중 흰 공 $${w}$ 개 → $${tf(w, tot)}$ ${gcd(w, tot) > 1 ? '= $' + fx(F(w, tot)) + '$' : ''}`] }); }
    ]
  });
  def({
    key: 'e_piegraph', name: '띠그래프와 원그래프', levels: ['elementary'], match: [/여러 가지 그래프/, /띠그래프|원그래프/],
    concept: [
      { h: '띠그래프', body: '전체에 대한 각 부분의 비율을 <b>띠 모양</b>으로 나타낸 그래프예요. 각 항목이 차지하는 칸의 길이가 백분율과 같아요.', fig: () => Fig.band(['한식', '양식', '분식', '기타'], [40, 30, 20, 10]) },
      { h: '원그래프', body: '전체에 대한 각 부분의 비율을 <b>원을 나눈 부채꼴</b>로 나타내요. 백분율의 합은 항상 $100\\%$ 예요.', fig: () => Fig.pie(['한식', '양식', '분식', '기타'], [40, 30, 20, 10], { showPct: true }) },
      { h: '그래프 고르기', body: '비율을 비교하려면 띠·원그래프, 시간에 따른 변화는 꺾은선그래프, 수량 비교는 막대그래프가 알맞아요.' }
    ],
    gens: [
      (c) => { const lb = ['가', '나', '다', '라'], a = c.rng.int(2, 6) * 5, b = c.rng.int(2, 6) * 5, d = c.rng.int(2, 6) * 5, e = 100 - a - b - d; if (e < 5 || e % 5) return null; const vals = [a, b, d, e]; const t = c.rng.pick([100, 200, 300, 400]); const i = c.rng.int(0, 3); return make(c, { stem: `전체 $${t}$ 명을 조사한 결과를 띠그래프로 나타냈어요. '${lb[i]}'를 고른 학생은 몇 명인가요?`, figure: Fig.band(lb, vals), answer: N((t * vals[i]) / 100, '명'), solution: [`$${t} \\times ${tf(vals[i], 100)} = ${(t * vals[i]) / 100}$ (명)`] }); },
      (c) => { const lb = ['국어', '수학', '영어', '과학'], a = c.rng.int(2, 8) * 5, b = c.rng.int(2, 8) * 5, d = c.rng.int(2, 8) * 5, e = 100 - a - b - d; if (e < 5 || e % 5) return null; const vals = [a, b, d, e]; const mx = Math.max(...vals); if (vals.filter((x) => x === mx).length > 1) return null; const ans = lb[vals.indexOf(mx)]; return make(c, { stem: '좋아하는 과목을 조사하여 원그래프로 나타냈어요. 가장 많은 학생이 좋아하는 과목은?', figure: Fig.pie(lb, vals, { showPct: true }), answer: Tx(ans), distract: lb.filter((x) => x !== ans).concat(['알 수 없다']), forceChoice: true, solution: [`비율이 가장 큰 ${ans}($${mx}\\%$)가 가장 많아요.`] }); },
      (c) => { const lb = ['A', 'B', 'C'], a = c.rng.int(2, 8) * 5, b = c.rng.int(2, 8) * 5, e = 100 - a - b; if (e < 10) return null; return make(c, { stem: `원그래프에서 A 는 $${a}\\%$, B 는 $${b}\\%$ 일 때 C 는 몇 %인가요?`, figure: Fig.pie(lb, [a, b, e], {}), answer: N(e, '%'), solution: [`전체는 $100\\%$ 이므로 $100 - ${a} - ${b} = ${e}\\%$`] }); },
      (c) => { const p = c.rng.pick([10, 20, 25, 30, 40, 50]); return make(c, { stem: `원그래프에서 $${p}\\%$ 를 차지하는 부분의 중심각의 크기는 몇 도인가요?`, answer: N(p * 3.6, '°'), solution: [`$360^\\circ \\times ${p / 100} = ${p * 3.6}^\\circ$`] }); }
    ]
  });
  /* ===== 새 문제 틀 (확장 시드 'X…' 에서만) ===== */
  engine.addExt('e_pattern', [
    (c) => { const a = c.rng.int(1, 9), d = c.rng.int(2, 7), n = c.rng.int(6, 12); return make(c, { stem: `$${a}, ${a + d}, ${a + 2 * d}, ${a + 3 * d}, \\dots$ 와 같이 일정한 수만큼 커지는 규칙으로 수를 늘어놓았어요. $${n}$ 번째 수는?`, answer: N(a + (n - 1) * d), solution: [`처음 수 $${a}$, $${d}$ 씩 커지므로 $${a} + ${d} \\times ${n - 1} = ${a + (n - 1) * d}$`] }); },
    (c) => { const a = c.rng.int(1, 5), r = c.rng.pick([2, 3]), n = c.rng.int(4, 6); return make(c, { stem: `$${a}, ${a * r}, ${a * r * r}, ${a * r ** 3}, \\dots$ 와 같이 앞의 수에 $${r}$ 를 곱한 규칙으로 수를 늘어놓았어요. $${n}$ 번째 수는?`, answer: N(a * r ** (n - 1)), solution: [`$${a} \\times ${r}^{${n - 1}} = ${a * r ** (n - 1)}$`] }); },
    (c) => { const a = c.rng.int(1, 6), d = c.rng.int(1, 4), n = c.rng.int(4, 9); const s = (n * (2 * a + (n - 1) * d)) / 2; return make(c, { stem: `$${a}, ${a + d}, ${a + 2 * d}, \\dots$ 와 같이 $${d}$ 씩 커지는 규칙으로 늘어놓은 수의 처음 $${n}$ 개의 합은?`, answer: N(s), solution: [`$${n}$ 번째 수는 $${a + (n - 1) * d}$, 합은 $(${a} + ${a + (n - 1) * d}) \\times ${n} \\div 2 = ${s}$`] }); },
    (c) => { const n = c.rng.int(4, 12), a = c.rng.int(3, 6); return make(c, { stem: `성냥개비로 정사각형을 한 줄로 이어 붙여 만들어요. 정사각형 $1$ 개에 성냥개비 $4$ 개, 한 개씩 늘 때마다 $3$ 개가 더 필요해요. 정사각형을 $${n}$ 개 만들 때 필요한 성냥개비는?`, answer: N(3 * n + 1), solution: [`$4 + 3 \\times ${n - 1} = ${3 * n + 1}$`] }); }
  ]);
  engine.addExt('e_solids', [
    (c) => { const a = c.rng.int(2, 15); return make(c, { stem: `한 모서리의 길이가 $${a}\\text{cm}$ 인 정육면체의 모든 모서리의 길이의 합은 몇 cm 인가요?`, answer: N(12 * a, 'cm'), solution: [`모서리가 $12$ 개이므로 $${a} \\times 12 = ${12 * a}$ (cm)`] }); },
    (c) => { const a = c.rng.int(2, 9), b = c.rng.int(2, 9), h = c.rng.int(2, 9); return make(c, { stem: `가로 $${a}\\text{cm}$, 세로 $${b}\\text{cm}$, 높이 $${h}\\text{cm}$ 인 직육면체의 부피는 몇 $\\text{cm}^3$ 인가요?`, answer: N(a * b * h, 'cm³'), solution: [`$${a} \\times ${b} \\times ${h} = ${a * b * h}$`] }); },
    (c) => { const a = c.rng.int(2, 8), b = c.rng.int(2, 8), h = c.rng.int(2, 8); return make(c, { stem: `가로 $${a}\\text{cm}$, 세로 $${b}\\text{cm}$, 높이 $${h}\\text{cm}$ 인 직육면체의 겉넓이는 몇 $\\text{cm}^2$ 인가요?`, answer: N(2 * (a * b + b * h + h * a), 'cm²'), solution: [`$2 \\times (${a * b} + ${b * h} + ${h * a}) = ${2 * (a * b + b * h + h * a)}$`] }); },
    (c) => { const n = c.rng.int(3, 8), a = c.rng.int(2, 6), h = c.rng.int(2, 9); return make(c, { stem: `밑면이 한 변 $${a}\\text{cm}$ 인 정${n}각형이고 높이가 $${h}\\text{cm}$ 인 ${n}각기둥의 모든 모서리의 길이의 합은 몇 cm 인가요?`, answer: N(2 * n * a + n * h, 'cm'), solution: [`밑면 둘레 $${n * a}$ 가 $2$ 개, 높이 모서리 $${n}$ 개 → $${2 * n * a} + ${n * h} = ${2 * n * a + n * h}$`] }); }
  ]);
  engine.addExt('e_circle', [
    (c) => { const r = c.rng.int(2, 20); return make(c, { stem: `지름이 $${2 * r}\\text{cm}$ 인 원의 반지름은 몇 cm 인가요?`, answer: N(r, 'cm'), solution: [`$${2 * r} \\div 2 = ${r}$`] }); },
    (c) => { const d = c.rng.int(2, 20); return make(c, { stem: `지름이 $${d}\\text{cm}$ 인 원의 둘레는 몇 cm 인가요? (원주율은 $3.14$)`, answer: D(Math.round(d * 314) / 100, 2, 'cm'), solution: [`$${d} \\times 3.14 = ${Math.round(d * 314) / 100}$`] }); },
    (c) => { const r = c.rng.int(2, 15); return make(c, { stem: `반지름이 $${r}\\text{cm}$ 인 원의 둘레는 몇 cm 인가요? (원주율은 $3.14$)`, answer: D(Math.round(628 * r) / 100, 2, 'cm'), solution: [`$${r} \\times 2 \\times 3.14 = ${Math.round(628 * r) / 100}$`] }); }
  ]);
  /* ===== 새 문제 틀 2차 (확장 시드 'X…') ===== */
  engine.addExt('e_circle_area', [
    (c) => { const r = c.rng.int(2, 15); return make(c, { stem: `반지름이 $${r}\\text{cm}$ 인 원의 넓이는 몇 $\\text{cm}^2$ 인가요? (원주율은 $3.14$)`, answer: D(Math.round(314 * r * r) / 100, 2, 'cm²'), solution: [`$${r} \\times ${r} \\times 3.14 = ${Math.round(314 * r * r) / 100}$`] }); },
    (c) => { const r = c.rng.int(2, 12); return make(c, { stem: `반지름이 $${r}\\text{cm}$ 인 원의 넓이는 몇 $\\text{cm}^2$ 인가요? (원주율은 $3.14$)`, answer: D(Math.round(314 * r * r) / 100, 2, 'cm²'), solution: [`$${r} \\times ${r} \\times 3.14 = ${Math.round(314 * r * r) / 100}$`] }); },
    (c) => { const d = 2 * c.rng.int(2, 10); return make(c, { stem: `지름이 $${d}\\text{cm}$ 인 원의 넓이는 몇 $\\text{cm}^2$ 인가요? (원주율은 $3.14$)`, answer: D(Math.round(314 * (d / 2) ** 2) / 100, 2, 'cm²'), solution: [`반지름 $${d / 2}$ → $${d / 2} \\times ${d / 2} \\times 3.14 = ${Math.round(314 * (d / 2) ** 2) / 100}$`] }); }
  ]);
  engine.addExt('e_quadrilateral', [
    (c) => { const a = c.rng.int(2, 15), b = c.rng.int(2, 15); return make(c, { stem: `가로가 $${a}\\text{cm}$, 세로가 $${b}\\text{cm}$ 인 직사각형의 넓이는 몇 $\\text{cm}^2$ 인가요?`, answer: N(a * b, 'cm²'), solution: [`$${a} \\times ${b} = ${a * b}$`] }); },
    (c) => { const a = c.rng.int(2, 20); return make(c, { stem: `한 변이 $${a}\\text{cm}$ 인 정사각형의 둘레는 몇 cm 인가요?`, answer: N(4 * a, 'cm'), solution: [`$${a} \\times 4 = ${4 * a}$`] }); },
    (c) => { const a = c.rng.int(3, 16), h = c.rng.int(2, 12); return make(c, { stem: `밑변이 $${a}\\text{cm}$, 높이가 $${h}\\text{cm}$ 인 평행사변형의 넓이는 몇 $\\text{cm}^2$ 인가요?`, answer: N(a * h, 'cm²'), solution: [`$${a} \\times ${h} = ${a * h}$`] }); },
    (c) => { const a = c.rng.int(2, 10), b = c.rng.int(a + 1, 16), h = c.rng.int(2, 10); const v = ((a + b) * h) / 2; return make(c, { stem: `윗변이 $${a}\\text{cm}$, 아랫변이 $${b}\\text{cm}$, 높이가 $${h}\\text{cm}$ 인 사다리꼴의 넓이는 몇 $\\text{cm}^2$ 인가요?`, answer: Fr(v * 2, 2, 'cm²'), solution: [`$(${a} + ${b}) \\times ${h} \\div 2 = ${v}$`] }); },
    (c) => { const a = c.rng.int(2, 12) * 2, b = c.rng.int(2, 12); return make(c, { stem: `두 대각선의 길이가 $${a}\\text{cm}$, $${b}\\text{cm}$ 인 마름모의 넓이는 몇 $\\text{cm}^2$ 인가요?`, answer: Fr(a * b, 2, 'cm²'), solution: [`$${a} \\times ${b} \\div 2 = ${(a * b) / 2}$`] }); }
  ]);
  engine.addExt('e_transform', [
    (c) => { const n = c.rng.int(3, 8); return make(c, { stem: `정${n}각형의 대칭축은 모두 몇 개인가요?`, answer: N(n, '개'), solution: [`정${n}각형은 대칭축이 $${n}$ 개예요`] }); },
    (c) => { const n = c.rng.pick([3, 4, 5, 6, 8, 9, 10, 12]); return make(c, { stem: `정${n}각형의 한 외각의 크기는 몇 도인가요?`, answer: N(360 / n, '°'), solution: [`$360 \\div ${n} = ${360 / n}$`] }); },
    (c) => { const a = c.rng.int(-6, 9), b = c.rng.int(-6, 9), p = c.rng.int(1, 6); return make(c, { stem: `점 $(${a}, ${b})$ 를 $x$ 축의 방향으로 $${p}$ 만큼 평행이동한 점의 $x$ 좌표는?`, answer: N(a + p), solution: [`$${a} + ${p} = ${a + p}$`] }); }
  ]);
  engine.addExt('e_round_solids', [
    (c) => { const r = c.rng.int(2, 12), h = c.rng.int(2, 12); return make(c, { stem: `밑면의 반지름이 $${r}\\text{cm}$, 높이가 $${h}\\text{cm}$ 인 원기둥의 옆면의 넓이는 몇 $\\text{cm}^2$ 인가요? (원주율은 $3.14$)`, answer: D(Math.round(628 * r * h) / 100, 2, 'cm²'), solution: [`옆면은 가로 $2 \\times 3.14 \\times ${r}$, 세로 $${h}$ 인 직사각형 → $${Math.round(628 * r * h) / 100}$`] }); },
    (c) => { const r = c.rng.int(2, 15); return make(c, { stem: `밑면의 반지름이 $${r}\\text{cm}$ 인 원기둥의 밑면의 둘레는 몇 cm 인가요? (원주율은 $3.14$)`, answer: D(Math.round(628 * r) / 100, 2, 'cm'), solution: [`$2 \\times 3.14 \\times ${r} = ${Math.round(628 * r) / 100}$`] }); },
    (c) => { const r = c.rng.int(2, 15); return make(c, { stem: `반지름이 $${r}\\text{cm}$ 인 구의 지름은 몇 cm 인가요?`, answer: N(2 * r, 'cm'), solution: [`$${r} \\times 2 = ${2 * r}$`] }); }
  ]);
  /* ===== 국어 독해형 함정 문제 (확장 시드 'X…'): 잘못 계산·비교 방향·이상/미만·양끝 포함·연속 증감·평균 변화 ===== */
  const NAMES = ['철수', '영희', '민수', '지혜', '준호', '서아', '하나', '다미'];
  const names3 = (c) => { const a = c.rng.int(0, NAMES.length - 1); let b = a, d = a; while (b === a) b = c.rng.int(0, NAMES.length - 1); while (d === a || d === b) d = c.rng.int(0, NAMES.length - 1); return [NAMES[a], NAMES[b], NAMES[d]]; };
  engine.addExt('e_mixed_calc', [
    (c) => { const a = c.rng.int(3, 15), b = c.rng.int(2, 9); return make(c, { stem: `어떤 수에 $${b}$ 를 더해야 할 것을 잘못하여 곱했더니 $${a * b}$ 가 되었습니다. 바르게 계산한 값은 얼마인가요?`, answer: N(a + b), solution: [`어떤 수를 $□$ 라 하면 $□ \\times ${b} = ${a * b}$ 이므로 $□ = ${a * b} \\div ${b} = ${a}$`, `바르게 계산하면 $${a} + ${b} = ${a + b}$`] }); },
    (c) => { const b = c.rng.int(3, 20), a = c.rng.int(b + 1, 60); return make(c, { stem: `어떤 수에서 $${b}$ 를 빼야 할 것을 잘못하여 더했더니 $${a + b}$ 가 되었습니다. 바르게 계산한 값은 얼마인가요?`, answer: N(a - b), solution: [`어떤 수를 $□$ 라 하면 $□ + ${b} = ${a + b}$ 이므로 $□ = ${a}$`, `바르게 계산하면 $${a} - ${b} = ${a - b}$`] }); },
    (c) => { const b = c.rng.int(2, 9), k = c.rng.int(2, 12); return make(c, { stem: `어떤 수를 $${b}$ 로 나누어야 할 것을 잘못하여 곱했더니 $${b * b * k}$ 가 되었습니다. 바르게 계산한 값은 얼마인가요?`, answer: N(k), solution: [`어떤 수를 $□$ 라 하면 $□ \\times ${b} = ${b * b * k}$ 이므로 $□ = ${b * k}$`, `바르게 계산하면 $${b * k} \\div ${b} = ${k}$`] }); }
  ], 3, 2);
  engine.addExt('e_addsub', [
    (c) => { const [p] = names3(c), a = c.rng.int(3, 12), b = c.rng.int(3, 12), d = c.rng.int(2, 9), e = c.rng.int(1, d - 1); return make(c, { stem: `${p}는 사과 $${a}$ 개, 배 $${b}$ 개, 귤 $${d}$ 개를 샀습니다. 그중 귤 $${e}$ 개를 먹었다면 ${p}에게 남은 과일은 모두 몇 개인가요?`, answer: N(a + b + d - e, '개'), solution: [`산 과일은 모두 $${a} + ${b} + ${d} = ${a + b + d}$ 개`, `먹은 $${e}$ 개를 빼면 $${a + b + d} - ${e} = ${a + b + d - e}$ 개`] }); },
    (c) => { const [p, q, r] = names3(c), x = c.rng.int(2, 9), y = c.rng.int(2, 9), m = c.rng.int(y + 1, 30); return make(c, { stem: `${p}는 ${q}보다 구슬이 $${x}$ 개 더 많고, ${q}는 ${r}보다 구슬이 $${y}$ 개 더 적습니다. ${r}의 구슬이 $${m}$ 개일 때 ${p}의 구슬은 몇 개인가요?`, answer: N(m - y + x, '개'), solution: [`${q}는 ${r}보다 $${y}$ 개 적으므로 $${m} - ${y} = ${m - y}$ 개`, `${p}는 ${q}보다 $${x}$ 개 많으므로 $${m - y} + ${x} = ${m - y + x}$ 개`] }); }
  ], 3, 2);
  engine.addExt('e_pattern', [
    (c) => { const d = c.rng.int(2, 8), k = c.rng.int(3, 15); return make(c, { stem: `길이가 $${d * k}\\text{m}$ 인 길의 처음과 끝에도 나무를 심어 $${d}\\text{m}$ 간격으로 한쪽에만 심으려고 합니다. 필요한 나무는 모두 몇 그루인가요?`, answer: N(k + 1, '그루'), solution: [`간격의 수는 $${d * k} \\div ${d} = ${k}$ 개`, `양 끝에도 심으므로 나무는 간격 수보다 $1$ 그루 많은 $${k + 1}$ 그루`] }); },
    (c) => { const d = c.rng.int(2, 8), k = c.rng.int(3, 15); return make(c, { stem: `둘레가 $${d * k}\\text{m}$ 인 원 모양의 연못 둘레에 $${d}\\text{m}$ 간격으로 나무를 한 그루씩 심으려고 합니다. 필요한 나무는 모두 몇 그루인가요?`, answer: N(k, '그루'), solution: [`원 모양에서는 처음과 끝이 만나므로 나무 수와 간격 수가 같아요`, `$${d * k} \\div ${d} = ${k}$ 그루`] }); }
  ], 3, 2);
  engine.addExt('e_range', [
    (c) => { const a = c.rng.int(3, 40), b = c.rng.int(a + 3, a + 25), lc = c.rng.int(0, 1), uc = c.rng.int(0, 1); const n = b - a - 1 + lc + uc; return make(c, { stem: `$${a}$ ${lc ? '이상' : '초과'} $${b}$ ${uc ? '이하' : '미만'}인 자연수는 모두 몇 개인가요?`, answer: N(n, '개'), solution: [`$${a}$ ${lc ? '이상이므로 ' + a + ' 을 포함' : '초과이므로 ' + a + ' 은 제외'}하고, $${b}$ ${uc ? '이하이므로 ' + b + ' 을 포함' : '미만이므로 ' + b + ' 은 제외'}해요`, `$${b} - ${a} - 1${lc ? ' + 1' : ''}${uc ? ' + 1' : ''} = ${n}$ 개`] }); }
  ], 3, 2);
  engine.addExt('e_ratio', [
    (c) => { const p = c.rng.pick([10, 20, 30, 40, 50]), P = 100 * c.rng.int(5, 90); const v = (P * (10000 - p * p)) / 10000; return make(c, { stem: `원래 가격이 $${P}$ 원인 물건의 가격을 $${p}\\%$ 올렸다가 다시 $${p}\\%$ 내렸습니다. 지금 가격은 몇 원인가요?`, answer: N(v, '원'), solution: [`$${p}\\%$ 올린 가격: $${P} \\times ${(100 + p) / 100} = ${(P * (100 + p)) / 100}$ 원`, `올린 가격에서 $${p}\\%$ 내리면 $${(P * (100 + p)) / 100} \\times ${(100 - p) / 100} = ${v}$ 원 (원래 가격보다 낮아요)`] }); },
    (c) => { const P = 100 * c.rng.int(10, 90), q = c.rng.pick([10, 20, 30, 40, 50]), r = c.rng.pick([10, 20, 30]); const v = (P * (100 - q) * (100 - r)) / 10000; return make(c, { stem: `정가가 $${P}$ 원인 물건을 $${q}\\%$ 할인한 뒤, 그 가격에서 다시 $${r}\\%$ 추가 할인했습니다. 최종 가격은 몇 원인가요?`, answer: N(v, '원'), solution: [`$${q}\\%$ 할인: $${P} \\times ${(100 - q) / 100} = ${(P * (100 - q)) / 100}$ 원`, `이 가격에서 $${r}\\%$ 더 할인: $${(P * (100 - q)) / 100} \\times ${(100 - r) / 100} = ${v}$ 원 ($${q + r}\\%$ 한 번에 할인한 것과 달라요)`] }); }
  ], 3, 2);
  engine.addExt('e_average', [
    (c) => { const n = c.rng.int(3, 8), a = c.rng.int(60, 90), x = c.rng.int(50, 100), tot = a * n + x; if (tot % (n + 1)) return null; const b = tot / (n + 1); return make(c, { stem: `학생 $${n}$ 명의 수학 평균이 $${a}$ 점이었습니다. 한 명이 더 시험을 보아 $${n + 1}$ 명의 평균이 $${b}$ 점이 되었다면, 나중에 시험을 본 학생의 점수는 몇 점인가요?`, answer: N(x, '점'), solution: [`처음 $${n}$ 명의 총점: $${a} \\times ${n} = ${a * n}$ 점`, `$${n + 1}$ 명의 총점: $${b} \\times ${n + 1} = ${b * (n + 1)}$ 점`, `나중에 본 학생: $${b * (n + 1)} - ${a * n} = ${x}$ 점`] }); }
  ], 3, 2);
  /* ===== 3세대 문장형·창의 문제 (시드 'Z…'): 여러 단계 문장제·올림/버림·거꾸로 풀기·세어 보기·규칙 찾기 ===== */
  const gcdN = (a, b) => (b ? gcdN(b, a % b) : a);
  engine.addExt('e_addsub', [
    (c) => { const [p] = names3(c); for (let t = 0; t < 40; t++) { const a = c.rng.int(4, 12), b = c.rng.int(3, 9), d = c.rng.int(2, 6), cc = c.rng.int(2, a * b - d); if ((a * b - cc) % d === 0 && (a * b - cc) / d >= 2) return make(c, { stem: `${p}는 한 상자에 $${a}$ 개씩 들어 있는 과자를 $${b}$ 상자 샀습니다. 그중 $${cc}$ 개를 동생에게 주고, 남은 과자를 $${d}$ 명이 똑같이 나누어 먹으려고 합니다. 한 명이 먹을 수 있는 과자는 몇 개인가요?`, answer: N((a * b - cc) / d, '개'), solution: [`산 과자는 모두 $${a} \\times ${b} = ${a * b}$ 개`, `동생에게 준 뒤 남은 과자는 $${a * b} - ${cc} = ${a * b - cc}$ 개`, `$${d}$ 명이 나누면 한 명이 $${a * b - cc} \\div ${d} = ${(a * b - cc) / d}$ 개`] }); } return null; },
    (c) => { const [p] = names3(c), a = c.rng.int(2, 9) * 100, b = c.rng.int(2, 6), cc = c.rng.int(2, 9) * 100, d = c.rng.int(1, 5), tot = a * b + cc * d, e = Math.ceil((tot + 1) / 1000) * 1000; return make(c, { stem: `${p}는 한 자루에 $${a}$ 원인 연필 $${b}$ 자루와 한 개에 $${cc}$ 원인 지우개 $${d}$ 개를 사고 $${e}$ 원을 냈습니다. 거스름돈은 얼마인가요?`, answer: N(e - tot, '원'), solution: [`연필값 $${a} \\times ${b} = ${a * b}$ 원, 지우개값 $${cc} \\times ${d} = ${cc * d}$ 원`, `내야 할 돈은 모두 $${tot}$ 원이므로 거스름돈은 $${e} - ${tot} = ${e - tot}$ 원`] }); }
  ], 3, 3);
  engine.addExt('e_div', [
    (c) => { const k = c.rng.int(4, 9), m = c.rng.int(3, 12), r = c.rng.int(1, k - 1), n = k * m + r; return make(c, { stem: `${n}명의 학생이 버스를 타고 현장학습을 가려고 합니다. 버스 한 대에는 $${k}$ 명까지 탈 수 있을 때, 필요한 버스는 최소 몇 대인가요?`, answer: N(m + 1, '대'), solution: [`$${n} \\div ${k} = ${m} \\cdots ${r}$ 이므로 $${m}$ 대에 타고 $${r}$ 명이 남아요`, `남은 학생도 타야 하므로 버스는 $${m} + 1 = ${m + 1}$ 대`] }); },
    (c) => { const k = c.rng.int(4, 9), m = c.rng.int(3, 12), r = c.rng.int(1, k - 1), n = k * m + r; return make(c, { stem: `사탕이 모두 $${n}$ 개 있습니다. 한 봉지에 $${k}$ 개씩 가득 채워 담아 판다면, 봉지에 담지 못하고 남는 사탕은 몇 개인가요?`, answer: N(r, '개'), solution: [`$${n} \\div ${k} = ${m} \\cdots ${r}$`, `가득 채운 봉지가 $${m}$ 개이고 남는 사탕은 $${r}$ 개`] }); }
  ], 3, 3);
  engine.addExt('e_clock', [
    (c) => { const h1 = c.rng.int(6, 11), m1 = c.rng.int(0, 11) * 5, h2 = c.rng.int(1, 6), m2 = c.rng.int(0, 11) * 5, v = (h2 + 12) * 60 + m2 - (h1 * 60 + m1); return make(c, { stem: `기차가 오전 $${h1}$ 시 $${m1}$ 분에 출발하여 오후 $${h2}$ 시 $${m2}$ 분에 도착했습니다. 이 기차가 달린 시간은 모두 몇 분인가요?`, answer: N(v, '분'), solution: [`오후 $${h2}$ 시는 $${h2 + 12}$ 시로 바꿔서 계산해요`, `$(${h2 + 12} \\times 60 + ${m2}) - (${h1} \\times 60 + ${m1}) = ${v}$ 분`] }); }
  ], 3, 3);
  engine.addExt('e_frac_mult', [
    (c) => { const x = c.rng.int(3, 5), y = c.rng.int(3, 5), T = x * y * c.rng.int(3, 8); const left = (T * (x - 1)) / x, rem = (left * (y - 1)) / y; return make(c, { stem: `동화책 한 권이 모두 $${T}$ 쪽입니다. 어제는 전체의 $\\frac{1}{${x}}$ 을 읽고, 오늘은 남은 쪽의 $\\frac{1}{${y}}$ 을 읽었습니다. 아직 읽지 않은 쪽은 몇 쪽인가요?`, answer: N(rem, '쪽'), solution: [`어제 읽은 쪽: $${T} \\times \\frac{1}{${x}} = ${T / x}$ 쪽, 남은 쪽: $${T} - ${T / x} = ${left}$ 쪽`, `오늘 읽은 쪽: $${left} \\times \\frac{1}{${y}} = ${left / y}$ 쪽`, `아직 읽지 않은 쪽: $${left} - ${left / y} = ${rem}$ 쪽`] }); }
  ], 3, 3);
  engine.addExt('e_ratio', [
    (c) => { const [p] = names3(c); for (let t = 0; t < 40; t++) { const a = c.rng.pick([20, 25, 30, 35, 40, 45, 60, 65, 70, 75]), n = c.rng.int(4, 15) * 10; if ((n * a) % 100 === 0) return make(c, { stem: `${p}네 반 학생은 모두 $${n}$ 명이고, 그중 남학생이 차지하는 비율이 $${a}\\%$ 입니다. 이 반의 여학생은 몇 명인가요?`, answer: N((n * (100 - a)) / 100, '명'), solution: [`남학생은 $${n} \\times \\frac{${a}}{100} = ${(n * a) / 100}$ 명`, `여학생은 전체에서 남학생을 뺀 $${n} - ${(n * a) / 100} = ${(n * (100 - a)) / 100}$ 명`] }); } return null; }
  ], 3, 3);
  engine.addExt('e_average', [
    (c) => { const a = c.rng.int(70, 92), k = c.rng.int(60, 100), m = c.rng.int(60, 100), v = a * 3 - k - m; if (v < 40 || v > 100) return null; return make(c, { stem: `${names3(c)[0]}의 국어, 수학, 영어 세 과목의 평균 점수는 $${a}$ 점입니다. 국어가 $${k}$ 점, 수학이 $${m}$ 점일 때 영어는 몇 점인가요?`, answer: N(v, '점'), solution: [`세 과목의 합계는 $${a} \\times 3 = ${a * 3}$ 점`, `영어는 $${a * 3} - ${k} - ${m} = ${v}$ 점`] }); }
  ], 3, 3);
  engine.addExt('e_factors', [
    (c) => { const g = c.rng.int(2, 9), x = c.rng.int(2, 6), y = c.rng.int(2, 6); if (x === y || gcdN(x, y) !== 1) return null; const a = g * x, b = g * y; return make(c, { stem: `사탕 $${a}$ 개와 초콜릿 $${b}$ 개를 남김없이 똑같이 나누어, 최대한 많은 친구에게 주려고 합니다. 몇 명에게 줄 수 있나요?`, answer: N(g, '명'), solution: [`친구 수는 $${a}$ 와 $${b}$ 의 공약수 중 가장 큰 수, 즉 최대공약수예요`, `$${a}$ 와 $${b}$ 의 최대공약수는 $${g}$ 이므로 $${g}$ 명`], cat: 4 }); },
    (c) => { const g = c.rng.int(1, 4), x = c.rng.int(2, 6), y = c.rng.int(2, 6); if (x === y || gcdN(x, y) !== 1) return null; const a = g * x, b = g * y, l = g * x * y; return make(c, { stem: `$${a}$ 분마다 출발하는 버스와 $${b}$ 분마다 출발하는 버스가 지금 동시에 출발했습니다. 두 버스가 처음으로 다시 동시에 출발하는 것은 지금부터 몇 분 뒤인가요?`, answer: N(l, '분'), solution: [`동시에 출발하는 때는 $${a}$ 와 $${b}$ 의 공배수 중 가장 작은 수, 즉 최소공배수예요`, `$${a}$ 와 $${b}$ 의 최소공배수는 $${l}$ 이므로 $${l}$ 분 뒤`], cat: 4 }); }
  ], 3, 3);
  engine.addExt('e_pattern', [
    (c) => { const n = c.rng.int(6, 30); return make(c, { stem: `성냥개비로 정삼각형을 한 줄로 이어 붙여 만듭니다. 정삼각형 1개를 만들 때는 성냥개비 3개, 2개를 만들 때는 5개, 3개를 만들 때는 7개가 필요합니다. 정삼각형을 $${n}$ 개 만들려면 성냥개비는 모두 몇 개 필요한가요?`, answer: N(2 * n + 1, '개'), solution: [`정삼각형이 1개 늘 때마다 성냥개비는 $2$ 개씩 늘어요`, `$${n}$ 개를 만들 때: $3 + 2 \\times (${n} - 1) = ${2 * n + 1}$ 개`], cat: 4 }); },
    (c) => { const n = c.rng.int(5, 30); return make(c, { stem: `${n}명이 모두 서로 한 번씩 악수를 합니다. 악수는 모두 몇 번 하게 되나요?`, answer: N((n * (n - 1)) / 2, '번'), solution: [`한 사람이 나머지 $${n - 1}$ 명과 악수하므로 $${n} \\times ${n - 1}$ 번인데, 같은 악수를 두 번 센 것이에요`, `$${n} \\times ${n - 1} \\div 2 = ${(n * (n - 1)) / 2}$ 번`], cat: 4 }); },
    (c) => { const n = c.rng.int(5, 40); return make(c, { stem: `${n}개 팀이 토너먼트 방식(경기에서 진 팀은 탈락)으로 우승팀을 가립니다. 우승팀이 정해질 때까지 치러야 하는 경기는 모두 몇 번인가요?`, answer: N(n - 1, '번'), solution: [`경기를 한 번 할 때마다 한 팀씩 탈락해요`, `우승팀 하나만 남으려면 $${n} - 1 = ${n - 1}$ 팀이 탈락해야 하므로 경기는 $${n - 1}$ 번`], cat: 4 }); },
    (c) => { const a = c.rng.int(2, 5), b = c.rng.int(3, 7), n = c.rng.int(30, 100); if (a === b || gcdN(a, b) !== 1) return null; let v = 0; for (let i = 1; i <= n; i++) if (i % a && i % b) v++; return make(c, { stem: `1부터 $${n}$ 까지의 자연수 중에서 $${a}$ 의 배수도 $${b}$ 의 배수도 아닌 수는 모두 몇 개인가요?`, answer: N(v, '개'), solution: [`$${a}$ 의 배수는 $${Math.floor(n / a)}$ 개, $${b}$ 의 배수는 $${Math.floor(n / b)}$ 개, 둘 다의 배수(${a * b}의 배수)는 $${Math.floor(n / (a * b))}$ 개`, `배수인 수는 $${Math.floor(n / a)} + ${Math.floor(n / b)} - ${Math.floor(n / (a * b))} = ${Math.floor(n / a) + Math.floor(n / b) - Math.floor(n / (a * b))}$ 개이므로 $${n} - ${Math.floor(n / a) + Math.floor(n / b) - Math.floor(n / (a * b))} = ${v}$ 개`], cat: 4 }); },
    (c) => { const a = c.rng.int(2, 6), b = c.rng.int(2, 9), cc = c.rng.int(2, 9), x = c.rng.int(2, 15), d = (a * x + b) / cc; if (!Number.isInteger(d) || d < 2) return null; return make(c, { stem: `어떤 수에 $${a}$ 를 곱하고 $${b}$ 를 더한 다음 $${cc}$ 로 나누었더니 $${d}$ 가 되었습니다. 어떤 수는 얼마인가요?`, answer: N(x), solution: [`거꾸로 계산해요: $${d} \\times ${cc} = ${d * cc}$`, `$${d * cc} - ${b} = ${d * cc - b}$`, `$${d * cc - b} \\div ${a} = ${x}$`], cat: 4 }); },
    (c) => { const s = c.rng.int(5, 14); let n = 0; for (let t = 1; t <= 9; t++) { const u = s - t; if (u >= 0 && u <= 9 && t > u) n++; } if (!n) return null; return make(c, { stem: `십의 자리 숫자가 일의 자리 숫자보다 크고, 두 숫자의 합이 $${s}$ 인 두 자리 수는 모두 몇 개인가요?`, answer: N(n, '개'), solution: [`십의 자리 숫자를 $t$, 일의 자리 숫자를 $u$ 라 하면 $t + u = ${s}$, $t > u$`, `조건에 맞는 $(t, u)$ 를 하나씩 찾으면 모두 $${n}$ 개`], cat: 4 }); },
    (c) => { const n = c.rng.int(2, 6); let v = 0; for (let k = 1; k <= n; k++) v += k * k; return make(c, { stem: `가로와 세로가 각각 $${n}$ 칸인 정사각형 모양의 격자판이 있습니다. 이 격자판에서 찾을 수 있는 크기가 다른 모든 정사각형의 개수는 모두 몇 개인가요?`, answer: N(v, '개'), solution: [`한 변이 $k$ 칸인 정사각형은 $(${n} - k + 1)^2$ 개예요`, `$k = 1, 2, \\dots, ${n}$ 일 때를 모두 더하면 $${v}$ 개`], cat: 4 }); }
  ], 3, 3);
  /* ===== 4세대 문장형 문제 (시드 'W…'): 읽고 알맞은 계산을 골라야 하는 문장제 — 나이 차·양끝 포함·울타리 한 바퀴·비례배분 등 ===== */
  engine.addExt('e_decimal_addsub', [
    (c) => { const [p] = names3(c), A = c.rng.int(40, 120), B = c.rng.int(5, A - 5), tot = 2 * A - B; return make(c, { stem: `${p}네 집에서 어제 물을 $${(A / 10).toFixed(1)}$ L 사용했고, 오늘은 어제보다 $${(B / 10).toFixed(1)}$ L 더 적게 사용했습니다. 어제와 오늘 이틀 동안 사용한 물은 모두 몇 L인가요?`, answer: D(tot / 10, 1, 'L'), solution: [`오늘 사용한 물은 $${(A / 10).toFixed(1)} - ${(B / 10).toFixed(1)} = ${((A - B) / 10).toFixed(1)}$ L`, `이틀 동안은 $${(A / 10).toFixed(1)} + ${((A - B) / 10).toFixed(1)} = ${(tot / 10).toFixed(1)}$ L`] }); }
  ], 3, 4);
  engine.addExt('e_decimal_mult', [
    (c) => { const pr = c.rng.int(5, 30) * 100, L = c.rng.int(11, 49), cost = (pr * L) / 10; return make(c, { stem: `리본 1m 의 값이 $${pr}$ 원입니다. 이 리본을 $${(L / 10).toFixed(1)}$ m 사면 값은 모두 얼마인가요?`, answer: N(cost, '원'), solution: [`$${pr} \\times ${(L / 10).toFixed(1)} = ${cost}$ 원`] }); }
  ], 3, 4);
  engine.addExt('e_frac_addsub', [
    (c) => { const d = c.rng.int(6, 12), x = c.rng.int(1, 3), y = c.rng.int(1, 3); if (x + y >= d - 1) return null; const [p, q] = names3(c); return make(c, { stem: `피자 한 판을 똑같이 $${d}$ 조각으로 나누었습니다. ${p}가 $${x}$ 조각, ${q}가 $${y}$ 조각을 먹었다면 남은 피자는 한 판의 몇 분의 몇인가요?`, answer: Fr(d - x - y, d), solution: [`먹은 조각은 모두 $${x} + ${y} = ${x + y}$ 조각이므로 남은 조각은 $${d} - ${x + y} = ${d - x - y}$ 조각`, `한 판이 $${d}$ 조각이므로 $\\frac{${d - x - y}}{${d}}$`] }); }
  ], 3, 4);
  engine.addExt('e_measure', [
    (c) => { const a = c.rng.int(2, 9), b = c.rng.int(5, 95), k = c.rng.int(2, 9); if ((100 * a + b) % k) return null; return make(c, { stem: `끈의 길이가 $${a}$ m $${b}$ cm 입니다. 이 끈을 똑같은 길이로 $${k}$ 도막이 되게 자르면 한 도막의 길이는 몇 cm인가요?`, answer: N((100 * a + b) / k, 'cm'), solution: [`$${a}$ m $${b}$ cm 는 $${100 * a + b}$ cm 로 단위를 맞춰요`, `$${100 * a + b} \\div ${k} = ${(100 * a + b) / k}$ cm`] }); }
  ], 3, 4);
  engine.addExt('e_mult', [
    (c) => { const a = c.rng.int(5, 9), b = c.rng.int(4, 9), d = c.rng.int(4, 8), cc = c.rng.int(1, 30); if ((a * b + cc) % d) return null; return make(c, { stem: `학생들이 한 줄에 $${a}$ 명씩 $${b}$ 줄로 서 있습니다. 여기에 $${cc}$ 명이 더 와서 모두 한 줄에 $${d}$ 명씩 다시 설 때, 줄은 모두 몇 줄이 되나요?`, answer: N((a * b + cc) / d, '줄'), solution: [`처음 학생은 $${a} \\times ${b} = ${a * b}$ 명, 더 와서 모두 $${a * b + cc}$ 명`, `한 줄에 $${d}$ 명씩 서면 $${a * b + cc} \\div ${d} = ${(a * b + cc) / d}$ 줄`] }); }
  ], 3, 4);
  engine.addExt('e_addsub', [
    (c) => { const [p] = names3(c), a = c.rng.int(38, 50), b = c.rng.int(20, 30), cc = c.rng.int(3, 12); if (b === cc) return null; return make(c, { stem: `${p}의 아버지는 $${a}$ 세입니다. ${p}는 아버지보다 $${b}$ 세 어리고, ${p}의 어머니는 아버지보다 $${cc}$ 세 어립니다. ${p}와 어머니의 나이는 몇 살 차이인가요?`, answer: N(Math.abs(b - cc), '살'), solution: [`${p}는 $${a} - ${b} = ${a - b}$ 세, 어머니는 $${a} - ${cc} = ${a - cc}$ 세`, `나이 차는 $${a - cc} - ${a - b} = ${Math.abs(b - cc)}$ 살`] }); }
  ], 3, 4);
  engine.addExt('e_range', [
    (c) => { const k = c.rng.int(4, 12), n = c.rng.int(2 * k + 1, 9 * k), m = Math.ceil(n / k); if (n % k === 0) return null; return make(c, { stem: `연필을 낱개로는 팔지 않고 $${k}$ 자루씩 묶어서만 파는 가게가 있습니다. 연필이 $${n}$ 자루 필요할 때, 최소 몇 묶음을 사야 하나요?`, answer: N(m, '묶음'), solution: [`$${n} \\div ${k} = ${Math.floor(n / k)} \\cdots ${n % k}$ 이므로 $${Math.floor(n / k)}$ 묶음으로는 부족해요`, `부족한 만큼 한 묶음을 더 사야 하므로 $${m}$ 묶음`] }); }
  ], 3, 4);
  engine.addExt('e_clock', [
    (c) => { const [p] = names3(c), d1 = c.rng.int(1, 12), d2 = c.rng.int(d1 + 4, 28); return make(c, { stem: `${p}는 12월 $${d1}$ 일부터 12월 $${d2}$ 일까지 매일 문제집을 한 쪽씩 풀었습니다. 문제집을 푼 날은 모두 며칠인가요? (시작한 날과 끝낸 날도 포함해요)`, answer: N(d2 - d1 + 1, '일'), solution: [`$${d2} - ${d1} = ${d2 - d1}$ 이지만 시작한 날도 세어야 해요`, `$${d2 - d1} + 1 = ${d2 - d1 + 1}$ 일`] }); }
  ], 3, 4);
  engine.addExt('e_ratio', [
    (c) => { const [p, q] = names3(c), a = c.rng.int(2, 5), b = c.rng.int(2, 6), k = c.rng.int(2, 9); if (a === b) return null; return make(c, { stem: `사탕 $${(a + b) * k}$ 개를 ${p}와 ${q}가 $${a} : ${b}$ 로 나누어 가졌습니다. ${q}가 가진 사탕은 몇 개인가요?`, answer: N(b * k, '개'), solution: [`전체를 $${a} + ${b} = ${a + b}$ 로 나누면 한 몫은 $${(a + b) * k} \\div ${a + b} = ${k}$ 개`, `${q}의 몫은 $${b}$ 이므로 $${k} \\times ${b} = ${b * k}$ 개`] }); }
  ], 3, 4);
  engine.addExt('e_proportion', [
    (c) => { const m = c.rng.int(2, 6), n = c.rng.int(3, 20), p = c.rng.int(4, 15); return make(c, { stem: `어떤 프린터는 $${m}$ 분 동안 $${p * m}$ 장을 인쇄합니다. 같은 빠르기로 $${n}$ 분 동안 인쇄하면 모두 몇 장을 인쇄하나요?`, answer: N(p * n, '장'), solution: [`1분에 인쇄하는 장수는 $${p * m} \\div ${m} = ${p}$ 장`, `$${n}$ 분 동안은 $${p} \\times ${n} = ${p * n}$ 장`] }); }
  ], 3, 4);
  engine.addExt('e_area', [
    (c) => { const d = c.rng.int(2, 6), a = d * c.rng.int(2, 8), b = d * c.rng.int(2, 8); return make(c, { stem: `가로 $${a}$ m, 세로 $${b}$ m 인 직사각형 모양의 밭 둘레에 $${d}$ m 간격으로 말뚝을 박으려고 합니다. 네 모퉁이에도 말뚝을 박는다면 말뚝은 모두 몇 개 필요한가요?`, answer: N((2 * (a + b)) / d, '개'), solution: [`밭의 둘레는 $2 \\times (${a} + ${b}) = ${2 * (a + b)}$ m`, `한 바퀴를 도는 길에서는 처음과 끝이 만나므로 말뚝은 $${2 * (a + b)} \\div ${d} = ${(2 * (a + b)) / d}$ 개`] }); }
  ], 3, 4);
  engine.addExt('e_average', [
    (c) => { const a = c.rng.int(140, 160), b = c.rng.int(138, 162), v = 5 * a - 4 * b; if (v < 120 || v > 185 || a === b) return null; return make(c, { stem: `학생 5 명의 키의 평균이 $${a}$ cm 였습니다. 한 명이 전학을 가자 나머지 4 명의 키의 평균이 $${b}$ cm 가 되었습니다. 전학 간 학생의 키는 몇 cm인가요?`, answer: N(v, 'cm'), solution: [`5명의 키의 합은 $${a} \\times 5 = ${5 * a}$ cm`, `남은 4명의 키의 합은 $${b} \\times 4 = ${4 * b}$ cm`, `전학 간 학생의 키는 $${5 * a} - ${4 * b} = ${v}$ cm`] }); }
  ], 3, 4);
  engine.addExt('e_pattern', [
    (c) => { const n = c.rng.int(6, 25); return make(c, { stem: `블록을 첫째 줄에 1개, 둘째 줄에 2개, 셋째 줄에 3개처럼 한 줄에 1개씩 더 늘려 가며 계단 모양으로 쌓습니다. $${n}$ 줄까지 쌓으려면 블록은 모두 몇 개 필요한가요?`, answer: N((n * (n + 1)) / 2, '개'), solution: [`$1 + 2 + 3 + \\dots + ${n}$ 을 구해요`, `처음과 끝을 짝지으면 합이 $${n + 1}$ 인 쌍이 $${n} \\div 2$ 개 → $${n} \\times ${n + 1} \\div 2 = ${(n * (n + 1)) / 2}$ 개`], cat: 4 }); }
  ], 3, 4);
})(typeof window !== 'undefined' ? window : globalThis);
