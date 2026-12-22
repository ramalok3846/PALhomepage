// 균등 채우기: 단원 × 난이도 × 유형 칸마다 문제가 목표 수(floor)에 모자라는 만큼만 후보를 만들어요.
// 사용: node palmath/tools/bank-fill.mjs <out.jsonl> <시드머리글자> [--floor 50] [--max 40000] [--factor 1.5] [--sat 40]
//   · 이미 충분한 칸은 만들지 않아요 → 단원·난이도·유형이 고르게 늘어나요 (이용 통계는 쓰지 않아요).
//   · 후보를 sat×(목표) 개 넘게 만들고도 못 채운 칸은 "생성기 한계"로 표시하고(data/bank-state.json) 건너뛰어요 — 새 유형·변형을 만들어야 하는 칸이에요.
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const require = createRequire(import.meta.url);
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '../js');
['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2', 'examgen'].forEach((f) => require(path.join(dir, f + '.js')));
const io = require('./bank-io.js'); const PAL = globalThis.PAL;
const a = process.argv.slice(2), opt = {}, pos = [];
for (let i = 0; i < a.length; i++) { if (a[i].startsWith('--')) opt[a[i].slice(2)] = a[++i]; else pos.push(a[i]); }
const [out, PREFIX = 'F'] = pos, FLOOR = Number(opt.floor || 50), MAXC = Number(opt.max || 40000), FACTOR = Number(opt.factor || 1.5), SATN = Number(opt.satn || 600); // 한 칸에 후보를 이만큼 써도 못 채우면 "생성기 한계"
const ALLOC = opt.alloc && fs.existsSync(opt.alloc) ? JSON.parse(fs.readFileSync(opt.alloc, 'utf8')) : {}; // bank-grow.mjs 가 만든 단원별 배수(이용 기록·개인 맞춤 반영)
const fp = (q) => crypto.createHash('sha1').update(JSON.stringify([q.stem, q.answerText, q.figure || '', q.kind, q.choices || null])).digest('hex').slice(0, 10);
const stateFile = path.join(io.dataDir, 'bank-state.json'); const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
if (opt['retry-sat']) Object.values(state).forEach((v) => { delete v.sat; v.att = 0; }); // 새 문제 틀을 추가한 뒤에는 한계로 표시된 칸을 다시 시도해요
const KINDS = { choice: ['choice', 'single'], short: ['short', 'single'], multi: ['choice', 'multi'], essay: ['essay', 'single'] };
const ck = (c) => [c.level, c.grade, c.semester, c.chapter].join('|');

const infos = []; const seen = new Set();
for (const rev of ['2022', '2015']) for (const c of PAL.curriculum.all(rev)) { const k = ck(c); if (seen.has(k)) continue; seen.add(k); if (PAL.engine.resolve(c.level, c.chapter)) infos.push(c); }
const bank = io.readBank(), cnt = {};
bank.entries.forEach((e) => { const x = bank.infos[e[0]]; const kind = e[4] === 'multi' ? 'multi' : e[3]; const k = `${ck({ level: x[0], grade: x[1], semester: x[2], chapter: x[4] })}#${e[2] <= 3 ? 'B' : e[2]}#${kind}`; cnt[k] = (cnt[k] || 0) + 1; });

// 다양성: 같은 틀(숫자만 다른) 후보는 칸마다 SIGCAP 개까지만 받고, 서술형·문장형·창의 성격이 고르게 섞이도록 성격별로 번갈아 고른다
const SIG = require('./bank-sig.js'), SIGCAP = Number(process.env.SIGCAP || 8), sigCnt = {};
const kkey = (e) => (e[4] === 'multi' ? 'multi' : e[3]);
bank.entries.forEach((e) => { if (e[8]) { const x = bank.infos[e[0]]; const k = [x[0], x[1], x[2], x[4], kkey(e), SIG.sigOfPacked(e[8])].join('|'); sigCnt[k] = (sigCnt[k] || 0) + 1; } });
const todo = []; let sat = 0; let sigSkip = 0;
infos.forEach((info, ii) => ['B', 4, 5].forEach((t) => Object.keys(KINDS).forEach((kd) => {
  const al = ALLOC[ck(info)] || {}, mult = (al.m || 1) * (t === 'B' ? (((al.t || [1, 1, 1])[0] + (al.t || [1, 1, 1])[1] + (al.t || [1, 1, 1])[2]) / 3) : (al.t || [1, 1, 1, 1, 1])[t - 1] || 1);
  const key = `${ck(info)}#${t}#${kd}`, have = cnt[key] || 0, need = Math.ceil((t === 'B' ? 3 : 1) * FLOOR * mult) - have; if (need <= 0) return;
  const st = state[key] || (state[key] = { att: 0 });
  if (st.att >= SATN) { st.sat = true; sat++; return; }
  todo.push({ info, ii, t, kd, key, need });
})));
todo.sort((x, y) => y.need - x.need);
const lines = []; let n = 0, budget = MAXC;
for (const b of todo) {
  if (lines.length >= MAXC) break;
  // 양보다 다양성: 칸마다 새 틀 문제를 PERCELL 개까지만 모으고(그 이상은 다음 실행에서), 같은 틀이라 빠지는 후보가 많으니 시도는 넉넉히 해요
  const PERCELL = Number(opt.percell || process.env.PERCELL || 10), want = Math.min(Math.ceil(b.need * FACTOR) + 2, 400), maxAcc = Math.min(b.need, PERCELL), startLines = lines.length;
  const [kind, style] = KINDS[b.kd];
  for (let j = 0; j < want && lines.length - startLines < maxAcc; j++) {
    const o = { seed: `${PREFIX}${n++}`, tier: b.t === 'B' ? 2 : b.t, kind, style: style === 'single' && kind === 'choice' && j % 5 === 4 ? 'many' : style };
    let q = null; try { q = PAL.engine.make1(b.info, o); } catch (e) { q = null; }
    state[b.key].att++;
    if (!q) continue;
    { const sk = [b.info.level, b.info.grade, b.info.semester, b.info.chapter, o.style === 'multi' ? 'multi' : o.kind, SIG.sigOf(q)].join('|'); if ((sigCnt[sk] || 0) >= SIGCAP) { sigSkip++; continue; } sigCnt[sk] = (sigCnt[sk] || 0) + 1; }
    lines.push(JSON.stringify({ id: `${b.ii}.${o.seed}`, ii: b.ii, info: b.info, o, fp: fp(q), q: { stem: q.stem, figure: q.figure || null, kind: q.kind, choices: q.choices || null, correct: q.correct, correctSet: q.correctSet || null, ans: q.ans || null, answerText: q.answerText, answerPlain: q.answerPlain, unit: q.unit || '', solution: q.solution, tier: q.tier, ci: q.ci, topic: q.topic, style: q.style, sub: q.sub || null, expr: q.expr || null } }));
  }
}
fs.writeFileSync(out, lines.join('\n') + (lines.length ? '\n' : ''));
fs.writeFileSync(stateFile, JSON.stringify(state));
console.log(`채우기 후보 ${lines.length}개 (모자란 칸 ${todo.length}개, 생성기 한계로 건너뜀 ${sat}칸, 같은 틀 반복이라 뺀 후보 ${sigSkip}개, 시드 ${PREFIX}*) → ${out}`);
