// 검증 통과한 문제만 모아 palmath/data/bank.json 을 만들어요.
// 사용: node palmath/tools/bank-build.mjs <cand.jsonl> <ver.json> [out=palmath/data/bank.json] [--merge 기존bank.json] [--max 30000] [--add-max 4000] [--issues 문제점.json]
// 은행 항목은 문제 본문이 아니라 생성 조건(단원·시드·난이도·유형)과 지문 해시(fp)만 저장해요.
// 문제는 엔진이 같은 시드로 다시 만들고, fp 가 다르면 바뀐 문제로 보고 숨겨요.
// --merge: 기존 은행의 항목을 다시 만들어 보고 같은 문제인 것만 남긴 뒤, 새로 검증된 문제를 덧붙여요(자동 확장용).
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const jsDir = path.join(path.dirname(new URL(import.meta.url).pathname), '../js');
['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2', 'bank'].forEach((f) => require(path.join(jsDir, f + '.js')));
const PAL = globalThis.PAL;
const argv = process.argv.slice(2), pos = [], opt = {};
for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i]; else pos.push(argv[i]); }
const [cand, ver, out = 'palmath/data/bank.json'] = pos;
const MAX = Number(opt.max || 30000), ADD_MAX = Number(opt['add-max'] || 1e9);
const V = new Map(JSON.parse(fs.readFileSync(ver, 'utf8')).map((r) => [r.id, r]));
const infos = [], idx = new Map(), entries = [], seenFp = new Set(); let total = 0, dropped = 0, kept = 0, added = 0, stale = 0;
const infoIdx = (arr) => { const key = arr.join('|'); if (!idx.has(key)) { idx.set(key, infos.length); infos.push(arr); } return idx.get(key); };
const regen = (info, o) => { try { return PAL.engine.make1(info, o); } catch (e) { return null; } };

if (opt.merge && fs.existsSync(opt.merge)) {
  const old = JSON.parse(fs.readFileSync(opt.merge, 'utf8'));
  for (const e of old.entries) {
    const x = old.infos[e[0]], info = { level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] };
    const q = regen(info, { seed: e[1], tier: e[2], kind: e[3], style: e[4] });
    if (!q || PAL.bank.fp(q) !== e[5]) { stale++; continue; } // 엔진이 바뀌어 다른 문제가 된 것은 뺀다
    if (seenFp.has(e[5])) continue; seenFp.add(e[5]);
    entries.push([infoIdx(x), e[1], e[2], e[3], e[4], e[5], e[6], e[7]]); kept++;
  }
}
const issues = [];
for (const line of fs.readFileSync(cand, 'utf8').split('\n')) {
  if (!line.trim()) continue; total++;
  const c = JSON.parse(line), r = V.get(c.id);
  if (r && (r.status === 'mismatch' || r.status === 'structural_fail')) { if (issues.length < 50) issues.push({ id: c.id, topic: c.q.topic, chapter: c.info.chapter, status: r.status, stem: c.q.stem.slice(0, 120), notes: r.notes }); continue; }
  if (!r || (r.status !== 'verified' && r.status !== 'verified_structure')) continue;
  if (entries.length >= MAX || added >= ADD_MAX) { dropped++; continue; }
  // 결정성 확인: 같은 시드로 다시 만들어 후보와 같은 문제가 나오는지(+ 브라우저용 지문 계산)
  const q2 = regen(c.info, c.o);
  if (!q2 || q2.stem !== c.q.stem || q2.answerText !== c.q.answerText) { dropped++; continue; }
  const bfp = PAL.bank.fp(q2);
  if (seenFp.has(bfp)) { dropped++; continue; } seenFp.add(bfp);
  const lvl = r.status === 'verified' ? 2 : 1;
  entries.push([infoIdx([c.info.level, c.info.grade, c.info.semester, c.info.revision, c.info.chapter]), c.o.seed, c.o.tier, c.o.kind, c.o.style, bfp, c.q.ci, lvl]); added++;
}
const data = { v: 1, built: new Date().toISOString().slice(0, 10), note: 'entries=[infoIdx, seed, tier, kind, style, fp, conceptIdx, level(2=Python 독립 풀이 일치, 1=서술형 구조 검증)]', total: entries.length, infos, entries };
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(data));
if (opt.issues) fs.writeFileSync(opt.issues, JSON.stringify({ at: data.built, count: issues.length, issues }, null, 1));
console.log(`은행 ${entries.length}문항 (기존 유지 ${kept}, 새로 ${added}, 엔진 변경으로 제외 ${stale}, 중복·비결정·한도 제외 ${dropped}) / 이번 후보 ${total} → ${out} (${(fs.statSync(out).size / 1024).toFixed(0)}KB)${issues.length ? ` · 불일치 ${issues.length}건 기록` : ''}`);
