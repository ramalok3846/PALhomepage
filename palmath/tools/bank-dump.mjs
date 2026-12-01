// 문제은행 후보 덤프: 모든 단원 × 난이도 × 유형 후보 문제를 결정적 시드로 만들어 JSONL 로 내보내요.
// 사용: node palmath/tools/bank-dump.mjs <출력.jsonl> [단원당 개수=3] [시드머리글자=B] [배분.json]
//   시드머리글자: 실행마다 다르게 주면(예: G20261201-) 이전 시드와 겹치지 않는 새 문제가 나와요.
//   배분.json  : bank-grow.mjs 가 만든 "단원별 가중치" {키: {m: 배수, t: [난이도1..5 배수]}} (없으면 모든 단원 같은 수)
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const require = createRequire(import.meta.url);
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '../js');
['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2', 'examgen'].forEach((f) => require(path.join(dir, f + '.js')));
const PAL = globalThis.PAL, out = process.argv[2] || 'bank-cand.jsonl', PER = Number(process.argv[3] || 3), PREFIX = process.argv[4] || 'B';
const alloc = process.argv[5] && fs.existsSync(process.argv[5]) ? JSON.parse(fs.readFileSync(process.argv[5], 'utf8')) : {};
const fp = (q) => crypto.createHash('sha1').update(JSON.stringify([q.stem, q.answerText, q.figure || '', q.kind, q.choices || null])).digest('hex').slice(0, 10);
const chapterKey = (c) => [c.level, c.grade, c.semester, c.chapter].join('|');

// 고유 단원 목록: 2022 개정 + 2015 에만 있는 단원
const infos = []; const seen = new Set();
for (const rev of ['2022', '2015']) for (const c of PAL.curriculum.all(rev)) { const k = chapterKey(c); if (seen.has(k)) continue; seen.add(k); if (PAL.engine.resolve(c.level, c.chapter)) infos.push(c); }
const lines = []; let n = 0;
const tf0 = { 1: 1, 2: 1, 3: 1, 4: 0.15, 5: 0.15 };
infos.forEach((info, ii) => {
  const al = alloc[chapterKey(info)] || {}, m = al.m === undefined ? 1 : al.m, tf = al.t || [1, 1, 1, 1, 1];
  const plan = [];
  [1, 2, 3, 4, 5].forEach((t) => {
    const cnt = t <= 3 ? Math.round(PER * m * tf[t - 1]) : Math.max(PER >= 2 ? 1 : 0, Math.round(PER * tf0[t] * m * tf[t - 1]));
    ['choice', 'short'].forEach((k) => { for (let j = 0; j < cnt; j++) plan.push([t, k, 'single']); });
  });
  const x = Math.max(1, Math.round(m));
  for (let j = 0; j < x; j++) plan.push([2, 'choice', 'many'], [3, 'choice', 'multi'], [2, 'choice', 'multi'], [2, 'essay', 'single']);
  plan.forEach(([tier, kind, style]) => {
    const o = { seed: `${PREFIX}${n++}`, tier, kind, style };
    let q = null; try { q = PAL.engine.make1(info, o); } catch (e) { q = null; }
    if (!q) return;
    lines.push(JSON.stringify({ id: `${ii}.${o.seed}`, ii, info, o, fp: fp(q), q: { stem: q.stem, figure: q.figure || null, kind: q.kind, choices: q.choices || null, correct: q.correct, correctSet: q.correctSet || null, ans: q.ans || null, answerText: q.answerText, answerPlain: q.answerPlain, unit: q.unit || '', solution: q.solution, tier: q.tier, ci: q.ci, topic: q.topic, style: q.style, sub: q.sub || null, expr: q.expr || null } }));
  });
});
fs.writeFileSync(out, lines.join('\n') + '\n');
console.log(`후보 ${lines.length}개 (단원 ${infos.length}개, 시드 ${PREFIX}*) → ${out}`);
