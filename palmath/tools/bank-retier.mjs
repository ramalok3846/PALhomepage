// 난이도 재배정: 이 엔진의 난이도 1·2·3 은 같은 문제 집합에서 나오므로(요청한 숫자와 상관없이 같은 문제) "난이도" 가 실제 어려움을 뜻하지 않아요.
// 그래서 단원 × 유형마다 난이도 1~3 구간의 문제를 "추정 어려움"(풀이 단계 수·수의 크기·지문 길이·그림 유무)으로 줄 세워 3등분해 1·2·3 으로 나눠요.
// (같은 시드로 난이도만 바꿔도 같은 문제가 나오는 경우에만 바꿔요 — 지문 해시가 같은지 다시 확인해요.) 정답률 통계가 쌓이면 실제 정답률로 보정할 수 있어요.
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const jsDir = path.join(path.dirname(new URL(import.meta.url).pathname), '../js');
['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2', 'bank'].forEach((f) => require(path.join(jsDir, f + '.js')));
const io = require('./bank-io.js'); const PAL = globalThis.PAL; const bank = io.readBank();
const score = (q) => { const nums = (String(q.stem).replace(/<[^>]+>/g, ' ').match(/\d+(?:\.\d+)?/g) || []); const mag = nums.reduce((m, n) => Math.max(m, n.replace('.', '').length), 0);
  return (q.solution ? q.solution.length : 1) * 1.0 + mag * 0.6 + String(q.stem).length / 90 + (q.figure ? 0.7 : 0) + (q.kind === 'multi' ? 0.8 : 0) + (q.kind === 'essay' ? 0.3 : 0); };
const groups = {}; bank.entries.forEach((e, i) => { if (e[2] > 3) return; const x = bank.infos[e[0]]; const k = `${e[0]}#${e[4] === 'multi' ? 'multi' : e[3]}`; (groups[k] = groups[k] || []).push(i); });
let moved = 0, kept = 0, skipped = 0;
for (const idxs of Object.values(groups)) {
  const sc = idxs.map((i) => { const e = bank.entries[i], x = bank.infos[e[0]], info = { level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] };
    let q = null; try { q = PAL.engine.make1(info, { seed: e[1], tier: e[2], kind: e[3], style: e[4] }); } catch (er) { q = null; } return [i, q ? score(q) : 0, info]; });
  sc.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  sc.forEach(([i, s, info], r) => {
    const want = 1 + Math.min(2, Math.floor((3 * r) / sc.length)), e = bank.entries[i];
    if (want === e[2]) { kept++; return; }
    let q = null; try { q = PAL.engine.make1(info, { seed: e[1], tier: want, kind: e[3], style: e[4] }); } catch (er) { q = null; }
    if (q && PAL.bank.fp(q) === e[5]) { e[2] = want; moved++; } else skipped++; // 난이도를 바꾸면 다른 문제가 되는 경우는 그대로 둬요
  });
}
io.writeBank(bank); console.log(`난이도 재배정: 바꿈 ${moved}, 그대로 ${kept}, 바꿀 수 없어 둠 ${skipped}`);
