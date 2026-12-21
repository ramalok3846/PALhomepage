// 은행의 모든 문제에 "성격(cat) + 틀 서명(sig)"을 붙여요 (9번째 값). 이미 붙은 문제는 건너뛰어서 새로 늘어난 문제에만 돌아가요.
// 사용: node palmath/tools/bank-sig.mjs [--limit N]   (문제를 같은 시드로 다시 만들어 지문에서 계산해요 — 정답·검증 상태는 건드리지 않아요)
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '../js');
['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2', 'examgen'].forEach((f) => require(path.join(dir, f + '.js')));
const io = require('./bank-io.js'), sig = require('./bank-sig.js'); const PAL = globalThis.PAL;
const lim = process.argv.indexOf('--limit') > 0 ? Number(process.argv[process.argv.indexOf('--limit') + 1]) : Infinity;
const bank = io.readBank(); let done = 0, miss = 0, skipped = 0;
for (const e of bank.entries) {
  if (e[8]) { skipped++; continue; } if (done >= lim) break;
  const x = bank.infos[e[0]], info = { level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] };
  let q = null; try { q = PAL.engine.make1(info, { seed: e[1], tier: e[2], kind: e[3], style: e[4] }); } catch (err) { q = null; }
  if (!q) { miss++; e[8] = '0' + '00000'; continue; } // 다시 만들 수 없는 문제(재검증에서 정리돼요)는 표시만
  e[8] = sig.pack(q); done++;
}
io.writeBank(bank);
const cnt = {}; bank.entries.forEach((e) => { const c = (e[8] || '0')[0]; cnt[c] = (cnt[c] || 0) + 1; });
console.log(`성격·서명 붙임 ${done}개 (이미 있음 ${skipped}, 다시 만들 수 없음 ${miss}) · 성격 분포 ${JSON.stringify(cnt)}`);
