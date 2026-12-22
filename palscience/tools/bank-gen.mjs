// PALScienceBank 만들기: node palscience/tools/bank-gen.mjs  →  palscience/data/bank-*.ndjson · bank-meta.json
// 문제 출처: ① 계산 문제(식으로 정답을 계산 · 같은 씨앗이면 항상 같은 문제) ② 손으로 쓴 개념 문제(bank-concepts.mjs)
//           ③ js/content.js 의 용어(뜻 고르기 · 용어 고르기) · 개념 · 탐구 문항
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import CONCEPTS from './bank-concepts.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AT = process.env.BANK_DATE || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
// 씨앗 난수 (같은 결과가 나오게)
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng(20261222), pick = (a) => a[Math.floor(R() * a.length)], int = (a, b) => a + Math.floor(R() * (b - a + 1));
const shuffle = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const num = (n) => String(Number(Number(n).toFixed(2)));
const idOf = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);

const rows = [];
function add(r) {
  const stem = r.s + '|' + (r.p || ''); if (new Set(r.c).size !== r.c.length || r.c.length !== 4) return false;
  r.id = idOf(stem); if (rows.some((x) => x.id === r.id)) return false;
  rows.push(Object.assign({ at: AT, v: 2 }, r)); return true;
}
// 보기 만들기: 정답 하나 + 헛갈리는 오답 → 섞어서 4개
function choice(correct, wrongs, fmt) {
  const f = fmt || ((x) => num(x)), ans = f(correct), seen = new Set([ans]), w = [];
  for (const x of wrongs) { const t = f(x); const c = Number(correct); if (!seen.has(t) && Number.isFinite(Number(x)) && Number(x) > 0 && Number(x) <= c * 20 && Number(x) >= c / 20) { seen.add(t); w.push(t); } }
  let k = 2; while (w.length < 3) { const t = f(Number(correct) * k + (w.length + 1)); if (!seen.has(t)) { seen.add(t); w.push(t); } k++; }
  const c = shuffle([ans].concat(w.slice(0, 3))); return { c, a: c.indexOf(ans) };
}

/* ===== ① 계산 문제 ===== */
// 각 틀: [학교급, 영역, 난이도, 이름, (만들기) → { s, correct, wrongs, fmt?, why }]
const T = [
  ['middle', 'matter', 1, 'density', () => { const rho = pick([0.5, 0.8, 1.2, 2, 2.5, 4, 7.8]), V = pick([5, 10, 20, 25, 40, 50]), m = rho * V; return { s: `질량이 ${num(m)} g이고 부피가 ${V} cm³인 물질의 밀도는? (g/cm³)`, correct: rho, wrongs: [V / m, m * V, m - V], fmt: (x) => num(x) + ' g/cm³', why: `밀도 = 질량 ÷ 부피 = ${num(m)} ÷ ${V} = ${num(rho)} g/cm³` }; }],
  ['middle', 'matter', 2, 'mass-from-density', () => { const rho = pick([0.8, 1.5, 2.7, 3, 8]), V = pick([4, 10, 20, 30, 50]), m = rho * V; return { s: `밀도가 ${rho} g/cm³인 물질 ${V} cm³의 질량은? (g)`, correct: m, wrongs: [V / rho, rho / V, rho + V], fmt: (x) => num(x) + ' g', why: `질량 = 밀도 × 부피 = ${rho} × ${V} = ${num(m)} g` }; }],
  ['middle', 'matter', 2, 'concentration', () => { const sol = pick([5, 10, 20, 25, 40]), water = pick([45, 90, 80, 75, 60, 160, 190]), tot = sol + water, p = (sol / tot) * 100; return { s: `소금 ${sol} g을 물 ${water} g에 완전히 녹였다. 이 소금물의 퍼센트 농도는? (%)`, correct: p, wrongs: [(sol / water) * 100, (water / tot) * 100, sol + water], fmt: (x) => num(Math.round(x * 10) / 10) + ' %', why: `농도(%) = 용질 ÷ 용액 × 100 = ${sol} ÷ ${tot} × 100 ≈ ${num(Math.round(p * 10) / 10)} % (용액 = 용질 + 용매)` }; }],
  ['middle', 'force', 1, 'speed', () => { const v = pick([2, 3, 4, 5, 8, 10, 12, 15]), t = pick([4, 5, 6, 10, 20, 30]), d = v * t; return { s: `${d} m를 ${t}초 동안 일정한 빠르기로 이동한 물체의 속력은? (m/s)`, correct: v, wrongs: [d * t, t / d, d + t], fmt: (x) => num(x) + ' m/s', why: `속력 = 거리 ÷ 시간 = ${d} ÷ ${t} = ${v} m/s` }; }],
  ['middle', 'force', 1, 'distance', () => { const v = pick([3, 5, 8, 10, 20]), t = pick([3, 4, 6, 10, 15]), d = v * t; return { s: `속력이 ${v} m/s인 물체가 일정한 속력으로 ${t}초 동안 이동한 거리는? (m)`, correct: d, wrongs: [v / t, t / v, v + t], fmt: (x) => num(x) + ' m', why: `거리 = 속력 × 시간 = ${v} × ${t} = ${d} m` }; }],
  ['middle', 'force', 2, 'work', () => { const F = pick([5, 10, 20, 30, 50]), s = pick([2, 3, 4, 5, 10]), W = F * s; return { s: `${F} N의 힘으로 물체를 힘의 방향으로 ${s} m 옮겼을 때 한 일은? (J)`, correct: W, wrongs: [F / s, F + s, s / F], fmt: (x) => num(x) + ' J', why: `일 = 힘 × 이동 거리 = ${F} × ${s} = ${W} J` }; }],
  ['middle', 'force', 2, 'pressure', () => { const F = pick([20, 50, 100, 200, 300]), A = pick([2, 4, 5, 10, 20]), P = F / A; return { s: `${F} N의 힘이 ${A} m²의 넓이에 고르게 작용할 때 압력은? (N/m² = Pa)`, correct: P, wrongs: [F * A, A / F, F + A], fmt: (x) => num(x) + ' Pa', why: `압력 = 힘 ÷ 넓이 = ${F} ÷ ${A} = ${num(P)} Pa` }; }],
  ['middle', 'energy', 2, 'pe', () => { const m = pick([2, 5, 10, 20]), h = pick([2, 3, 5, 10]), E = m * 10 * h; return { s: `질량 ${m} kg인 물체가 ${h} m 높이에 있을 때 위치 에너지는? (중력 가속도 10 m/s²)`, correct: E, wrongs: [m * h, E * 10, m * 10 + h], fmt: (x) => num(x) + ' J', why: `위치 에너지 = 질량 × 중력 가속도 × 높이 = ${m} × 10 × ${h} = ${E} J` }; }],
  ['middle', 'energy', 3, 'ke', () => { const m = pick([2, 4, 6, 10]), v = pick([2, 4, 5, 10]), E = 0.5 * m * v * v; return { s: `질량 ${m} kg인 물체가 ${v} m/s로 움직일 때 운동 에너지는?`, correct: E, wrongs: [m * v * v, 0.5 * m * v, m * v], fmt: (x) => num(x) + ' J', why: `운동 에너지 = ½ × 질량 × 속력² = ½ × ${m} × ${v}² = ${num(E)} J` }; }],
  ['middle', 'energy', 2, 'ohm-v', () => { const I = pick([0.5, 1, 2, 3, 5]), R_ = pick([2, 4, 6, 10, 20]), V = I * R_; return { s: `저항이 ${R_} Ω인 도선에 ${I} A의 전류가 흐를 때 걸린 전압은? (V)`, correct: V, wrongs: [R_ / I, I / R_, I + R_], fmt: (x) => num(x) + ' V', why: `V = I × R = ${I} × ${R_} = ${num(V)} V` }; }],
  ['middle', 'energy', 2, 'ohm-i', () => { const R_ = pick([2, 4, 5, 10, 20]), I = pick([1, 2, 3, 4]), V = I * R_; return { s: `${V} V의 전압을 ${R_} Ω의 저항에 걸었을 때 흐르는 전류는? (A)`, correct: I, wrongs: [V * R_, R_ / V, V - R_ + 1], fmt: (x) => num(x) + ' A', why: `I = V ÷ R = ${V} ÷ ${R_} = ${I} A` }; }],
  ['middle', 'energy', 3, 'power', () => { const V = pick([5, 12, 100, 220]), I = pick([0.5, 1, 2, 5]), P = V * I; return { s: `${V} V의 전원에 연결한 전기 기구에 ${I} A의 전류가 흐른다. 이 기구의 전력은? (W)`, correct: P, wrongs: [V / I, I / V, V + I], fmt: (x) => num(x) + ' W', why: `전력 = 전압 × 전류 = ${V} × ${I} = ${num(P)} W` }; }],
  ['high', 'force', 2, 'accel', () => { const a = pick([2, 3, 4, 5]), t = pick([2, 3, 4, 5, 10]), v = a * t; return { s: `정지해 있던 물체가 일정한 가속도로 ${t}초 만에 ${v} m/s의 속력이 되었다. 가속도는? (m/s²)`, correct: a, wrongs: [v * t, t / v, v + t], fmt: (x) => num(x) + ' m/s²', why: `가속도 = 속도 변화 ÷ 시간 = ${v} ÷ ${t} = ${a} m/s²` }; }],
  ['high', 'force', 3, 'disp', () => { const a = pick([2, 4, 6]), t = pick([2, 3, 4, 5]), s = 0.5 * a * t * t; return { s: `정지 상태에서 가속도 ${a} m/s²로 ${t}초 동안 등가속도 운동한 물체의 이동 거리는? (m)`, correct: s, wrongs: [a * t, a * t * t, 0.5 * a * t], fmt: (x) => num(x) + ' m', why: `s = ½at² = ½ × ${a} × ${t}² = ${num(s)} m` }; }],
  ['high', 'force', 2, 'momentum', () => { const m = pick([2, 3, 5, 10]), v = pick([3, 4, 6, 10]), p = m * v; return { s: `질량 ${m} kg인 물체가 ${v} m/s로 운동할 때 운동량의 크기는? (kg·m/s)`, correct: p, wrongs: [m / v, 0.5 * m * v * v, m + v], fmt: (x) => num(x) + ' kg·m/s', why: `운동량 = 질량 × 속도 = ${m} × ${v} = ${p} kg·m/s` }; }],
  ['high', 'force', 3, 'impulse', () => { const F = pick([10, 20, 50, 100]), t = pick([0.1, 0.2, 0.5, 2]), J = F * t; return { s: `${F} N의 일정한 힘이 ${t}초 동안 물체에 작용했다. 이 물체가 받은 충격량은? (N·s)`, correct: J, wrongs: [F / t, F + t, t / F], fmt: (x) => num(x) + ' N·s', why: `충격량 = 힘 × 시간 = ${F} × ${t} = ${num(J)} N·s` }; }],
  ['high', 'matter', 2, 'mole', () => { const sub = pick([['물(H₂O)', 18], ['이산화 탄소(CO₂)', 44], ['산소(O₂)', 32], ['메테인(CH₄)', 16], ['암모니아(NH₃)', 17]]), n = pick([0.5, 1, 2, 3, 4]), g = sub[1] * n; return { s: `${sub[0]} ${num(g)} g은 몇 몰일까요? (분자량 ${sub[1]})`, correct: n, wrongs: [n * 2, n / 2, n + 1, n + 2], fmt: (x) => num(x) + '몰', why: `몰 수 = 질량 ÷ 분자량 = ${num(g)} ÷ ${sub[1]} = ${num(n)}몰` }; }],
  ['high', 'matter', 2, 'gas-volume', () => { const n = pick([0.5, 1, 2, 3, 5]), V = 22.4 * n; return { s: `0℃, 1기압에서 기체 ${n}몰의 부피는? (L)`, correct: V, wrongs: [n / 22.4, 22.4 + n, 22.4 * n * 2], fmt: (x) => num(Math.round(x * 100) / 100) + ' L', why: `기체 1몰의 부피는 22.4 L 이므로 ${n} × 22.4 = ${num(Math.round(V * 100) / 100)} L` }; }],
  ['high', 'matter', 3, 'molarity', () => { const n = pick([0.5, 1, 2, 3]), L = pick([0.5, 1, 2, 4]), M = n / L; return { s: `용질 ${n}몰을 녹여 용액 ${L} L를 만들었다. 몰 농도는? (mol/L)`, correct: M, wrongs: [n * L, L / n, n + L], fmt: (x) => num(x) + ' M', why: `몰 농도 = 용질의 몰 수 ÷ 용액의 부피(L) = ${n} ÷ ${L} = ${num(M)} M` }; }],
  ['high', 'matter', 3, 'ph', () => { const k = int(1, 6), ph = k, conc = '1×10⁻' + '⁰¹²³⁴⁵⁶⁷⁸⁹'[k]; return { s: `[H⁺] = ${conc} mol/L 인 수용액의 pH는?`, correct: ph, wrongs: [14 - ph, ph + 1, ph * 2 + 1], fmt: (x) => 'pH ' + num(x), why: `pH = -log[H⁺] = ${ph}` }; }],
  ['high', 'energy', 3, 'series', () => { const a = pick([2, 4, 6, 10]), b = pick([3, 5, 8, 12]); return { s: `${a} Ω 과 ${b} Ω 의 저항을 직렬로 연결했을 때 합성 저항은? (Ω)`, correct: a + b, wrongs: [(a * b) / (a + b), a * b, Math.abs(a - b)], fmt: (x) => num(Math.round(x * 100) / 100) + ' Ω', why: `직렬 합성 저항 = ${a} + ${b} = ${a + b} Ω` }; }],
  ['high', 'energy', 3, 'parallel', () => { const R_ = pick([4, 6, 10, 20]), n = 2; return { s: `${R_} Ω 의 저항 두 개를 병렬로 연결했을 때 합성 저항은? (Ω)`, correct: R_ / n, wrongs: [R_ * n, R_, R_ * n * n], fmt: (x) => num(x) + ' Ω', why: `같은 저항 2개의 병렬 합성 저항은 ${R_} ÷ 2 = ${R_ / 2} Ω` }; }],
  ['high', 'energy', 2, 'wave', () => { const f = pick([2, 5, 10, 50, 100]), lam = pick([0.5, 1, 2, 4]), v = f * lam; return { s: `진동수가 ${f} Hz, 파장이 ${lam} m인 파동의 속력은? (m/s)`, correct: v, wrongs: [f / lam, lam / f, f + lam], fmt: (x) => num(x) + ' m/s', why: `파동의 속력 = 진동수 × 파장 = ${f} × ${lam} = ${num(v)} m/s` }; }],
  ['high', 'earth', 3, 'half-life', () => { const T_ = pick([2, 5, 10]), n = pick([2, 3, 4]), m0 = pick([80, 160, 320]), m = m0 / 2 ** n; return { s: `반감기가 ${T_}일인 방사성 물질 ${m0} g이 있다. ${T_ * n}일 후 남아 있는 양은? (g)`, correct: m, wrongs: [m0 / n, m0 / 2 ** (n + 1), m0 / (2 * n)], fmt: (x) => num(x) + ' g', why: `${T_ * n}일은 반감기 ${n}번이므로 ${m0} × (½)^${n} = ${num(m)} g` }; }],
];
const PER = 24;
for (const [lv, tp, d, name, make] of T) {
  let made = 0, tries = 0; while (made < PER && tries++ < 400) {
    const q = make(), ch = choice(q.correct, q.wrongs, q.fmt);
    if (add({ lv, ty: 'grammar', tp, d, s: q.s, c: ch.c, a: ch.a, why: `정답: ${ch.c[ch.a]}\n${q.why}`, src: 'calc:' + name })) made++;
  }
}

/* ===== ② 손으로 쓴 개념 문제 ===== */
for (const [lv, tp, d, s, c, a, why] of CONCEPTS) add({ lv, ty: 'grammar', tp, d, s, c, a, why: `정답: ${c[a]}\n${why}`, src: 'hand' });

/* ===== ③ content.js (용어 · 개념 · 탐구) ===== */
const g = { }; g.window = g; vm.createContext(g); vm.runInContext(fs.readFileSync(path.join(root, 'js/content.js'), 'utf8'), g);
const U = g.PAL.content.units;
const TOPIC_OF = { 's-v1': 'life', 's-v2': 'matter', 's-v3': 'earth', 's-v4': 'matter', 's-v5': 'force', 's-v6': 'life', 's-v7': 'matter', 's-v8': 'force', 's-v9': 'life', 's-c1': 'matter', 's-c2': 'life', 's-c3': 'earth', 's-c4': 'matter', 's-c5': 'force', 's-c6': 'life', 's-c7': 'matter', 's-c8': 'force', 's-c9': 'life', 's-r1': 'energy', 's-r2': 'matter', 's-r3': 'life' };
for (const u of U) {
  const tp = TOPIC_OF[u.id] || 'matter';
  if (u.type === 'vocab') {
    const pool = U.filter((x) => x.type === 'vocab' && x.level === u.level).flatMap((x) => x.items);
    u.items.forEach((row) => {
      const [w, ko, ex] = row, others = pool.filter((r) => r[0] !== w);
      const d1 = shuffle(others).slice(0, 3).map((r) => r[1]); if (d1.length === 3) { const c = shuffle([ko].concat(d1)); add({ lv: u.level, ty: 'vocab', tp, d: 1, s: `다음 용어의 뜻으로 알맞은 것은?\n${w}`, c, a: c.indexOf(ko), why: `정답: ${ko}\n${w} = ${ko}` + (ex ? `\n참고: ${ex}` : ''), src: 'term:' + u.id }); }
      const d2 = shuffle(others).slice(0, 3).map((r) => r[0]); if (d2.length === 3) { const c = shuffle([w].concat(d2)); add({ lv: u.level, ty: 'vocab', tp, d: 2, s: `다음 설명에 해당하는 용어는?\n${ko}`, c, a: c.indexOf(w), why: `정답: ${w}\n${w} = ${ko}` + (ex ? `\n참고: ${ex}` : ''), src: 'term:' + u.id }); }
    });
  } else {
    u.items.forEach((it) => { const stem = it.s || it.q; add({ lv: u.level, ty: u.type === 'reading' ? 'reading' : 'grammar', tp, d: u.type === 'reading' ? 3 : 2, s: stem, p: u.type === 'reading' ? u.passage : undefined, c: it.c.slice(), a: it.a, why: `정답: ${it.c[it.a]}\n${it.why || ''}`, src: 'unit:' + u.id }); });
  }
}

/* ===== 저장 ===== */
const out = path.join(root, 'data'); fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(out)) if (/^bank-.*\.ndjson$/.test(f)) fs.rmSync(path.join(out, f));
const meta = { updatedAt: new Date().toISOString(), total: rows.length, reviewed: rows.length, quarantined: 0, byLevel: {}, byTopic: {}, days: { [AT]: rows.length } };
const files = {};
for (const r of rows) {
  const k = `${r.lv}-${r.ty}`; (files[k] = files[k] || []).push(r);
  meta.byLevel[r.lv] = meta.byLevel[r.lv] || {}; meta.byLevel[r.lv][r.ty] = (meta.byLevel[r.lv][r.ty] || 0) + 1;
  meta.byTopic[r.lv + '|' + r.tp] = (meta.byTopic[r.lv + '|' + r.tp] || 0) + 1;
}
for (const [k, list] of Object.entries(files)) fs.writeFileSync(path.join(out, `bank-${k}.ndjson`), list.map((r) => JSON.stringify(r)).join('\n') + '\n');
fs.writeFileSync(path.join(out, 'bank-meta.json'), JSON.stringify(meta, null, 1) + '\n');
fs.writeFileSync(path.join(out, 'bank-quarantine.json'), JSON.stringify({ ids: {} }) + '\n');
console.log('문항', rows.length, JSON.stringify(meta.byLevel));
