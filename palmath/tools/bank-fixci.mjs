// 개념 번호 바로잡기: X 시드(새 문제 틀) 문제의 개념 번호(ci)를 엔진이 지금 매기는 값으로 다시 써요 (개념 필터가 정확해지도록). 문제 자체(지문 해시)는 바뀌지 않아요.
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const jsDir = path.join(path.dirname(new URL(import.meta.url).pathname), '../js');
['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2', 'bank'].forEach((f) => require(path.join(jsDir, f + '.js')));
const io = require('./bank-io.js'); const PAL = globalThis.PAL; const bank = io.readBank(); let fixed = 0, bad = 0;
bank.entries.forEach((e) => {
  if (!/^[XYZW]/.test(String(e[1]))) return;
  const x = bank.infos[e[0]], info = { level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] };
  let q = null; try { q = PAL.engine.make1(info, { seed: e[1], tier: e[2], kind: e[3], style: e[4] }); } catch (er) { q = null; }
  if (!q || PAL.bank.fp(q) !== e[5]) { bad++; return; }
  if (e[6] !== (q.ci || 0)) { e[6] = q.ci || 0; fixed++; }
});
io.writeBank(bank); console.log(`개념 번호 바로잡음 ${fixed}개 (다시 만들 수 없어 건너뜀 ${bad}개)`);
