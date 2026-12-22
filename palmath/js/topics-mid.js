/* Middle-school topics */
(function (g) {
  'use strict';
  const PAL = g.PAL, { core, Fig, engine } = PAL, { make, multi, T, F, gcd, lcm, round, fact, comb } = core;
  const N = (v, unit) => ({ k: 'int', v, unit });
  const D = (v, d, unit) => ({ k: 'dec', v, d: d || 1, unit });
  const Fr = (n, d, unit) => { const f = F(n, d); return f.d === 1 ? { k: 'int', v: f.n, unit } : { k: 'frac', n: f.n, d: f.d, unit }; };
  const Tx = (v) => ({ k: 'text', v });
  const def = (d) => { d.levels = ['middle']; engine.defTopic(d); };
  const tf = T.frac, fx = T.f;
  const P = (n) => (n < 0 ? `(${n})` : `${n}`);
  const sgn = (n) => (n < 0 ? `- ${-n}` : `+ ${n}`);
  const poly = T.poly;
  const M = '$'; // helper for readability
  /** build text answer + distractors from coefficient arrays */
  function polyOpts(rng, cs, v) {
    const seen = new Set([poly(cs, v)]), out = [];
    let guard = 0;
    while (out.length < 6 && guard++ < 60) {
      const d = cs.slice(); const i = rng.int(0, d.length - 1); d[i] += rng.pick([-2, -1, 1, 2, 3]);
      if (rng.chance(0.25)) d[rng.int(0, d.length - 1)] *= -1;
      const s = poly(d, v); if (!seen.has(s)) { seen.add(s); out.push('$' + s + '$'); }
    }
    return out;
  }
  const piTerm = (num, den) => { const f = F(num, den); if (f.n === 0) return '0'; const n = f.n === 1 ? '' : f.n; return f.d === 1 ? `${n}\\pi` : `\\frac{${f.n === 1 ? '' : f.n}\\pi}{${f.d}}`.replace('\\frac{\\pi}', '\\frac{\\pi}'); };
  const piOpts = (n, d) => [[n + 1, d], [n * 2, d], [n, d * 2 || 1], [n + 2, d], [Math.max(1, n - 1), d], [n * 3, d], [n + d, d]].map(([a, b]) => piTerm(a, b)).filter((s, i, arr) => s !== piTerm(n, d) && arr.indexOf(s) === i).map((s) => `$${s}$`);

  /* ---------- 소인수분해 ---------- */
  def({
    key: 'm_prime', name: '소인수분해', match: [/소인수분해/],
    concept: [
      { h: '소수와 합성수', body: '<b>소수</b>: 약수가 1과 자기 자신뿐인 1보다 큰 자연수 ($2, 3, 5, 7, 11, \\dots$). <b>합성수</b>: 소수가 아닌 1보다 큰 자연수. $1$ 은 소수도 합성수도 아니에요.' },
      { h: '소인수분해', body: '자연수를 소수들의 곱으로 나타내요. $360 = 2^3 \\times 3^2 \\times 5$.<br>같은 소인수는 <b>거듭제곱</b>으로 나타내요.' },
      { h: '약수의 개수와 최대공약수·최소공배수', body: '$N = a^p \\times b^q$ 이면 약수의 개수는 $(p+1)(q+1)$.<br>최대공약수는 공통 소인수의 <b>작은</b> 지수, 최소공배수는 모든 소인수의 <b>큰</b> 지수를 택해요.' }
    ],
    gens: [
      (c) => { const pr = c.rng.pick([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37]); const comps = c.rng.sample([4, 6, 8, 9, 10, 12, 14, 15, 16, 18, 21, 25, 27, 33, 35, 39, 49, 51], 4); return make(c, { stem: '다음 중 소수인 것은?', answer: Tx(`$${pr}$`), distract: comps.map((x) => `$${x}$`), forceChoice: true, solution: [`$${pr}$ 의 약수는 $1$ 과 $${pr}$ 뿐이므로 소수예요. 나머지는 1과 자기 자신 외의 약수가 있는 합성수예요.`] }); },
      (c) => { const a = c.rng.int(1, 4), b = c.rng.int(1, 3), cc = c.rng.int(0, 1); const n = 2 ** a * 3 ** b * 5 ** cc; const fm = (a, b, cc) => [a ? (a === 1 ? '2' : `2^{${a}}`) : null, b ? (b === 1 ? '3' : `3^{${b}}`) : null, cc ? '5' : null].filter(Boolean).join(' \\times '); const ans = fm(a, b, cc); const opts = [fm(a + 1, b, cc), fm(a, b + 1, cc), fm(Math.max(1, a - 1), b, cc || 1), fm(a, Math.max(1, b - 1), cc), fm(a, b, cc ? 0 : 1)].filter((s) => s !== ans && s); return make(c, { stem: `$${n}$ 을 소인수분해하면?`, answer: Tx(`$${ans}$`), distract: opts.map((s) => `$${s}$`), forceChoice: true, extras: [`$2 \\times ${n / 2 + 1}$`, `$3 \\times ${Math.round(n / 3) + 1}$`], solution: [`$${n} = ${ans}$`] }); },
      (c) => { const a = c.rng.int(1, 4), b = c.rng.int(1, 3), p = c.rng.pick([5, 7]); const n = 2 ** a * 3 ** b * (c.rng.chance() ? p : 1); const fs = core.primeFactors(n); const cnt = Object.values(fs).reduce((x, y) => x * (y + 1), 1); return make(c, { stem: `$${n}$ 의 약수의 개수는?`, answer: N(cnt, '개'), solution: [`$${n} = ${Object.entries(fs).map(([p2, e]) => `${p2}^{${e}}`).join(' \\times ')}$ 이므로 약수의 개수는 $${Object.values(fs).map((e) => `(${e}+1)`).join(' \\times ')} = ${cnt}$ (개)`] }); },
      (c) => { const a = c.rng.pick([12, 18, 24, 30, 36, 45, 48, 54, 60]), b = c.rng.pick([20, 28, 32, 40, 42, 50, 56, 72]); if (a === b) return null; return make(c, { stem: `$${a}$ 와 $${b}$ 의 최소공배수는?`, answer: N(lcm(a, b)), solution: [`$${a} = ${Object.entries(core.primeFactors(a)).map(([p, e]) => `${p}^{${e}}`).join('\\times')}$, $${b} = ${Object.entries(core.primeFactors(b)).map(([p, e]) => `${p}^{${e}}`).join('\\times')}$ → 최소공배수 $${lcm(a, b)}$`] }); },
      (c) => { const n = c.rng.pick([12, 18, 20, 24, 28, 40, 45, 48, 50, 54, 72, 75, 90, 98]); let k = 1; const f = core.primeFactors(n); Object.entries(f).forEach(([p, e]) => { if (e % 2) k *= Number(p); }); return make(c, { stem: `$${n}$ 에 가장 작은 자연수 $a$ 를 곱하여 어떤 자연수의 제곱이 되게 하려고 해요. $a$ 의 값은?`, answer: N(k), solution: [`$${n} = ${Object.entries(f).map(([p, e]) => `${p}^{${e}}`).join(' \\times ')}$. 지수가 모두 짝수가 되도록 홀수 지수인 소인수를 곱하면 $a = ${k}$`] }); }
    ]
  });

  /* ---------- 정수와 유리수 ---------- */
  def({
    key: 'm_integers', name: '정수와 유리수', match: [/정수와 유리수/],
    concept: [
      { h: '양수·음수와 수직선', body: '0보다 큰 수는 <b>양수</b>, 작은 수는 <b>음수</b>예요. 수직선에서 오른쪽으로 갈수록 커져요. 원점에서의 거리가 <b>절댓값</b> $|a|$ 예요.', fig: () => Fig.numberLine({ min: -5, max: 5, points: [{ v: -3, label: 'A' }, { v: 2, label: 'B' }] }) },
      { h: '덧셈과 뺄셈', body: '같은 부호끼리는 절댓값을 더하고 부호를 그대로, 다른 부호끼리는 절댓값이 큰 쪽에서 작은 쪽을 빼고 큰 쪽의 부호를 써요. 뺄셈은 <b>빼는 수의 부호를 바꾸어</b> 더해요.' },
      { h: '곱셈과 나눗셈', body: '부호가 같으면 $+$, 다르면 $-$. 나눗셈은 역수의 곱셈. 음수의 거듭제곱: $(-2)^3 = -8$, $(-2)^2 = 4$.<br>계산 순서: 거듭제곱 → 곱셈·나눗셈 → 덧셈·뺄셈 (괄호 먼저)' }
    ],
    gens: [
      (c) => { const a = c.rng.nz(-15, 15), b = c.rng.nz(-15, 15); return make(c, { stem: `$${P(a)} + ${P(b)}$ 를 계산하세요.`, answer: N(a + b), solution: [`$${P(a)} + ${P(b)} = ${a + b}$`] }); },
      (c) => { const a = c.rng.nz(-15, 15), b = c.rng.nz(-15, 15); return make(c, { stem: `$${P(a)} - ${P(b)}$ 를 계산하세요.`, answer: N(a - b), solution: [`빼는 수의 부호를 바꾸어 더해요. $${P(a)} + ${P(-b)} = ${a - b}$`] }); },
      (c) => { const a = c.rng.nz(-9, 9), b = c.rng.nz(-9, 9); return make(c, { stem: `$${P(a)} \\times ${P(b)}$ 를 계산하세요.`, answer: N(a * b), solution: [`부호가 ${a * b > 0 ? '같으므로 +' : '다르므로 -'}, $${Math.abs(a)} \\times ${Math.abs(b)} = ${Math.abs(a * b)}$ → $${a * b}$`] }); },
      (c) => { const b = c.rng.nz(-8, 8), q = c.rng.nz(-9, 9); return make(c, { stem: `$${P(b * q)} \\div ${P(b)}$ 를 계산하세요.`, answer: N(q), solution: [`$${P(b * q)} \\div ${P(b)} = ${q}$`] }); },
      (c) => { const a = c.rng.int(-9, -1), b = c.rng.int(2, 9); return make(c, { stem: `$|${a}| + |${b}|$ 의 값은?`, answer: N(-a + b), solution: [`$|${a}| = ${-a}$, $|${b}| = ${b}$ → $${-a + b}$`] }); },
      (c) => { const a = c.rng.int(2, 4), b = c.rng.int(2, 9), d = c.rng.nz(-5, 5); const v = (-a) ** 2 * b + d; return make(c, { stem: `$(-${a})^2 \\times ${b} ${sgn(d)}$ 를 계산하세요.`, answer: N(v), solution: [`$(-${a})^2 = ${a * a}$, $${a * a} \\times ${b} = ${a * a * b}$, $${a * a * b} ${sgn(d)} = ${v}$`] }); },
      (c) => { const x = c.rng.int(-6, 6), y = c.rng.int(-6, 6); if (x === y) return null; return make(c, { stem: '수직선 위의 두 점 A, B 에 대응하는 수의 차 $B - A$ 는? (A, B의 위치는 그림과 같다)', figure: Fig.numberLine({ min: -7, max: 7, points: [{ v: x, label: 'A' }, { v: y, label: 'B', color: Fig.C.green }] }), answer: N(y - x), solution: [`A $= ${x}$, B $= ${y}$ 이므로 $B - A = ${y - x}$`] }); },
      (c) => { const n1 = c.rng.int(1, 5), d1 = c.rng.int(2, 6), n2 = c.rng.int(1, 5), d2 = c.rng.int(2, 6); const s1 = c.rng.sign(), s2 = c.rng.sign(); const r = F.add(F(s1 * n1, d1), F(s2 * n2, d2)); if (r.n === 0) return null; return make(c, { stem: `$${s1 < 0 ? '-' : ''}${tf(n1, d1)} + ${s2 < 0 ? '(-' + tf(n2, d2) + ')' : tf(n2, d2)}$ 를 계산하세요.`, answer: r.d === 1 ? N(r.n) : Fr(r.n, r.d), solution: [`통분하여 계산하면 $${fx(r)}$`] }); }
    ]
  });

  /* ---------- 문자와 식 / 일차방정식 ---------- */
  def({
    key: 'm_literal', name: '문자와 식', match: [/문자와 식/],
    concept: [
      { h: '문자를 사용한 식', body: '곱셈 기호는 생략, 숫자를 문자 앞에: $a \\times 3 = 3a$. 나눗셈은 분수로: $a \\div 3 = \\frac{a}{3}$.' },
      { h: '식의 값', body: '문자에 수를 대입해 계산한 값이에요. 음수를 대입할 땐 <b>괄호</b>를 써요: $x = -2$ 일 때 $3x + 1 = 3 \\times (-2) + 1 = -5$.' },
      { h: '일차식의 계산', body: '<b>동류항</b>(문자와 차수가 같은 항)끼리 모아서 계산해요. $2x + 3 + 4x - 1 = 6x + 2$. 괄호는 분배법칙으로 풀어요.' }
    ],
    gens: [
      (c) => { const a = c.rng.nz(-5, 5), b = c.rng.nz(-9, 9), x = c.rng.nz(-4, 4); return make(c, { stem: `$x = ${x}$ 일 때, $${T.ax(a, b)}$ 의 값은?`, answer: N(a * x + b), solution: [`$${T.ax(a, b)}$ 에 $x = ${x}$ 를 대입하면 $${a} \\times ${P(x)} ${sgn(b)} = ${a * x + b}$`] }); },
      (c) => { const a = c.rng.int(2, 6), b = c.rng.int(1, 8), d = c.rng.int(1, 6), e = c.rng.int(1, 8); const cs = [a + d, b + e]; return make(c, { stem: `$(${T.ax(a, b)}) + (${T.ax(d, e)})$ 를 간단히 하면?`, answer: Tx(`$${poly(cs)}$`), distract: polyOpts(c.rng, cs, 'x'), forceChoice: true, solution: [`동류항끼리 모으면 $${poly(cs)}$`] }); },
      (c) => { const a = c.rng.int(2, 7), b = c.rng.nz(-6, 6), k = c.rng.nz(-4, 4); if (Math.abs(k) === 1) return null; const cs = [a * k, b * k]; return make(c, { stem: `$${k < 0 ? '(' + k + ')' : k}(${T.ax(a, b)})$ 를 전개하면?`, answer: Tx(`$${poly(cs)}$`), distract: polyOpts(c.rng, cs, 'x'), forceChoice: true, solution: [`분배법칙: $${k} \\times ${a}x ${sgn(k * b)}= ${poly(cs)}$`] }); },
      (c) => { const p = c.rng.int(2, 9) * 100, q = c.rng.int(2, 9) * 100, a = c.rng.int(2, 6), b = c.rng.int(2, 6); return make(c, { stem: `한 자루에 $${p}$ 원인 연필 $a$ 자루와 한 권에 $${q}$ 원인 공책 $b$ 권을 샀을 때 지불할 금액은 $${p}a + ${q}b$ (원) 이에요. $a = ${a}$, $b = ${b}$ 일 때 지불할 금액은?`, answer: N(p * a + q * b, '원'), solution: [`$${p} \\times ${a} + ${q} \\times ${b} = ${p * a + q * b}$ (원)`] }); },
      (c) => { const a = c.rng.int(2, 5), b = c.rng.int(2, 5), x = c.rng.int(1, 5); const v = (a * x + b) / 1; return make(c, { stem: `$A = ${T.ax(a, b)}$, $x = ${x}$ 일 때 $2A - ${x}$ 의 값은?`, answer: N(2 * v - x), solution: [`$A = ${v}$ 이므로 $2 \\times ${v} - ${x} = ${2 * v - x}$`] }); }
    ]
  });
  def({
    key: 'm_lineq', name: '일차방정식', match: [/^\d+\.\s*일차방정식$/],
    concept: [
      { h: '방정식과 등식의 성질', body: '$a = b$ 이면 $a + c = b + c$, $a - c = b - c$, $ac = bc$, $\\frac{a}{c} = \\frac{b}{c}$ ($c \\ne 0$). <b>이항</b>하면 부호가 바뀌어요.' },
      { h: '일차방정식 풀기', body: '① 괄호·분수를 없애고 ② 문자 항은 왼쪽, 상수항은 오른쪽으로 이항 ③ 정리하여 $ax = b$ 꼴로 만든 뒤 ④ $x = \\frac{b}{a}$.' },
      { h: '활용 문제', body: '구하려는 것을 $x$ 로 놓고 <b>식을 세운 뒤</b> 풀어요. 마지막에 답이 문제의 조건에 맞는지 확인해요.' }
    ],
    gens: [
      (c) => { const x = c.rng.nz(-9, 9), a = c.rng.nz(-6, 6), b = c.rng.nz(-12, 12); if (Math.abs(a) === 1) return null; return make(c, { stem: `일차방정식 $${T.ax(a, b)} = ${a * x + b}$ 의 해는?`, answer: N(x), solution: [`$${a}x = ${a * x}$ → $x = ${x}$`] }); },
      (c) => { const x = c.rng.nz(-8, 8), a = c.rng.int(2, 7), d = c.rng.int(1, 6); if (a === d) return null; const b = c.rng.nz(-9, 9), e = a * x + b - d * x; return make(c, { stem: `일차방정식 $${T.ax(a, b)} = ${T.ax(d, e)}$ 의 해는?`, answer: N(x), solution: [`이항하면 $${a - d}x = ${e - b}$ → $x = ${x}$`] }); },
      (c) => { const x = c.rng.nz(-6, 6), a = c.rng.int(2, 5), b = c.rng.int(2, 5); const L = lcm(a, b); const p = c.rng.nz(-4, 4), q = c.rng.nz(-4, 4); const rhs = F.add(F(x + p, a), F(x + q, b)); const lhs = F(x * 2 + p + q, 1); return make(c, { stem: `일차방정식 $\\frac{x ${sgn(p)}}{${a}} + \\frac{x ${sgn(q)}}{${b}} = ${fx(rhs)}$ 의 해는?`, answer: N(x), solution: [`양변에 $${L}$ 을 곱해 분수를 없앤 뒤 풀면 $x = ${x}$`] }); },
      (c) => { const n = c.rng.int(5, 20), d = c.rng.int(2, 6); const total = n * 2 + (n + d) * 0 + d; return make(c, { stem: `연속하는 두 자연수의 합이 $${2 * n + 1}$ 일 때, 두 수 중 큰 수는?`, answer: N(n + 1), solution: [`작은 수를 $x$ 라 하면 $x + (x + 1) = ${2 * n + 1}$, $x = ${n}$. 큰 수는 $${n + 1}$`] }); },
      (c) => { const x = c.rng.int(3, 12), p = c.rng.int(2, 6); const age = x; return make(c, { stem: `현재 아버지의 나이는 아들의 나이의 $${p}$ 배보다 $${c.rng.int(1, 3)}$ 살 많고, 합이 ${'$'}${'$'}`.slice(0, 0) + `현재 형은 동생보다 $${p}$ 살 많고 두 사람의 나이의 합은 $${2 * x + p}$ 살이에요. 동생의 나이는?`, answer: N(x, '살'), solution: [`동생을 $x$ 살이라 하면 $x + (x + ${p}) = ${2 * x + p}$, $2x = ${2 * x}$, $x = ${x}$`] }); },
      (c) => { const x = c.rng.int(2, 9), a = c.rng.int(2, 8), b = c.rng.int(1, 9); return make(c, { stem: `방정식 $${a}x + ${b} = ${a * x + b}$ 를 만족하는 $x$ 의 값은?`, answer: N(x), solution: [`$${a}x = ${a * x}$ → $x = ${x}$`] }); }
    ]
  });

  /* ---------- 좌표평면과 그래프 ---------- */
  def({
    key: 'm_coord', name: '좌표평면과 그래프', match: [/좌표평면과 그래프/],
    concept: [
      { h: '좌표평면', body: '$x$ 축과 $y$ 축으로 평면 위의 점을 순서쌍 $(a, b)$ 로 나타내요. 사분면: 제1사분면 $(+,+)$, 제2 $(-,+)$, 제3 $(-,-)$, 제4 $(+,-)$.', fig: () => Fig.plane({ xmin: -5, xmax: 5, ymin: -5, ymax: 5, pts: [{ x: 3, y: 2, label: 'A(3,2)' }, { x: -2, y: 3, label: 'B(-2,3)' }] }) },
      { h: '정비례와 반비례', body: '정비례: $y = ax$ (원점을 지나는 직선). 반비례: $y = \\frac{a}{x}$ (쌍곡선, $xy = a$ 일정).', fig: () => Fig.plane({ xmin: -5, xmax: 5, ymin: -5, ymax: 5, fns: [{ f: (x) => 1.5 * x, eq: 'y = 3x/2 (정비례)' }, { f: (x) => 4 / x, color: Fig.C.red, from: 0.7, eq: 'y = 4/x (반비례)' }, { f: (x) => 4 / x, color: Fig.C.red, to: -0.7 }] }) }
    ],
    gens: [
      (c) => { const x = c.rng.nz(-5, 5), y = c.rng.nz(-5, 5); const q = x > 0 && y > 0 ? '제1사분면' : x < 0 && y > 0 ? '제2사분면' : x < 0 ? '제3사분면' : '제4사분면'; return make(c, { stem: `점 $A(${x}, ${y})$ 는 제몇 사분면 위의 점인가요?`, figure: Fig.plane({ xmin: -6, xmax: 6, ymin: -6, ymax: 6, pts: [{ x, y, label: 'A' }], width: 260, height: 260 }), answer: Tx(q), distract: ['제1사분면', '제2사분면', '제3사분면', '제4사분면', '어느 사분면도 아니다'].filter((s) => s !== q), forceChoice: true, solution: [`$x ${x > 0 ? '>' : '<'} 0$, $y ${y > 0 ? '>' : '<'} 0$ 이므로 ${q}`] }); },
      (c) => { const a = c.rng.nz(-4, 4), x = c.rng.nz(-5, 5); return make(c, { stem: `$y$ 가 $x$ 에 정비례하고 $x = ${x}$ 일 때 $y = ${a * x}$ 이에요. $x = ${x + 1}$ 일 때 $y$ 의 값은?`, answer: N(a * (x + 1)), solution: [`$y = ax$ 에서 $a = ${a * x} \\div ${P(x)} = ${a}$ → $y = ${a * (x + 1)}$`] }); },
      (c) => { const a = c.rng.pick([6, 8, 10, 12, 15, 18, 20, 24]), x = c.rng.pick(core.divisors(a).filter((v) => v > 1 && v < a)); const nx = c.rng.pick(core.divisors(a).filter((v) => v !== x)); return make(c, { stem: `$y$ 가 $x$ 에 반비례하고 $x = ${x}$ 일 때 $y = ${a / x}$ 이에요. $x = ${nx}$ 일 때 $y$ 의 값은?`, answer: N(a / nx), solution: [`$y = \\frac{a}{x}$ 에서 $a = ${x} \\times ${a / x} = ${a}$ → $y = \\frac{${a}}{${nx}} = ${a / nx}$`] }); },
      (c) => { const a = c.rng.nz(-3, 3), x0 = c.rng.int(1, 3); if (Math.abs(a) === 1 && false) return null; return make(c, { stem: '그림은 정비례 관계 $y = ax$ 의 그래프예요. 상수 $a$ 의 값은?', figure: Fig.plane({ xmin: -4, xmax: 4, ymin: -6, ymax: 6, fns: [{ f: (x) => a * x, eq: 'y = ax' }], pts: [{ x: x0, y: a * x0, label: `(${x0}, ${a * x0})` }], width: 260, height: 300 }), answer: N(a), solution: [`점 $(${x0}, ${a * x0})$ 를 지나므로 $a = ${a * x0} \\div ${x0} = ${a}$`] }); },
      (c) => { const x = c.rng.nz(-6, 6), y = c.rng.nz(-6, 6); return make(c, { stem: `점 $(${x}, ${y})$ 와 $y$ 축에 대하여 대칭인 점의 좌표는?`, answer: Tx(`$(${-x}, ${y})$`), distract: [`$(${x}, ${-y})$`, `$(${-x}, ${-y})$`, `$(${y}, ${x})$`, `$(${-y}, ${x})$`], forceChoice: true, solution: ['$y$ 축 대칭은 $x$ 좌표의 부호만 바뀌어요.'] }); }
    ]
  });

  /* ---------- 기본 도형 ---------- */
  def({
    key: 'm_basicfig', name: '기본 도형과 작도', match: [/기본 도형/],
    concept: [
      { h: '점·선·면·각', body: '두 점을 지나는 직선은 하나뿐이에요. 선분 $\\mathrm{AB}$ 의 중점 $\\mathrm{M}$ 은 $\\overline{AM} = \\frac{1}{2}\\overline{AB}$. 두 직선이 만나서 이루는 <b>맞꼭지각</b>은 크기가 같아요.', fig: () => Fig.angle(60, { label: '60°' }) },
      { h: '평행선의 성질', body: '평행한 두 직선이 다른 한 직선과 만날 때 <b>동위각</b>, <b>엇각</b>의 크기는 같아요.', fig: () => Fig.parallelLines(65, '∠a', '∠b') },
      { h: '삼각형의 합동조건', body: '① 세 변의 길이가 각각 같다(SSS) ② 두 변의 길이와 그 끼인각이 같다(SAS) ③ 한 변의 길이와 그 양 끝 각이 같다(ASA)' }
    ],
    gens: [
      (c) => { const a = c.rng.int(20, 75); return make(c, { stem: `평행한 두 직선 $l$, $m$ 이 한 직선과 만난다. $\\angle a = ${a}^\\circ$ 일 때 $\\angle b$ 의 크기는? (동위각)`, figure: Fig.parallelLines(a, '∠a', '∠b'), answer: N(a, '°'), solution: ['평행선에서 동위각의 크기는 같아요.'] }); },
      (c) => { const x = c.rng.int(15, 70), y = c.rng.int(25, 80); const a = x + 2 * 0; return make(c, { stem: `두 직선이 한 점에서 만날 때 맞꼭지각의 크기는 서로 같아요. $\\angle a = ${y}^\\circ$ 의 맞꼭지각의 크기는?`, answer: N(y, '°'), solution: ['맞꼭지각은 크기가 같으므로 같은 값이에요.'] }); },
      (c) => { const a = c.rng.int(30, 140); return make(c, { stem: `$\\angle x$ 와 $${a}^\\circ$ 의 합이 평각($180^\\circ$) 일 때 $\\angle x$ 의 크기는?`, answer: N(180 - a, '°'), solution: [`$180^\\circ - ${a}^\\circ = ${180 - a}^\\circ$`] }); },
      (c) => { const ab = c.rng.int(4, 12) * 2; return make(c, { stem: `선분 AB 의 길이가 $${ab}\\text{cm}$ 이고 점 M 이 선분 AB 의 중점일 때, 선분 AM 의 길이는?`, answer: N(ab / 2, 'cm'), solution: [`중점은 선분을 이등분하므로 $${ab} \\div 2 = ${ab / 2}\\text{cm}$`] }); },
      (c) => { const n = c.rng.int(4, 9); return make(c, { stem: `한 평면 위에 있는 서로 다른 $${n}$ 개의 점 중 어느 세 점도 한 직선 위에 있지 않을 때, 두 점을 지나는 직선은 모두 몇 개인가요?`, answer: N((n * (n - 1)) / 2, '개'), solution: [`$\\frac{${n} \\times ${n - 1}}{2} = ${(n * (n - 1)) / 2}$ (개)`] }); },
      (c) => { const tc = [['세 변의 길이가 각각 같다', true], ['두 변의 길이와 그 끼인각의 크기가 각각 같다', true], ['한 변의 길이와 그 양 끝 각의 크기가 각각 같다', true], ['세 각의 크기가 각각 같다', false], ['두 변의 길이와 그 끼인각이 아닌 다른 한 각의 크기가 각각 같다', false]]; return multi(c, { stem: '다음 중 두 삼각형이 합동이 되는 조건인 것을 모두 고르세요.', options: tc.map((x) => x[0]), correct: [0, 1, 2], solution: ['SSS, SAS, ASA 만 합동조건이에요. 세 각만 같은 경우(AAA)는 닮음이지 합동이 아니에요.'] }); }
    ]
  });

  /* ---------- 평면도형 ---------- */
  def({
    key: 'm_planefig', name: '평면도형', match: [/^\d+\.\s*평면도형$/],
    levels: ['middle'],
    concept: [
      { h: '다각형의 내각과 외각', body: '$n$각형의 내각의 크기의 합은 $180^\\circ \\times (n-2)$, 외각의 크기의 합은 항상 $360^\\circ$. 정$n$각형의 한 내각은 $\\frac{180^\\circ(n-2)}{n}$.' , fig: () => Fig.polygonRegular(6) },
      { h: '원과 부채꼴', body: '반지름 $r$, 중심각 $x^\\circ$ 인 부채꼴의 호의 길이 $l = 2\\pi r \\times \\frac{x}{360}$, 넓이 $S = \\pi r^2 \\times \\frac{x}{360} = \\frac{1}{2} r l$.', fig: () => Fig.sector(6, 120) }
    ],
    gens: [
      (c) => { const n = c.rng.int(5, 12); return make(c, { stem: `$${n}$ 각형의 내각의 크기의 합은?`, figure: n <= 8 ? Fig.polygonRegular(n) : null, answer: N(180 * (n - 2), '°'), solution: [`$180^\\circ \\times (${n} - 2) = ${180 * (n - 2)}^\\circ$`] }); },
      (c) => { const n = c.rng.pick([5, 6, 8, 9, 10, 12, 15, 18, 20]); return make(c, { stem: `정${n}각형의 한 내각의 크기는?`, answer: N((180 * (n - 2)) / n, '°'), solution: [`$\\frac{180^\\circ \\times ${n - 2}}{${n}} = ${(180 * (n - 2)) / n}^\\circ$`] }); },
      (c) => { const n = c.rng.pick([5, 6, 8, 9, 10, 12, 15, 18, 20, 24, 30, 36]); return make(c, { stem: `한 외각의 크기가 $${360 / n}^\\circ$ 인 정다각형은 정몇각형인가요?`, answer: N(n, '각형'), solution: [`외각의 크기의 합은 $360^\\circ$ 이므로 $360 \\div ${360 / n} = ${n}$`] }); },
      (c) => { const r = c.rng.int(3, 12), x = c.rng.pick([30, 45, 60, 90, 120, 180]); const num = 2 * r * x, den = 360; const f = F(num, den); return make(c, { stem: `반지름이 $${r}\\text{cm}$, 중심각이 $${x}^\\circ$ 인 부채꼴의 호의 길이는? (원주율은 $\\pi$)`, figure: Fig.sector(r, x), answer: Tx(`$${piTerm(num, den)}\\text{cm}$`), distract: piOpts(num, den).map((s) => s + '\\text{cm}'.replace('\\text{cm}', '')), forceChoice: true, solution: [`$l = 2\\pi \\times ${r} \\times \\frac{${x}}{360} = ${piTerm(num, den)}$`] }); },
      (c) => { const r = c.rng.int(3, 12), x = c.rng.pick([30, 45, 60, 90, 120, 180, 270]); const f = F(r * r * x, 360); return make(c, { stem: `반지름이 $${r}\\text{cm}$, 중심각이 $${x}^\\circ$ 인 부채꼴의 넓이는?`, figure: Fig.sector(r, x), answer: Tx(`$${piTerm(r * r * x, 360)}\\text{cm}^2$`), distract: piOpts(r * r * x, 360).map((s) => s.replace(/\$$/, '\\text{cm}^2$')), forceChoice: true, solution: [`$S = \\pi \\times ${r}^2 \\times \\frac{${x}}{360} = ${piTerm(r * r * x, 360)}$`] }); },
      (c) => { const x = c.rng.pick([40, 50, 60, 70, 75, 80, 100, 110, 120]), y = c.rng.pick([30, 40, 50, 55, 60, 70, 80]); return make(c, { stem: `삼각형의 두 내각의 크기가 $${x}^\\circ$, $${y}^\\circ$ 일 때, 이 두 내각과 이웃하지 않는 외각(세 번째 꼭짓점에서의 외각)의 크기는?`, answer: N(x + y, '°'), solution: ['삼각형의 한 외각의 크기는 그와 이웃하지 않는 두 내각의 크기의 합과 같아요. $' + x + ' + ' + y + ' = ' + (x + y) + '$'] }); }
    ]
  });

  /* ---------- 입체도형 ---------- */
  def({
    key: 'm_solids', name: '입체도형', match: [/^\d+\.\s*입체도형$/],
    concept: [
      { h: '다면체와 회전체', body: '다면체는 면의 수에 따라 사면체·오면체…라 해요. 정다면체는 5가지(정4·6·8·12·20면체). 오일러 공식: $v - e + f = 2$.', fig: () => Fig.prism(5) },
      { h: '기둥의 부피와 겉넓이', body: '기둥: $V = S h$ ($S$ = 밑넓이), 겉넓이 = 밑넓이 $\\times 2$ + 옆넓이. 원기둥: $V = \\pi r^2 h$, $S = 2\\pi r^2 + 2\\pi r h$.', fig: () => Fig.cylinder(3, 6) },
      { h: '뿔과 구', body: '뿔의 부피 $V = \\frac{1}{3} S h$. 구: $V = \\frac{4}{3}\\pi r^3$, $S = 4\\pi r^2$.', fig: () => Fig.cone(3, 6) + Fig.sphere(3) }
    ],
    gens: [
      (c) => { const n = c.rng.int(3, 8); const q = c.rng.pick([['면의 개수', n + 2], ['모서리의 개수', 3 * n], ['꼭짓점의 개수', 2 * n]]); return make(c, { stem: `${n}각기둥의 ${q[0]}는?`, figure: n <= 6 ? Fig.prism(n) : null, answer: N(q[1], '개'), solution: [`${n}각기둥: 면 $${n + 2}$, 모서리 $${3 * n}$, 꼭짓점 $${2 * n}$`] }); },
      (c) => { const v = c.rng.int(6, 20), f = c.rng.int(5, v), e = v + f - 2; return make(c, { stem: `어떤 다면체의 꼭짓점이 $${v}$ 개, 면이 $${f}$ 개일 때 모서리의 개수는? (오일러의 정리)`, answer: N(e, '개'), solution: [`$v - e + f = 2$ → $e = ${v} + ${f} - 2 = ${e}$`] }); },
      (c) => { const r = c.rng.int(2, 8), h = c.rng.int(2, 10); return make(c, { stem: `밑면의 반지름이 $${r}\\text{cm}$, 높이가 $${h}\\text{cm}$ 인 원기둥의 부피는?`, figure: Fig.cylinder(r, h), answer: Tx(`$${r * r * h}\\pi\\text{cm}^3$`), distract: [`$${r * r * h * 2}\\pi\\text{cm}^3$`, `$${r * h}\\pi\\text{cm}^3$`, `$${r * r * h * 3}\\pi\\text{cm}^3$`, `$${2 * r * h}\\pi\\text{cm}^3$`, `$${r * r * h + r}\\pi\\text{cm}^3$`], forceChoice: true, solution: [`$V = \\pi r^2 h = \\pi \\times ${r}^2 \\times ${h} = ${r * r * h}\\pi$`] }); },
      (c) => { const r = c.rng.int(2, 8), h = c.rng.int(2, 10); const S = 2 * r * r + 2 * r * h; return make(c, { stem: `밑면의 반지름이 $${r}\\text{cm}$, 높이가 $${h}\\text{cm}$ 인 원기둥의 겉넓이는?`, figure: Fig.cylinder(r, h), answer: Tx(`$${S}\\pi\\text{cm}^2$`), distract: [`$${S + r * r}\\pi\\text{cm}^2$`, `$${2 * S}\\pi\\text{cm}^2$`, `$${r * r + 2 * r * h}\\pi\\text{cm}^2$`, `$${S - 2 * r}\\pi\\text{cm}^2$`, `$${S + 2 * r}\\pi\\text{cm}^2$`], forceChoice: true, solution: [`$2\\pi r^2 + 2\\pi r h = ${2 * r * r}\\pi + ${2 * r * h}\\pi = ${S}\\pi$`] }); },
      (c) => { const r = c.rng.int(2, 9); const f = F(4 * r ** 3, 3); return make(c, { stem: `반지름이 $${r}\\text{cm}$ 인 구의 부피는?`, figure: Fig.sphere(r), answer: Tx(`$${piTerm(4 * r ** 3, 3)}\\text{cm}^3$`), distract: piOpts(4 * r ** 3, 3).map((s) => s.replace(/\$$/, '\\text{cm}^3$')), forceChoice: true, solution: [`$V = \\frac{4}{3}\\pi r^3 = \\frac{4}{3}\\pi \\times ${r}^3 = ${piTerm(4 * r ** 3, 3)}$`] }); },
      (c) => { const r = c.rng.int(2, 9); return make(c, { stem: `반지름이 $${r}\\text{cm}$ 인 구의 겉넓이는?`, figure: Fig.sphere(r), answer: Tx(`$${4 * r * r}\\pi\\text{cm}^2$`), distract: [`$${2 * r * r}\\pi\\text{cm}^2$`, `$${3 * r * r}\\pi\\text{cm}^2$`, `$${4 * r}\\pi\\text{cm}^2$`, `$${8 * r * r}\\pi\\text{cm}^2$`, `$${r * r}\\pi\\text{cm}^2$`], forceChoice: true, solution: [`$S = 4\\pi r^2 = ${4 * r * r}\\pi$`] }); },
      (c) => { const r = c.rng.int(2, 6) * 3, h = c.rng.int(2, 9); const v = (r * r * h) / 3; if (!Number.isInteger(v)) return null; return make(c, { stem: `밑면의 반지름이 $${r}\\text{cm}$, 높이가 $${h}\\text{cm}$ 인 원뿔의 부피는?`, figure: Fig.cone(r, h), answer: Tx(`$${v}\\pi\\text{cm}^3$`), distract: [`$${v * 3}\\pi\\text{cm}^3$`, `$${v / 3 > 0 && Number.isInteger(v / 3) ? v / 3 : v + 3}\\pi\\text{cm}^3$`, `$${v * 2}\\pi\\text{cm}^3$`, `$${v + r}\\pi\\text{cm}^3$`, `$${v + 1}\\pi\\text{cm}^3$`], forceChoice: true, solution: [`$V = \\frac{1}{3}\\pi r^2 h = \\frac{1}{3}\\pi \\times ${r * r} \\times ${h} = ${v}\\pi$`] }); }
    ]
  });

  /* ---------- 통계 ---------- */
  const med = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  def({
    key: 'm_stats1', name: '자료의 정리와 해석', match: [/^\d+\.\s*통계 \(대푯값 포함\)/, /자료의 정리와 해석/],
    concept: [
      { h: '대푯값', body: '<b>평균</b> $= \\frac{\\text{변량의 총합}}{\\text{변량의 개수}}$, <b>중앙값</b>: 크기순으로 나열했을 때 가운데 값(짝수 개이면 가운데 두 값의 평균), <b>최빈값</b>: 가장 많이 나타난 값.' },
      { h: '도수분포표와 히스토그램', body: '변량을 일정한 간격의 <b>계급</b>으로 나누어 각 계급의 <b>도수</b>를 나타낸 표. <b>상대도수</b> $= \\frac{\\text{계급의 도수}}{\\text{도수의 총합}}$ (총합은 1).', fig: () => Fig.hist(['0', '10', '20', '30', '40'], [3, 7, 10, 6], { showValues: true, unit: '(명)' }) }
    ],
    gens: [
      (c) => { const n = c.rng.pick([5, 6, 7]); const base = c.rng.int(5, 20); const arr = Array.from({ length: n }, () => base + c.rng.int(-4, 6)); const s = arr.reduce((a, b) => a + b, 0); if (s % n) { arr[0] += n - (s % n); } const m = arr.reduce((a, b) => a + b, 0) / n; return make(c, { stem: `다음 자료의 평균은? $${arr.join(', ')}$`, answer: N(m), solution: [`$(${arr.join(' + ')}) \\div ${n} = ${arr.reduce((a, b) => a + b, 0)} \\div ${n} = ${m}$`] }); },
      (c) => { const n = c.rng.pick([5, 7, 6, 8]); const arr = Array.from({ length: n }, () => c.rng.int(2, 30)); const md = med(arr); return make(c, { stem: `다음 자료의 중앙값은? $${arr.join(', ')}$`, answer: Number.isInteger(md) ? N(md) : D(md, 1), solution: [`크기순으로 나열하면 $${arr.slice().sort((a, b) => a - b).join(', ')}$ 이므로 중앙값은 $${md}$`] }); },
      (c) => { const mode = c.rng.int(3, 15); const arr = [mode, mode, mode, c.rng.int(16, 25), c.rng.int(26, 30), c.rng.int(1, 2), mode + 20 > 40 ? 1 : mode + 20]; return make(c, { stem: `다음 자료의 최빈값은? $${c.rng.shuffle(arr).join(', ')}$`, answer: N(mode), solution: [`$${mode}$ 가 $3$ 번으로 가장 많이 나타나요.`] }); },
      (c) => { const fr = [c.rng.int(2, 6), c.rng.int(6, 12), c.rng.int(8, 14), c.rng.int(3, 8)]; const t = fr.reduce((a, b) => a + b, 0); const i = c.rng.int(0, 3); return make(c, { stem: `도수분포표에서 도수의 총합이 $${t}$ 이고 어떤 계급의 도수가 $${fr[i]}$ 일 때 그 계급의 상대도수를 소수로? (소수 둘째 자리까지)`, figure: Fig.hist(['10', '20', '30', '40', '50'], fr, { showValues: true, unit: '(명)', xlabel: '점수(점)' }), answer: D(round(fr[i] / t, 2), 2), solution: [`$\\frac{${fr[i]}}{${t}} \\approx ${round(fr[i] / t, 2)}$`] }); },
      (c) => { const fr = [c.rng.int(2, 6), c.rng.int(6, 12), c.rng.int(8, 14), c.rng.int(3, 8)]; const t = fr.reduce((a, b) => a + b, 0); return make(c, { stem: '히스토그램에서 계급의 크기가 $10$ 이고 전체 학생 수는 몇 명인가요?', figure: Fig.hist(['10', '20', '30', '40', '50'], fr, { showValues: true, unit: '(명)', xlabel: '점수(점)' }), answer: N(t, '명'), solution: [`각 계급의 도수의 합: $${fr.join(' + ')} = ${t}$`] }); }
    ]
  });

  /* ---------- 유리수와 순환소수 ---------- */
  def({
    key: 'm_recurring', name: '유리수와 순환소수', match: [/유리수와 순환소수/],
    concept: [
      { h: '유한소수와 순환소수', body: '소수점 아래의 수가 끝나면 <b>유한소수</b>, 끝없이 이어지며 같은 부분이 반복되면 <b>순환소수</b>. 반복되는 부분은 점으로: $0.333\\cdots = 0.\\dot{3}$, $0.1262626\\cdots = 0.1\\dot{2}\\dot{6}$.' },
      { h: '유한소수가 되는 분수', body: '기약분수로 나타냈을 때 분모의 소인수가 <b>2나 5뿐</b>이면 유한소수, 다른 소인수가 있으면 순환소수예요.' },
      { h: '순환소수를 분수로', body: '$x = 0.\\dot{a}$ 이면 $9x = a$ 이므로 $x = \\frac{a}{9}$. $0.\\dot{1}\\dot{2} = \\frac{12}{99}$.' }
    ],
    gens: [
      (c) => { const d = c.rng.pick([3, 6, 7, 9, 11, 12, 13, 15]); const n = c.rng.int(1, d - 1); if (gcd(n, d) !== 1) return null; const fin = (x) => { while (x % 2 === 0) x /= 2; while (x % 5 === 0) x /= 5; return x === 1; }; const ok = fin(d / gcd(n, d)); const fs = [[`${tf(n, d)}`, ok]]; return make(c, { stem: `분수 $${tf(n, d)}$ 를 소수로 나타내면 유한소수인가요, 순환소수인가요?`, answer: Tx(ok ? '유한소수' : '순환소수'), distract: [ok ? '순환소수' : '유한소수', '정수', '무리수', '알 수 없다'], forceChoice: true, solution: [`기약분수의 분모 $${d / gcd(n, d)}$ 의 소인수: ${Object.keys(core.primeFactors(d / gcd(n, d))).join(', ')} → ${ok ? '2나 5뿐이므로 유한소수' : '2, 5 외의 소인수가 있으므로 순환소수'}`] }); },
      (c) => { const a = c.rng.int(1, 8); return make(c, { stem: `순환소수 $0.\\dot{${a}}$ 를 기약분수로 나타내면?`, answer: Fr(a, 9), solution: [`$x = 0.\\dot{${a}}$ 라 하면 $10x - x = ${a}$, $x = \\frac{${a}}{9}$`] }); },
      (c) => { const a = c.rng.int(1, 9), b = c.rng.int(0, 9); if (a === b) return null; const n = a * 10 + b; return make(c, { stem: `순환소수 $0.\\dot{${a}}\\dot{${b}}$ 를 분수로 나타내면?`, answer: Fr(n, 99), solution: [`$x = 0.\\dot{${a}}\\dot{${b}}$ 라 하면 $100x - x = ${n}$, $x = \\frac{${n}}{99} = ${fx(F(n, 99))}$`] }); },
      (c) => { const pat = c.rng.pick(['142857', '27', '18', '6', '36', '45', '72']); const k = c.rng.int(10, 40); const idx = (k - 1) % pat.length; return make(c, { stem: `$${pat.length === 1 ? '' : ''}0.\\dot{${pat[0]}}${pat.length > 2 ? pat.slice(1, -1) : ''}${pat.length > 1 ? `\\dot{${pat[pat.length - 1]}}` : ''}$ 의 소수점 아래 $${k}$ 번째 자리의 숫자는?`.replace('$0.\\dot{' + pat[0] + '}', '$0.\\dot{' + pat[0] + '}'), answer: N(Number(pat[idx])), solution: [`순환마디는 $${pat}$ (길이 $${pat.length}$). $${k} \\div ${pat.length}$ 의 나머지를 이용하면 $${pat[idx]}$`] }); },
      (c) => { const a = c.rng.pick([3, 7, 9, 11, 13]), n = c.rng.pick([2, 3, 4, 5, 6]); const k = a * c.rng.int(1, 3); const ok = [`${tf(n, 20)}`, `${tf(n, 8)}`, `${tf(n, 25)}`, `${tf(n, 16)}`]; return make(c, { stem: `다음 중 유한소수로 나타낼 수 있는 분수는?`, answer: Tx(`$${tf(7, 20)}$`), distract: [`$${tf(5, 21)}$`, `$${tf(4, 15)}$`, `$${tf(2, 9)}$`, `$${tf(3, 14)}$`], forceChoice: true, solution: ['$\\frac{7}{20}$ 의 분모 $20 = 2^2 \\times 5$ 이므로 유한소수예요.'] }); }
    ]
  });

  /* ---------- 식의 계산 ---------- */
  def({
    key: 'm_exprcalc', name: '식의 계산', match: [/^\d+\.\s*식의 계산$/],
    concept: [
      { h: '지수법칙', body: '$a^m \\times a^n = a^{m+n}$, $(a^m)^n = a^{mn}$, $a^m \\div a^n = a^{m-n}$ ($m>n$), $(ab)^n = a^n b^n$, $\\left(\\frac{a}{b}\\right)^n = \\frac{a^n}{b^n}$' },
      { h: '단항식의 곱셈과 나눗셈', body: '계수는 계수끼리, 문자는 문자끼리 계산해요. $3x^2 y \\times 2xy^3 = 6x^3 y^4$. 나눗셈은 역수를 곱해요.' },
      { h: '다항식의 계산', body: '괄호를 풀고 동류항끼리 정리해요. 빼는 괄호는 부호를 모두 바꿔요. $(2x^2 + 3x) - (x^2 - 4x) = x^2 + 7x$' }
    ],
    gens: [
      (c) => { const a = c.rng.int(2, 6), b = c.rng.int(2, 6); return make(c, { stem: `$x^{${a}} \\times x^{${b}}$ 을 간단히 하면?`, answer: Tx(`$x^{${a + b}}$`), distract: [`$x^{${a * b}}$`, `$x^{${Math.abs(a - b) || 1}}$`, `$2x^{${a + b}}$`, `$x^{${a + b + 1}}$`], forceChoice: true, solution: [`$x^{${a}} \\times x^{${b}} = x^{${a}+${b}} = x^{${a + b}}$`] }); },
      (c) => { const a = c.rng.int(2, 5), b = c.rng.int(2, 5); return make(c, { stem: `$(x^{${a}})^{${b}}$ 을 간단히 하면?`, answer: Tx(`$x^{${a * b}}$`), distract: [`$x^{${a + b}}$`, `$x^{${a ** b > 100 ? a * b + 1 : a ** b}}$`, `$${b}x^{${a}}$`, `$x^{${a * b - 1}}$`], forceChoice: true, solution: [`$(x^{${a}})^{${b}} = x^{${a} \\times ${b}} = x^{${a * b}}$`] }); },
      (c) => { const p = c.rng.int(2, 5), q = c.rng.int(1, 4), s = c.rng.int(2, 5), t = c.rng.int(1, 4), A = c.rng.int(2, 4), B = c.rng.int(2, 5); const co = A * B, e1 = p + q, e2 = s + t; const mk = (a2, b2, c2) => `${a2 === 1 ? '' : a2}x^{${b2}}y^{${c2}}`; return make(c, { stem: `$${A}x^{${p}}y^{${s}} \\times ${B}x^{${q}}y^{${t}}$ 을 간단히 하면?`, answer: Tx(`$${mk(co, e1, e2)}$`), distract: [mk(A + B, e1, e2), mk(co, p * q, s * t), mk(co, e1, s * t), mk(co, e1 + 1, e2)].map((x) => `$${x}$`), forceChoice: true, solution: [`계수 $${A} \\times ${B} = ${co}$, $x$: $${p}+${q}=${e1}$, $y$: $${s}+${t}=${e2}$`] }); },
      (c) => { const a = c.rng.int(2, 6), b = c.rng.int(2, 6), d = c.rng.int(1, 5), e = c.rng.int(1, 6); const cs = [a - d, b + e]; if (cs[0] === 0) return null; return make(c, { stem: `$(${poly([a, b])}) - (${poly([d, -e])})$ 을 간단히 하면?`, answer: Tx(`$${poly(cs)}$`), distract: polyOpts(c.rng, cs, 'x'), forceChoice: true, solution: [`괄호를 풀면 $${a}x + ${b} - ${d === 1 ? '' : d}x + ${e} = ${poly(cs)}$`] }); },
      (c) => { const a = c.rng.int(2, 5), p = c.rng.int(2, 4), b = c.rng.int(2, 6); const co = a * b; return make(c, { stem: `$${co * a}x^{${p + 1}}y^2 \\div ${a}xy$ 를 간단히 하면?`, answer: Tx(`$${co}x^{${p}}y$`), distract: [`$${co * a}x^{${p}}y$`, `$${co}x^{${p + 1}}y$`, `$${co}x^{${p}}y^2$`, `$${co + 1}x^{${p}}y$`], forceChoice: true, solution: [`계수 $${co * a} \\div ${a} = ${co}$, $x^{${p + 1}-1} = x^{${p}}$, $y^{2-1} = y$`] }); },
      (c) => { const x0 = c.rng.int(-3, 3), y0 = c.rng.int(-3, 3), A = c.rng.int(2, 5), B = c.rng.int(1, 6), C = c.rng.int(1, 6); const v = A * x0 * y0 + B * x0 - C * y0; return make(c, { stem: `$x = ${x0}$, $y = ${y0}$ 일 때, $${A}xy + ${B}x - ${C}y$ 의 값은?`, answer: N(v), solution: [`$${A} \\times (${x0}) \\times (${y0}) + ${B} \\times (${x0}) - ${C} \\times (${y0}) = ${v}$`] }); },
      (c) => { const a = c.rng.int(2, 5), b = c.rng.int(1, 6), d = c.rng.int(2, 5), e = c.rng.int(1, 6); const v = a * e + b * d; return make(c, { stem: `$(${a}x + ${b})(${d}x + ${e})$ 를 전개했을 때 $x$ 의 계수는?`, answer: N(v), solution: [`$x$ 항은 $${a}x \\times ${e} + ${b} \\times ${d}x = ${v}x$ 이므로 계수는 $${v}$`] }); },
      (c) => { const a = c.rng.int(2, 6), b = c.rng.int(1, 6); const v = 2 * a * b; return make(c, { stem: `$(${a}x + ${b})^2$ 을 전개했을 때 $x$ 의 계수는?`, answer: N(v), solution: [`$(${a}x)^2 + 2 \\times ${a}x \\times ${b} + ${b}^2$ 에서 $x$ 의 계수는 $${v}$`] }); },
      (c) => { const a = c.rng.int(2, 6), b = c.rng.int(1, 6), d = c.rng.int(1, 6), e = c.rng.int(1, 6); const v = a + d; return make(c, { stem: `$(${a}x^2 + ${b}x) + (${d}x^2 - ${e}x)$ 를 간단히 했을 때 $x^2$ 의 계수는?`, answer: N(v), solution: [`동류항 $x^2$: $${a} + ${d} = ${v}$`] }); },
      (c) => { const p = c.rng.int(1, 4), q = c.rng.int(1, 4), s = c.rng.int(1, 4), t = c.rng.int(1, 4); const v = p + q + s + t; return make(c, { stem: `$x^{${p}}y^{${q}} \\times x^{${s}}y^{${t}}$ 을 간단히 했을 때 $x$ 와 $y$ 의 지수의 합은?`, answer: N(v), solution: [`$x^{${p + s}}y^{${q + t}}$ 이므로 지수의 합은 $${p + s} + ${q + t} = ${v}$`] }); },
    ]
  });

  /* ---------- 일차부등식 ---------- */
  const ineqSet = (a, op, b) => `x ${op} ${b}`;
  def({
    key: 'm_ineq', name: '일차부등식', match: [/일차부등식/],
    concept: [
      { h: '부등식의 성질', body: '양변에 같은 수를 더하거나 빼도, 같은 <b>양수</b>를 곱하거나 나누어도 부등호의 방향은 그대로. 같은 <b>음수</b>를 곱하거나 나누면 부등호의 방향이 <b>바뀌어요</b>.' },
      { h: '일차부등식의 풀이', body: '$ax + b > c$ 꼴로 정리하여 해를 구해요. $-2x > 6$ → 양변을 $-2$ 로 나누면 $x < -3$.', fig: () => Fig.numberLine({ min: -6, max: 2, ranges: [{ from: null, to: -3, toOpen: true }] }) },
      { h: '수직선에 나타내기', body: '○는 그 수를 포함하지 않고(&lt;, &gt;), ●는 그 수를 포함해요(≤, ≥).' }
    ],
    gens: [
      (c) => { const a = c.rng.nz(-5, 5), x0 = c.rng.int(-6, 6), b = c.rng.nz(-8, 8); if (Math.abs(a) === 1) return null; const op = c.rng.pick(['<', '>', '\\le', '\\ge']); const rhs = a * x0 + b; const flip = a < 0; const m = { '<': flip ? '>' : '<', '>': flip ? '<' : '>', '\\le': flip ? '\\ge' : '\\le', '\\ge': flip ? '\\le' : '\\ge' }[op]; const wrong = { '<': '>', '>': '<', '\\le': '\\ge', '\\ge': '\\le' }; return make(c, { stem: `일차부등식 $${T.ax(a, b)} ${op} ${rhs}$ 의 해는?`, answer: Tx(`$x ${m} ${x0}$`), distract: [`$x ${wrong[m]} ${x0}$`, `$x ${m} ${-x0}$`, `$x ${wrong[m]} ${-x0}$`, `$x ${m} ${x0 + 1}$`], forceChoice: true, solution: [`$${a}x ${op} ${rhs - b}$ 에서 양변을 $${a}$ 로 나누면 ${flip ? '부등호의 방향이 바뀌어' : ''} $x ${m} ${x0}$`] }); },
      (c) => { const x0 = c.rng.int(-3, 4), kind = c.rng.pick(['<', '>', '\\le', '\\ge']); const rg = { from: kind.includes('>') || kind.includes('ge') ? x0 : null, to: kind.includes('<') || kind.includes('le') ? x0 : null }; const open = kind === '<' || kind === '>'; const fig = Fig.numberLine({ min: x0 - 4, max: x0 + 4, ranges: [{ from: rg.from, to: rg.to, fromOpen: open, toOpen: open }] }); const ops = ['<', '>', '\\le', '\\ge']; return make(c, { stem: '수직선에 나타낸 $x$ 의 범위를 부등식으로 나타내면?', figure: fig, answer: Tx(`$x ${kind} ${x0}$`), distract: ops.filter((o) => o !== kind).map((o) => `$x ${o} ${x0}$`).concat([`$x ${kind} ${-x0 || 1}$`]), forceChoice: true, solution: [`${open ? '○' : '●'} 이므로 ${open ? '포함하지 않아요' : '포함해요'}. 화살표 방향으로 $x ${kind} ${x0}$`] }); },
      (c) => { const a = c.rng.int(2, 5), b = c.rng.int(1, 9), k = c.rng.int(5, 12); const lim = Math.floor((k * a + 0 - b) / a); const rhs = a * k + b; return make(c, { stem: `부등식 $${T.ax(a, b)} < ${rhs}$ 를 만족하는 자연수 $x$ 의 개수는?`, answer: N(k - 1, '개'), solution: [`$${a}x < ${a * k}$ → $x < ${k}$ 이므로 자연수는 $1, 2, \\dots, ${k - 1}$ ($${k - 1}$ 개)`] }); },
      (c) => { const p = c.rng.int(500, 900), q = c.rng.int(2, 6) * 100, budget = c.rng.int(8, 15) * 1000; const n = Math.floor((budget - 2000) / p); return make(c, { stem: `한 개에 $${p}$ 원인 빵을 사려고 해요. 상자 값 $2000$ 원을 합하여 $${budget}$ 원 이하로 사려면 빵을 최대 몇 개까지 살 수 있나요?`, answer: N(n, '개'), solution: [`$${p}x + 2000 \\le ${budget}$ → $x \\le ${round((budget - 2000) / p, 2)}$ 이므로 최대 $${n}$ 개`] }); }
    ]
  });

  /* ---------- 연립방정식 ---------- */
  def({
    key: 'm_simul', name: '연립일차방정식', match: [/연립일차방정식/],
    concept: [
      { h: '연립방정식', body: '미지수가 2개인 일차방정식 두 개를 <b>한 쌍</b>으로 묶은 것. 두 식을 동시에 만족하는 $(x, y)$ 가 해예요.' },
      { h: '가감법·대입법', body: '<b>가감법</b>: 두 식을 더하거나 빼서 한 미지수를 없애요. <b>대입법</b>: 한 식을 $y = \\dots$ 로 정리하여 다른 식에 대입해요.' },
      { h: '활용', body: '구하려는 두 값을 $x, y$ 로 놓고 두 개의 식을 세워요. 예: 닭과 토끼의 수 $x + y$, 다리 수 $2x + 4y$.' }
    ],
    gens: [
      (c) => { const x = c.rng.nz(-5, 6), y = c.rng.nz(-5, 6), a1 = c.rng.int(1, 4), b1 = c.rng.nz(-4, 4), a2 = c.rng.int(1, 4), b2 = c.rng.nz(-4, 4); if (a1 * b2 - a2 * b1 === 0) return null; const c1 = a1 * x + b1 * y, c2 = a2 * x + b2 * y; return make(c, { stem: `연립방정식 $\\begin{cases} ${poly([a1, b1], 'x').replace(/^(.*)$/, `${a1 === 1 ? '' : a1}x ${sgn(b1).replace(/(\d+)/, (m) => (m === '1' ? '' : m)) }y`)} = ${c1} \\\\ ${a2 === 1 ? '' : a2}x ${sgn(b2).replace(/(\d+)/, (m) => (m === '1' ? '' : m))}y = ${c2} \\end{cases}$ 의 해 $(x, y)$ 를 구하여 $x + y$ 의 값을 구하세요.`, answer: N(x + y), solution: [`가감법으로 풀면 $x = ${x}$, $y = ${y}$ → $x + y = ${x + y}$`] }); },
      (c) => { const x = c.rng.int(1, 9), y = c.rng.int(1, 9); if (x === y) return null; return make(c, { stem: `$\\begin{cases} x + y = ${x + y} \\\\ x - y = ${x - y} \\end{cases}$ 일 때 $xy$ 의 값은?`, answer: N(x * y), solution: [`두 식을 더하면 $2x = ${2 * x}$, $x = ${x}$. $y = ${y}$ → $xy = ${x * y}$`] }); },
      (c) => { const a = c.rng.int(3, 12), b = c.rng.int(2, 10); const n = a + b; const legs = 2 * a + 4 * b; return make(c, { stem: `닭과 토끼가 모두 $${n}$ 마리 있고 다리의 수의 합이 $${legs}$ 개일 때, 토끼는 몇 마리인가요?`, answer: N(b, '마리'), solution: [`닭 $x$, 토끼 $y$ → $x + y = ${n}$, $2x + 4y = ${legs}$ 이므로 $y = ${b}$`] }); },
      (c) => { const p = c.rng.int(2, 6) * 100, q = c.rng.int(2, 8) * 100; const a = c.rng.int(2, 6), b = c.rng.int(2, 6); if (p === q) return null; return make(c, { stem: `연필 $x$ 자루와 지우개 $y$ 개를 샀더니 모두 $${a + b}$ 개이고 값은 $${p * a + q * b}$ 원이었어요. 연필은 한 자루에 $${p}$ 원, 지우개는 한 개에 $${q}$ 원일 때 연필은 몇 자루인가요?`, answer: N(a, '자루'), solution: [`$x + y = ${a + b}$, $${p}x + ${q}y = ${p * a + q * b}$ → $x = ${a}$`] }); }
    ]
  });

  /* ---------- 일차함수 ---------- */
  def({
    key: 'm_linfn', name: '일차함수와 그래프', match: [/일차함수와 그래프/],
    concept: [
      { h: '일차함수', body: '$y = ax + b$ ($a \\ne 0$). <b>기울기</b> $a$ = $\\frac{y\\text{의 증가량}}{x\\text{의 증가량}}$, <b>$y$ 절편</b> $b$, <b>$x$ 절편</b> $-\\frac{b}{a}$.', fig: () => Fig.plane({ xmin: -4, xmax: 4, ymin: -4, ymax: 6, fns: [{ f: (x) => x + 2, eq: 'y = x + 2' }], pts: [{ x: 0, y: 2, label: '(0,2)' }, { x: -2, y: 0, label: '(-2,0)', dy: 14 }], width: 260, height: 280 }) },
      { h: '직선의 방정식', body: '기울기 $a$ 와 한 점 $(x_1, y_1)$: $y - y_1 = a(x - x_1)$. 두 점 $(x_1, y_1), (x_2, y_2)$: 기울기 $\\frac{y_2 - y_1}{x_2 - x_1}$.' },
      { h: '평행과 일치', body: '기울기가 같고 $y$ 절편이 다르면 <b>평행</b>, 기울기·$y$ 절편이 모두 같으면 <b>일치</b>.' }
    ],
    gens: [
      (c) => { const a = c.rng.nz(-4, 4), b = c.rng.nz(-6, 6); return make(c, { stem: `일차함수 $y = ${poly([a, b])}$ 의 그래프의 $y$ 절편은?`, figure: Fig.plane({ xmin: -6, xmax: 6, ymin: -8, ymax: 8, fns: [{ f: (x) => a * x + b, eq: Fig.eq([a, b]) }], width: 260, height: 260 }), answer: N(b), solution: [`$x = 0$ 일 때 $y = ${b}$`] }); },
      (c) => { const a = c.rng.nz(-4, 4), b = c.rng.nz(-6, 6); if (b % a !== 0 || b === 0) return null; return make(c, { stem: `일차함수 $y = ${poly([a, b])}$ 의 $x$ 절편은?`, answer: N(-b / a), solution: [`$y = 0$ 일 때 $${poly([a, b])} = 0$ → $x = ${-b / a}$`] }); },
      (c) => { const x1 = c.rng.int(-4, 3), a = c.rng.nz(-3, 3), b = c.rng.nz(-5, 5), dx = c.rng.int(1, 3); const y1 = a * x1 + b, x2 = x1 + dx, y2 = a * x2 + b; return make(c, { stem: `두 점 $(${x1}, ${y1})$, $(${x2}, ${y2})$ 를 지나는 직선의 기울기는?`, answer: N(a), solution: [`기울기 $= \\frac{${y2} - ${P(y1)}}{${x2} - ${P(x1)}} = ${a}$`] }); },
      (c) => { const a = c.rng.nz(-3, 3), x1 = c.rng.int(-3, 3), y1 = c.rng.int(-5, 5); const b = y1 - a * x1; return make(c, { stem: `기울기가 $${a}$ 이고 점 $(${x1}, ${y1})$ 을 지나는 일차함수의 식은?`, answer: Tx(`$y = ${poly([a, b])}$`), distract: [[a, b + 1], [a, -b || 2], [a + 1 || 2, b], [-a, b], [a, b - 2]].map(([p, q]) => `$y = ${poly([p, q])}$`), forceChoice: true, solution: [`$y = ${a}x + b$ 에 $(${x1}, ${y1})$ 대입 → $b = ${b}$`] }); },
      (c) => { const a = c.rng.nz(-3, 3), b = c.rng.nz(-4, 4), p = c.rng.nz(-3, 3); return make(c, { stem: `일차함수 $y = ${poly([a, b])}$ 의 그래프를 $y$ 축의 방향으로 $${p}$ 만큼 평행이동한 그래프의 식은?`, answer: Tx(`$y = ${poly([a, b + p])}$`), distract: [[a, b - p], [a + p, b], [a, p], [a, b + 2 * p]].map(([u, v]) => `$y = ${poly([u, v])}$`), forceChoice: true, solution: [`$y$ 절편에 $${p}$ 를 더해요: $y = ${poly([a, b + p])}$`] }); },
      (c) => { const a = c.rng.pick([-2, -1, 1, 2, 3]), b = c.rng.nz(-3, 3); return make(c, { stem: '그림의 직선을 그래프로 하는 일차함수의 기울기는?', figure: Fig.plane({ xmin: -4, xmax: 4, ymin: -7, ymax: 7, fns: [{ f: (x) => a * x + b, eq: Fig.eq([a, b]) }], pts: [{ x: 0, y: b, label: `(0,${b})` }, { x: 1, y: a + b, label: `(1,${a + b})` }], width: 260, height: 300 }), answer: N(a), solution: [`$x$ 가 $1$ 늘 때 $y$ 가 $${a}$ 늘어나므로 기울기는 $${a}$`] }); }
    ]
  });

  /* ---------- 도형의 성질 (삼각형·사각형) ---------- */
  def({
    key: 'm_figprops', name: '삼각형과 사각형의 성질', match: [/^\d+\.\s*도형의 성질$/, /삼각형의 성질/, /사각형의 성질/],
    concept: [
      { h: '이등변삼각형', body: '두 변의 길이가 같은 삼각형. <b>두 밑각의 크기가 같아요</b>. 꼭지각의 이등분선은 밑변을 수직이등분해요.', fig: () => Fig.triAngles(50, 50, 80) },
      { h: '외심과 내심', body: '<b>외심</b>: 세 변의 수직이등분선의 교점 (세 꼭짓점에서 같은 거리). 직각삼각형의 외심은 빗변의 중점. <b>내심</b>: 세 내각의 이등분선의 교점. $\\angle BIC = 90^\\circ + \\frac{1}{2}\\angle A$.' },
      { h: '평행사변형의 성질', body: '두 쌍의 대변이 각각 평행. ① 대변의 길이가 같다 ② 대각의 크기가 같다 ③ 두 대각선이 서로를 이등분한다.', fig: () => Fig.parallelogram(7, 4, 2) }
    ],
    gens: [
      (c) => { const top = c.rng.int(20, 120); if (top % 2) return null; return make(c, { stem: `이등변삼각형 ABC 에서 $AB = AC$, $\\angle A = ${top}^\\circ$ 일 때 $\\angle B$ 의 크기는?`, figure: Fig.triAngles((180 - top) / 2, (180 - top) / 2, top, ['B', 'C', 'A'].map((x) => x)), answer: N((180 - top) / 2, '°'), solution: [`$\\angle B = \\angle C = (180^\\circ - ${top}^\\circ) \\div 2 = ${(180 - top) / 2}^\\circ$`] }); },
      (c) => { const a = c.rng.pick([6, 8, 10, 12]), b = c.rng.pick([8, 6, 5, 15]); const hyp = Math.hypot(a, b); if (!Number.isInteger(hyp)) return null; return make(c, { stem: `직각삼각형 ABC 의 두 변의 길이가 $${a}\\text{cm}$, $${b}\\text{cm}$ 일 때 외접원의 반지름은?`, figure: Fig.rightTri(a, b, { lc: '' }), answer: hyp % 2 === 0 ? N(hyp / 2, 'cm') : D(hyp / 2, 1, 'cm'), solution: [`직각삼각형의 외심은 빗변의 중점이므로 외접원의 반지름은 빗변의 절반: 빗변 $${hyp}$ → $${hyp / 2}\\text{cm}$`] }); },
      (c) => { const A = c.rng.int(30, 110); if (A % 2) return null; return make(c, { stem: `삼각형 ABC 의 내심을 I 라 하자. $\\angle A = ${A}^\\circ$ 일 때 $\\angle BIC$ 의 크기는?`, answer: N(90 + A / 2, '°'), solution: [`$\\angle BIC = 90^\\circ + \\frac{1}{2}\\angle A = 90^\\circ + ${A / 2}^\\circ = ${90 + A / 2}^\\circ$`] }); },
      (c) => { const a = c.rng.int(50, 130); return make(c, { stem: `평행사변형 ABCD 에서 $\\angle A = ${a}^\\circ$ 일 때 $\\angle B$ 의 크기는?`, figure: Fig.parallelogram(7, 4, 2), answer: N(180 - a, '°'), solution: [`이웃한 두 각의 합은 $180^\\circ$ → $${180 - a}^\\circ$`] }); },
      (c) => { const x = c.rng.int(3, 9), y = c.rng.int(3, 9); return make(c, { stem: `평행사변형 ABCD 의 두 대각선의 교점을 O 라 하자. $\\overline{AC} = ${2 * x}\\text{cm}$ 일 때 $\\overline{AO}$ 의 길이는?`, answer: N(x, 'cm'), solution: ['평행사변형의 두 대각선은 서로를 이등분하므로 $\\overline{AO} = \\frac{1}{2}\\overline{AC}$'] }); },
      (c) => { const o = ['두 쌍의 대변이 각각 평행하다', '두 쌍의 대변의 길이가 각각 같다', '한 쌍의 대변이 평행하고 그 길이가 같다', '두 대각선이 서로를 이등분한다', '한 쌍의 대변이 평행하다', '두 대각선의 길이가 같다']; return multi(c, { stem: '다음 중 사각형이 평행사변형이 되는 조건을 모두 고르세요.', options: o, correct: [0, 1, 2, 3], solution: ['한 쌍의 대변만 평행하면 사다리꼴이고, 대각선의 길이만 같다고 평행사변형이 되지는 않아요.'] }); }
    ]
  });

  /* ---------- 닮음과 피타고라스 ---------- */
  const TRI = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [6, 8, 10], [9, 12, 15], [20, 21, 29], [12, 16, 20]];
  def({
    key: 'm_similar', name: '도형의 닮음과 피타고라스 정리', match: [/도형의 닮음과 피타고라스 정리/],
    concept: [
      { h: '닮음', body: '모양이 같고 크기만 다른 두 도형이 <b>닮음</b>. 닮음비 $m : n$ 이면 넓이비 $m^2 : n^2$, 부피비 $m^3 : n^3$. 대응변의 길이의 비는 모두 같아요.' },
      { h: '삼각형의 닮음조건', body: '① 세 변의 길이의 비가 같다(SSS) ② 두 변의 길이의 비와 그 끼인각의 크기가 같다(SAS) ③ 두 각의 크기가 각각 같다(AA)' },
      { h: '피타고라스 정리', body: '직각삼각형에서 빗변의 길이를 $c$, 다른 두 변을 $a, b$ 라 하면 $a^2 + b^2 = c^2$. 역도 성립해요. 자주 나오는 세 수: $(3,4,5)$, $(5,12,13)$, $(8,15,17)$.', fig: () => Fig.rightTri(3, 4, { lc: '5', la: '3', lb: '4' }) }
    ],
    gens: [
      (c) => { const [a, b, h] = c.rng.pick(TRI); const k = 1; return make(c, { stem: '직각삼각형에서 빗변의 길이를 구하세요.', figure: Fig.rightTri(a, b, { la: a + 'cm', lb: b + 'cm', lc: 'x' }), answer: N(h, 'cm'), solution: [`$x^2 = ${a}^2 + ${b}^2 = ${a * a + b * b}$ → $x = ${h}$`] }); },
      (c) => { const [a, b, h] = c.rng.pick(TRI); return make(c, { stem: `빗변의 길이가 $${h}\\text{cm}$ 이고 한 변이 $${a}\\text{cm}$ 인 직각삼각형의 나머지 한 변의 길이는?`, figure: Fig.rightTri(a, b, { la: a + 'cm', lb: 'x', lc: h + 'cm' }), answer: N(b, 'cm'), solution: [`$x^2 = ${h}^2 - ${a}^2 = ${h * h - a * a}$ → $x = ${b}$`] }); },
      (c) => { const [a, b, h] = c.rng.pick(TRI); return make(c, { stem: `가로 $${a}\\text{cm}$, 세로 $${b}\\text{cm}$ 인 직사각형의 대각선의 길이는?`, figure: Fig.rect(a, b, { diag: 1 }), answer: N(h, 'cm'), solution: [`$\\sqrt{${a}^2 + ${b}^2} = \\sqrt{${a * a + b * b}} = ${h}$`] }); },
      (c) => { const m = c.rng.int(1, 4), n = m + c.rng.int(1, 4); const k = c.rng.int(2, 5); return make(c, { stem: `닮은 두 도형의 닮음비가 $${m}:${n}$ 일 때 넓이의 비는?`, answer: Tx(`$${m * m}:${n * n}$`), distract: [`$${m}:${n}$`, `$${m ** 3}:${n ** 3}$`, `$${2 * m}:${2 * n}$`, `$${m * m}:${n}$`], forceChoice: true, solution: [`넓이의 비는 닮음비의 제곱 → $${m * m}:${n * n}$`] }); },
      (c) => { const m = c.rng.int(1, 4), n = m + c.rng.int(1, 3); const k = c.rng.int(2, 6); const A = m * m * k; return make(c, { stem: `닮음비가 $${m}:${n}$ 인 두 닮은 도형에서 작은 도형의 넓이가 $${A}\\text{cm}^2$ 이면 큰 도형의 넓이는?`, answer: N(n * n * k, 'cm²'), solution: [`넓이의 비 $${m * m}:${n * n}$ → 큰 도형의 넓이 $= ${A} \\times \\frac{${n * n}}{${m * m}} = ${n * n * k}$`] }); },
      (c) => { const a = c.rng.int(2, 6), k = c.rng.int(2, 4), b = c.rng.int(3, 8); return make(c, { stem: `△ABC ∽ △DEF 이고 $\\overline{AB} = ${a}\\text{cm}$, $\\overline{DE} = ${a * k}\\text{cm}$ 이다. $\\overline{BC} = ${b}\\text{cm}$ 일 때 $\\overline{EF}$ 의 길이는?`, answer: N(b * k, 'cm'), solution: [`닮음비 $1:${k}$ → $\\overline{EF} = ${b} \\times ${k} = ${b * k}\\text{cm}$`] }); },
      (c) => { const t = c.rng.pick(TRI), ok = c.rng.chance(); const s = ok ? t : [t[0], t[1], t[2] + 1]; return make(c, { stem: `세 변의 길이가 $${s.join(', ')}$ 인 삼각형은 직각삼각형인가요?`, answer: Tx(ok ? '직각삼각형이다' : '직각삼각형이 아니다'), distract: [ok ? '직각삼각형이 아니다' : '직각삼각형이다', '둔각삼각형이다 (항상)', '정삼각형이다', '알 수 없다'].filter((x, i) => i < 4), forceChoice: true, solution: [`$${s[0]}^2 + ${s[1]}^2 = ${s[0] ** 2 + s[1] ** 2}$, $${s[2]}^2 = ${s[2] ** 2}$ → ${ok ? '같으므로 직각삼각형' : '같지 않으므로 직각삼각형이 아니에요'}`] }); }
    ]
  });

  /* ---------- 확률 (중2) ---------- */
  def({
    key: 'm_prob', name: '경우의 수와 확률', match: [/^\d+\.\s*확률$/],
    concept: [
      { h: '경우의 수', body: '<b>합의 법칙</b>: 동시에 일어나지 않는 두 사건 A, B → $m + n$. <b>곱의 법칙</b>: 두 사건이 잇달아 일어나는 경우 → $m \\times n$.', fig: () => Fig.tree(['A', 'B'], ['1', '2', '3']) },
      { h: '여러 가지 경우의 수', body: '$n$ 명을 한 줄로 세우기 $n!$, $n$ 명 중 자격이 다른 $r$ 명 뽑기 $_nP_r$, 자격이 같은 $r$ 명 뽑기 $_nC_r$.' },
      { h: '확률', body: '$\\text{확률} = \\frac{\\text{사건 A가 일어나는 경우의 수}}{\\text{모든 경우의 수}}$, $0 \\le p \\le 1$. <b>여사건</b>의 확률 $= 1 - p$.' }
    ],
    gens: [
      (c) => { const a = c.rng.int(2, 5), b = c.rng.int(2, 5), d = c.rng.int(2, 4); return make(c, { stem: `상의 $${a}$ 벌, 하의 $${b}$ 벌, 신발 $${d}$ 켤레가 있을 때 한 벌씩 골라 입는 방법의 수는?`, answer: N(a * b * d, '가지'), solution: [`곱의 법칙: $${a} \\times ${b} \\times ${d} = ${a * b * d}$`] }); },
      (c) => { const n = c.rng.int(3, 6); return make(c, { stem: `$${n}$ 명의 학생을 한 줄로 세우는 방법의 수는?`, answer: N(fact(n), '가지'), solution: [`$${n}! = ${Array.from({ length: n }, (_, i) => n - i).join(' \\times ')} = ${fact(n)}$`] }); },
      (c) => { const n = c.rng.int(4, 8), r = c.rng.int(2, 3); return make(c, { stem: `$${n}$ 명 중 회장 1명, 부회장 ${r - 1}명을 뽑는 방법의 수는?`.replace('부회장 1명', '부회장 1명'), answer: N(r === 3 ? n * core.comb(n - 1, 2) : core.perm(n, r), '가지'), solution: r === 3 ? [`회장 ${n}가지, 나머지 ${n - 1}명 중 부회장 2명(순서 없음) $_{${n - 1}}C_{2} = ${core.comb(n - 1, 2)}$ 이므로 $${n} \\times ${core.comb(n - 1, 2)} = ${n * core.comb(n - 1, 2)}$`] : [`${'$'}_{${n}}P_{${r}} = ${Array.from({ length: r }, (_, i) => n - i).join(' \\times ')} = ${core.perm(n, r)}$`] }); },
      (c) => { const n = c.rng.int(4, 9), r = 2; return make(c, { stem: `$${n}$ 명 중 대표 $${r}$ 명을 뽑는 방법의 수는?`, answer: N(comb(n, r), '가지'), solution: [`$_{${n}}C_{${r}} = \\frac{${n} \\times ${n - 1}}{2} = ${comb(n, r)}$`] }); },
      (c) => { const s = c.rng.int(2, 6); return make(c, { stem: `주사위 2개를 동시에 던질 때 나온 눈의 합이 $${s + 1}$ 이 될 확률은?`, answer: Fr(s, 36), solution: [`합이 $${s + 1}$ 인 경우는 $${s}$ 가지, 전체 경우 $36$ 가지 → $${fx(F(s, 36))}$`] }); },
      (c) => { const a = c.rng.int(2, 6), b = c.rng.int(2, 6); const tot = a + b; return make(c, { stem: `흰 공 $${a}$ 개와 검은 공 $${b}$ 개가 든 주머니에서 공 1개를 꺼낼 때 흰 공이 아닐 확률은?`, answer: Fr(b, tot), solution: [`$1 - \\frac{${a}}{${tot}} = ${fx(F(b, tot))}$`] }); },
      (c) => { const n = c.rng.int(2, 4); return make(c, { stem: `동전 $${n}$ 개를 동시에 던질 때 모두 앞면이 나올 확률은?`, answer: Fr(1, 2 ** n), solution: [`모든 경우 $2^${n} = ${2 ** n}$ 가지 중 $1$ 가지 → $\\frac{1}{${2 ** n}}$`] }); }
    ]
  });

  /* ---------- 제곱근과 실수 ---------- */
  def({
    key: 'm_sqrt', name: '제곱근과 실수', match: [/제곱근과 실수/],
    concept: [
      { h: '제곱근', body: '$x^2 = a$ 일 때 $x$ 를 $a$ 의 <b>제곱근</b>이라 하고 $\\pm\\sqrt{a}$. $\\sqrt{a}$ 는 양의 제곱근. $\\sqrt{a^2} = a$ ($a > 0$), $\\sqrt{(-3)^2} = 3$.' },
      { h: '무리수와 실수', body: '유리수가 아닌 수가 <b>무리수</b> ($\\sqrt{2}$, $\\pi$ 등). 유리수와 무리수를 합쳐 <b>실수</b>. 수직선은 실수로 빈틈없이 채워져 있어요.', fig: () => Fig.numberLine({ min: -1, max: 4, step: 1, points: [{ v: Math.SQRT2, label: '√2' }, { v: Math.sqrt(5), label: '√5', color: Fig.C.green }] }) },
      { h: '근호의 계산', body: '$\\sqrt{a}\\sqrt{b} = \\sqrt{ab}$, $\\frac{\\sqrt{a}}{\\sqrt{b}} = \\sqrt{\\frac{a}{b}}$. $\\sqrt{12} = 2\\sqrt{3}$. 분모의 유리화: $\\frac{1}{\\sqrt{3}} = \\frac{\\sqrt{3}}{3}$.' }
    ],
    gens: [
      (c) => { const n = c.rng.int(2, 15); return make(c, { stem: `$${n * n}$ 의 제곱근 중 양수인 것은?`, answer: N(n), solution: [`$${n}^2 = ${n * n}$ 이므로 양의 제곱근은 $${n}$`] }); },
      (c) => { const n = c.rng.int(2, 12); return make(c, { stem: `$\\sqrt{(-${n})^2} + \\sqrt{${(n + 1) ** 2}}$ 의 값은?`, answer: N(n + n + 1), solution: [`$\\sqrt{(-${n})^2} = ${n}$, $\\sqrt{${(n + 1) ** 2}} = ${n + 1}$ → $${2 * n + 1}$`] }); },
      (c) => { const k = c.rng.int(2, 6), m = c.rng.pick([2, 3, 5, 6, 7]); const n = k * k * m; return make(c, { stem: `$\\sqrt{${n}}$ 을 $a\\sqrt{b}$ 꼴로 나타내면? ($b$ 는 가장 작은 자연수)`, answer: Tx(`$${k}\\sqrt{${m}}$`), distract: [`$${k * m}\\sqrt{${m}}$`, `$${k}\\sqrt{${m * k}}$`, `$${m}\\sqrt{${k}}$`, `$${k + 1}\\sqrt{${m}}$`], forceChoice: true, solution: [`$\\sqrt{${n}} = \\sqrt{${k * k} \\times ${m}} = ${k}\\sqrt{${m}}$`] }); },
      (c) => { const a = c.rng.pick([2, 3, 5, 6, 7]), b = c.rng.pick([2, 3, 5, 6, 7, 8]); const p = a * b; return make(c, { stem: `$\\sqrt{${a}} \\times \\sqrt{${b}}$ 를 간단히 하면?`, answer: Tx(`$${T.sq(p)}$`), distract: [`$${T.sq(a + b)}$`, `$${a * b}$`, `$${T.sq(p + 1)}$`, `$${a}\\sqrt{${b}}$`].filter((x) => x !== `$${T.sq(p)}$`), forceChoice: true, extras: ['$\\sqrt{2}$'], solution: [`$\\sqrt{${a}} \\times \\sqrt{${b}} = \\sqrt{${p}} = ${T.sq(p)}$`] }); },
      (c) => { const m = c.rng.pick([2, 3, 5, 7]); const a = c.rng.int(2, 6), b = c.rng.int(1, 5); return make(c, { stem: `$${a}\\sqrt{${m}} + ${b}\\sqrt{${m}}$ 를 간단히 하면?`, answer: Tx(`$${a + b}\\sqrt{${m}}$`), distract: [`$${a * b}\\sqrt{${m}}$`, `$${a + b}\\sqrt{${2 * m}}$`, `$${a + b + 1}\\sqrt{${m}}$`, `$${a * b}\\sqrt{${m * m}}$`], forceChoice: true, solution: [`근호 안이 같으므로 계수끼리 더해요. $(${a} + ${b})\\sqrt{${m}}$`] }); },
      (c) => { const m = c.rng.pick([2, 3, 5, 7]), a = c.rng.int(1, 4); return make(c, { stem: `$\\frac{${a}}{\\sqrt{${m}}}$ 의 분모를 유리화하면?`, answer: Tx(`$\\frac{${a === 1 ? '' : a}\\sqrt{${m}}}{${m}}$`), distract: [`$\\frac{${a}}{${m}}$`, `$${a}\\sqrt{${m}}$`, `$\\frac{${a === 1 ? '' : a}\\sqrt{${m}}}{${m + 1}}$`, `$\\frac{${a + 1}\\sqrt{${m}}}{${m}}$`], forceChoice: true, solution: [`분모와 분자에 $\\sqrt{${m}}$ 를 곱해요.`] }); },
      (c) => { const o = ['$\\sqrt{4}$', '$\\sqrt{2}$', '$\\pi$', '$0.\\dot{3}$', '$\\sqrt{3} + 1$', '$-\\sqrt{9}$']; return multi(c, { stem: '다음 중 무리수를 모두 고르세요.', options: o, correct: [1, 2, 4], solution: ['$\\sqrt{4} = 2$, $0.\\dot{3} = \\frac{1}{3}$, $-\\sqrt{9} = -3$ 은 유리수예요.'] }); },
      (c) => { const a = c.rng.int(2, 6); const arr = [a, a + 1].map((x) => x * x); return make(c, { stem: `$\\sqrt{${a * a + 1}}$ 보다 작은 가장 큰 정수는? (예: $\\sqrt{${a * a}} = ${a}$)`, answer: N(a), solution: [`$${a * a} < ${a * a + 1} < ${(a + 1) ** 2}$ 이므로 $${a} < \\sqrt{${a * a + 1}} < ${a + 1}$ → 정수 부분은 $${a}$`] }); }
    ]
  });

  /* ---------- 곱셈공식과 인수분해 ---------- */
  def({
    key: 'm_factor', name: '다항식의 곱셈과 인수분해', match: [/다항식의 곱셈과 인수분해/],
    concept: [
      { h: '곱셈공식', body: '$(a+b)^2 = a^2 + 2ab + b^2$, $(a-b)^2 = a^2 - 2ab + b^2$, $(a+b)(a-b) = a^2 - b^2$, $(x+a)(x+b) = x^2 + (a+b)x + ab$.' },
      { h: '인수분해', body: '다항식을 여러 다항식의 곱으로 나타내는 것. ① 공통인수 ② $a^2 \\pm 2ab + b^2 = (a \\pm b)^2$ ③ $a^2 - b^2 = (a+b)(a-b)$ ④ $x^2 + (a+b)x + ab = (x+a)(x+b)$' },
      { h: '인수분해 공식의 활용', body: '$99^2 - 1 = (99+1)(99-1) = 9800$ 처럼 수의 계산에도 써요.' }
    ],
    gens: [
      (c) => { const a = c.rng.nz(-6, 6), b = c.rng.nz(-6, 6); const cs = [1, a + b, a * b]; return make(c, { stem: `$(x ${sgn(a)})(x ${sgn(b)})$ 를 전개하면?`, answer: Tx(`$${poly(cs)}$`), distract: polyOpts(c.rng, cs, 'x'), forceChoice: true, solution: [`$x^2 + (${a} ${sgn(b)})x + (${a})(${b}) = ${poly(cs)}$`] }); },
      (c) => { const a = c.rng.int(2, 9), s = c.rng.sign() * a; const cs = [1, 2 * s, s * s]; return make(c, { stem: `$(x ${sgn(s)})^2$ 을 전개하면?`, answer: Tx(`$${poly(cs)}$`), distract: polyOpts(c.rng, cs, 'x').concat([`$x^2 ${sgn(s * s)}$`]), forceChoice: true, solution: [`$(a+b)^2 = a^2 + 2ab + b^2$ → $${poly(cs)}$`] }); },
      (c) => { const a = c.rng.int(2, 9), k = c.rng.int(1, 4); const cs = [k * k, 0, -a * a]; return make(c, { stem: `$(${k === 1 ? '' : k}x + ${a})(${k === 1 ? '' : k}x - ${a})$ 를 전개하면?`, answer: Tx(`$${poly(cs)}$`), distract: polyOpts(c.rng, cs, 'x').concat([`$${poly([k * k, 0, a * a])}$`]), forceChoice: true, solution: [`$(A+B)(A-B) = A^2 - B^2 = ${poly(cs)}$`] }); },
      (c) => { const a = c.rng.nz(-7, 7), b = c.rng.nz(-7, 7); if (a === b) return null; const cs = [1, a + b, a * b]; const ans = `(x ${sgn(a)})(x ${sgn(b)})`; const dd = [[a + 1, b], [a, b - 1], [-a, -b], [a + 1, b + 1]].map(([p, q]) => `(x ${sgn(p)})(x ${sgn(q)})`).filter((s) => s !== ans && s !== `(x ${sgn(b)})(x ${sgn(a)})`); return make(c, { stem: `$${poly(cs)}$ 을 인수분해하면?`, answer: Tx(`$${ans}$`), distract: dd.map((s) => `$${s}$`), forceChoice: true, solution: [`합이 $${a + b}$, 곱이 $${a * b}$ 인 두 수는 $${a}, ${b}$ → $${ans}$`] }); },
      (c) => { const a = c.rng.int(2, 12); return make(c, { stem: `$x^2 - ${a * a}$ 을 인수분해하면?`, answer: Tx(`$(x + ${a})(x - ${a})$`), distract: [`$(x - ${a})^2$`, `$(x + ${a})^2$`, `$(x + ${a * a})(x - 1)$`, `$x(x - ${a * a})$`], forceChoice: true, solution: ['$a^2 - b^2 = (a+b)(a-b)$'] }); },
      (c) => { const m = c.rng.int(2, 9); const a = c.rng.int(10, 60); return make(c, { stem: `인수분해 공식을 이용하여 $${a + 1}^2 - ${a - 1}^2$ 의 값을 구하세요.`, answer: N(4 * a), solution: [`$(${a + 1} + ${a - 1})(${a + 1} - ${a - 1}) = ${2 * a} \\times 2 = ${4 * a}$`] }); },
      (c) => { const p = c.rng.int(2, 4), a = c.rng.int(1, 5), b = c.rng.int(1, 5); if (gcd(a, b) !== 1) return null; const sol = `${p}(${poly([a, b])})`; return make(c, { stem: `$${poly([p * a, p * b])}$ 에서 공통인수를 묶어 인수분해하면?`, answer: Tx(`$${sol}$`), distract: [`$${a}(${poly([p, b])})$`, `$${b}(${poly([a, p])})$`, `$${p + 1}(${poly([a, b])})$`, `$${p}(${poly([a, b + 1])})$`, `$${poly([a, b])}$`], forceChoice: true, solution: [`공통인수 $${p}$ 로 묶으면 $${sol}$`] }); }
    ]
  });

  /* ---------- 이차방정식 ---------- */
  def({
    key: 'm_quadeq', name: '이차방정식', match: [/이차방정식/],
    concept: [
      { h: '인수분해로 풀기', body: '$(x - p)(x - q) = 0$ 이면 $x = p$ 또는 $x = q$. 중근: $(x - p)^2 = 0$ → $x = p$.' },
      { h: '근의 공식', body: '$ax^2 + bx + c = 0$ 의 해: $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$. <b>판별식</b> $D = b^2 - 4ac$: $D > 0$ 서로 다른 두 실근, $D = 0$ 중근, $D < 0$ 실근 없음.' },
      { h: '근과 계수의 관계', body: '두 근을 $\\alpha, \\beta$ 라 하면 $\\alpha + \\beta = -\\frac{b}{a}$, $\\alpha\\beta = \\frac{c}{a}$.' }
    ],
    gens: [
      (c) => { const p = c.rng.nz(-7, 7), q = c.rng.nz(-7, 7); if (p === q) return null; const cs = [1, -(p + q), p * q]; return make(c, { stem: `이차방정식 $${poly(cs)} = 0$ 의 두 근의 합은?`, answer: N(p + q), solution: [`$(x ${sgn(-p)})(x ${sgn(-q)}) = 0$ → $x = ${p}, ${q}$. 합 $${p + q}$`] }); },
      (c) => { const p = c.rng.nz(-7, 7), q = c.rng.nz(-7, 7); if (p === q) return null; const cs = [1, -(p + q), p * q]; const lo = Math.min(p, q), hi = Math.max(p, q); return make(c, { stem: `이차방정식 $${poly(cs)} = 0$ 의 두 근 중 큰 근은?`, answer: N(hi), solution: [`$(x ${sgn(-p)})(x ${sgn(-q)}) = 0$ → 두 근은 $${lo}, ${hi}$`] }); },
      (c) => { const a = c.rng.int(1, 3), b = c.rng.nz(-6, 6), cc = c.rng.nz(-6, 6); const D = b * b - 4 * a * cc; const cnt = D > 0 ? 2 : D === 0 ? 1 : 0; return make(c, { stem: `이차방정식 $${poly([a, b, cc])} = 0$ 의 서로 다른 실근의 개수는?`, answer: N(cnt, '개'), solution: [`판별식 $D = ${b}^2 - 4 \\times ${a} \\times ${P(cc)} = ${D}$ ${D > 0 ? '> 0 → 2개' : D === 0 ? '= 0 → 1개(중근)' : '< 0 → 0개'}`] }); },
      (c) => { const m = c.rng.int(1, 9); const k = m * m; return make(c, { stem: `이차방정식 $x^2 = ${k}$ 의 해는?`, answer: Tx(`$x = \\pm ${m}$`), distract: [`$x = ${m}$`, `$x = -${m}$`, `$x = \\pm ${k}$`, `$x = ${k}$`], forceChoice: true, solution: [`$x = \\pm\\sqrt{${k}} = \\pm ${m}$`] }); },
      (c) => { const n = c.rng.int(3, 12); return make(c, { stem: `연속하는 두 자연수의 곱이 $${n * (n + 1)}$ 일 때 두 수의 합은?`, answer: N(2 * n + 1), solution: [`작은 수를 $x$ 라 하면 $x(x+1) = ${n * (n + 1)}$ → $x = ${n}$. 합 $= ${2 * n + 1}$`] }); },
      (c) => { const a = c.rng.int(1, 3), p = c.rng.nz(-5, 5), q = c.rng.nz(-5, 5); const A = a; const b = -A * (p + q), cc = A * p * q; return make(c, { stem: `이차방정식 $${poly([A, b, cc])} = 0$ 의 두 근의 곱은?`, answer: Fr(cc, A), solution: [`근과 계수의 관계: $\\alpha\\beta = \\frac{c}{a} = ${fx(F(cc, A))}$`] }); },
      (c) => { const x = c.rng.int(2, 6), y = x + c.rng.int(1, 4); const area = x * y; return make(c, { stem: `가로가 세로보다 ${y - x}cm 더 긴 직사각형의 넓이가 $${area}\\text{cm}^2$ 일 때 세로의 길이는?`, answer: N(x, 'cm'), solution: [`세로 $x$ → $x(x + ${y - x}) = ${area}$, $x^2 + ${y - x}x - ${area} = 0$, $x = ${x}$`] }); }
    ]
  });

  /* ---------- 이차함수 ---------- */
  def({
    key: 'm_quadfn', name: '이차함수와 그 그래프', match: [/이차함수와 그 그래프/],
    concept: [
      { h: '이차함수의 그래프', body: '$y = ax^2$ 의 그래프는 원점을 꼭짓점으로 하는 <b>포물선</b>. $a > 0$ 아래로 볼록, $a < 0$ 위로 볼록. $|a|$ 가 클수록 폭이 좁아요.', fig: () => Fig.plane({ xmin: -4, xmax: 4, ymin: -2, ymax: 8, fns: [{ f: (x) => x * x / 2, eq: 'y = x²/2' }, { f: (x) => x * x, eq: 'y = x²' }], width: 260, height: 280 }) },
      { h: '꼭짓점', body: '$y = a(x - p)^2 + q$ 의 꼭짓점은 $(p, q)$, 축은 직선 $x = p$. $y = ax^2 + bx + c$ 는 <b>완전제곱식</b>으로 고쳐서 꼭짓점을 구해요.' },
      { h: '최대·최소', body: '$a > 0$ 이면 $x = p$ 에서 <b>최솟값</b> $q$, $a < 0$ 이면 최댓값 $q$.' }
    ],
    gens: [
      (c) => { const a = c.rng.pick([1, 2, -1, -2, 3, -3]), p = c.rng.nz(-4, 4), q = c.rng.nz(-5, 5); return make(c, { stem: `이차함수 $y = ${a === 1 ? '' : a === -1 ? '-' : a}(x ${sgn(-p)})^2 ${sgn(q)}$ 의 그래프의 꼭짓점의 좌표는?`, answer: Tx(`$(${p}, ${q})$`), distract: [`$(${-p}, ${q})$`, `$(${p}, ${-q})$`, `$(${-p}, ${-q})$`, `$(${q}, ${p})$`], forceChoice: true, solution: [`$y = a(x - p)^2 + q$ 의 꼭짓점은 $(p, q)$ = $(${p}, ${q})$`] }); },
      (c) => { const p = c.rng.int(-3, 3), q = c.rng.int(-4, 4), a = c.rng.pick([1, -1, 2]); const b = -2 * a * p, cc = a * p * p + q; return make(c, { stem: `이차함수 $y = ${poly([a, b, cc])}$ 의 꼭짓점의 좌표는?`, answer: Tx(`$(${p}, ${q})$`), distract: [`$(${-p}, ${q})$`, `$(${p}, ${cc})$`, `$(${p}, ${-q})$`, `$(${-p}, ${cc})$`], forceChoice: true, solution: [`완전제곱식: $y = ${a === 1 ? '' : a === -1 ? '-' : a}(x ${sgn(-p)})^2 ${sgn(q)}$ → 꼭짓점 $(${p}, ${q})$`] }); },
      (c) => { const a = c.rng.pick([1, 2, 3]), sgnA = c.rng.sign(), p = c.rng.int(-3, 3), q = c.rng.int(-5, 5); const A = a * sgnA; return make(c, { stem: `이차함수 $y = ${A === 1 ? '' : A === -1 ? '-' : A}(x ${sgn(-p)})^2 ${sgn(q)}$ 의 ${A > 0 ? '최솟값' : '최댓값'}은?`, answer: N(q), solution: [`$a ${A > 0 ? '>' : '<'} 0$ 이므로 꼭짓점의 $y$ 좌표 $${q}$ 가 ${A > 0 ? '최솟값' : '최댓값'}`] }); },
      (c) => { const a = c.rng.pick([-2, -1, 1, 2]), p = c.rng.int(-2, 2), q = c.rng.int(-3, 3); return make(c, { stem: '그림의 포물선의 꼭짓점의 좌표는?', figure: Fig.plane({ xmin: -5, xmax: 5, ymin: -6, ymax: 8, fns: [{ f: (x) => a * (x - p) ** 2 + q, eq: 'y = ' + (a === 1 ? '' : a === -1 ? '−' : a) + '(x ' + (p < 0 ? '+ ' + (-p) : '− ' + p) + ')² ' + (q < 0 ? '− ' + (-q) : '+ ' + q) }], pts: [{ x: p, y: q, label: '꼭짓점' }], width: 280, height: 300 }), answer: Tx(`$(${p}, ${q})$`), distract: [`$(${-p}, ${q})$`, `$(${p}, ${-q})$`, `$(${q}, ${p})$`, `$(${-p}, ${-q})$`], forceChoice: true, solution: [`그래프의 가장 ${a > 0 ? '낮은' : '높은'} 점이 꼭짓점 $(${p}, ${q})$`] }); },
      (c) => { const a = c.rng.nz(-3, 3), p = c.rng.nz(-3, 3), q = c.rng.nz(-3, 3); return make(c, { stem: `이차함수 $y = ${a === 1 ? '' : a === -1 ? '-' : a}x^2$ 의 그래프를 $x$ 축의 방향으로 $${p}$, $y$ 축의 방향으로 $${q}$ 만큼 평행이동한 그래프의 식은?`, answer: Tx(`$y = ${a === 1 ? '' : a === -1 ? '-' : a}(x ${sgn(-p)})^2 ${sgn(q)}$`), distract: [`$y = ${a === 1 ? '' : a === -1 ? '-' : a}(x ${sgn(p)})^2 ${sgn(q)}$`, `$y = ${a === 1 ? '' : a === -1 ? '-' : a}(x ${sgn(-p)})^2 ${sgn(-q)}$`, `$y = ${a === 1 ? '' : a === -1 ? '-' : a}(x ${sgn(p)})^2 ${sgn(-q)}$`, `$y = ${a === 1 ? '' : a === -1 ? '-' : a}(x ${sgn(-q)})^2 ${sgn(p)}$`], forceChoice: true, solution: [`$y = a(x - p)^2 + q$ 꼴로 평행이동하면 $y = ${a}(x ${sgn(-p)})^2 ${sgn(q)}$`] }); }
    ]
  });

  /* ---------- 삼각비 ---------- */
  def({
    key: 'm_trig', name: '삼각비', match: [/삼각비/],
    concept: [
      { h: '삼각비의 정의', body: '직각삼각형에서 $\\sin A = \\frac{\\text{높이}}{\\text{빗변}}$, $\\cos A = \\frac{\\text{밑변}}{\\text{빗변}}$, $\\tan A = \\frac{\\text{높이}}{\\text{밑변}}$.', fig: () => Fig.rightTri(4, 3, { la: '밑변', lb: '높이', lc: '빗변', names: ['', 'A', ''] }) },
      { h: '특수각의 삼각비', body: '<table class="tt"><tr><th></th><th>30°</th><th>45°</th><th>60°</th></tr><tr><td>sin</td><td>1/2</td><td>√2/2</td><td>√3/2</td></tr><tr><td>cos</td><td>√3/2</td><td>√2/2</td><td>1/2</td></tr><tr><td>tan</td><td>√3/3</td><td>1</td><td>√3</td></tr></table>' },
      { h: '활용', body: '직각삼각형에서 한 변과 한 각을 알면 나머지 변을 구할 수 있어요. 높이 $= \\text{빗변} \\times \\sin A$.' }
    ],
    gens: [
      (c) => { const [a, b, h] = c.rng.pick(TRI.slice(0, 4)); const fn = c.rng.pick(['sin', 'cos', 'tan']); const val = { sin: F(b, h), cos: F(a, h), tan: F(b, a) }[fn]; return make(c, { stem: `직각삼각형 ABC 에서 $\\angle C = 90^\\circ$, $\\overline{BC} = ${b}$, $\\overline{AC} = ${a}$, $\\overline{AB} = ${h}$ 일 때 $\\${fn} A$ 의 값은?`, figure: Fig.rightTri(a, b, { la: a, lb: b, lc: h, names: ['A', 'B', 'C'].map(() => '').fill('') }), answer: Fr(val.n, val.d), solution: [`$\\${fn} A = ${{ sin: '\\frac{\\text{높이}}{\\text{빗변}}', cos: '\\frac{\\text{밑변}}{\\text{빗변}}', tan: '\\frac{\\text{높이}}{\\text{밑변}}' }[fn]} = ${fx(val)}$`] }); },
      (c) => { const t = c.rng.pick([['\\sin 30^\\circ', '\\frac{1}{2}'], ['\\cos 60^\\circ', '\\frac{1}{2}'], ['\\tan 45^\\circ', '1'], ['\\sin 60^\\circ', '\\frac{\\sqrt{3}}{2}'], ['\\cos 30^\\circ', '\\frac{\\sqrt{3}}{2}'], ['\\sin 45^\\circ', '\\frac{\\sqrt{2}}{2}'], ['\\tan 60^\\circ', '\\sqrt{3}'], ['\\tan 30^\\circ', '\\frac{\\sqrt{3}}{3}'], ['\\cos 45^\\circ', '\\frac{\\sqrt{2}}{2}']]); const all = ['\\frac{1}{2}', '1', '\\frac{\\sqrt{3}}{2}', '\\frac{\\sqrt{2}}{2}', '\\sqrt{3}', '\\frac{\\sqrt{3}}{3}']; return make(c, { stem: `$${t[0]}$ 의 값은?`, answer: Tx(`$${t[1]}$`), distract: all.filter((x) => x !== t[1]).map((x) => `$${x}$`), forceChoice: true, solution: ['특수각의 삼각비 표를 이용해요.'] }); },
      (c) => { const h = c.rng.int(2, 9) * 2, ang = c.rng.pick([30, 60]); const val = ang === 30 ? h / 2 : null; if (ang === 60) { return make(c, { stem: `빗변의 길이가 $${h}$ 이고 한 예각이 $60^\\circ$ 인 직각삼각형에서 그 각의 밑변의 길이는? ($\\cos 60^\\circ = \\frac{1}{2}$)`, figure: Fig.rightTri(1, 1.7, { la: 'x', lb: '', lc: h, angle: '60°' }), answer: N(h / 2), solution: [`$x = ${h} \\cos 60^\\circ = ${h / 2}$`] }); } return make(c, { stem: `빗변의 길이가 $${h}$ 이고 한 예각이 $30^\\circ$ 인 직각삼각형에서 그 각의 대변(높이)의 길이는? ($\\sin 30^\\circ = \\frac{1}{2}$)`, answer: N(h / 2), solution: [`높이 $= ${h} \\sin 30^\\circ = ${h / 2}$`] }); },
      (c) => { const h = c.rng.int(3, 10); return make(c, { stem: `직각이등변삼각형(내각 $45^\\circ$, $45^\\circ$, $90^\\circ$)에서 직각을 낀 한 변이 $${h}\\text{cm}$ 일 때 $\\tan 45^\\circ$ 의 값은?`, answer: N(1), solution: ['$\\tan 45^\\circ = \\frac{\\text{높이}}{\\text{밑변}} = \\frac{h}{h} = 1$'] }); },
      (c) => { const d = c.rng.int(10, 40), ang = c.rng.pick([30, 45, 60]); const t = { 30: [d, 'tan', d / Math.sqrt(3), `\\frac{${d}\\sqrt{3}}{3}`], 45: [d, 'tan', d, `${d}`], 60: [d, 'tan', d * Math.sqrt(3), `${d}\\sqrt{3}`] }[ang]; return make(c, { stem: `건물에서 $${d}\\text{m}$ 떨어진 지점에서 건물 꼭대기를 올려본각이 $${ang}^\\circ$ 일 때 건물의 높이는? (눈높이는 무시, $\\tan 30^\\circ = \\frac{\\sqrt{3}}{3}$, $\\tan 45^\\circ = 1$, $\\tan 60^\\circ = \\sqrt{3}$)`, answer: Tx(`$${t[3]}\\text{m}$`), distract: [`$${d * 2}\\text{m}$`, `$${d}\\text{m}$`, `$\\frac{${d}}{2}\\text{m}$`, `$${d}\\sqrt{2}\\text{m}$`, `$${d}\\sqrt{3}\\text{m}$`, `$\\frac{${d}\\sqrt{3}}{3}\\text{m}$`].filter((x) => x !== `$${t[3]}\\text{m}$`), forceChoice: true, solution: [`높이 $= ${d} \\tan ${ang}^\\circ = ${t[3]}$`] }); }
    ]
  });

  /* ---------- 원의 성질 ---------- */
  def({
    key: 'm_circle', name: '원의 성질', match: [/^\d+\.\s*원의 성질$/],
    concept: [
      { h: '현과 접선', body: '원의 중심에서 현에 내린 수선은 현을 이등분해요. 원 밖의 한 점에서 그은 두 접선의 길이는 같아요. 접선은 접점에서의 반지름과 수직이에요.', fig: () => Fig.tangent(2, 4) },
      { h: '원주각', body: '한 호에 대한 <b>원주각</b>의 크기는 그 호에 대한 <b>중심각의 크기의 $\\frac{1}{2}$</b> 이에요. 같은 호에 대한 원주각은 모두 같고, 반원에 대한 원주각은 $90^\\circ$.', fig: () => Fig.circleAngles(100) },
      { h: '원에 내접하는 사각형', body: '원에 내접하는 사각형에서 대각의 크기의 합은 $180^\\circ$ 예요.' }
    ],
    gens: [
      (c) => { const a = c.rng.int(15, 85) * 2; return make(c, { stem: `원 O 에서 호 AB 에 대한 중심각의 크기가 $${a}^\\circ$ 일 때 원주각 $\\angle APB$ 의 크기는?`, figure: Fig.circleAngles(a, { center: a + '°', inscribed: '?' }), answer: N(a / 2, '°'), solution: [`원주각 $= \\frac{1}{2} \\times$ 중심각 $= ${a / 2}^\\circ$`] }); },
      (c) => { const a = c.rng.int(20, 80); return make(c, { stem: `원 O 에서 호 AB 에 대한 원주각의 크기가 $${a}^\\circ$ 일 때 중심각 $\\angle AOB$ 의 크기는?`, figure: Fig.circleAngles(2 * a, { center: '?', inscribed: a + '°' }), answer: N(2 * a, '°'), solution: [`중심각 $= 2 \\times$ 원주각 $= ${2 * a}^\\circ$`] }); },
      (c) => { const r = c.rng.int(3, 10), d = Math.floor(Math.sqrt(r * r * 0.5)); const h = c.rng.pick([[3, 4, 5], [6, 8, 10], [5, 12, 13]]); return make(c, { stem: `반지름이 $${h[2]}\\text{cm}$ 인 원에서 중심으로부터 $${h[0]}\\text{cm}$ 떨어진 현의 길이는?`, figure: Fig.circle({ show: 'chord', label: '현' }), answer: N(2 * h[1], 'cm'), solution: [`현의 절반 $= \\sqrt{${h[2]}^2 - ${h[0]}^2} = ${h[1]}$ → 현의 길이 $${2 * h[1]}\\text{cm}$`] }); },
      (c) => { const [a, b, hh] = c.rng.pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [6, 8, 10]]); return make(c, { stem: `원 O 밖의 한 점 P 에서 원에 그은 접선의 접점을 T 라 하자. 반지름 $\\overline{OT} = ${a}$, $\\overline{OP} = ${hh}$ 일 때 접선의 길이 $\\overline{PT}$ 는?`, figure: Fig.tangent(a, hh), answer: N(b, 'cm'), solution: [`$\\overline{OT} \\perp \\overline{PT}$ 이므로 $\\overline{PT} = \\sqrt{${hh}^2 - ${a}^2} = ${b}$`] }); },
      (c) => { const a = c.rng.int(60, 120); return make(c, { stem: `원에 내접하는 사각형 ABCD 에서 $\\angle A = ${a}^\\circ$ 일 때 $\\angle C$ 의 크기는?`, answer: N(180 - a, '°'), solution: [`내접사각형의 대각의 합은 $180^\\circ$ → $${180 - a}^\\circ$`] }); },
      (c) => { const a = c.rng.int(20, 80); return make(c, { stem: `AB 가 원의 지름이고 점 P 가 원 위의 점일 때 $\\angle APB$ 의 크기는? (이때 $\\angle PAB = ${a}^\\circ$ 일 때 $\\angle PBA$ 도 구해 합을 생각해 보세요)`.replace(/ \(이때.*$/, ''), answer: N(90, '°'), solution: ['반원에 대한 원주각은 항상 $90^\\circ$ 예요.'] }); }
    ]
  });

  /* ---------- 통계 (중3) ---------- */
  def({
    key: 'm_stats2', name: '통계 (분산·상자그림·산점도)', match: [/^\d+\.\s*통계 \(상자그림·산점도\)/, /^\d+\.\s*통계$/],
    concept: [
      { h: '분산과 표준편차', body: '<b>편차</b> $=$ 변량 $-$ 평균, <b>분산</b> $=$ (편차)$^2$의 평균, <b>표준편차</b> $= \\sqrt{\\text{분산}}$. 표준편차가 클수록 자료가 평균에서 멀리 흩어져 있어요.' },
      { h: '상자그림', body: '최솟값, 제1사분위수 $Q_1$, 중앙값 $Q_2$, 제3사분위수 $Q_3$, 최댓값을 나타내요. 사분범위 $= Q_3 - Q_1$.', fig: () => Fig.box(12, 20, 27, 35, 48) },
      { h: '산점도와 상관관계', body: '두 변량 $x, y$ 의 순서쌍을 좌표평면에 점으로 찍은 그래프. 점이 오른쪽 위로 모이면 <b>양의 상관관계</b>, 오른쪽 아래로 모이면 <b>음의 상관관계</b>, 흩어져 있으면 상관관계가 없어요.', fig: () => Fig.scatter([[1, 2], [2, 3], [3, 3.5], [4, 5], [5, 6], [6, 6.5], [7, 8], [8, 9]]) }
    ],
    gens: [
      (c) => { const m = c.rng.int(5, 12), d = [c.rng.int(1, 4), c.rng.int(1, 4)]; const e = [-d[0], d[0], -d[1], d[1]]; const arr = e.map((x) => m + x); const v = e.reduce((a, b) => a + b * b, 0) / 4; return make(c, { stem: `다음 자료의 분산은? $${c.rng.shuffle(arr).join(', ')}$`, answer: Number.isInteger(v) ? N(v) : D(v, 2), solution: [`평균 $= ${m}$, 편차의 제곱: $${e.map((x) => x * x).join(', ')}$ → 분산 $= ${v}$`] }); },
      (c) => { const m = c.rng.int(5, 12), s = c.rng.int(1, 5); const arr = [m - s, m + s, m - s, m + s]; return make(c, { stem: `자료 $${arr.join(', ')}$ 의 표준편차는?`, answer: N(s), solution: [`평균 $${m}$, 분산 $= ${s * s}$, 표준편차 $= \\sqrt{${s * s}} = ${s}$`] }); },
      (c) => { const mn = c.rng.int(5, 15), q1 = mn + c.rng.int(3, 8), md = q1 + c.rng.int(3, 8), q3 = md + c.rng.int(3, 8), mx = q3 + c.rng.int(3, 10); return make(c, { stem: '상자그림에서 사분범위 $Q_3 - Q_1$ 의 값은?', figure: Fig.box(mn, q1, md, q3, mx), answer: N(q3 - q1), solution: [`$Q_1 = ${q1}$, $Q_3 = ${q3}$ → $${q3} - ${q1} = ${q3 - q1}$`] }); },
      (c) => { const kind = c.rng.pick(['양의 상관관계', '음의 상관관계', '상관관계가 없다']); const pts = []; for (let i = 1; i <= 9; i++) { const x = i; let y; if (kind === '양의 상관관계') y = Math.min(9.5, i + c.rng.int(-1, 1) * 0.6); else if (kind === '음의 상관관계') y = Math.max(0.5, 10 - i + c.rng.int(-1, 1) * 0.6); else y = c.rng.int(1, 9); pts.push([x, y]); } const my = pts.reduce((a, p) => a + p[1], 0) / 9, sxy = pts.reduce((a, p) => a + (p[0] - 5) * (p[1] - my), 0), sxx = pts.reduce((a, p) => a + (p[0] - 5) ** 2, 0), syy = pts.reduce((a, p) => a + (p[1] - my) ** 2, 0), rr = syy ? sxy / Math.sqrt(sxx * syy) : 0; if (kind === '상관관계가 없다' ? Math.abs(rr) > 0.25 : kind === '양의 상관관계' ? rr < 0.8 : rr > -0.8) return null; return make(c, { stem: '산점도를 보고 두 변량 사이의 상관관계를 말하세요.', figure: Fig.scatter(pts, { xlabel: 'x', ylabel: 'y' }), answer: Tx(kind), distract: ['양의 상관관계', '음의 상관관계', '상관관계가 없다', '알 수 없다'].filter((x) => x !== kind), forceChoice: true, solution: [kind === '양의 상관관계' ? '$x$ 가 커질 때 $y$ 도 커지는 경향이 있어요.' : kind === '음의 상관관계' ? '$x$ 가 커질 때 $y$ 는 작아지는 경향이 있어요.' : '점들이 뚜렷한 방향 없이 흩어져 있어요.'] }); },
      (c) => { const m = c.rng.int(40, 80), s1 = c.rng.int(2, 8), s2 = s1 + c.rng.int(2, 6); return make(c, { stem: `A 반의 수학 점수의 표준편차는 $${s1}$ 점, B 반의 표준편차는 $${s2}$ 점이고 평균은 같아요. 점수가 더 고르게 분포된 반은?`, answer: Tx('A 반'), distract: ['B 반', '두 반이 같다', '알 수 없다', '평균이 다르다'], forceChoice: true, solution: ['표준편차가 작을수록 자료가 평균 주위에 더 모여 있어요(고르다).'] }); }
    ]
  });
  /* ===== 새 문제 틀 (확장 시드 'X…' 에서만 쓰여요 — 이전에 은행에 들어간 문제는 그대로예요) ===== */
  engine.addExt('m_linfn', [
    (c) => { const a = c.rng.nz(-5, 5), b = c.rng.int(-9, 9), x0 = c.rng.int(-4, 5); return make(c, { stem: `일차함수 $y = ${poly([a, b])}$ 에서 $x = ${x0}$ 일 때 $y$ 의 값은?`, answer: N(a * x0 + b), solution: [`$y = ${a} \\times (${x0}) ${sgn(b)} = ${a * x0 + b}$`] }); },
    (c) => { const a = c.rng.nz(-4, 4), b = c.rng.int(-8, 8), x1 = c.rng.int(-3, 0), x2 = c.rng.int(1, 4); return make(c, { stem: `두 점 $(${x1}, ${a * x1 + b})$, $(${x2}, ${a * x2 + b})$ 를 지나는 직선의 $y$ 절편은?`, answer: N(b), solution: [`기울기 $\\frac{${a * x2 + b} - (${a * x1 + b})}{${x2} - (${x1})} = ${a}$, $y$ 절편은 $${b}$`] }); },
    (c) => { const a = c.rng.nz(-4, 4), b = c.rng.nz(-9, 9); return make(c, { stem: `기울기가 $${a}$ 이고 $y$ 절편이 $${b}$ 인 직선의 $x$ 절편은?`, answer: Fr(-b, a), solution: [`$y = ${poly([a, b])}$ 에서 $y = 0$ 이면 $x = ${tf(-b, a)}$`] }); },
    (c) => { const a = c.rng.int(-4, 4), cc = c.rng.int(-4, 4); if (a === cc) return null; const x0 = c.rng.int(-4, 5), b = c.rng.int(-6, 6), d = (a - cc) * x0 + b; return make(c, { stem: `두 직선 $y = ${poly([a, b])}$ 와 $y = ${poly([cc, d])}$ 의 교점의 $x$ 좌표는?`, answer: N(x0), solution: [`$${poly([a, b])} = ${poly([cc, d])}$ 를 풀면 $x = ${x0}$`] }); },
    (c) => { const a = c.rng.nz(-4, 4), p = c.rng.int(-3, 4), q = c.rng.int(-8, 8); return make(c, { stem: `기울기가 $${a}$ 이고 점 $(${p}, ${q})$ 를 지나는 직선의 $y$ 절편은?`, answer: N(q - a * p), solution: [`$y = ${a}x + b$ 에 대입: $b = ${q} - ${a} \\times (${p}) = ${q - a * p}$`] }); },
    (c) => { const a = c.rng.pick([1, 2, 3, 4, -1, -2, -3, -4]), k = c.rng.int(1, 5), b = a * k; const area = Math.abs(a) * k * k; return make(c, { stem: `직선 $y = ${poly([a, b])}$ 와 $x$ 축, $y$ 축으로 둘러싸인 삼각형의 넓이는?`, answer: Fr(area, 2), solution: [`$x$ 절편 $${-k}$, $y$ 절편 $${b}$ → 넓이 $\\frac{1}{2} \\times ${k} \\times ${Math.abs(b)} = ${tf(area, 2)}$`] }); }
  ]);
  engine.addExt('m_prob', [
    (c) => { const k = c.rng.int(2, 12); let cnt = 0; for (let i = 1; i <= 6; i++) for (let j = 1; j <= 6; j++) if (i + j === k) cnt++; return make(c, { stem: `서로 다른 두 개의 주사위를 동시에 던질 때, 눈의 합이 $${k}$ 일 확률은?`, answer: Fr(cnt, 36), solution: [`눈의 합이 $${k}$ 인 경우는 $${cnt}$ 가지, 전체 $36$ 가지 → $${tf(cnt, 36)}$`] }); },
    (c) => { const n = c.rng.int(2, 5); return make(c, { stem: `동전 $${n}$ 개를 동시에 던질 때, 모두 앞면이 나올 확률은?`, answer: Fr(1, 2 ** n), solution: [`$\\left(\\frac{1}{2}\\right)^{${n}} = ${tf(1, 2 ** n)}$`] }); },
    (c) => { const a = c.rng.int(3, 7), b = c.rng.int(2, 6); return make(c, { stem: `흰 공 $${a}$ 개, 검은 공 $${b}$ 개가 들어 있는 주머니에서 한 개를 꺼낼 때, 흰 공일 확률은?`, answer: Fr(a, a + b), solution: [`$\\frac{${a}}{${a + b}}$`] }); },
    (c) => { const a = c.rng.int(3, 6), b = c.rng.int(2, 5); return make(c, { stem: `흰 공 $${a}$ 개, 검은 공 $${b}$ 개가 들어 있는 주머니에서 두 개를 동시에 꺼낼 때, 모두 흰 공일 확률은?`, answer: Fr(comb(a, 2), comb(a + b, 2)), solution: [`$\\frac{{}_{${a}}\\mathrm{C}_{2}}{{}_{${a + b}}\\mathrm{C}_{2}} = ${tf(comb(a, 2), comb(a + b, 2))}$`] }); },
    (c) => { const n = c.rng.int(10, 30), k = c.rng.int(2, 7); return make(c, { stem: `$1$ 부터 $${n}$ 까지의 자연수가 하나씩 적힌 카드 중에서 한 장을 뽑을 때, $${k}$ 의 배수가 나올 확률은?`, answer: Fr(Math.floor(n / k), n), solution: [`$${k}$ 의 배수는 $${Math.floor(n / k)}$ 개 → $${tf(Math.floor(n / k), n)}$`] }); },
    (c) => { const p = c.rng.pick([2, 3, 4, 5]), q = c.rng.pick([3, 4, 5, 6]); return make(c, { stem: `두 사건 A, B 가 서로 영향을 주지 않고, A 가 일어날 확률이 $\\frac{1}{${p}}$, B 가 일어날 확률이 $\\frac{1}{${q}}$ 일 때, 두 사건이 모두 일어날 확률은?`, answer: Fr(1, p * q), solution: [`$\\frac{1}{${p}} \\times \\frac{1}{${q}} = ${tf(1, p * q)}$`] }); }
  ]);
  engine.addExt('m_similar', [
    (c) => { const m = c.rng.int(1, 3), n = m + c.rng.int(1, 3), p = m * c.rng.int(2, 6); return make(c, { stem: `닮음비가 $${m}:${n}$ 인 두 닮은 도형에서 작은 도형의 둘레가 $${p}\\text{cm}$ 이면 큰 도형의 둘레는?`, answer: Fr(p * n, m, 'cm'), solution: [`둘레의 비도 $${m}:${n}$ 이므로 $${p} \\times \\frac{${n}}{${m}} = ${tf(p * n, m)}$`] }); },
    (c) => { const m = c.rng.pick([1, 2]), n = m === 1 ? c.rng.int(2, 4) : c.rng.pick([3, 4]), v = (m ** 3) * c.rng.int(1, 4); return make(c, { stem: `닮음비가 $${m}:${n}$ 인 두 닮은 입체도형에서 작은 입체도형의 부피가 $${v}\\text{cm}^3$ 이면 큰 입체도형의 부피는?`, answer: Fr(v * n ** 3, m ** 3, 'cm³'), solution: [`부피의 비는 $${m ** 3}:${n ** 3}$ 이므로 $${v} \\times \\frac{${n ** 3}}{${m ** 3}} = ${tf(v * n ** 3, m ** 3)}$`] }); },
    (c) => { const m = c.rng.int(2, 5), n = m + c.rng.int(1, 4), x = m * c.rng.int(2, 6); return make(c, { stem: `$\\triangle ABC \\backsim \\triangle DEF$ 이고 $\\overline{AB}:\\overline{DE} = ${m}:${n}$ 이다. $\\overline{BC} = ${x}\\text{cm}$ 일 때 $\\overline{EF}$ 의 길이는?`, answer: Fr(x * n, m, 'cm'), solution: [`$\\overline{BC}:\\overline{EF} = ${m}:${n}$ → $\\overline{EF} = ${x} \\times \\frac{${n}}{${m}} = ${tf(x * n, m)}$`] }); }
  ]);
  engine.addExt('m_figprops', [
    (c) => { const a = c.rng.int(3, 12), b = c.rng.int(3, 12); return make(c, { stem: `평행사변형 ABCD 에서 $\\overline{AB} = ${a}\\text{cm}$, $\\overline{BC} = ${b}\\text{cm}$ 일 때, 평행사변형의 둘레는?`, answer: N(2 * (a + b), 'cm'), solution: [`$2 \\times (${a} + ${b}) = ${2 * (a + b)}$`] }); },
    (c) => { const d1 = c.rng.int(3, 12) * 2, d2 = c.rng.int(3, 12) * 2; return make(c, { stem: `마름모의 두 대각선의 길이가 $${d1}\\text{cm}$, $${d2}\\text{cm}$ 일 때, 마름모의 넓이는?`, answer: N(d1 * d2 / 2, 'cm²'), solution: [`$\\frac{1}{2} \\times ${d1} \\times ${d2} = ${d1 * d2 / 2}$`] }); },
    (c) => { const [a, b, h] = c.rng.pick([[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17], [9, 12, 15]]); return make(c, { stem: `가로가 $${a}\\text{cm}$, 세로가 $${b}\\text{cm}$ 인 직사각형의 대각선의 길이는?`, answer: N(h, 'cm'), solution: [`$\\sqrt{${a}^2 + ${b}^2} = ${h}$`] }); },
    (c) => { const a = c.rng.int(40, 110), b = c.rng.int(30, 70); return make(c, { stem: `삼각형의 두 내각의 크기가 $${a}^\\circ$, $${b}^\\circ$ 일 때, 나머지 한 내각의 크기는?`, answer: N(180 - a - b, '°'), solution: [`$180^\\circ - ${a}^\\circ - ${b}^\\circ = ${180 - a - b}^\\circ$`] }); }
  ]);
  /* ===== 새 문제 틀 2차 (확장 시드 'X…') ===== */
  engine.addExt('m_prime', [
    (c) => { const n = c.rng.pick([12, 18, 20, 24, 28, 30, 36, 40, 42, 45, 48, 50, 60, 72, 84, 90, 96, 100]); let k = 0; for (let i = 1; i <= n; i++) if (n % i === 0) k++; return make(c, { stem: `$${n}$ 의 약수의 개수는?`, answer: N(k, '개'), solution: [`$${n}$ 의 약수를 모두 세면 $${k}$ 개`] }); },
    (c) => { const n = c.rng.int(10, 50); let k = 0; for (let i = 2; i <= n; i++) { let p = true; for (let j = 2; j * j <= i; j++) if (i % j === 0) { p = false; break; } if (p) k++; } return make(c, { stem: `$${n}$ 이하의 소수의 개수는?`, answer: N(k, '개'), solution: [`$${n}$ 이하의 소수를 모두 세면 $${k}$ 개`] }); },
    (c) => { const a = c.rng.int(2, 12) * c.rng.int(2, 6), b = c.rng.int(2, 12) * c.rng.int(2, 6); return make(c, { stem: `두 수 $${a}$ 와 $${b}$ 의 최대공약수는?`, answer: N(gcd(a, b)), solution: [`$${a}$ 와 $${b}$ 의 공약수 중 가장 큰 수 $${gcd(a, b)}$`] }); },
    (c) => { const a = c.rng.int(2, 12), b = c.rng.int(2, 12); return make(c, { stem: `두 수 $${a}$ 와 $${b}$ 의 최소공배수는?`, answer: N(lcm(a, b)), solution: [`$${lcm(a, b)}$`] }); },
    (c) => { const n = c.rng.pick([12, 18, 20, 24, 28, 30, 36, 40, 42, 45, 48, 60, 72, 84, 90]); let s = 0, x = n; for (let p = 2; p <= n; p++) if (x % p === 0) { s += p; while (x % p === 0) x /= p; } return make(c, { stem: `$${n}$ 의 모든 소인수의 합은?`, answer: N(s), solution: [`$${n}$ 의 소인수를 모두 더하면 $${s}$`] }); }
  ]);
  engine.addExt('m_trig', [
    (c) => { const [a, b, h] = c.rng.pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29]]); const sw = c.rng.chance(0.5); return make(c, { stem: `직각삼각형 ABC 에서 $\\angle C = 90^\\circ$, $\\overline{BC} = ${sw ? a : b}$, $\\overline{AC} = ${sw ? b : a}$, $\\overline{AB} = ${h}$ 일 때 $\\sin A$ 의 값은?`, answer: Fr(sw ? a : b, h), solution: [`$\\sin A = \\frac{\\overline{BC}}{\\overline{AB}} = ${tf(sw ? a : b, h)}$`] }); },
    (c) => { const k = c.rng.pick([[30, 60], [60, 30], [45, 45]]); const sol = { '30': ['$1$', '$\\frac{1}{2} + \\frac{1}{2} = 1$'], '60': ['$\\sqrt{3}$', '$\\frac{\\sqrt{3}}{2} + \\frac{\\sqrt{3}}{2} = \\sqrt{3}$'], '45': ['$\\sqrt{2}$', '$\\frac{\\sqrt{2}}{2} + \\frac{\\sqrt{2}}{2} = \\sqrt{2}$'] }[String(k[0])]; return make(c, { stem: `$\\sin ${k[0]}^\\circ + \\cos ${k[1]}^\\circ$ 의 값은?`, answer: Tx(sol[0]), distract: ['$1$', '$\\frac{1}{2}$', '$\\frac{\\sqrt{2}}{2}$', '$\\frac{\\sqrt{3}}{2}$', '$\\sqrt{2}$', '$\\sqrt{3}$', '$2$'].filter((s) => s !== sol[0]), forceChoice: true, solution: [sol[1]] }); },
    (c) => { const a = c.rng.int(2, 9), t = c.rng.pick([45]); return make(c, { stem: `직각이등변삼각형에서 직각을 낀 한 변의 길이가 $${a}\\text{cm}$ 이다. 이 삼각형의 넓이는?`, answer: Fr(a * a, 2, 'cm²'), solution: [`$\\frac{1}{2} \\times ${a} \\times ${a} = ${tf(a * a, 2)}$`] }); }
  ]);
  engine.addExt('m_prob', [
    (c) => { const n = c.rng.int(3, 8); return make(c, { stem: `서로 다른 주사위 두 개를 동시에 던질 때, 두 눈이 같을 확률은?`, answer: Fr(1, 6), solution: [`같은 눈이 나오는 경우 $6$ 가지 / $36$ → $\\frac{1}{6}$`] }); },
    (c) => { const a = c.rng.int(2, 6), b = c.rng.int(2, 6); return make(c, { stem: `빨간 공 $${a}$ 개, 파란 공 $${b}$ 개가 들어 있는 주머니에서 한 개를 꺼낼 때, 빨간 공이 아닐 확률은?`, answer: Fr(b, a + b), solution: [`$1 - \\frac{${a}}{${a + b}} = ${tf(b, a + b)}$`] }); },
    (c) => { const n = c.rng.int(3, 6); return make(c, { stem: `동전 $${n}$ 개를 동시에 던질 때, 적어도 한 개는 앞면이 나올 확률은?`, answer: Fr(2 ** n - 1, 2 ** n), solution: [`$1 - \\left(\\frac{1}{2}\\right)^{${n}} = ${tf(2 ** n - 1, 2 ** n)}$`] }); }
  ]);
  /* ===== 국어 독해형 함정 문제 (확장 시드 'X…'): 나이·단위·부등식 범위·다리 수·자리 바꾸기·비복원 추출 ===== */
  engine.addExt('m_lineq', [
    (c) => { const b = c.rng.int(3, 12), k = c.rng.int(2, 4), x = c.rng.int(2, 15), a = k * (b + x) - x; return make(c, { stem: `현재 아버지의 나이는 $${a}$ 세, 아들의 나이는 $${b}$ 세입니다. 몇 년 후에 아버지의 나이가 아들 나이의 $${k}$ 배가 됩니까?`, answer: N(x, '년'), solution: [`$x$ 년 후 아버지는 $${a} + x$ 세, 아들은 $${b} + x$ 세`, `$${a} + x = ${k}(${b} + x)$ 에서 $x = ${x}$ 이므로 $${x}$ 년 후`] }); },
    (c) => { const v = 6 * c.rng.int(2, 15), m = 10 * c.rng.int(1, 12), d = (v * m) / 60; return make(c, { stem: `시속 $${v}\\text{km}$ 의 일정한 속력으로 $${m}$ 분 동안 달렸습니다. 달린 거리는 몇 km 인가요?`, answer: N(d, 'km'), solution: [`$${m}$ 분 $= \\frac{${m}}{60}$ 시간 (단위를 시간으로 맞춰요)`, `$${v} \\times \\frac{${m}}{60} = ${d}$ km`] }); }
  ], 3, 2);
  engine.addExt('m_ineq', [
    (c) => { const a = c.rng.int(-9, 4), b = c.rng.int(a + 3, a + 14), lc = c.rng.int(0, 1), uc = c.rng.int(0, 1); const n = b - a - 1 + lc + uc; return make(c, { stem: `부등식 $${a} ${lc ? '\\le' : '<'} x ${uc ? '\\le' : '<'} ${b}$ 을 만족하는 정수 $x$ 는 모두 몇 개인가요?`, answer: N(n, '개'), solution: [`경계 $${a}$, $${b}$ 를 포함하는지 확인해요`, `$${a}$ ${lc ? '부터' : '다음 수부터'} $${b}$ ${uc ? '까지' : '바로 앞 수까지'} 세면 $${n}$ 개`] }); }
  ], 3, 2);
  engine.addExt('m_simul', [
    (c) => { const r = c.rng.int(2, 12), ch = c.rng.int(2, 12), n = r + ch, L = 4 * r + 2 * ch; return make(c, { stem: `닭과 토끼가 모두 $${n}$ 마리 있고, 다리의 수를 모두 합하면 $${L}$ 개입니다. 토끼는 몇 마리인가요?`, answer: N(r, '마리'), solution: [`토끼를 $x$ 마리, 닭을 $${n} - x$ 마리라 하면 $4x + 2(${n} - x) = ${L}$`, `$2x = ${L - 2 * n}$ 에서 $x = ${r}$ 마리`] }); },
    (c) => { const t = c.rng.int(1, 8), u = c.rng.int(t + 1, 9); return make(c, { stem: `십의 자리 숫자와 일의 자리 숫자의 합이 $${t + u}$ 인 두 자리 자연수가 있습니다. 이 수의 십의 자리와 일의 자리를 바꾼 수는 처음 수보다 $${9 * (u - t)}$ 만큼 큽니다. 처음 수를 구하세요.`, answer: N(10 * t + u), solution: [`십의 자리를 $x$, 일의 자리를 $y$ 라 하면 $x + y = ${t + u}$`, `바꾼 수 $-$ 처음 수 $= 9(y - x) = ${9 * (u - t)}$ 이므로 $y - x = ${u - t}$`, `$x = ${t}$, $y = ${u}$ 이므로 처음 수는 $${10 * t + u}$`] }); }
  ], 3, 2);
  engine.addExt('m_prob', [
    (c) => { const a = c.rng.int(3, 8), b = c.rng.int(2, 7); const n = a + b; return make(c, { stem: `빨간 공 $${a}$ 개, 파란 공 $${b}$ 개가 들어 있는 주머니에서 공을 한 개씩 두 번 꺼냅니다. 꺼낸 공은 다시 넣지 않을 때, 두 번 모두 빨간 공일 확률은?`, answer: Fr(a * (a - 1), n * (n - 1)), solution: [`첫 번째 빨간 공: $\\frac{${a}}{${n}}$, 꺼낸 공을 넣지 않으므로 두 번째는 $\\frac{${a - 1}}{${n - 1}}$`, `$\\frac{${a}}{${n}} \\times \\frac{${a - 1}}{${n - 1}} = ${tf(a * (a - 1), n * (n - 1))}$`] }); }
  ], 3, 2);
  /* ===== 3세대 문장형·창의 문제 (시드 'Z…'): 만나는 시간·농도·일의 양·입장료·부등식 문장제·땅 넓이·세어 보기 ===== */
  const NM3 = ['철수', '영희', '민수', '지혜', '준호', '서아', '하나', '다미'];
  const two = (c) => { const a = c.rng.int(0, NM3.length - 1); let b = a; while (b === a) b = c.rng.int(0, NM3.length - 1); return [NM3[a], NM3[b]]; };
  engine.addExt('m_lineq', [
    (c) => { const [A, B] = two(c), v1 = c.rng.int(3, 9) * 2, v2 = c.rng.int(3, 9) * 2, t = c.rng.int(2, 6), D = (v1 + v2) * t; return make(c, { stem: `${A}와 ${B}는 $${D}\\text{km}$ 떨어져 있습니다. ${A}는 시속 $${v1}\\text{km}$, ${B}는 시속 $${v2}\\text{km}$ 로 서로를 향해 동시에 출발했습니다. 두 사람이 만나는 것은 출발한 지 몇 시간 뒤인가요?`, answer: N(t, '시간'), solution: [`두 사람은 1시간에 합쳐서 $${v1} + ${v2} = ${v1 + v2}\\text{km}$ 가까워져요`, `만나는 데 걸리는 시간은 $${D} \\div ${v1 + v2} = ${t}$ 시간`] }); },
    (c) => { for (let k = 0; k < 60; k++) { const p = c.rng.pick([5, 10, 20, 25]), salt = c.rng.int(3, 24), w = (salt * 100) / p; if (!Number.isInteger(w)) continue; const tt = c.rng.int(w + 20, w + 400); if ((salt * 100) % tt) continue; const x = tt - w, nc = (salt * 100) / tt; return make(c, { stem: `농도가 $${p}\\%$ 인 소금물 $${w}\\text{g}$ 에 물 $${x}\\text{g}$ 을 더 넣었습니다. 새로 만들어진 소금물의 농도는 몇 %인가요?`, answer: N(nc, '%'), solution: [`처음 소금의 양은 $${w} \\times \\frac{${p}}{100} = ${salt}\\text{g}$ (물을 더 넣어도 소금의 양은 그대로예요)`, `소금물의 양은 $${w} + ${x} = ${tt}\\text{g}$ 이므로 농도는 $\\frac{${salt}}{${tt}} \\times 100 = ${nc}\\%$`] }); } return null; },
    (c) => { const [A, B] = two(c), pr = c.rng.pick([[6, 3], [12, 4], [10, 15], [20, 5], [30, 6], [12, 6], [15, 10], [24, 8], [20, 30]]), a = pr[0], b = pr[1], v = (a * b) / (a + b); return make(c, { stem: `어떤 일을 ${A}가 혼자 하면 $${a}$ 일, ${B}가 혼자 하면 $${b}$ 일이 걸립니다. 두 사람이 함께 이 일을 하면 며칠이 걸리나요?`, answer: N(v, '일'), solution: [`전체 일을 $1$ 이라 하면 하루에 ${A}는 $\\frac{1}{${a}}$, ${B}는 $\\frac{1}{${b}}$ 만큼 해요`, `함께 하면 하루에 $\\frac{1}{${a}} + \\frac{1}{${b}} = \\frac{${a + b}}{${a * b}}$ 만큼 하므로 $${a * b} \\div ${a + b} = ${v}$ 일`] }); }
  ], 3, 3);
  engine.addExt('m_simul', [
    (c) => { const pa = c.rng.int(5, 12) * 1000, pc = c.rng.int(2, 4) * 1000, a = c.rng.int(2, 12), k = c.rng.int(2, 12), n = a + k, tot = pa * a + pc * k; return make(c, { stem: `어느 박물관의 어른 입장료는 $${pa}$ 원, 어린이 입장료는 $${pc}$ 원입니다. 어른과 어린이 합쳐서 모두 $${n}$ 명이 입장했고 입장료 합계가 $${tot}$ 원일 때, 입장한 어른은 몇 명인가요?`, answer: N(a, '명'), solution: [`어른을 $x$ 명, 어린이를 $${n} - x$ 명이라 하면 $${pa}x + ${pc}(${n} - x) = ${tot}$`, `$${pa - pc}x = ${tot - pc * n}$ 에서 $x = ${a}$ 명`] }); }
  ], 3, 3);
  engine.addExt('m_ineq', [
    (c) => { const p = c.rng.int(3, 9) * 100, q = c.rng.int(2, 9) * 500, mx = c.rng.int(8, 30), r = c.rng.int(1, p - 1), M = q + p * mx + r; return make(c, { stem: `한 개에 $${p}$ 원인 사탕을 사고 $${q}$ 원인 상자 하나에 담아 가려고 합니다. 가진 돈이 $${M}$ 원일 때, 살 수 있는 사탕은 최대 몇 개인가요?`, answer: N(mx, '개'), solution: [`사탕 값으로 쓸 수 있는 돈은 $${M} - ${q} = ${M - q}$ 원`, `사탕을 $x$ 개 산다면 $${p}x \\le ${M - q}$ 이므로 $x \\le ${((M - q) / p).toFixed(2)}$, 자연수 $x$ 의 최댓값은 $${mx}$ 개`] }); }
  ], 3, 3);
  engine.addExt('m_quadeq', [
    (c) => { const x = c.rng.int(3, 15), d = c.rng.int(2, 9), A = x * (x + d); return make(c, { stem: `직사각형 모양의 땅이 있습니다. 가로의 길이가 세로의 길이보다 $${d}\\text{m}$ 더 길고, 넓이가 $${A}\\text{m}^2$ 일 때, 세로의 길이는 몇 m 인가요?`, answer: N(x, 'm'), solution: [`세로를 $x\\text{m}$ 라 하면 가로는 $(x + ${d})\\text{m}$ 이므로 $x(x + ${d}) = ${A}$`, `$x^2 + ${d}x - ${A} = 0$ 에서 $x = ${x}$ (길이는 양수)`] }); }
  ], 3, 3);
  engine.addExt('m_prime', [
    (c) => { const n = c.rng.int(20, 200); return make(c, { stem: `1부터 $${n}$ 까지의 자연수 중에서 약수의 개수가 홀수인 수는 모두 몇 개인가요?`, answer: N(Math.floor(Math.sqrt(n)), '개'), solution: [`약수는 보통 짝을 지어 있으므로 개수가 홀수이려면 짝이 같은 수여야 해요, 즉 제곱수예요`, `$${n}$ 이하의 제곱수는 $1^2, 2^2, \\dots, ${Math.floor(Math.sqrt(n))}^2$ 로 $${Math.floor(Math.sqrt(n))}$ 개`], cat: 4 }); }
  ], 3, 3);
  engine.addExt('m_prob', [
    (c) => { const s = c.rng.int(8, 11); let k = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b >= s) k++; return make(c, { stem: `서로 다른 주사위 두 개를 동시에 던질 때, 나온 두 눈의 합이 $${s}$ 이상일 확률은?`, answer: Fr(k, 36), solution: [`모든 경우의 수는 $6 \\times 6 = 36$ 가지`, `눈의 합이 $${s}$ 이상인 경우를 모두 세면 $${k}$ 가지이므로 확률은 $${tf(k, 36)}$`], cat: 4 }); },
    (c) => { const n = c.rng.int(5, 20); return make(c, { stem: `${n}명의 학생 중에서 회장 1명과 부회장 1명을 뽑으려고 합니다. 한 사람이 회장과 부회장을 함께 맡을 수 없을 때, 뽑는 방법은 모두 몇 가지인가요?`, answer: N(n * (n - 1), '가지'), solution: [`회장을 뽑는 방법은 $${n}$ 가지, 부회장은 회장을 뺀 $${n - 1}$ 명 중에서 뽑으므로 $${n - 1}$ 가지`, `$${n} \\times ${n - 1} = ${n * (n - 1)}$ 가지`], cat: 4 }); }
  ], 3, 3);
  engine.addExt('m_integers', [
    (c) => { const a = c.rng.int(2, 5), t = c.rng.int(-3, 8), k = c.rng.int(3, 9); return make(c, { stem: `어느 지역의 기온이 하루에 $${a}^\\circ\\text{C}$ 씩 일정하게 내려가고 있습니다. 오늘 낮 기온이 $${t}^\\circ\\text{C}$ 일 때, $${k}$ 일 뒤의 같은 시각 기온은 몇 $^\\circ\\text{C}$ 인가요?`, answer: N(t - a * k, '°C'), solution: [`$${k}$ 일 동안 내려간 기온은 $${a} \\times ${k} = ${a * k}^\\circ\\text{C}$`, `$${t} - ${a * k} = ${t - a * k}$, 즉 $${t - a * k}^\\circ\\text{C}$`] }); }
  ], 3, 3);
  /* ===== 4세대 문장형 문제 (시드 'W…'): 따라잡기·정가와 할인·남은 돈 거꾸로·요금제 비교·평균 목표 ===== */
  engine.addExt('m_lineq', [
    (c) => { const [A, B] = two(c), v1 = c.rng.int(3, 8) * 2, dv = c.rng.int(2, 6) * 2, v2 = v1 + dv, t = c.rng.int(2, 5); if ((v1 * t) % dv) return null; const x = (v1 * t) / dv; return make(c, { stem: `${A}가 시속 $${v1}\\text{km}$ 로 걸어서 먼저 출발하고, $${t}$ 시간 뒤에 ${B}가 같은 곳에서 같은 방향으로 시속 $${v2}\\text{km}$ 로 자전거를 타고 출발했습니다. ${B}는 출발한 지 몇 시간 뒤에 ${A}를 따라잡나요?`, answer: N(x, '시간'), solution: [`${B}가 출발할 때 ${A}는 이미 $${v1} \\times ${t} = ${v1 * t}\\text{km}$ 앞서 있어요`, `1시간에 $${v2} - ${v1} = ${dv}\\text{km}$ 씩 가까워지므로 $${v1 * t} \\div ${dv} = ${x}$ 시간 뒤`] }); },
    (c) => { const cost = c.rng.int(5, 40) * 1000, p = c.rng.pick([10, 20, 25, 30, 40, 50]), q = c.rng.pick([10, 20, 25, 30]); const list = (cost * (100 + p)) / 100, sale = (list * (100 - q)) / 100; if (!Number.isInteger(list) || !Number.isInteger(sale)) return null; return make(c, { stem: `원가가 $${cost}$ 원인 물건에 $${p}\\%$ 의 이익을 붙여 정가를 매겼습니다. 그런데 잘 팔리지 않아 정가의 $${q}\\%$ 를 할인하여 팔았습니다. 이 물건의 판매 가격은 얼마인가요?`, answer: N(sale, '원'), solution: [`정가는 $${cost} \\times ${(100 + p) / 100} = ${list}$ 원`, `정가의 $${q}\\%$ 를 할인한 가격은 $${list} \\times ${(100 - q) / 100} = ${sale}$ 원 (원가 기준이 아니라 정가 기준이에요)`] }); },
    (c) => { const a = c.rng.int(3, 5), b = c.rng.int(3, 5), x = a * b * c.rng.int(3, 10) * 100, r = (x * (a - 1) * (b - 1)) / (a * b); return make(c, { stem: `${two(c)[0]}는 용돈의 $\\frac{1}{${a}}$ 을 문구점에서 쓰고, 남은 돈의 $\\frac{1}{${b}}$ 을 저금했더니 $${r}$ 원이 남았습니다. 처음 용돈은 얼마였나요?`, answer: N(x, '원'), solution: [`처음 용돈을 $x$ 원이라 하면 문구점에서 쓰고 남은 돈은 $x \\times \\frac{${a - 1}}{${a}}$ 원`, `저금하고 남은 돈은 $x \\times \\frac{${a - 1}}{${a}} \\times \\frac{${b - 1}}{${b}} = ${r}$ 이므로 $x = ${x}$ 원`] }); }
  ], 3, 4);
  engine.addExt('m_simul', [
    (c) => { const s = c.rng.int(20, 90), k = c.rng.int(2, 4), d = c.rng.int(1, 6); if ((s - d) % (k + 1)) return null; const small = (s - d) / (k + 1), big = s - small; if (small < 1) return null; return make(c, { stem: `두 수의 합은 $${s}$ 입니다. 큰 수는 작은 수의 $${k}$ 배보다 $${d}$ 만큼 더 큽니다. 큰 수를 구하세요.`, answer: N(big), solution: [`작은 수를 $x$ 라 하면 큰 수는 $${k}x + ${d}$ 이므로 $x + ${k}x + ${d} = ${s}$`, `$x = ${small}$, 큰 수는 $${k} \\times ${small} + ${d} = ${big}$`] }); }
  ], 3, 4);
  engine.addExt('m_linfn', [
    (c) => { const a = c.rng.int(1, 5) * 1000, p = c.rng.int(2, 6) * 100, b = a + c.rng.int(2, 8) * 1000, q = c.rng.int(1, p / 100 - 1) * 100; if (!q) return null; let t = 0; while (a + p * t <= b + q * t) t++; return make(c, { stem: `휴대전화 요금제 A 는 기본요금이 $${a}$ 원이고 통화 1분마다 $${p}$ 원이 더해지며, 요금제 B 는 기본요금이 $${b}$ 원이고 통화 1분마다 $${q}$ 원이 더해집니다. 한 달 통화 시간이 몇 분 이상이 되면 처음으로 B 가 A 보다 더 싸지나요? (통화 시간은 정수)`, answer: N(t, '분'), solution: [`$t$ 분 통화할 때 A 는 $${a} + ${p}t$ 원, B 는 $${b} + ${q}t$ 원`, `$${a} + ${p}t > ${b} + ${q}t$ 를 풀면 $t > ${(b - a) / (p - q)}$ 이므로 가장 작은 정수는 $${t}$ 분`] }); }
  ], 3, 4);
  engine.addExt('m_ineq', [
    (c) => { const n = c.rng.int(3, 6), avg = c.rng.int(70, 85), goal = avg + c.rng.int(1, 5), sum = avg * n, need = goal * (n + 1) - sum; if (need > 100 || need < 50) return null; return make(c, { stem: `수학 시험을 $${n}$ 번 보았더니 평균이 $${avg}$ 점이었습니다. 다음 시험까지 합친 $${n + 1}$ 번의 평균을 $${goal}$ 점 이상으로 만들려면, 다음 시험에서 최소 몇 점을 받아야 하나요?`, answer: N(need, '점'), solution: [`지금까지의 합계는 $${avg} \\times ${n} = ${sum}$ 점`, `다음 시험 점수를 $x$ 라 하면 $\\frac{${sum} + x}{${n + 1}} \\ge ${goal}$ 이므로 $x \\ge ${need}$`, `따라서 최소 $${need}$ 점`] }); }
  ], 3, 4);
  engine.addExt('m_trig', [
    (c) => { const tr = c.rng.pick([[3, 4, 5], [5, 12, 13], [8, 15, 17]]), k = c.rng.int(1, 3), L = tr[2] * k, d = tr[0] * k, h = tr[1] * k; return make(c, { stem: `길이가 $${L}\\text{m}$ 인 사다리를 벽에서 $${d}\\text{m}$ 떨어진 바닥에 세웠더니 사다리의 윗끝이 벽에 닿았습니다. 사다리의 윗끝은 바닥에서 몇 m 높이에 닿았나요?`, answer: N(h, 'm'), solution: [`사다리·바닥·벽이 직각삼각형을 이루므로 $h^2 + ${d}^2 = ${L}^2$`, `$h^2 = ${L * L - d * d}$ 에서 $h = ${h}$ m`] }); }
  ], 3, 4);
})(typeof window !== 'undefined' ? window : globalThis);
