// 검증 통과한 문제만 모아 palmath/data/bank.json 을 만들어요.
// 사용: node palmath/tools/bank-build.mjs <cand.jsonl> <ver.json> [out=palmath/data/bank.json]
// 은행 항목은 문제 본문이 아니라 생성 조건(단원·시드·난이도·유형)과 지문 해시(fp)만 저장해요.
// 문제는 엔진이 같은 시드로 다시 만들고, fp 가 다르면 바뀐 문제로 보고 숨겨요.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const jsDir = path.join(path.dirname(new URL(import.meta.url).pathname), '../js');
['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2', 'bank'].forEach((f) => require(path.join(jsDir, f + '.js')));
const PAL = globalThis.PAL; let dropped = 0; const seenFp = new Set();
const [cand, ver, out = 'palmath/data/bank.json'] = process.argv.slice(2);
const V = new Map(JSON.parse(fs.readFileSync(ver, 'utf8')).map((r) => [r.id, r]));
const infos = [], idx = new Map(), entries = []; let total = 0;
for (const line of fs.readFileSync(cand, 'utf8').split('\n')) {
  if (!line.trim()) continue; total++;
  const c = JSON.parse(line), r = V.get(c.id);
  if (!r || (r.status !== 'verified' && r.status !== 'verified_structure')) continue;
  const key = [c.info.level, c.info.grade, c.info.semester, c.info.revision, c.info.chapter].join('|');
  if (!idx.has(key)) { idx.set(key, infos.length); infos.push([c.info.level, c.info.grade, c.info.semester, c.info.revision, c.info.chapter]); }
  // 결정성 확인: 같은 시드로 다시 만들어 후보와 같은 문제가 나오는지(+ 브라우저용 지문 계산)
  let q2 = null; try { q2 = PAL.engine.make1(c.info, c.o); } catch (e) { q2 = null; }
  if (!q2 || q2.stem !== c.q.stem || q2.answerText !== c.q.answerText) { dropped++; continue; }
  const bfp = PAL.bank.fp(q2);
  if (seenFp.has(bfp)) { dropped++; continue; } seenFp.add(bfp);
  const lvl = r.status === 'verified' ? 2 : 1;
  entries.push([idx.get(key), c.o.seed, c.o.tier, c.o.kind, c.o.style, bfp, c.q.ci, lvl]);
}
const data = { v: 1, built: new Date().toISOString().slice(0, 10), note: 'entries=[infoIdx, seed, tier, kind, style, fp, conceptIdx, level(2=Python 독립 풀이 일치, 1=서술형 구조 검증)]', total, infos, entries };
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(data));
console.log(`은행 ${entries.length}문항 / 후보 ${total} (중복·비결정 제외 ${dropped}) → ${out} (${(fs.statSync(out).size / 1024).toFixed(0)}KB)`);
