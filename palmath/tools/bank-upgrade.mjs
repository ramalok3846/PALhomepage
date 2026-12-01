// 구조 검증(level 1)만 받은 문제를 다시 독립 검증해 올리거나(→ level 2) 불일치면 빼요.
//   node bank-upgrade.mjs dump <out.jsonl>   → python3 bank-verify.py <out.jsonl> <ver.json>   → node bank-upgrade.mjs apply <ver.json>
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path';
const require = createRequire(import.meta.url);
const jsDir = path.join(path.dirname(new URL(import.meta.url).pathname), '../js');
['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2'].forEach((f) => require(path.join(jsDir, f + '.js')));
const io = require('./bank-io.js'); const PAL = globalThis.PAL;
const [cmd, file] = process.argv.slice(2); const bank = io.readBank();
if (cmd === 'dump') {
  const out = []; bank.entries.forEach((e, i) => {
    if (e[7] !== 1) return; const x = bank.infos[e[0]], info = { level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] }, o = { seed: e[1], tier: e[2], kind: e[3], style: e[4] };
    let q = null; try { q = PAL.engine.make1(info, o); } catch (er) { q = null; } if (!q) return;
    out.push(JSON.stringify({ id: String(i), info, o, q: { stem: q.stem, figure: q.figure || null, kind: q.kind, choices: q.choices || null, correct: q.correct, correctSet: q.correctSet || null, ans: q.ans || null, answerText: q.answerText, answerPlain: q.answerPlain, unit: q.unit || '', solution: q.solution, tier: q.tier, ci: q.ci, topic: q.topic, style: q.style, sub: q.sub || null, expr: q.expr || null } }));
  }); fs.writeFileSync(file, out.join('\n') + (out.length ? '\n' : '')); console.log(`다시 검증할 구조 검증 문제 ${out.length}개`);
} else if (cmd === 'apply') {
  const V = new Map(JSON.parse(fs.readFileSync(file, 'utf8')).map((r) => [r.id, r.status])); let up = 0, rm = 0; const keep = [];
  bank.entries.forEach((e, i) => { const st = V.get(String(i)); if (e[7] === 1 && st === 'verified') { e[7] = 2; up++; } if (e[7] === 1 && st === 'mismatch') { rm++; return; } keep.push(e); });
  bank.entries = keep; io.writeBank(bank); console.log(`독립 검증으로 올림 ${up}개, 불일치로 뺌 ${rm}개`);
}
