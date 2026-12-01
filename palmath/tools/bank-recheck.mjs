// 은행 전체 재검증: 모든 문제를 같은 시드로 다시 만들어 Python 으로 처음부터 다시 풀어 보고, 정답이 어긋나거나 풀이가 확인되지 않으면 은행에서 빼요.
//   node bank-recheck.mjs dump <out.jsonl>  →  python3 bank-verify.py <out.jsonl> <ver.json>  →  node bank-recheck.mjs apply <ver.json>
//   안전장치: 한 번에 전체의 2% 넘게 빠지면(검증기·엔진 회귀 의심) 아무것도 지우지 않고 실패해요.
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path';
const require = createRequire(import.meta.url);
const jsDir = path.join(path.dirname(new URL(import.meta.url).pathname), '../js');
['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2', 'bank'].forEach((f) => require(path.join(jsDir, f + '.js')));
const io = require('./bank-io.js'), Qr = require('./bank-quarantine.js'); const PAL = globalThis.PAL;
const [cmd, file, partArg] = process.argv.slice(2); const bank = io.readBank();
const [PI, PN] = (partArg || '0/1').split('/').map(Number); const inPart = (i) => i % PN === PI; // --part: 문제가 아주 많으면 매번 1/N 씩 돌아가며 전체를 다시 확인해요
if (cmd === 'dump') {
  const fd = fs.openSync(file, 'w'); let buf = [], n = 0, bad = 0;
  const flush = () => { if (buf.length) { fs.writeSync(fd, buf.join('\n') + '\n'); buf = []; } };
  bank.entries.forEach((e, i) => {
    if (!inPart(i)) return;
    const x = bank.infos[e[0]], info = { level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] }, o = { seed: e[1], tier: e[2], kind: e[3], style: e[4] };
    let q = null; try { q = PAL.engine.make1(info, o); } catch (er) { q = null; }
    if (!q || PAL.bank.fp(q) !== e[5]) { bad++; buf.push(JSON.stringify({ id: String(i), drift: true, q: { stem: '', kind: 'short', topic: 'drift' } })); return; } // 다시 만들 수 없거나 달라짐
    buf.push(JSON.stringify({ id: String(i), info, o, q: { stem: q.stem, figure: q.figure || null, kind: q.kind, choices: q.choices || null, correct: q.correct, correctSet: q.correctSet || null, ans: q.ans || null, answerText: q.answerText, answerPlain: q.answerPlain, unit: q.unit || '', solution: q.solution, tier: q.tier, ci: q.ci, topic: q.topic, style: q.style, sub: q.sub || null, expr: q.expr || null } }));
    n++; if (buf.length >= 2000) flush();
  }); flush(); fs.closeSync(fd); console.log(`전체 재검증 대상 ${bank.entries.length}개 (다시 만들 수 없거나 달라진 것 ${bad}개)`);
} else if (cmd === 'apply') {
  const V = new Map(JSON.parse(fs.readFileSync(file, 'utf8')).map((r) => [r.id, r]));
  const qs = new Set(Qr.read().ids); const keep = []; let drop = 0, quar = 0; const why = {};
  bank.entries.forEach((e, i) => {
    if (!inPart(i)) { keep.push(e); return; }
    const r = V.get(String(i)), st = r ? r.status : 'missing';
    if (qs.has(e[5])) { quar++; return; }
    if (st === 'verified' || (st === 'verified_structure' && e[7] === 1)) { if (st === 'verified') e[7] = 2; keep.push(e); } else { drop++; why[st] = (why[st] || 0) + 1; }
  });
  console.log(`재검증 통과 ${keep.length}개 / 빠질 문제 ${drop}개 ${JSON.stringify(why)} / 격리 ${quar}개`);
  if (!process.env.RECHECK_ALLOW_DROP && drop > bank.entries.length / PN * 0.02) { console.log('::error::한 번에 2% 넘게 빠져요 — 검증기·엔진 회귀가 의심돼 아무것도 바꾸지 않아요'); process.exit(1); }
  bank.entries = keep; io.writeBank(bank);
}
