// 문제은행 후보 덤프: 모든 단원 × 난이도 × 유형 후보 문제를 결정적 시드로 만들어 JSONL 로 내보내요.
// 사용: node palmath/tools/bank-dump.mjs <출력.jsonl> [단원당 개수=3]
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const require = createRequire(import.meta.url);
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '../js');
['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2', 'examgen'].forEach((f) => require(path.join(dir, f + '.js')));
const PAL = globalThis.PAL, out = process.argv[2] || 'bank-cand.jsonl', PER = Number(process.argv[3] || 3);
const fp = (q) => crypto.createHash('sha1').update(JSON.stringify([q.stem, q.answerText, q.figure || '', q.kind, q.choices || null])).digest('hex').slice(0, 10);

// 고유 단원 목록: 2022 개정 + 2015 에만 있는 단원
const infos = []; const seen = new Set();
for (const rev of ['2022', '2015']) for (const c of PAL.curriculum.all(rev)) { const k = [c.level, c.grade, c.semester, c.chapter].join('|'); if (seen.has(k)) continue; seen.add(k); if (PAL.engine.resolve(c.level, c.chapter)) infos.push(c); }
const lines = []; let n = 0;
infos.forEach((info, ii) => {
  const plan = []; [1, 2, 3].forEach((t) => ['choice', 'short'].forEach((k) => { for (let j = 0; j < PER; j++) plan.push([t, k, 'single']); }));
  [4, 5].forEach((t) => ['choice', 'short'].forEach((k) => plan.push([t, k, 'single'])));
  plan.push([2, 'choice', 'many'], [3, 'choice', 'multi'], [2, 'choice', 'multi'], [2, 'essay', 'single']);
  plan.forEach(([tier, kind, style], pi) => {
    const o = { seed: `B${n++}`, tier, kind, style };
    let q = null; try { q = PAL.engine.make1(info, o); } catch (e) { q = null; }
    if (!q) return;
    lines.push(JSON.stringify({ id: `${ii}.${o.seed}`, ii, info, o, fp: fp(q), q: { stem: q.stem, figure: q.figure || null, kind: q.kind, choices: q.choices || null, correct: q.correct, correctSet: q.correctSet || null, ans: q.ans || null, answerText: q.answerText, answerPlain: q.answerPlain, unit: q.unit || '', solution: q.solution, tier: q.tier, ci: q.ci, topic: q.topic, style: q.style, sub: q.sub || null, expr: q.expr || null } }));
  });
});
fs.writeFileSync(out, lines.join('\n') + '\n');
console.log(`후보 ${lines.length}개 (단원 ${infos.length}개) → ${out}`);
