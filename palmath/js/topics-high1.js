/* High-school topics part 1: 공통수학 (다항식·방정식·경우의 수·행렬·도형의 방정식·집합·함수) */
(function (g) {
  'use strict';
  const PAL = g.PAL, { core, Fig, engine } = PAL, { make, multi, T, F, gcd, lcm, round, fact, comb, perm } = core;
  const N = (v, unit) => ({ k: 'int', v, unit });
  const D = (v, d, unit) => ({ k: 'dec', v, d: d || 1, unit });
  const Fr = (n, d, unit) => { const f = F(n, d); return f.d === 1 ? { k: 'int', v: f.n, unit } : { k: 'frac', n: f.n, d: f.d, unit }; };
  const Tx = (v) => ({ k: 'text', v });
  const def = (d) => { d.levels = ['high']; engine.defTopic(d); };
  const tf = T.frac, fx = T.f, poly = T.poly;
  const P = (n) => (n < 0 ? `(${n})` : `${n}`);
  const sgn = (n) => (n < 0 ? `- ${-n}` : `+ ${n}`);
  const ct = (c) => (c === 1 ? '' : c === -1 ? '-' : String(c)); // coefficient text
  const mat = (m) => `\\begin{pmatrix} ${m.map((r) => r.join(' & ')).join(' \\\\ ')} \\end{pmatrix}`;
  /** distractor polynomials as '$..$' strings */
  function polyOpts(rng, cs, v) {
    const seen = new Set([poly(cs, v)]), out = []; let guard = 0;
    while (out.length < 6 && guard++ < 80) {
      const d = cs.slice(); const i = rng.int(0, d.length - 1); d[i] += rng.pick([-3, -2, -1, 1, 2, 3]);
      if (rng.chance(0.2)) d[rng.int(0, d.length - 1)] *= -1;
      const s = poly(d, v); if (!seen.has(s)) { seen.add(s); out.push('$' + s + '$'); }
    }
    return out;
  }
  const matOpts = (rng, m) => { const out = new Set(); let g2 = 0; const key = JSON.stringify(m); while (out.size < 6 && g2++ < 60) { const d = m.map((r) => r.slice()); const i = rng.int(0, 1), j = rng.int(0, 1); d[i][j] += rng.pick([-2, -1, 1, 2]); if (JSON.stringify(d) !== key) out.add(`$${mat(d)}$`); } return Array.from(out); };
  const circlePts = (cx, cy, r) => Array.from({ length: 73 }, (_, i) => [cx + r * Math.cos((i * Math.PI) / 36), cy + r * Math.sin((i * Math.PI) / 36)]);
  const trit = (n) => (Number.isInteger(n) ? n : round(n, 2));

  /* ===== 다항식 ===== */
  def({
    key: 'h_poly', name: '다항식', match: [/다항식/],
    concept: [
      { h: '다항식의 곱셈공식', body: '$(a+b)^3 = a^3 + 3a^2b + 3ab^2 + b^3$, $(a-b)^3 = a^3 - 3a^2b + 3ab^2 - b^3$, $a^3 \\pm b^3 = (a \\pm b)(a^2 \\mp ab + b^2)$, $(a+b+c)^2 = a^2+b^2+c^2+2ab+2bc+2ca$' },
      { h: '나머지정리와 인수정리', body: '다항식 $P(x)$ 를 $x - a$ 로 나눈 나머지는 $P(a)$. $P(a) = 0$ 이면 $x - a$ 는 $P(x)$ 의 <b>인수</b>예요.' },
      { h: '항등식과 인수분해', body: '모든 $x$ 에 대해 성립하는 등식이 <b>항등식</b>: 양변의 동류항의 계수가 같아요(미정계수법). 조립제법으로 몫과 나머지를 빠르게 구해요.' }
    ],
    gens: [
      (c) => { const a = c.rng.nz(-4, 4); const cs = [1, 3 * a, 3 * a * a, a ** 3]; return make(c, { stem: `$(x ${sgn(a)})^3$ 을 전개하면?`, answer: Tx(`$${poly(cs)}$`), distract: polyOpts(c.rng, cs, 'x'), forceChoice: true, solution: [`$(a+b)^3 = a^3 + 3a^2b + 3ab^2 + b^3$ 에 $b = ${a}$ 를 대입하면 $${poly(cs)}$`] }); },
      (c) => { const a = c.rng.nz(-3, 3), p = c.rng.int(-4, 4), q = c.rng.int(-5, 5), r = c.rng.int(-6, 6); const val = a ** 3 + p * a * a + q * a + r; return make(c, { stem: `다항식 $P(x) = ${poly([1, p, q, r])}$ 을 $x ${sgn(-a)}$ 로 나눈 나머지는?`, answer: N(val), solution: [`나머지정리: $P(${a}) = ${a ** 3} ${sgn(p * a * a)} ${sgn(q * a)} ${sgn(r)} = ${val}$`] }); },
      (c) => { const a = c.rng.nz(-3, 3), p = c.rng.int(-4, 4), k = c.rng.nz(-6, 6), r = -(a ** 3 + p * a * a + k * a); return make(c, { stem: `다항식 $x^3 ${sgn(p)}x^2 + kx ${sgn(r)}$ 이 $x ${sgn(-a)}$ 로 나누어떨어질 때 상수 $k$ 의 값은?`, answer: N(k), solution: [`인수정리: $P(${a}) = ${a ** 3} ${sgn(p * a * a)} + ${P(a)}k ${sgn(r)} = 0$ → $k = ${k}$`] }); },
      (c) => { const a = c.rng.nz(-3, 3), b = c.rng.int(-4, 4), cc = c.rng.int(-5, 5), r0 = c.rng.int(-3, 3); const quo = [1, b, cc]; const num = [1, b - a, cc - a * b, r0 - a * cc]; /* (x-a)(x^2+bx+c)+r0 = x^3+(b-a)x^2+(c-ab)x+(r0-ac) */ return make(c, { stem: `$${poly(num)}$ 을 $x ${sgn(-a)}$ 로 나눌 때의 몫은? (조립제법 이용)`, answer: Tx(`$${poly(quo)}$`), distract: polyOpts(c.rng, quo, 'x'), forceChoice: true, solution: [`조립제법으로 나누면 몫 $${poly(quo)}$, 나머지 $${r0}$`] }); },
      (c) => { const a = c.rng.int(1, 4); const s = c.rng.pick([1, -1]); const ans = `(x ${s > 0 ? '+' : '-'} ${a})(x^2 ${s > 0 ? '-' : '+'} ${a}x + ${a * a})`; const alt = [`(x ${s > 0 ? '-' : '+'} ${a})(x^2 ${s > 0 ? '+' : '-'} ${a}x + ${a * a})`, `(x ${s > 0 ? '+' : '-'} ${a})(x^2 ${s > 0 ? '+' : '-'} ${a}x + ${a * a})`, `(x ${s > 0 ? '+' : '-'} ${a})(x^2 ${s > 0 ? '-' : '+'} ${2 * a}x + ${a * a})`, `(x ${s > 0 ? '+' : '-'} ${a})^3`]; return make(c, { stem: `$x^3 ${s > 0 ? '+' : '-'} ${a ** 3}$ 을 인수분해하면?`, answer: Tx(`$${ans}$`), distract: alt.map((x) => `$${x}$`), forceChoice: true, solution: [`$a^3 ${s > 0 ? '+' : '-'} b^3 = (a ${s > 0 ? '+' : '-'} b)(a^2 ${s > 0 ? '-' : '+'} ab + b^2)$ 를 이용해요.`] }); },
      (c) => { const a = c.rng.int(1, 4), b = c.rng.int(1, 4); const [p, q] = [a + 2, b + 1]; const x = c.rng.nz(-3, 3); return make(c, { stem: `$x + \\frac{1}{x} = ${p}$ 일 때 $x^2 + \\frac{1}{x^2}$ 의 값은?`, answer: N(p * p - 2), solution: [`$x^2 + \\frac{1}{x^2} = \\left(x + \\frac{1}{x}\\right)^2 - 2 = ${p}^2 - 2 = ${p * p - 2}$`] }); }
    ]
  });

  /* ===== 방정식과 부등식 ===== */
  const cplx = (re, im) => (im === 0 ? `${re}` : re === 0 ? `${im === 1 ? '' : im === -1 ? '-' : im}i` : `${re} ${im < 0 ? '-' : '+'} ${Math.abs(im) === 1 ? '' : Math.abs(im)}i`);
  def({
    key: 'h_eqineq', name: '방정식과 부등식', match: [/방정식과 부등식/],
    concept: [
      { h: '복소수', body: '$i^2 = -1$. 복소수 $a + bi$ 의 <b>켤레복소수</b>는 $a - bi$. $(a+bi)(c+di) = (ac - bd) + (ad + bc)i$. $i^n$ 은 $i, -1, -i, 1$ 이 반복돼요.' },
      { h: '이차방정식', body: '판별식 $D = b^2 - 4ac$: $D>0$ 서로 다른 두 실근, $D=0$ 중근, $D<0$ 서로 다른 두 허근. 근과 계수의 관계: $\\alpha + \\beta = -\\frac{b}{a}$, $\\alpha\\beta = \\frac{c}{a}$.' },
      { h: '이차부등식', body: '$(x-\\alpha)(x-\\beta) < 0$ ($\\alpha<\\beta$) 의 해는 $\\alpha < x < \\beta$, $> 0$ 이면 $x < \\alpha$ 또는 $x > \\beta$.', fig: () => Fig.plane({ xmin: -4, xmax: 6, ymin: -5, ymax: 6, fns: [{ f: (x) => (x + 2) * (x - 3) / 2, eq: 'y = (x + 2)(x − 3)/2' }], pts: [{ x: -2, y: 0, label: 'α' }, { x: 3, y: 0, label: 'β' }], width: 300, height: 260 }) }
    ],
    gens: [
      (c) => { const a = c.rng.int(1, 5), b = c.rng.nz(-5, 5), cc = c.rng.int(1, 5), d = c.rng.nz(-5, 5); const re = a * cc - b * d, im = a * d + b * cc; return make(c, { stem: `$(${cplx(a, b)})(${cplx(cc, d)})$ 를 $x + yi$ 꼴로 나타내면? ($x, y$ 는 실수)`, answer: Tx(`$${cplx(re, im)}$`), distract: [cplx(re, -im), cplx(a * cc + b * d, im), cplx(-re, im), cplx(re + 1, im), cplx(re, im + 1)].filter((x) => x !== cplx(re, im)).map((x) => `$${x}$`), forceChoice: true, solution: [`$(ac - bd) + (ad + bc)i = ${cplx(re, im)}$`] }); },
      (c) => { const n = c.rng.int(5, 60); const v = ['1', 'i', '-1', '-i'][n % 4]; return make(c, { stem: `$i^{${n}}$ 의 값은? (단, $i = \\sqrt{-1}$)`, answer: Tx(`$${v}$`), distract: ['1', 'i', '-1', '-i', '0'].filter((x) => x !== v).map((x) => `$${x}$`), forceChoice: true, solution: [`$i^4 = 1$ 이므로 $${n} = 4 \\times ${Math.floor(n / 4)} + ${n % 4}$ → $i^{${n % 4}} = ${v}$`] }); },
      (c) => { const p = c.rng.nz(-6, 6), q = c.rng.nz(-6, 6); if (p === q) return null; return make(c, { stem: `이차방정식 $${poly([1, -(p + q), p * q])} = 0$ 의 두 근을 $\\alpha, \\beta$ 라 할 때 $\\alpha^2 + \\beta^2$ 의 값은?`, answer: N(p * p + q * q), solution: [`$\\alpha + \\beta = ${p + q}$, $\\alpha\\beta = ${p * q}$ → $\\alpha^2 + \\beta^2 = (${p + q})^2 - 2 \\times ${P(p * q)} = ${p * p + q * q}$`] }); },
      (c) => { const k = c.rng.int(1, 6); return make(c, { stem: `이차방정식 $x^2 + 4x + k = 0$ 이 실근을 가지도록 하는 정수 $k$ 의 최댓값은?`.replace('k = 0', `${'k'} = 0`), answer: N(4), solution: ['판별식 $D = 16 - 4k \\ge 0$ → $k \\le 4$ 이므로 최댓값은 $4$'] }); },
      (c) => { const p = c.rng.int(-6, 2), q = p + c.rng.int(3, 9); return make(c, { stem: `이차부등식 $${poly([1, -(p + q), p * q])} < 0$ 을 만족하는 정수 $x$ 의 개수는?`, figure: Fig.plane({ xmin: Math.min(p, 0) - 2, xmax: q + 2, ymin: -((q - p) ** 2) / 4 - 2, ymax: 8, fns: [{ f: (x) => (x - p) * (x - q), eq: 'y = (x − (' + p + '))(x − (' + q + '))' }], pts: [{ x: p, y: 0, label: String(p) }, { x: q, y: 0, label: String(q) }], width: 300, height: 260, noTicks: true }), answer: N(q - p - 1, '개'), solution: [`$(x ${sgn(-p)})(x ${sgn(-q)}) < 0$ → $${p} < x < ${q}$, 정수는 $${q - p - 1}$ 개`] }); },
      (c) => { const a = c.rng.int(-3, 3), b = c.rng.int(2, 6); return make(c, { stem: `부등식 $|x ${sgn(-a)}| < ${b}$ 를 만족하는 정수 $x$ 의 개수는?`, answer: N(2 * b - 1, '개'), solution: [`$${a - b} < x < ${a + b}$ → 정수는 $${2 * b - 1}$ 개`] }); },
      (c) => { const a = c.rng.nz(-3, 3), b = c.rng.nz(-3, 3), cc = c.rng.nz(-3, 3); if (a === b || b === cc || a === cc) return null; const cs = [1, -(a + b + cc), a * b + b * cc + a * cc, -a * b * cc]; return make(c, { stem: `삼차방정식 $${poly(cs)} = 0$ 의 모든 근의 합은?`, answer: N(a + b + cc), solution: [`근과 계수의 관계: 세 근의 합 $= -\\frac{b}{a} = ${a + b + cc}$ (이 방정식은 $(x ${sgn(-a)})(x ${sgn(-b)})(x ${sgn(-cc)}) = 0$)`] }); }
    ]
  });

  /* ===== 경우의 수 ===== */
  def({
    key: 'h_count', name: '경우의 수와 순열·조합', match: [/\[공통수학1\].*경우의 수/, /경우의 수와 순열/, /순열과 조합/],
    concept: [
      { h: '합의 법칙, 곱의 법칙', body: '동시에 일어나지 않는 두 사건: $m + n$. 잇달아 일어나는 두 사건: $m \\times n$.' },
      { h: '순열', body: '서로 다른 $n$ 개에서 $r$ 개를 택하여 일렬로: $_nP_r = n(n-1)\\cdots(n-r+1)$, $n! $ 은 전체 배열. 원순열 $(n-1)!$, 중복순열 $n^r$, 같은 것이 있는 순열 $\\frac{n!}{p!q!\\cdots}$.' },
      { h: '조합', body: '순서를 생각하지 않고 택하는 경우: $_nC_r = \\frac{n!}{r!(n-r)!}$, $_nC_r = {}_nC_{n-r}$. 이항정리 $(a+b)^n = \\sum_{r=0}^{n} {}_nC_r a^{n-r}b^r$.' }
    ],
    gens: [
      (c) => { const n = c.rng.int(5, 9), r = c.rng.int(2, 4); return make(c, { stem: `$_{${n}}\\mathrm{P}_{${r}}$ 의 값은?`, answer: N(perm(n, r)), solution: [`$${Array.from({ length: r }, (_, i) => n - i).join(' \\times ')} = ${perm(n, r)}$`] }); },
      (c) => { const n = c.rng.int(6, 12), r = c.rng.int(2, 4); return make(c, { stem: `$_{${n}}\\mathrm{C}_{${r}}$ 의 값은?`, answer: N(comb(n, r)), solution: [`$\\frac{${Array.from({ length: r }, (_, i) => n - i).join(' \\times ')}}{${r}!} = ${comb(n, r)}$`] }); },
      (c) => { const n = c.rng.int(4, 8); return make(c, { stem: `서로 다른 $${n}$ 명이 원탁에 둘러앉는 방법의 수는?`, answer: N(fact(n - 1), '가지'), solution: [`원순열: $(${n} - 1)! = ${fact(n - 1)}$`] }); },
      (c) => { const w = c.rng.pick(['SUCCESS', 'BANANA', 'APPLE', 'LETTER', 'COOKIE', 'BALLOON']); const cnt = {}; [...w].forEach((ch) => (cnt[ch] = (cnt[ch] || 0) + 1)); const v = Object.values(cnt).reduce((a, b) => a / fact(b), fact(w.length)); return make(c, { stem: `${w} 의 ${w.length}개의 문자를 모두 일렬로 나열하는 방법의 수는?`, answer: N(Math.round(v), '가지'), solution: [`같은 문자의 개수로 나누면 $\\frac{${w.length}!}{${Object.values(cnt).filter((x) => x > 1).map((x) => x + '!').join(' \\times ') || '1'}} = ${Math.round(v)}$`] }); },
      (c) => { const a = c.rng.int(2, 5), b = c.rng.int(2, 5); const n = c.rng.int(3, 7); return make(c, { stem: `오른쪽 그림과 같은 바둑판 모양의 길에서 가로 $${a}$ 칸, 세로 $${b}$ 칸을 최단 거리로 가는 경우의 수는? (A→B)`, figure: Fig.lattice(a, b), answer: N(comb(a + b, a), '가지'), solution: [`오른쪽 $${a}$ 번, 위쪽 $${b}$ 번을 배열: $_{${a + b}}C_{${a}} = ${comb(a + b, a)}$`] }); },
      (c) => { const n = c.rng.int(4, 8), k = c.rng.int(1, 3), a = c.rng.int(1, 4); return make(c, { stem: `$(x + ${a})^{${n}}$ 의 전개식에서 $x^{${k + 1}}$ 의 계수는?`, answer: N(comb(n, k + 1) * a ** (n - k - 1)), solution: [`일반항 $_{${n}}C_r x^r ${a}^{${n}-r}$ 에서 $r = ${k + 1}$ → $${comb(n, k + 1)} \\times ${a}^{${n - k - 1}} = ${comb(n, k + 1) * a ** (n - k - 1)}$`] }); },
      (c) => { const m = c.rng.int(3, 6), f = c.rng.int(3, 6), a = c.rng.int(1, 2), b = c.rng.int(1, 2); return make(c, { stem: `남학생 $${m}$ 명, 여학생 $${f}$ 명 중에서 남학생 $${a}$ 명, 여학생 $${b}$ 명을 뽑는 방법의 수는?`, answer: N(comb(m, a) * comb(f, b), '가지'), solution: [`$_{${m}}C_{${a}} \\times {}_{${f}}C_{${b}} = ${comb(m, a)} \\times ${comb(f, b)} = ${comb(m, a) * comb(f, b)}$`] }); }
    ]
  });

  /* ===== 행렬 ===== */
  def({
    key: 'h_matrix', name: '행렬', match: [/^\[[^\]]*\]\s*\d+\.\s*행렬$/],
    concept: [
      { h: '행렬의 뜻', body: '수를 직사각형 모양으로 배열한 것. $m$ 개의 행과 $n$ 개의 열이면 $m \\times n$ 행렬. $(i, j)$ 성분은 $i$ 행 $j$ 열의 수.' },
      { h: '덧셈·뺄셈·실수배', body: '같은 꼴의 행렬끼리 대응하는 성분끼리 계산해요. $k$ 배는 모든 성분을 $k$ 배.' },
      { h: '행렬의 곱셈', body: '$(i,j)$ 성분 $=$ 앞 행렬의 $i$ 행과 뒤 행렬의 $j$ 열의 성분을 차례로 곱해 더한 값. 일반적으로 $AB \\ne BA$.', fig: () => '' }
    ],
    gens: [
      (c) => { const A = [[c.rng.int(-3, 5), c.rng.int(-3, 5)], [c.rng.int(-3, 5), c.rng.int(-3, 5)]], B = [[c.rng.int(-3, 5), c.rng.int(-3, 5)], [c.rng.int(-3, 5), c.rng.int(-3, 5)]]; const S = A.map((r, i) => r.map((x, j) => x + B[i][j])); return make(c, { stem: `$A = ${mat(A)}$, $B = ${mat(B)}$ 일 때 $A + B$ 는?`, answer: Tx(`$${mat(S)}$`), distract: matOpts(c.rng, S), forceChoice: true, solution: [`대응하는 성분끼리 더하면 $${mat(S)}$`] }); },
      (c) => { const A = [[c.rng.int(-2, 4), c.rng.int(-2, 4)], [c.rng.int(-2, 4), c.rng.int(-2, 4)]], B = [[c.rng.int(-2, 4), c.rng.int(-2, 4)], [c.rng.int(-2, 4), c.rng.int(-2, 4)]]; const S = [[0, 1], [0, 1]].map((_, i) => [0, 1].map((j) => A[i][0] * B[0][j] + A[i][1] * B[1][j])); return make(c, { stem: `$A = ${mat(A)}$, $B = ${mat(B)}$ 일 때 $AB$ 는?`, answer: Tx(`$${mat(S)}$`), distract: matOpts(c.rng, S).concat([`$${mat([[0, 1].map((j) => A[0][j] * B[0][j]), [0, 1].map((j) => A[1][j] * B[1][j])])}$`]), forceChoice: true, solution: [`$(1,1)$ 성분: $${A[0][0]} \\times ${P(B[0][0])} + ${P(A[0][1])} \\times ${P(B[1][0])} = ${S[0][0]}$ 등을 계산하면 $${mat(S)}$`] }); },
      (c) => { const A = [[c.rng.int(1, 5), c.rng.int(-3, 3)], [c.rng.int(-3, 3), c.rng.int(1, 5)]]; const det = A[0][0] * A[1][1] - A[0][1] * A[1][0]; return make(c, { stem: `$A = ${mat(A)}$ 일 때 $ad - bc$ (행렬식) 의 값은?`, answer: N(det), solution: [`$${A[0][0]} \\times ${P(A[1][1])} - ${P(A[0][1])} \\times ${P(A[1][0])} = ${det}$`] }); },
      (c) => { const A = [[c.rng.int(1, 3), c.rng.int(0, 3)], [c.rng.int(0, 3), c.rng.int(1, 3)]]; const k = c.rng.int(2, 4); const S = A.map((r) => r.map((x) => k * x)); return make(c, { stem: `$A = ${mat(A)}$ 일 때 $${k}A$ 의 모든 성분의 합은?`, answer: N(S.flat().reduce((a, b) => a + b, 0)), solution: [`$${k}A = ${mat(S)}$ → 모든 성분의 합 $${S.flat().reduce((a, b) => a + b, 0)}$`] }); },
      (c) => { const m = c.rng.int(2, 3), n = c.rng.int(2, 4); const A = Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => i + j + 1)); const i = c.rng.int(1, m), j = c.rng.int(1, n); return make(c, { stem: `${m} × ${n} 행렬 $A = (a_{ij})$ 의 성분이 $a_{ij} = i + j$ 일 때 $a_{${i}${j}}$ 의 값은?`, answer: N(i + j), solution: [`$a_{${i}${j}} = ${i} + ${j} = ${i + j}$`] }); }
    ]
  });

  /* ===== 도형의 방정식 ===== */
  def({
    key: 'h_geomeq', name: '도형의 방정식', match: [/도형의 방정식/],
    concept: [
      { h: '점과 직선', body: '두 점 사이의 거리 $\\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2}$. 내분점 $\\left(\\frac{mx_2 + nx_1}{m+n}, \\frac{my_2 + ny_1}{m+n}\\right)$. 직선 $y = mx + n$ 에서 평행: 기울기 같음, 수직: 기울기의 곱 $-1$. 점과 직선 사이의 거리 $\\frac{|ax_1 + by_1 + c|}{\\sqrt{a^2 + b^2}}$.' },
      { h: '원의 방정식', body: '중심 $(a, b)$, 반지름 $r$: $(x-a)^2 + (y-b)^2 = r^2$. 직선과 원의 위치관계는 중심에서 직선까지의 거리 $d$ 와 $r$ 을 비교: $d<r$ 두 점, $d=r$ 접함, $d>r$ 만나지 않음.', fig: () => Fig.plane({ xmin: -5, xmax: 7, ymin: -5, ymax: 7, curves: [{ pts: circlePts(1, 1, 3) }], pts: [{ x: 1, y: 1, label: '중심' }], width: 280, height: 280 }) },
      { h: '도형의 이동', body: '점 $(x, y)$ 를 $x$ 축 방향 $a$, $y$ 축 방향 $b$ 만큼 평행이동하면 $(x+a, y+b)$. $x$ 축 대칭 $(x, -y)$, $y$ 축 대칭 $(-x, y)$, 원점 대칭 $(-x, -y)$, 직선 $y = x$ 대칭 $(y, x)$.' }
    ],
    gens: [
      (c) => { const t = c.rng.pick([[3, 4], [5, 12], [6, 8], [8, 15]]), x1 = c.rng.int(-3, 3), y1 = c.rng.int(-3, 3); const x2 = x1 + t[0], y2 = y1 + t[1]; return make(c, { stem: `두 점 $A(${x1}, ${y1})$, $B(${x2}, ${y2})$ 사이의 거리는?`, figure: Fig.plane({ xmin: Math.min(x1, x2) - 2, xmax: Math.max(x1, x2) + 2, ymin: Math.min(y1, y2) - 2, ymax: Math.max(y1, y2) + 2, pts: [{ x: x1, y: y1, label: 'A' }, { x: x2, y: y2, label: 'B' }], segs: [{ x1, y1, x2, y2 }], width: 280, height: 260, gx: 2 }), answer: N(Math.hypot(...t)), solution: [`$\\sqrt{(${x2} - ${P(x1)})^2 + (${y2} - ${P(y1)})^2} = \\sqrt{${t[0] ** 2} + ${t[1] ** 2}} = ${Math.hypot(...t)}$`] }); },
      (c) => { const m = c.rng.int(1, 3), n = c.rng.int(1, 3); if (m === n) return null; const x1 = c.rng.int(-4, 0) * (m + n), x2 = x1 + c.rng.int(1, 3) * (m + n), y1 = c.rng.int(-3, 3) * (m + n), y2 = y1 + c.rng.int(1, 3) * (m + n); const px = (m * x2 + n * x1) / (m + n), py = (m * y2 + n * y1) / (m + n); return make(c, { stem: `두 점 $A(${x1}, ${y1})$, $B(${x2}, ${y2})$ 를 잇는 선분 $AB$ 를 $${m}:${n}$ 으로 내분하는 점의 좌표는?`, answer: Tx(`$(${px}, ${py})$`), distract: [`$(${(n * x2 + m * x1) / (m + n)}, ${(n * y2 + m * y1) / (m + n)})$`, `$(${(x1 + x2) / 2}, ${(y1 + y2) / 2})$`, `$(${px}, ${py + 1})$`, `$(${px + 1}, ${py})$`, `$(${py}, ${px})$`], forceChoice: true, solution: [`$\\left(\\frac{${m} \\times ${P(x2)} + ${n} \\times ${P(x1)}}{${m + n}}, \\frac{${m} \\times ${P(y2)} + ${n} \\times ${P(y1)}}{${m + n}}\\right) = (${px}, ${py})$`] }); },
      (c) => { const a = c.rng.nz(-3, 3), b = c.rng.nz(-3, 3), r = c.rng.int(2, 6); const A = -2 * a, B = -2 * b, C = a * a + b * b - r * r; return make(c, { stem: `원 $x^2 + y^2 ${sgn(A)}x ${sgn(B)}y ${sgn(C)} = 0$ 의 반지름의 길이는?`, figure: Fig.plane({ xmin: a - r - 2, xmax: a + r + 2, ymin: b - r - 2, ymax: b + r + 2, curves: [{ pts: circlePts(a, b, r) }], pts: [{ x: a, y: b, label: '' }], width: 260, height: 260, gx: 2 }), answer: N(r), solution: [`$(x ${sgn(-a)})^2 + (y ${sgn(-b)})^2 = ${r * r}$ 로 변형 → 반지름 $${r}$`] }); },
      (c) => { const a = c.rng.nz(-4, 4), b = c.rng.nz(-4, 4), r = c.rng.int(2, 6); return make(c, { stem: `중심이 $(${a}, ${b})$ 이고 반지름이 $${r}$ 인 원의 방정식은?`, answer: Tx(`$(x ${sgn(-a)})^2 + (y ${sgn(-b)})^2 = ${r * r}$`), distract: [`$(x ${sgn(a)})^2 + (y ${sgn(b)})^2 = ${r * r}$`, `$(x ${sgn(-a)})^2 + (y ${sgn(-b)})^2 = ${r}$`, `$(x ${sgn(a)})^2 + (y ${sgn(-b)})^2 = ${r * r}$`, `$(x ${sgn(-b)})^2 + (y ${sgn(-a)})^2 = ${r * r}$`], forceChoice: true, solution: ['$(x - a)^2 + (y - b)^2 = r^2$ 에 대입해요.'] }); },
      (c) => { const t = c.rng.pick([[3, 4, 5], [6, 8, 10], [5, 12, 13]]); const x1 = c.rng.int(-3, 3), y1 = c.rng.int(-3, 3); const A = t[0], B = t[1], dd = A * x1 + B * y1; const C = -dd - t[2] * c.rng.int(1, 3); const d = Math.abs(A * x1 + B * y1 + C) / t[2]; return make(c, { stem: `점 $(${x1}, ${y1})$ 에서 직선 $${A}x + ${B}y ${sgn(C)} = 0$ 까지의 거리는?`, answer: N(d), solution: [`$\\frac{|${A} \\times ${P(x1)} + ${B} \\times ${P(y1)} ${sgn(C)}|}{\\sqrt{${A}^2 + ${B}^2}} = \\frac{${Math.abs(A * x1 + B * y1 + C)}}{${t[2]}} = ${d}$`] }); },
      (c) => { const x = c.rng.nz(-5, 5), y = c.rng.nz(-5, 5); const op = c.rng.pick([['원점', [-x, -y]], ['$x$ 축', [x, -y]], ['$y$ 축', [-x, y]], ['직선 $y = x$', [y, x]]]); return make(c, { stem: `점 $(${x}, ${y})$ 를 ${op[0]}에 대하여 대칭이동한 점의 좌표는?`, answer: Tx(`$(${op[1][0]}, ${op[1][1]})$`), distract: [[x, -y], [-x, y], [-x, -y], [y, x], [-y, -x]].filter((p) => !(p[0] === op[1][0] && p[1] === op[1][1])).map((p) => `$(${p[0]}, ${p[1]})$`), forceChoice: true, solution: [`${op[0]} 대칭이동 → $(${op[1][0]}, ${op[1][1]})$`] }); },
      (c) => { const m = c.rng.nz(-3, 3), a = c.rng.int(-3, 3), b = c.rng.nz(-4, 4); return make(c, { stem: `직선 $y = ${ct(m)}x ${sgn(b)}$ 에 수직이고 점 $(${a}, ${m * a * 0 + 0})$ 을 지나는 직선의 기울기는?`.replace(/ 이고 점.*을 지나는/, '인 직선의'), answer: Fr(-1, m), solution: [`수직인 두 직선의 기울기의 곱은 $-1$ → $-\\frac{1}{${m}}$`] }); }
    ]
  });

  /* ===== 집합과 명제 ===== */
  def({
    key: 'h_sets', name: '집합과 명제', match: [/집합과 명제/],
    concept: [
      { h: '집합의 연산', body: '$n(A \\cup B) = n(A) + n(B) - n(A \\cap B)$. 부분집합의 개수 $2^n$, 진부분집합의 개수 $2^n - 1$. 드모르간: $(A \\cup B)^c = A^c \\cap B^c$.', fig: () => Fig.venn('A만', 'B만', '공통', { nameA: 'A', nameB: 'B' }) },
      { h: '명제와 조건', body: '$p \\to q$ 가 참이면 $P \\subset Q$. <b>역</b> $q \\to p$, <b>이</b> $\\sim p \\to \\sim q$, <b>대우</b> $\\sim q \\to \\sim p$ 중 원 명제와 대우의 참거짓은 항상 같아요.' },
      { h: '필요조건과 충분조건', body: '$p \\Rightarrow q$ 이면 $p$ 는 $q$ 이기 위한 <b>충분조건</b>, $q$ 는 $p$ 이기 위한 <b>필요조건</b>. 서로 같으면 필요충분조건.' }
    ],
    gens: [
      (c) => { const a = c.rng.int(5, 15), b = c.rng.int(5, 15), both = c.rng.int(1, Math.min(a, b) - 1); return make(c, { stem: `$n(A) = ${a + both}$, $n(B) = ${b + both}$, $n(A \\cap B) = ${both}$ 일 때 $n(A \\cup B)$ 는?`, figure: Fig.venn(a, b, both), answer: N(a + b + both), solution: [`$n(A \\cup B) = ${a + both} + ${b + both} - ${both} = ${a + b + both}$`] }); },
      (c) => { const n = c.rng.int(3, 8); return make(c, { stem: `원소가 $${n}$ 개인 집합의 부분집합의 개수는?`, answer: N(2 ** n, '개'), solution: [`$2^{${n}} = ${2 ** n}$`] }); },
      (c) => { const n = c.rng.int(5, 8), k = c.rng.int(1, 3); return make(c, { stem: `집합 $A = \\{1, 2, \\dots, ${n}\\}$ 의 부분집합 중 원소 $1, 2$ 를 모두 포함하는 것의 개수는?`, answer: N(2 ** (n - 2), '개'), solution: [`$1, 2$ 를 제외한 $${n - 2}$ 개 원소로 부분집합을 만들면 $2^{${n - 2}} = ${2 ** (n - 2)}$`] }); },
      (c) => { const items = [['$x > 2$', '$x > 1$', '충분조건', '$x > 2$ 이면 $x > 1$ 이지만 역은 성립하지 않아요.'], ['$x^2 = 1$', '$x = 1$', '필요조건', '$x = 1$ 이면 $x^2 = 1$ 이지만 역은 성립하지 않아요 ($x=-1$).'], ['$x = 0$', '$x^2 = 0$', '필요충분조건', '서로 동치예요.'], ['$x > 0$', '$x^2 > 0$', '충분조건', '$x>0$ 이면 $x^2>0$ 이지만 $x = -1$ 도 $x^2>0$ 이에요.']]; const [p, q, ans, sol] = c.rng.pick(items); return make(c, { stem: `$p$: ${p}, $q$: ${q} 일 때 $p$ 는 $q$ 이기 위한 어떤 조건인가요?`, answer: Tx(ans), distract: ['충분조건', '필요조건', '필요충분조건', '아무 조건도 아니다'].filter((x) => x !== ans), forceChoice: true, solution: [sol] }); },
      (c) => { const o = ['$x > 1$ 이면 $x^2 > 1$ 이다', '$x^2 > 1$ 이면 $x > 1$ 이다', '$x = 2$ 이면 $x^2 = 4$ 이다', '$x^2 = 4$ 이면 $x = 2$ 이다', '$x$ 가 4의 배수이면 $x$ 는 2의 배수이다', '$x$ 가 2의 배수이면 $x$ 는 4의 배수이다']; return multi(c, { stem: '다음 중 참인 명제를 모두 고르세요. (단, $x$ 는 실수 또는 정수)', options: o, correct: [0, 2, 4], solution: ['반례: $x=-2$ ($x^2 > 1$ 이지만 $x > 1$ 아님), $x = -2$ ($x^2 = 4$ 이지만 $x \\ne 2$), $x = 2$ (2의 배수이지만 4의 배수 아님)'] }); },
      (c) => { const items = [['$p \\to q$ 의 대우', '$\\sim q \\to \\sim p$'], ['$p \\to q$ 의 역', '$q \\to p$'], ['$p \\to q$ 의 이', '$\\sim p \\to \\sim q$']]; const [q0, a] = c.rng.pick(items); return make(c, { stem: `명제 ${q0}는?`, answer: Tx(a), distract: ['$q \\to p$', '$\\sim q \\to \\sim p$', '$\\sim p \\to \\sim q$', '$p \\to \\sim q$', '$\\sim p \\to q$'].filter((x) => x !== a), forceChoice: true, solution: [`${q0}는 ${a} 예요.`] }); }
    ]
  });

  /* ===== 함수와 그래프 ===== */
  def({
    key: 'h_function', name: '함수와 그래프', match: [/함수와 그래프/],
    concept: [
      { h: '함수', body: '정의역의 각 원소에 공역의 원소가 <b>하나씩만</b> 대응. 일대일함수·일대일대응·항등함수·상수함수. $n(X) = m$, $n(Y) = n$ 이면 함수의 개수는 $n^m$, 일대일대응(m=n)의 개수는 $n!$.', fig: () => Fig.arrowDiagram(['1', '2', '3'], ['a', 'b', 'c'], [[0, 1], [1, 0], [2, 2]]) },
      { h: '합성함수와 역함수', body: '$(f \\circ g)(x) = f(g(x))$. $f(a) = b$ 이면 $f^{-1}(b) = a$. $f$ 와 $f^{-1}$ 의 그래프는 직선 $y = x$ 에 대하여 대칭.' },
      { h: '유리함수와 무리함수', body: '$y = \\frac{k}{x - p} + q$ 의 점근선은 $x = p$, $y = q$. $y = \\sqrt{ax + b} + c$ 의 정의역은 $ax + b \\ge 0$.', fig: () => Fig.plane({ xmin: -5, xmax: 7, ymin: -5, ymax: 7, fns: [{ f: (x) => 2 / (x - 1) + 2, from: 1.2, eq: 'y = 2/(x − 1) + 2' }, { f: (x) => 2 / (x - 1) + 2, to: 0.8 }], segs: [{ x1: 1, y1: -5, x2: 1, y2: 7, dash: '4 3', color: Fig.C.mute, w: 1.3 }, { x1: -5, y1: 2, x2: 7, y2: 2, dash: '4 3', color: Fig.C.mute, w: 1.3 }], width: 280, height: 280 }) }
    ],
    gens: [
      (c) => { const a = c.rng.nz(-3, 3), b = c.rng.nz(-4, 4), p = c.rng.nz(-3, 3), q = c.rng.nz(-4, 4), x = c.rng.int(-3, 3); const g2 = p * x + q; return make(c, { stem: `$f(x) = ${poly([a, b])}$, $g(x) = ${poly([p, q])}$ 일 때 $(f \\circ g)(${x})$ 의 값은?`, answer: N(a * g2 + b), solution: [`$g(${x}) = ${g2}$, $f(${g2}) = ${a * g2 + b}$`] }); },
      (c) => { const a = c.rng.pick([2, 3, -2, -3, 4]), b = c.rng.nz(-5, 5), x = c.rng.int(-3, 4); const y = a * x + b; return make(c, { stem: `함수 $f(x) = ${poly([a, b])}$ 의 역함수 $f^{-1}$ 에 대하여 $f^{-1}(${y})$ 의 값은?`, answer: N(x), solution: [`$f(x) = ${y}$ 를 만족하는 $x$: $${poly([a, b])} = ${y}$ → $x = ${x}$`] }); },
      (c) => { const m = c.rng.int(2, 4), n = c.rng.int(2, 4); return make(c, { stem: `집합 $X = \\{1, \\dots, ${m}\\}$ 에서 $Y = \\{1, \\dots, ${n}\\}$ 로의 함수의 개수는?`, answer: N(n ** m, '개'), solution: [`각 원소마다 $${n}$ 가지 선택: $${n}^{${m}} = ${n ** m}$`] }); },
      (c) => { const n = c.rng.int(3, 6); return make(c, { stem: `집합 $X = \\{1, 2, \\dots, ${n}\\}$ 에서 $X$ 로의 일대일대응의 개수는?`, answer: N(fact(n), '개'), solution: [`$${n}! = ${fact(n)}$`] }); },
      (c) => { const p = c.rng.nz(-3, 3), q = c.rng.nz(-3, 3), k = c.rng.pick([1, 2, 3, -1, -2]); return make(c, { stem: `유리함수 $y = \\frac{${k}}{x ${sgn(-p)}} ${sgn(q)}$ 의 두 점근선의 교점의 좌표는?`, figure: Fig.plane({ xmin: p - 5, xmax: p + 5, ymin: q - 5, ymax: q + 5, fns: [{ f: (x) => k / (x - p) + q, from: p + 0.25, eq: 'y = ' + k + '/(x − (' + p + ')) + (' + q + ')' }, { f: (x) => k / (x - p) + q, to: p - 0.25 }], segs: [{ x1: p, y1: q - 5, x2: p, y2: q + 5, dash: '4 3', color: Fig.C.mute, w: 1.3 }, { x1: p - 5, y1: q, x2: p + 5, y2: q, dash: '4 3', color: Fig.C.mute, w: 1.3 }], width: 280, height: 280, noTicks: true }), answer: Tx(`$(${p}, ${q})$`), distract: [`$(${-p}, ${q})$`, `$(${p}, ${-q})$`, `$(${q}, ${p})$`, `$(${-p}, ${-q})$`], forceChoice: true, solution: [`점근선은 $x = ${p}$, $y = ${q}$ → 교점 $(${p}, ${q})$`] }); },
      (c) => { const a = c.rng.int(1, 3), b = c.rng.int(-6, 6); return make(c, { stem: `무리함수 $y = \\sqrt{${ct(a)}x ${sgn(b)}}$ 의 정의역에 속하는 가장 작은 정수는?`, answer: N(Math.ceil(-b / a)), solution: [`$${ct(a)}x ${sgn(b)} \\ge 0$ → $x \\ge ${fx(F(-b, a))}$ 이므로 가장 작은 정수는 $${Math.ceil(-b / a)}$`] }); }
    ]
  });
  /* ===== 새 문제 틀 (확장 시드 'X…' 에서만) ===== */
  engine.addExt('h_count', [
    (c) => { const n = c.rng.int(5, 10), r = c.rng.int(2, 4); return make(c, { stem: `서로 다른 ${n}명 중에서 ${r}명을 뽑아 일렬로 세우는 방법의 수는?`, answer: N(perm(n, r), '가지'), solution: [`$_{${n}}\\mathrm{P}_{${r}} = ${perm(n, r)}$`] }); },
    (c) => { const n = c.rng.int(5, 12), r = c.rng.int(2, 4); return make(c, { stem: `서로 다른 책 ${n}권 중에서 ${r}권을 고르는 방법의 수는?`, answer: N(comb(n, r), '가지'), solution: [`$_{${n}}\\mathrm{C}_{${r}} = ${comb(n, r)}$`] }); },
    (c) => { const n = c.rng.int(4, 8); return make(c, { stem: `${n}명이 원탁에 둘러앉는 방법의 수는? (회전하여 같은 것은 같은 배열로 본다)`, answer: N(fact(n - 1), '가지'), solution: [`$(${n} - 1)! = ${fact(n - 1)}$`] }); },
    (c) => { const a = c.rng.int(2, 3), b = c.rng.int(1, 3), d = c.rng.int(1, 2), n = a + b + d; return make(c, { stem: `문자 A 가 ${a}개, B 가 ${b}개, C 가 ${d}개 있을 때, 이 문자 ${n}개를 모두 일렬로 나열하는 방법의 수는?`, answer: N(fact(n) / (fact(a) * fact(b) * fact(d)), '가지'), solution: [`$\\frac{${n}!}{${a}!\\,${b}!\\,${d}!} = ${fact(n) / (fact(a) * fact(b) * fact(d))}$`] }); },
    (c) => { const n = c.rng.int(3, 8); return make(c, { stem: `$(1 + x)^{${n}}$ 의 전개식에서 모든 항의 계수의 합은?`, answer: N(2 ** n), solution: [`$x = 1$ 을 대입하면 $2^{${n}} = ${2 ** n}$`] }); },
    (c) => { const n = c.rng.int(2, 5), r = c.rng.int(2, 5); return make(c, { stem: `서로 다른 ${n}종류의 과일 중에서 중복을 허락하여 ${r}개를 고르는 방법의 수는?`, answer: N(comb(n + r - 1, r), '가지'), solution: [`$_{${n}}\\mathrm{H}_{${r}} = _{${n + r - 1}}\\mathrm{C}_{${r}} = ${comb(n + r - 1, r)}$`] }); },
    (c) => { const n = c.rng.int(2, 6), r = c.rng.int(2, 4); return make(c, { stem: `숫자 ${Array.from({ length: n }, (_, i) => i + 1).join(', ')} 중에서 중복을 허락하여 ${r}자리 자연수를 만들 때, 만들 수 있는 수의 개수는?`, answer: N(n ** r, '개'), solution: [`$_{${n}}\\Pi_{${r}} = ${n}^{${r}} = ${n ** r}$`] }); }
  ]);
  engine.addExt('h_eqineq', [
    (c) => { const p = c.rng.nz(-9, 9), q = c.rng.nz(-9, 9); return make(c, { stem: `이차방정식 $x^2 ${sgn(p)}x ${sgn(q)} = 0$ 의 판별식 $D$ 의 값은?`, answer: N(p * p - 4 * q), solution: [`$D = ${P(p)}^2 - 4 \\times ${P(q)} = ${p * p - 4 * q}$`] }); },
    (c) => { const s = c.rng.int(-6, 8), t = c.rng.int(-8, 9); return make(c, { stem: `이차방정식 $x^2 ${sgn(-s)}x ${sgn(t)} = 0$ 의 두 근을 $\\alpha, \\beta$ 라 할 때, $(\\alpha - 1)(\\beta - 1)$ 의 값은?`, answer: N(t - s + 1), solution: [`$\\alpha + \\beta = ${s}$, $\\alpha\\beta = ${t}$ → $${t} - ${P(s)} + 1 = ${t - s + 1}$`] }); },
    (c) => { const a = c.rng.int(-5, 5), b = c.rng.nz(-5, 5); return make(c, { stem: `$(${a} ${sgn(b)}i)^2$ 의 실수부분은? (단, $i = \\sqrt{-1}$)`, answer: N(a * a - b * b), solution: [`$(${a} ${sgn(b)}i)^2 = ${a * a - b * b} ${sgn(2 * a * b)}i$`] }); },
    (c) => { const a = c.rng.int(-5, 5), b = c.rng.nz(-5, 5); return make(c, { stem: `$(${a} ${sgn(b)}i)^2$ 의 허수부분은? (단, $i = \\sqrt{-1}$)`, answer: N(2 * a * b), solution: [`$(${a} ${sgn(b)}i)^2 = ${a * a - b * b} ${sgn(2 * a * b)}i$`] }); },
    (c) => { const a = c.rng.int(-6, 6), b = c.rng.nz(-6, 6); return make(c, { stem: `복소수 $z = ${a} ${sgn(b)}i$ 에 대하여 $z\\overline{z}$ 의 값은? (단, $\\overline{z}$ 는 $z$ 의 켤레복소수)`, answer: N(a * a + b * b), solution: [`$z\\overline{z} = a^2 + b^2 = ${a * a + b * b}$`] }); },
    (c) => { const r1 = c.rng.int(-5, 3), r2 = r1 + c.rng.int(2, 7); let s = 0; for (let v = r1; v <= r2; v++) s += v; return make(c, { stem: `이차부등식 $x^2 ${sgn(-(r1 + r2))}x ${sgn(r1 * r2)} \\le 0$ 을 만족하는 정수 $x$ 의 합은?`, answer: N(s), solution: [`$(x - ${P(r1)})(x - ${P(r2)}) \\le 0$ → $${r1} \\le x \\le ${r2}$, 합은 $${s}$`] }); }
  ]);
  /* ===== 새 문제 틀 2차 (확장 시드 'X…') ===== */
  engine.addExt('h_count', [
    (c) => { const n = c.rng.int(4, 9), r = c.rng.int(2, 3); return make(c, { stem: `${n}명의 학생 중에서 회장 1명, 부회장 ${r - 1}명을 뽑는 방법의 수는? (부회장끼리는 구별하지 않는다)`, answer: N(n * comb(n - 1, r - 1), '가지'), solution: [`회장 ${n}가지 × 나머지 ${n - 1}명 중 부회장 ${r - 1}명 $_{${n - 1}}\\mathrm{C}_{${r - 1}}$ = ${n * comb(n - 1, r - 1)}`] }); },
    (c) => { const a = c.rng.int(2, 5), b = c.rng.int(2, 5); return make(c, { stem: `서로 다른 모자 ${a}개와 서로 다른 신발 ${b}켤레가 있다. 모자와 신발을 하나씩 골라 짝을 짓는 방법의 수는?`, answer: N(a * b, '가지'), solution: [`곱의 법칙: $${a} \\times ${b} = ${a * b}$`] }); },
    (c) => { const n = c.rng.int(5, 12); return make(c, { stem: `$_{${n}}\\mathrm{C}_{2}$ 의 값은?`, answer: N(comb(n, 2)), solution: [`$\\frac{${n} \\times ${n - 1}}{2} = ${comb(n, 2)}$`] }); },
    (c) => { const n = c.rng.int(4, 9); return make(c, { stem: `$_{${n}}\\mathrm{P}_{2}$ 의 값은?`, answer: N(n * (n - 1)), solution: [`$${n} \\times ${n - 1} = ${n * (n - 1)}$`] }); },
    (c) => { const n = c.rng.int(5, 12), r = c.rng.int(2, 4); return make(c, { stem: `$_{${n}}\\mathrm{C}_{${r}} = _{${n}}\\mathrm{C}_{k}$ 를 만족하는 $k$ 중 $k \\ne ${r}$ 인 값은?`, answer: N(n - r), solution: [`$_{n}\\mathrm{C}_{r} = _{n}\\mathrm{C}_{n-r}$ 이므로 $k = ${n - r}$`] }); },
    (c) => { const n = c.rng.int(4, 7); return make(c, { stem: `${n}개의 서로 다른 문자를 일렬로 나열하는 방법의 수는?`, answer: N(fact(n), '가지'), solution: [`$${n}! = ${fact(n)}$`] }); },
    (c) => { const n = c.rng.int(6, 12); return make(c, { stem: `${n}명 중 대표 3명을 뽑는 방법의 수는?`, answer: N(comb(n, 3), '가지'), solution: [`$_{${n}}\\mathrm{C}_{3} = ${comb(n, 3)}$`] }); }
  ]);
  /* ===== 4세대 문장형 문제 (시드 'W…'): 이웃해서 서기 ===== */
  engine.addExt('h_count', [
    (c) => { const n = c.rng.int(4, 8); return make(c, { stem: `${n}명의 학생이 한 줄로 서서 기념 사진을 찍으려고 합니다. 그중 특정한 두 학생은 반드시 이웃해서 서야 할 때, 줄을 서는 방법은 모두 몇 가지인가요?`, answer: N(2 * fact(n - 1), '가지'), solution: [`이웃하는 두 학생을 한 묶음으로 보면 $${n - 1}$ 개를 일렬로 세우는 방법은 $${n - 1}!$ 가지`, `묶음 안에서 두 학생의 순서를 바꿀 수 있으므로 $${n - 1}! \\times 2 = ${2 * fact(n - 1)}$ 가지`], cat: 4 }); }
  ], 3, 4);
})(typeof window !== 'undefined' ? window : globalThis);
