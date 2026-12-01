/* Elementary topics part 1: numbers, shapes, arithmetic, measurement */
(function (g) {
  'use strict';
  const PAL = g.PAL, { core, Fig, engine } = PAL, { make, multi, T, F, gcd, tc } = core;
  const N = (v, unit) => ({ k: 'int', v, unit });
  const D = (v, d, unit) => ({ k: 'dec', v, d: d || 1, unit });
  const Fr = (n, d, unit) => { const f = F(n, d); return { k: 'frac', n: f.n, d: f.d, unit }; };
  const Tx = (v) => ({ k: 'text', v });
  const def = engine.defTopic;
  const maxOf = (ctx) => (/9까지/.test(ctx.chapter) ? 9 : /50까지/.test(ctx.chapter) ? 50 : 100);

  /* ---------- 1. 100까지의 수 ---------- */
  def({
    key: 'e_numbers_small', name: '100까지의 수', levels: ['elementary'], match: [/^\d+\.\s*(9까지의 수|50까지의 수|100까지의 수)/],
    concept: [
      { h: '수를 세어 보아요', body: '물건을 하나씩 짚어 가며 <b>빠뜨리지 않고</b> 세어요. 10개씩 묶으면 더 빨리 셀 수 있어요.<br>10개씩 묶음 <b>3개</b>와 낱개 <b>4개</b>는 $34$ 이에요.', fig: () => Fig.blocks(0, 3, 4) },
      { h: '몇십 몇', body: '$47$ 에서 <b>4</b>는 십의 자리(40), <b>7</b>은 일의 자리(7)를 나타내요.<br>$47 = 40 + 7$, 읽기: 사십칠(마흔일곱).' },
      { h: '수의 크기 비교', body: '자리 수가 같으면 <b>높은 자리부터</b> 비교해요. $63$ 과 $58$ 은 십의 자리 $6>5$ 이므로 $63>58$.<br>1 큰 수는 바로 다음 수, 1 작은 수는 바로 앞의 수예요.' }
    ],
    gens: [
      (c) => { const n = c.rng.int(3, Math.min(maxOf(c), 24)); return make(c, { stem: '그림의 별은 모두 몇 개인가요?', figure: Fig.stars(n), answer: N(n, '개'), solution: [`별을 하나씩 세어 보면 모두 $${n}$ 개예요.`] }); },
      (c) => { const m = maxOf(c); if (m <= 9) { const n = c.rng.int(1, 8); return make(c, { stem: `$${n}$ 보다 $1$ 큰 수는 얼마인가요?`, answer: N(n + 1), solution: [`$${n}$ 바로 다음 수는 $${n + 1}$ 이에요.`] }); } const t = c.rng.int(1, Math.floor(m / 10) - (m === 50 ? 0 : 1) || 4), u = c.rng.int(0, 9); const n = Math.min(t * 10 + u, m); return make(c, { stem: `십 모형 $${Math.floor(n / 10)}$ 개와 낱개 $${n % 10}$ 개로 나타낸 수는 얼마인가요?`, figure: Fig.blocks(0, Math.floor(n / 10), n % 10), answer: N(n), solution: [`$${Math.floor(n / 10) * 10} + ${n % 10} = ${n}$`] }); },
      (c) => { const m = maxOf(c); const a = c.rng.int(1, m), b = c.rng.int(1, m); if (a === b) return null; const big = c.rng.chance(); return make(c, { stem: `두 수 $${a}$ 와 $${b}$ 중에서 더 ${big ? '큰' : '작은'} 수는 얼마인가요?`, answer: N(big ? Math.max(a, b) : Math.min(a, b)), solution: [`$${a}$ 와 $${b}$ 를 비교하면 ${big ? '큰' : '작은'} 수는 $${big ? Math.max(a, b) : Math.min(a, b)}$ 이에요.`] }); },
      (c) => { const m = Math.max(maxOf(c), 20); if (m < 20) return null; const n = c.rng.int(11, m - 1); return make(c, { stem: `$${n}$ 에서 십의 자리 숫자는 무엇인가요?`, answer: N(Math.floor(n / 10)), solution: [`$${n}$ 은 십이 $${Math.floor(n / 10)}$ 개, 일이 $${n % 10}$ 개예요. 십의 자리 숫자는 $${Math.floor(n / 10)}$ 이에요.`] }); },
      (c) => { const m = maxOf(c); const a = c.rng.int(2, Math.max(3, m - 2)); return make(c, { stem: `$${a - 1}$, $${a}$, $□$ 에서 □ 에 알맞은 수는 얼마인가요?`, answer: N(a + 1), solution: [`1씩 커지는 규칙이므로 □ 는 $${a + 1}$ 이에요.`] }); },
      { w: 0.8, when: (c) => maxOf(c) >= 50, fn: (c) => { const s = c.rng.int(2, 9) * 2, st = c.rng.pick([2, 5, 10]); const seq = [s, s + st, s + 2 * st]; return make(c, { stem: `${st}씩 뛰어 세었어요. $${seq.join(', ')}, □$ 에 알맞은 수는?`, answer: N(s + 3 * st), solution: [`${st}씩 커지므로 $${s + 2 * st} + ${st} = ${s + 3 * st}$`] }); } }
    ]
  });

  /* ---------- 2. 세 자리/네 자리/큰 수 ---------- */
  def({
    key: 'e_numbers_big', name: '큰 수', levels: ['elementary'], match: [/세 자리 수|네 자리 수|^\d+\.\s*큰 수/],
    concept: [
      { h: '자리와 값', body: '수의 자리마다 값이 달라요. $3482$ 는 천이 3개, 백이 4개, 십이 8개, 일이 2개예요.<br>$3482 = 3000 + 400 + 80 + 2$', fig: () => Fig.blocks(3, 4, 5) },
      { h: '큰 수 읽기 (만·억·조)', body: '네 자리씩 끊어 읽어요. $12{,}3456{,}7890$ ... 일의 자리부터 <b>일·만·억·조</b> 단위가 나타나요.<br>$10000$ 은 만, 만의 $10000$ 배는 억이에요.' },
      { h: '크기 비교', body: '자리 수가 많은 수가 더 커요. 자리 수가 같으면 <b>가장 높은 자리</b>부터 차례로 비교해요.' }
    ],
    gens: [
      (c) => { const big = /큰 수/.test(c.chapter); const lo = big ? 5 : 3, n = c.rng.int(Math.pow(10, lo - 1), Math.pow(10, (/세 자리/.test(c.chapter) ? 3 : big ? 8 : 4)) - 1); const s = String(n), p = c.rng.int(0, s.length - 1), d = Number(s[p]); if (d === 0) return null; const pn = ['일', '십', '백', '천', '만', '십만', '백만', '천만', '억'][s.length - 1 - p]; const val = d * Math.pow(10, s.length - 1 - p); return make(c, { stem: `$${tc(n)}$ 에서 숫자 $${d}$ 가 나타내는 값은 얼마인가요? (${p + 1}번째 자리의 ${pn}의 자리)`.replace(/\(.*\)$/, `(밑줄 친 ${pn}의 자리 숫자)`), answer: N(val), solution: [`${pn}의 자리 숫자 $${d}$ 는 $${tc(val)}$ 을 나타내요.`] }); },
      (c) => { const hi = /세 자리/.test(c.chapter) ? 999 : /네 자리/.test(c.chapter) ? 9999 : 99999999; const a = c.rng.int(Math.floor(hi / 10), hi), b = c.rng.int(Math.floor(hi / 10), hi); if (a === b) return null; return make(c, { stem: `두 수의 크기를 비교하여 더 큰 수를 구하세요. $${tc(a)}$, $${tc(b)}$`, answer: N(Math.max(a, b)), solution: [`높은 자리부터 비교하면 더 큰 수는 $${tc(Math.max(a, b))}$ 이에요.`] }); },
      (c) => { const step = c.rng.pick([10, 100, 1000]); const lo = /세 자리/.test(c.chapter) ? 100 : 1000; const a = c.rng.int(lo, lo * 8); return make(c, { stem: `$${tc(a)}$ 보다 $${tc(step)}$ 큰 수는 얼마인가요?`, answer: N(a + step), solution: [`$${tc(a)} + ${tc(step)} = ${tc(a + step)}$`] }); },
      (c) => { if (!/네 자리|큰 수/.test(c.chapter)) return null; const m = c.rng.int(2, 9), k = c.rng.int(1, 9) * 100 + c.rng.int(0, 9) * 10 + c.rng.int(1, 9); const n = m * 1000 + k; return make(c, { stem: `$${m}$ 천 $${Math.floor(k / 100)}$ 백 $${Math.floor((k % 100) / 10)}$ 십 $${k % 10}$ 일을 수로 나타내면?`, answer: N(n), solution: [`$${m * 1000} + ${Math.floor(k / 100) * 100} + ${Math.floor((k % 100) / 10) * 10} + ${k % 10} = ${n}$`] }); },
      (c) => { if (!/큰 수/.test(c.chapter)) return null; const a = c.rng.int(2, 9), b = c.rng.int(1, 9), cc = c.rng.int(1, 9); const n = a * 10000 + b * 1000 + cc * 100; return make(c, { stem: `$${tc(n)} = ${a}0000 + □$ 일 때 □ 에 알맞은 수는?`, answer: N(b * 1000 + cc * 100), solution: [`$${tc(n)} = ${a}0000 + ${tc(b * 1000 + cc * 100)}$`] }); },
      (c) => { if (!/큰 수/.test(c.chapter)) return null; const n = c.rng.int(3, 9); return make(c, { stem: `$${n}$ 억은 $1$ 만이 몇 개 있는 수와 같은가요?`, answer: N(n * 10000, '개'), solution: [`$1$ 억 $= 10000$ 만 이므로 ${n}억 $= ${tc(n * 10000)}$ 만이에요.`] }); },
      { when: (c) => /세 자리/.test(c.chapter), fn: (c) => { const h = c.rng.int(1, 9), t = c.rng.int(1, 9), u = c.rng.int(1, 9); return make(c, { stem: '수 모형이 나타내는 수를 구하세요.', figure: Fig.blocks(h, t, u), answer: N(h * 100 + t * 10 + u), solution: [`백 모형 ${h}개, 십 모형 ${t}개, 일 모형 ${u}개 → $${h * 100 + t * 10 + u}$`] }); } }
    ]
  });

  /* ---------- 3. 도형 ---------- */
  def({
    key: 'e_shapes', name: '여러 가지 모양·도형', levels: ['elementary'], match: [/여러 가지 모양|여러 가지 도형|^\d+\.\s*평면도형$/],
    concept: [
      { h: '모양 알아보기', body: '<b>원</b>은 둥글고 뾰족한 곳이 없어요. <b>삼각형</b>은 변 3개·꼭짓점 3개, <b>사각형</b>은 변 4개·꼭짓점 4개예요.', fig: () => Fig.shape('삼각형') + Fig.shape('사각형') + Fig.shape('원') },
      { h: '변과 꼭짓점', body: '도형에서 곧은 선을 <b>변</b>, 두 변이 만나는 점을 <b>꼭짓점</b>이라고 해요.<br>오각형은 변 5개, 육각형은 변 6개예요.', fig: () => Fig.shape('오각형') + Fig.shape('육각형') },
      { h: '직각·정사각형', body: '반듯한 모서리처럼 <b>직각</b>이 있는 삼각형을 직각삼각형, 네 각이 모두 직각인 사각형을 <b>직사각형</b>, 네 변의 길이까지 같으면 <b>정사각형</b>이에요.', fig: () => Fig.rightTri(3, 4, { la: '', lb: '' }) }
    ],
    gens: [
      (c) => { const names = ['원', '삼각형', '사각형', '오각형', '육각형']; const a = c.rng.pick(names); return make(c, { stem: '그림과 같은 도형의 이름은 무엇인가요?', figure: Fig.shape(a), answer: Tx(a), distract: names.filter((n) => n !== a), solution: [`그림의 도형은 ${a}이에요.`], forceChoice: true }); },
      (c) => { const p = { 삼각형: 3, 사각형: 4, 오각형: 5, 육각형: 6 }, nm = c.rng.pick(Object.keys(p)); return make(c, { stem: `${nm}의 변은 모두 몇 개인가요?`, figure: Fig.shape(nm), answer: N(p[nm], '개'), solution: [`${nm}은 변이 $${p[nm]}$ 개예요.`] }); },
      (c) => { const p = { 삼각형: 3, 사각형: 4, 오각형: 5, 육각형: 6 }, nm = c.rng.pick(Object.keys(p)); return make(c, { stem: `${nm}의 꼭짓점은 모두 몇 개인가요?`, figure: Fig.shape(nm), answer: N(p[nm], '개'), solution: [`변의 수와 꼭짓점의 수는 같아요. ${nm}의 꼭짓점은 $${p[nm]}$ 개예요.`] }); },
      (c) => { const t = c.rng.int(1, 3), s = c.rng.int(1, 3), r = c.rng.int(1, 3); return make(c, { stem: `삼각형 $${t}$ 개, 사각형 $${s}$ 개, 원 $${r}$ 개가 있어요. 변이 있는 도형은 모두 몇 개인가요? (원은 변이 없어요)`, answer: N(t + s, '개'), solution: [`원에는 변이 없으므로 $${t} + ${s} = ${t + s}$ (개)`] }); },
      (c) => { const t = c.rng.int(1, 4), s = c.rng.int(1, 4); return make(c, { stem: `삼각형 $${t}$ 개와 사각형 $${s}$ 개의 변은 모두 몇 개인가요?`, answer: N(t * 3 + s * 4, '개'), solution: [`$3 \\times ${t} + 4 \\times ${s} = ${t * 3 + s * 4}$ (개)`] }); },
      { when: (c) => Number(c.grade) >= 3, fn: (c) => { const o = ['직각삼각형은 직각이 1개 있다.', '정사각형은 네 변의 길이가 모두 같다.', '직사각형은 네 각이 모두 직각이다.', '선분은 끝이 없이 한없이 늘인 곧은 선이다.', '직각삼각형은 변이 4개이다.', '직사각형의 마주 보는 변의 길이는 서로 다르다.']; const ok = [0, 1, 2]; return multi(c, { stem: '다음 중 옳은 설명을 모두 고르세요.', options: o, correct: ok, solution: ['선분은 두 점을 곧게 이은 선이고, 직각삼각형의 변은 3개이며, 직사각형의 마주 보는 변은 길이가 같아요.'] }); } }
    ]
  });

  /* ---------- 4. 덧셈과 뺄셈 ---------- */
  def({
    key: 'e_addsub', name: '덧셈과 뺄셈', levels: ['elementary'], match: [/^\d+\.\s*덧셈과 뺄셈(\(\d\))?$/],
    concept: [
      { h: '덧셈과 뺄셈', body: '<b>덧셈</b>은 두 수를 합치는 것, <b>뺄셈</b>은 한 수에서 다른 수를 덜어 내는 것이에요.<br>$a + b = c$ 이면 $c - b = a$ 로 서로 반대 관계예요.' },
      { h: '받아올림이 있는 덧셈', body: '일의 자리 합이 10이 넘으면 <b>받아올림</b>해요.<br>$27 + 15$: 일의 자리 $7+5=12$ → 2를 쓰고 10을 십의 자리로 올림 → $42$', fig: () => Fig.blocks(0, 2, 7) },
      { h: '받아내림이 있는 뺄셈', body: '일의 자리끼리 뺄 수 없으면 십의 자리에서 <b>10을 받아내려요</b>.<br>$42 - 18$: $12-8=4$, 십의 자리 $3-1=2$ → $24$' }
    ],
    gens: [
      (c) => { const gr = Number(c.grade), hi = gr === 1 ? (/\(1\)|^\d+\.\s*덧셈과 뺄셈$/.test(c.chapter) ? 9 : 20) : gr === 2 ? 99 : 999; const a = c.rng.int(Math.ceil(hi / 5), hi), b = c.rng.int(Math.ceil(hi / 8), hi); return make(c, { stem: `$${a} + ${b}$ 를 계산하세요.`, answer: N(a + b), solution: [`$${a} + ${b} = ${a + b}$`] }); },
      (c) => { const gr = Number(c.grade), hi = gr === 1 ? 20 : gr === 2 ? 99 : 999; const a = c.rng.int(Math.ceil(hi / 3), hi), b = c.rng.int(1, a - 1); return make(c, { stem: `$${a} - ${b}$ 를 계산하세요.`, answer: N(a - b), solution: [`$${a} - ${b} = ${a - b}$`] }); },
      (c) => { const hi = Number(c.grade) >= 3 ? 700 : 40; const a = c.rng.int(hi / 4, hi), b = c.rng.int(hi / 8, hi / 2) | 0; const it = c.rng.pick(['사과', '구슬', '색연필', '붙임딱지']); return make(c, { stem: `${it}가 $${a}$ 개 있었는데 $${b}$ 개를 더 받았어요. 모두 몇 개일까요?`, answer: N(a + b, '개'), solution: [`$${a} + ${b} = ${a + b}$ (개)`] }); },
      (c) => { const hi = Number(c.grade) >= 3 ? 900 : 60; const a = c.rng.int(hi / 3, hi), b = c.rng.int(2, a - 1); const it = c.rng.pick(['풍선', '쿠키', '공책', '귤']); return make(c, { stem: `${it}가 $${a}$ 개 있었어요. 그중 $${b}$ 개를 나누어 주었다면 남은 것은 몇 개일까요?`, answer: N(a - b, '개'), solution: [`$${a} - ${b} = ${a - b}$ (개)`] }); },
      (c) => { const hi = Number(c.grade) >= 3 ? 500 : 50; const a = c.rng.int(10, hi), b = c.rng.int(5, hi); const s = a + b; return make(c, { stem: `$□ + ${b} = ${s}$ 일 때 □ 에 알맞은 수는?`, answer: N(a), solution: [`$□ = ${s} - ${b} = ${a}$`] }); },
      { when: (c) => Number(c.grade) >= 2, fn: (c) => { const a = c.rng.int(300, 800), b = c.rng.int(100, 199), cc = c.rng.int(10, 99); return make(c, { stem: `$${a} - ${b} + ${cc}$ 를 계산하세요.`, answer: N(a - b + cc), solution: [`앞에서부터 차례로 계산해요. $${a} - ${b} = ${a - b}$, $${a - b} + ${cc} = ${a - b + cc}$`] }); } }
    ]
  });

  /* ---------- 5. 비교하기 / 길이 / 들이 무게 ---------- */
  def({
    key: 'e_measure', name: '길이·들이·무게', levels: ['elementary'], match: [/비교하기|길이 재기|시간과 길이|들이와 무게/],
    concept: [
      { h: '길이 단위', body: '$1\\text{m} = 100\\text{cm}$, $1\\text{cm} = 10\\text{mm}$, $1\\text{km} = 1000\\text{m}$ 예요.<br>자로 길이를 잴 때는 <b>눈금 0</b>에 물건의 한쪽 끝을 맞춰요.', fig: () => Fig.ruler(10, 6) },
      { h: '들이와 무게', body: '$1\\text{L} = 1000\\text{mL}$, $1\\text{kg} = 1000\\text{g}$, $1\\text{t} = 1000\\text{kg}$ 예요.<br>단위가 다른 양을 더하거나 뺄 때는 <b>같은 단위끼리</b> 계산해요.' },
      { h: '비교하기', body: '길이는 <b>더 길다·짧다</b>, 무게는 <b>더 무겁다·가볍다</b>, 넓이는 <b>더 넓다·좁다</b>, 들이는 <b>더 많다·적다</b>로 표현해요.' }
    ],
    gens: [
      (c) => { const len = c.rng.int(8, 14), o = c.rng.int(3, len - 2); return make(c, { stem: '초록색 막대의 길이는 몇 cm인가요?', figure: Fig.ruler(len, o), answer: N(o, 'cm'), solution: [`막대의 한쪽 끝이 눈금 0에 있고 다른 쪽 끝은 눈금 $${o}$ 에 있으므로 $${o}\\text{cm}$ 예요.`] }); },
      (c) => { const m = c.rng.int(1, 9), cm = c.rng.int(1, 9) * 10; return make(c, { stem: `$${m}\\text{m } ${cm}\\text{cm}$ 는 몇 cm 인가요?`, answer: N(m * 100 + cm, 'cm'), solution: [`$${m}\\text{m} = ${m * 100}\\text{cm}$ 이므로 $${m * 100} + ${cm} = ${m * 100 + cm}\\text{cm}$`] }); },
      { when: (c) => Number(c.grade) >= 3, fn: (c) => { const k = c.rng.int(1, 9), m = c.rng.int(1, 9) * 100; return make(c, { stem: `$${k}\\text{km } ${m}\\text{m}$ 는 몇 m 인가요?`, answer: N(k * 1000 + m, 'm'), solution: [`$${k}\\text{km} = ${k * 1000}\\text{m}$, 합하면 $${k * 1000 + m}\\text{m}$`] }); } },
      { when: (c) => Number(c.grade) >= 3, fn: (c) => { const l = c.rng.int(1, 9), ml = c.rng.int(1, 9) * 100; return make(c, { stem: `$${l}\\text{L } ${ml}\\text{mL}$ 는 몇 mL 인가요?`, answer: N(l * 1000 + ml, 'mL'), solution: [`$${l}\\text{L} = ${l * 1000}\\text{mL}$ 이므로 $${l * 1000 + ml}\\text{mL}$`] }); } },
      { when: (c) => Number(c.grade) >= 3, fn: (c) => { const k = c.rng.int(1, 9), g2 = c.rng.int(1, 9) * 100; const a = c.rng.int(1, 5), b = c.rng.int(1, 5); const total = k * 1000 + g2 + a * 1000 + b * 100; return make(c, { stem: `$${k}\\text{kg } ${g2}\\text{g} + ${a}\\text{kg } ${b * 100}\\text{g}$ 는 몇 kg 몇 g 인가요? (g 단위로 답하세요)`, answer: N(total, 'g'), solution: [`kg 끼리, g 끼리 더하면 $${k + a}\\text{kg } ${g2 + b * 100}\\text{g}$, 이를 g 로 바꾸면 $${total}\\text{g}$`] }); } },
      (c) => { const a = c.rng.int(3, 9), b = c.rng.int(10, 40); const bigger = c.rng.chance(); const x = `${a}m ${b}cm`, y = `${a}m ${b + c.rng.int(5, 30)}cm`; const ans = x; return make(c, { stem: `다음 중 더 짧은 길이는 어느 것인가요?`, answer: Tx(`$${x.replace('m ', '\\text{m } ').replace('cm', '\\text{cm}')}$`.replace(/(\d+)m/, '$1\\text{m}')), distract: [`$${y.replace(/(\d+)m (\d+)cm/, '$1\\text{m } $2\\text{cm}')}$`], extras: [`$${a}\\text{m } ${b + 60}\\text{cm}$`, `$${a + 1}\\text{m}$`, `$${a + 1}\\text{m } ${b}\\text{cm}$`], solution: ['m 가 같으면 cm 를 비교해요. 작은 쪽이 더 짧아요.'] }); },
      (c) => { const h = c.rng.int(1, 3), m = c.rng.int(10, 50); return make(c, { stem: `$${h}$ 시간 $${m}$ 분은 몇 분인가요?`, answer: N(h * 60 + m, '분'), solution: [`$1$ 시간 $= 60$ 분이므로 $${h * 60} + ${m} = ${h * 60 + m}$ (분)`] }); }
    ]
  });

  /* ---------- 6. 시계 · 시간 ---------- */
  def({
    key: 'e_clock', name: '시계 보기와 시간', levels: ['elementary'], match: [/시계 보기|시각과 시간/],
    concept: [
      { h: '시계 읽기', body: '짧은바늘은 <b>시</b>, 긴바늘은 <b>분</b>을 가리켜요. 긴바늘이 12를 가리키면 <b>정각</b>, 6을 가리키면 <b>30분</b>이에요.', fig: () => Fig.clock(4, 30) },
      { h: '분 읽기', body: '긴바늘이 숫자 1칸 움직이면 <b>5분</b>이에요. 긴바늘이 3이면 15분, 9이면 45분이에요.', fig: () => Fig.clock(8, 15) },
      { h: '시간의 계산', body: '$1$ 시간 $= 60$ 분, 오전·오후는 각각 12시간, 하루는 $24$ 시간이에요. 시작 시각에서 걸린 시간을 더하면 끝난 시각이에요.' },
      { h: '규칙 찾기', body: '반복되는 부분을 찾아 규칙을 정해요. ○△○△○△ 는 <b>○△</b> 가 반복돼요.', fig: () => Fig.pattern(['c0', 't1', 'c0', 't1', 'c0', '?']) }
    ],
    gens: [
      (c) => { const h = c.rng.int(1, 12), m = c.rng.pick(Number(c.grade) <= 1 ? [0, 30] : [0, 30, 15, 45, 10, 20, 40, 50, 5, 25, 35, 55]); const ans = `${h}시 ${m === 0 ? '' : m + '분'}`.trim(); const pool = []; for (let i = 0; i < 12; i++) pool.push(`${((h + i) % 12) + 1}시 ${[0, 30, 15, 45][i % 4] === 0 ? '' : [0, 30, 15, 45][i % 4] + '분'}`.trim()); return make(c, { stem: '시계가 나타내는 시각은 몇 시 몇 분인가요?', figure: Fig.clock(h, m), answer: Tx(ans), distract: pool.filter((x) => x !== ans), solution: [`짧은바늘이 ${h}, 긴바늘이 ${m / 5}을 가리켜요. → ${ans}`], forceChoice: true }); },
      { when: (c) => Number(c.grade) >= 2, fn: (c) => { const h = c.rng.int(1, 10), m = c.rng.pick([0, 10, 20, 30, 40, 50]), dm = c.rng.pick([20, 30, 40, 50, 70, 80]); let total = h * 60 + m + dm; const eh = Math.floor(total / 60), em = total % 60; return make(c, { stem: `${h}시 ${m}분에 숙제를 시작해서 $${dm}$ 분 동안 했어요. 숙제를 끝낸 시각은 몇 시 몇 분인가요?`, answer: Tx(`${eh}시 ${em}분`), distract: [`${eh}시 ${(em + 10) % 60}분`, `${eh + 1}시 ${em}분`, `${eh}시 ${(em + 20) % 60}분`, `${eh - 1}시 ${em}분`], forceChoice: true, solution: [`${h}시 ${m}분 + ${dm}분 = ${eh}시 ${em}분`] }); } },
      { when: (c) => Number(c.grade) >= 2, fn: (c) => { const a = c.rng.int(1, 6), b = c.rng.int(1, 5); return make(c, { stem: `$${a}$ 시간 $${b * 10}$ 분은 모두 몇 분인가요?`, answer: N(a * 60 + b * 10, '분'), solution: [`$${a} \\times 60 + ${b * 10} = ${a * 60 + b * 10}$ (분)`] }); } },
      { when: (c) => /규칙/.test(c.chapter), fn: (c) => { const unit = c.rng.pick([['c0', 't1'], ['s2', 'c0'], ['t1', 't1', 'c0'], ['c0', 's2', 't1']]); const seq = []; for (let i = 0; i < unit.length * 2 + 1; i++) seq.push(unit[i % unit.length]); const ansIdx = unit[seq.length % unit.length]; const names = { c: '원', s: '사각형', t: '삼각형' }; const col = ['보라', '분홍', '초록']; const label = (x) => `${col[+x[1] === 0 ? 0 : +x[1] === 1 ? 1 : 2]}색 ${names[x[0]]}`; const all = ['c0', 't1', 's2'].map(label); const ans = label(ansIdx); return make(c, { stem: '규칙에 따라 ?에 들어갈 모양은 무엇인가요?', figure: Fig.pattern(seq.concat('?')), answer: Tx(ans), distract: all.concat(['보라색 사각형', '분홍색 원', '초록색 삼각형']).filter((x) => x !== ans), forceChoice: true, solution: [`${unit.length}개가 반복되는 규칙이에요. ? 는 ${ans}이에요.`] }); } },
      { when: (c) => /규칙/.test(c.chapter), fn: (c) => { const s = c.rng.int(1, 9), d = c.rng.int(2, 9); const seq = [0, 1, 2, 3].map((i) => s + d * i); return make(c, { stem: `규칙에 따라 □ 에 알맞은 수를 구하세요. $${seq.join(', ')}, □$`, answer: N(s + d * 4), solution: [`$${d}$ 씩 커져요. $${seq[3]} + ${d} = ${s + d * 4}$`] }); } }
    ]
  });

  /* ---------- 7. 곱셈 ---------- */
  def({
    key: 'e_mult', name: '곱셈', levels: ['elementary'], match: [/곱셈구구|^\d+\.\s*곱셈$|곱셈과 나눗셈/],
    concept: [
      { h: '곱셈의 뜻', body: '같은 수를 여러 번 더하는 것을 <b>곱셈</b>으로 나타내요.<br>$4 + 4 + 4 = 4 \\times 3 = 12$', fig: () => Fig.dots(12, { cols: 4 }) },
      { h: '곱셈구구', body: '$2$단부터 $9$단까지 외워 두면 편해요. 곱하는 수가 1 커지면 곱은 <b>곱해지는 수만큼</b> 커져요.<br>$7 \\times 6 = 42$, $7\\times7=49$' },
      { h: '(세 자리 수)×(두 자리 수)', body: '$234 \\times 12 = 234 \\times 10 + 234 \\times 2 = 2340 + 468 = 2808$ 처럼 나누어 계산하거나 세로셈으로 계산해요.' }
    ],
    gens: [
      (c) => { const a = c.rng.int(2, 9), b = c.rng.int(2, 9); return make(c, { stem: `$${a} \\times ${b}$ 를 계산하세요.`, answer: N(a * b), solution: [`$${a} \\times ${b} = ${a * b}$`] }); },
      (c) => { const gr = Number(c.grade), a = gr <= 2 ? c.rng.int(2, 9) : c.rng.int(12, 99), b = gr <= 2 ? c.rng.int(2, 9) : c.rng.int(3, 9); return make(c, { stem: `$${a} \\times ${b}$ 를 계산하세요.`, answer: N(a * b), solution: [`$${a} \\times ${b} = ${a * b}$`] }); },
      (c) => { const a = c.rng.int(2, 9), b = c.rng.int(2, 9); const it = c.rng.pick(['접시', '상자', '봉지']), th = c.rng.pick(['사탕', '쿠키', '귤']); return make(c, { stem: `${it} 한 개에 ${th}이 $${a}$ 개씩 들어 있어요. ${it} $${b}$ 개에는 ${th}이 모두 몇 개 들어 있을까요?`, answer: N(a * b, '개'), solution: [`$${a} \\times ${b} = ${a * b}$ (개)`] }); },
      { when: (c) => Number(c.grade) >= 3, fn: (c) => { const a = c.rng.int(12, 99), b = c.rng.int(11, 49); return make(c, { stem: `$${a} \\times ${b}$ 를 계산하세요.`, answer: N(a * b), solution: [`$${a} \\times ${b} = ${a} \\times ${Math.floor(b / 10) * 10} + ${a} \\times ${b % 10} = ${a * Math.floor(b / 10) * 10} + ${a * (b % 10)} = ${a * b}$`] }); } },
      { when: (c) => Number(c.grade) >= 4, fn: (c) => { const a = c.rng.int(101, 999), b = c.rng.int(12, 89); return make(c, { stem: `$${a} \\times ${b}$ 의 값을 구하세요.`, answer: N(a * b), solution: [`$${a} \\times ${b} = ${a * b}$`] }); } },
      { when: (c) => Number(c.grade) >= 4, fn: (c) => { const d = c.rng.int(12, 49), q = c.rng.int(11, 80), r = c.rng.int(0, d - 1); const n = d * q + r; return make(c, { stem: `$${n} \\div ${d}$ 의 몫을 구하세요.`, answer: N(q), solution: [`$${d} \\times ${q} = ${d * q}$, $${n} - ${d * q} = ${r}$ 이므로 몫은 $${q}$, 나머지는 $${r}$`] }); } },
      (c) => { const a = c.rng.int(2, 9), b = c.rng.int(2, 9); return make(c, { stem: `$${a} \\times □ = ${a * b}$ 일 때 □ 에 알맞은 수는?`, answer: N(b), solution: [`$□ = ${a * b} \\div ${a} = ${b}$`] }); }
    ]
  });

  /* ---------- 8. 나눗셈 ---------- */
  def({
    key: 'e_div', name: '나눗셈', levels: ['elementary'], match: [/^\d+\.\s*나눗셈$/],
    concept: [
      { h: '나눗셈의 뜻', body: '똑같이 나누는 것을 <b>나눗셈</b>이라 해요. 12를 3묶음으로 똑같이 나누면 한 묶음에 4개예요.<br>$12 \\div 3 = 4$', fig: () => Fig.dots(12, { cols: 4 }) },
      { h: '곱셈과 나눗셈의 관계', body: '$3 \\times 4 = 12$ → $12 \\div 3 = 4$, $12 \\div 4 = 3$. 곱셈식 하나로 나눗셈식 2개를 만들 수 있어요.' },
      { h: '나머지가 있는 나눗셈', body: '$14 \\div 4 = 3 \\cdots 2$ 처럼 남는 수가 <b>나머지</b>예요. 나머지는 나누는 수보다 항상 <b>작아요</b>.<br>검산: $4 \\times 3 + 2 = 14$' }
    ],
    gens: [
      (c) => { const b = c.rng.int(2, 9), q = c.rng.int(2, 9); return make(c, { stem: `$${b * q} \\div ${b}$ 를 계산하세요.`, answer: N(q), solution: [`$${b} \\times ${q} = ${b * q}$ 이므로 $${b * q} \\div ${b} = ${q}$`] }); },
      (c) => { const b = c.rng.int(2, 9), q = c.rng.int(2, 9); const it = c.rng.pick(['사탕', '연필', '구슬']); return make(c, { stem: `${it} $${b * q}$ 개를 $${b}$ 명에게 똑같이 나누어 주면 한 명이 몇 개씩 받나요?`, answer: N(q, '개'), solution: [`$${b * q} \\div ${b} = ${q}$ (개)`] }); },
      (c) => { const b = c.rng.int(3, 9), q = c.rng.int(3, 20), r = c.rng.int(1, b - 1); const n = b * q + r; return make(c, { stem: `$${n} \\div ${b}$ 의 나머지를 구하세요.`, answer: N(r), solution: [`$${n} = ${b} \\times ${q} + ${r}$ 이므로 몫은 $${q}$, 나머지는 $${r}$`] }); },
      (c) => { const b = c.rng.int(3, 9), q = c.rng.int(5, 30), r = c.rng.int(1, b - 1); const n = b * q + r; return make(c, { stem: `$${n} \\div ${b}$ 의 몫을 구하세요.`, answer: N(q), solution: [`$${b} \\times ${q} = ${b * q}$, $${n} - ${b * q} = ${r}$ → 몫 $${q}$, 나머지 $${r}$`] }); },
      { when: (c) => Number(c.grade) >= 3, fn: (c) => { const b = c.rng.int(2, 9), q = c.rng.int(12, 99); const n = b * q; return make(c, { stem: `$${n} \\div ${b}$ 를 계산하세요.`, answer: N(q), solution: [`$${b} \\times ${q} = ${n}$ 이므로 $${n} \\div ${b} = ${q}$`] }); } },
      (c) => { const b = c.rng.int(2, 9), q = c.rng.int(3, 9); return make(c, { stem: `□ $\\div ${b} = ${q}$ 일 때 □ 에 알맞은 수는?`, answer: N(b * q), solution: [`□ $= ${b} \\times ${q} = ${b * q}$`] }); }
    ]
  });

  /* ---------- 9. 혼합 계산 ---------- */
  def({
    key: 'e_mixed_calc', name: '자연수의 혼합 계산', levels: ['elementary'], match: [/혼합 계산/],
    concept: [
      { h: '계산 순서', body: '① 괄호 안을 먼저 ② <b>곱셈·나눗셈</b> ③ 덧셈·뺄셈 순서로, 같은 순위는 왼쪽부터 계산해요.<br>$3 + 4 \\times 2 = 3 + 8 = 11$' },
      { h: '괄호가 있는 식', body: '$(3 + 4) \\times 2 = 7 \\times 2 = 14$ — 괄호가 있으면 괄호 안을 먼저 계산해요.' },
      { h: '하나의 식으로 나타내기', body: '문장을 읽고 계산 순서에 맞게 식을 세워요. "3개씩 4묶음에 2개를 더" → $3 \\times 4 + 2$' }
    ],
    gens: [
      (c) => { const a = c.rng.int(2, 20), b = c.rng.int(2, 9), d = c.rng.int(2, 9); return make(c, { stem: `$${a} + ${b} \\times ${d}$ 를 계산하세요.`, answer: N(a + b * d), solution: [`곱셈을 먼저: $${b} \\times ${d} = ${b * d}$, $${a} + ${b * d} = ${a + b * d}$`] }); },
      (c) => { const a = c.rng.int(2, 15), b = c.rng.int(2, 15), d = c.rng.int(2, 9); return make(c, { stem: `$(${a} + ${b}) \\times ${d}$ 를 계산하세요.`, answer: N((a + b) * d), solution: [`괄호 안을 먼저: $${a} + ${b} = ${a + b}$, $${a + b} \\times ${d} = ${(a + b) * d}$`] }); },
      (c) => { const d = c.rng.int(2, 9), q = c.rng.int(2, 12), a = c.rng.int(10, 60), b = c.rng.int(2, 9); return make(c, { stem: `$${a} - ${d * q} \\div ${d} + ${b}$ 를 계산하세요.`.replace(/^(.*)$/, (m) => (a - q + b > 0 ? m : m)), answer: N(a - q + b), solution: [`나눗셈을 먼저: $${d * q} \\div ${d} = ${q}$, $${a} - ${q} + ${b} = ${a - q + b}$`] }); },
      (c) => { const a = c.rng.int(10, 40), b = c.rng.int(2, 6), d = c.rng.int(2, 6), e = c.rng.int(2, 9); const v = a + b * d - e; return make(c, { stem: `$${a} + ${b} \\times ${d} - ${e}$ 를 계산하세요.`, answer: N(v), solution: [`$${b} \\times ${d} = ${b * d}$, $${a} + ${b * d} = ${a + b * d}$, $${a + b * d} - ${e} = ${v}$`] }); },
      { when: (c) => c.diff >= 2, fn: (c) => { const a = c.rng.int(2, 9), b = c.rng.int(2, 9), d = c.rng.int(2, 9), e = c.rng.int(2, 9); const v1 = (a + b) * (d + e); return make(c, { stem: `$(${a} + ${b}) \\times (${d} + ${e})$ 를 계산하세요.`, answer: N(v1), solution: [`$${a + b} \\times ${d + e} = ${v1}$`] }); } },
      (c) => { const a = c.rng.int(3, 9), b = c.rng.int(2, 9), cc = c.rng.int(2, 9); return make(c, { stem: `한 봉지에 사탕이 $${a}$ 개씩 $${b}$ 봉지 있고, 낱개로 $${cc}$ 개가 더 있어요. 사탕은 모두 몇 개인가요? (한 개의 식으로 구하세요)`, answer: N(a * b + cc, '개'), solution: [`$${a} \\times ${b} + ${cc} = ${a * b + cc}$ (개)`] }); }
    ]
  });
  /* ===== 새 문제 틀 (확장 시드 'X…' 에서만) ===== */
  engine.addExt('e_shapes', [
    (c) => { const a = c.rng.int(1, 5), b = c.rng.int(1, 5), d = c.rng.int(1, 4); return make(c, { stem: `삼각형 $${a}$ 개, 사각형 $${b}$ 개, 오각형 $${d}$ 개가 있어요. 변은 모두 몇 개인가요?`, answer: N(3 * a + 4 * b + 5 * d, '개'), solution: [`$${a} \\times 3 + ${b} \\times 4 + ${d} \\times 5 = ${3 * a + 4 * b + 5 * d}$ (개)`] }); },
    (c) => { const a = c.rng.int(1, 5), b = c.rng.int(1, 5), d = c.rng.int(1, 4); return make(c, { stem: `삼각형 $${a}$ 개, 사각형 $${b}$ 개, 육각형 $${d}$ 개가 있어요. 꼭짓점은 모두 몇 개인가요?`, answer: N(3 * a + 4 * b + 6 * d, '개'), solution: [`$${a} \\times 3 + ${b} \\times 4 + ${d} \\times 6 = ${3 * a + 4 * b + 6 * d}$ (개)`] }); },
    (c) => { const n = c.rng.pick([3, 4, 5, 6]), a = c.rng.int(2, 9); const nm = { 3: '정삼각형', 4: '정사각형', 5: '정오각형', 6: '정육각형' }[n]; return make(c, { stem: `한 변의 길이가 $${a}\\text{cm}$ 인 ${nm}의 모든 변의 길이의 합은 몇 cm 인가요?`, answer: N(n * a, 'cm'), solution: [`${nm}은 변이 $${n}$ 개이고 길이가 모두 같으므로 $${a} \\times ${n} = ${n * a}$ (cm)`] }); },
    (c) => { const n = c.rng.int(2, 6), m = c.rng.int(2, 6); return make(c, { stem: `사각형 $${n}$ 개와 삼각형 $${m}$ 개가 있어요. 꼭짓점의 수는 어느 쪽이 몇 개 더 많은가요? (많은 쪽의 개수 차를 구하세요)`, answer: N(Math.abs(4 * n - 3 * m), '개'), solution: [`사각형 $${4 * n}$ 개, 삼각형 $${3 * m}$ 개 → 차는 $${Math.abs(4 * n - 3 * m)}$`] }); },
    (c) => { const a = c.rng.int(2, 15), b = c.rng.int(2, 15); return make(c, { stem: `가로가 $${a}\\text{cm}$, 세로가 $${b}\\text{cm}$ 인 직사각형의 네 변의 길이의 합은 몇 cm 인가요?`, answer: N(2 * (a + b), 'cm'), solution: [`$(${a} + ${b}) \\times 2 = ${2 * (a + b)}$ (cm)`] }); }
  ]);
  /* ===== 새 문제 틀 2차 (확장 시드 'X…') ===== */
  engine.addExt('e_measure', [
    (c) => { const a = c.rng.int(1, 9), b = c.rng.int(1, 9) * 100; return make(c, { stem: `무게가 $${a}\\text{kg } ${b}\\text{g}$ 인 물건의 무게는 모두 몇 g 인가요?`, answer: N(a * 1000 + b, 'g'), solution: [`$${a} \\times 1000 + ${b} = ${a * 1000 + b}$ (g)`] }); },
    (c) => { const a = c.rng.int(1, 9), b = c.rng.int(1, 9) * 100; return make(c, { stem: `물의 양이 $${a}\\text{L } ${b}\\text{mL}$ 일 때, 모두 몇 mL 인가요?`, answer: N(a * 1000 + b, 'mL'), solution: [`$${a} \\times 1000 + ${b} = ${a * 1000 + b}$ (mL)`] }); },
    (c) => { const a = c.rng.int(2, 30); return make(c, { stem: `$${a}\\text{cm}$ 는 몇 mm 인가요?`, answer: N(a * 10, 'mm'), solution: [`$1\\text{cm} = 10\\text{mm}$ 이므로 $${a * 10}$ (mm)`] }); },
    (c) => { const m = c.rng.int(2, 9), d = c.rng.pick([10, 20, 25, 50]); return make(c, { stem: `길이가 $${m}\\text{m}$ 인 끈을 $${d}\\text{cm}$ 씩 자르면 모두 몇 도막이 되나요?`, answer: N((m * 100) / d, '도막'), solution: [`$${m * 100} \\div ${d} = ${(m * 100) / d}$ (도막)`] }); },
    (c) => { const a = c.rng.int(1, 5), b = c.rng.int(5, 50), d = c.rng.int(1, 5), e = c.rng.int(5, 50); return make(c, { stem: `$${a}$ 시간 $${b}$ 분과 $${d}$ 시간 $${e}$ 분을 합하면 모두 몇 분인가요?`, answer: N((a + d) * 60 + b + e, '분'), solution: [`$(${a} + ${d}) \\times 60 + ${b} + ${e} = ${(a + d) * 60 + b + e}$ (분)`] }); }
  ]);
  engine.addExt('e_clock', [
    (c) => { const h = c.rng.int(1, 8), m = c.rng.pick([0, 10, 15, 20, 30, 40, 45]), h2 = h + c.rng.int(1, 3), m2 = c.rng.pick([0, 10, 15, 20, 30, 40, 45]); const d = (h2 * 60 + m2) - (h * 60 + m); if (d <= 0) return null; return make(c, { stem: `${h}시 ${m}분부터 ${h2}시 ${m2}분까지는 모두 몇 분인가요?`, answer: N(d, '분'), solution: [`${h2}시 ${m2}분 − ${h}시 ${m}분 = ${d}분`] }); },
    (c) => { const a = c.rng.int(1, 9), b = c.rng.int(1, 11); return make(c, { stem: `오전 ${a}시부터 오후 ${b}시까지는 모두 몇 시간인가요?`, answer: N(12 - a + b, '시간'), solution: [`오전 ${a}시 → 낮 12시: ${12 - a}시간, 12시 → 오후 ${b}시: ${b}시간 → ${12 - a + b}시간`] }); },
    (c) => { const n = c.rng.int(2, 9); return make(c, { stem: `${n}일은 모두 몇 시간인가요?`, answer: N(n * 24, '시간'), solution: [`$${n} \\times 24 = ${n * 24}$ (시간)`] }); }
  ]);
  engine.addExt('e_numbers_small', [
    (c) => { const a = c.rng.int(10, 80), b = c.rng.int(2, 19); return make(c, { stem: `$${a}$ 보다 $${b}$ 큰 수는 얼마인가요?`, answer: N(a + b), solution: [`$${a} + ${b} = ${a + b}$`] }); },
    (c) => { const a = c.rng.int(30, 99), b = c.rng.int(2, 29); return make(c, { stem: `$${a}$ 보다 $${b}$ 작은 수는 얼마인가요?`, answer: N(a - b), solution: [`$${a} - ${b} = ${a - b}$`] }); },
    (c) => { const a = c.rng.int(1, 40), n = c.rng.int(4, 9); return make(c, { stem: `$${a}$ 부터 $10$ 씩 뛰어 세었을 때 $${n}$ 번째 수는 얼마인가요? ($${a}$ 가 첫 번째 수)`, answer: N(a + (n - 1) * 10), solution: [`$${a} + 10 \\times ${n - 1} = ${a + (n - 1) * 10}$`] }); },
    (c) => { const a = c.rng.int(10, 60), b = a + c.rng.int(3, 12); return make(c, { stem: `$${a}$ 와 $${b}$ 사이에 있는 수는 모두 몇 개인가요? ($${a}$ 와 $${b}$ 는 포함하지 않아요)`, answer: N(b - a - 1, '개'), solution: [`$${b} - ${a} - 1 = ${b - a - 1}$ (개)`] }); },
    (c) => { const a = c.rng.int(2, 9), b = c.rng.int(0, 9); return make(c, { stem: `십의 자리 숫자가 $${a}$, 일의 자리 숫자가 $${b}$ 인 두 자리 수는 얼마인가요?`, answer: N(a * 10 + b), solution: [`$${a} \\times 10 + ${b} = ${a * 10 + b}$`] }); }
  ]);
})(typeof window !== 'undefined' ? window : globalThis);
