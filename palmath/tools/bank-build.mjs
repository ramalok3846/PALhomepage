// 검증 통과한 문제만 모아 palmath/data/bank.json 을 만들어요.
// 사용: node palmath/tools/bank-build.mjs <cand.jsonl> <ver.json> [--merge] [--max 150000] [--add-max 4000] [--issues 문제점.json]  (data/bank-*.json 에 학교급별로 저장) [--max 30000] [--add-max 4000] [--issues 문제점.json]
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
const [cand, ver] = pos;
const io = require('./bank-io.js'); const quarantine = new Set(require('./bank-quarantine.js').read().ids);
const ALLOC = opt.alloc && fs.existsSync(opt.alloc) ? JSON.parse(fs.readFileSync(opt.alloc, 'utf8')) : {}; const CAP = Number(opt.cap || 1e9), MAX = Number(opt.max || 1000000), ADD_MAX = Number(opt['add-max'] || 1e9);
const V = new Map(JSON.parse(fs.readFileSync(ver, 'utf8')).map((r) => [r.id, r]));
const infos = [], idx = new Map(), entries = [], seenFp = new Set(); let total = 0, dropped = 0, kept = 0, added = 0, stale = 0;
const bucket = (x, e) => `${x[0]}|${x[1]}|${x[2]}|${x[4]}#${e[2] <= 3 ? 'B' : e[2]}#${e[4] === 'multi' ? 'multi' : e[3]}`; const bc = {};
const infoIdx = (arr) => { const key = arr.join('|'); if (!idx.has(key)) { idx.set(key, infos.length); infos.push(arr); } return idx.get(key); };
const SIG = require('./bank-sig.js'), SIGCAP = Number(process.env.SIGCAP || 8); // 같은 틀(숫자만 다른) 문제는 칸마다 SIGCAP 개까지만 — 더미처럼 쏟아지지 않게
const sc = {}, kk = (e) => (e[4] === 'multi' ? 'multi' : e[3]);
const sigKey = (x, e) => [x[0], x[1], x[2], x[4], kk(e), SIG.sigOfPacked(e[8])].join('|');
const regen = (info, o) => { try { return PAL.engine.make1(info, o); } catch (e) { return null; } };

if (opt.merge !== undefined) {
  const old = io.readBank();
  for (const e of old.entries) {
    const x = old.infos[e[0]], info = { level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] };
    if (!opt.trust) { // --trust: 기존 항목을 다시 만들어 보지 않고 그대로 둬요(자주 도는 실시간 작업용, 전체 확인은 하루 몇 번 합치기에서)
      const q = regen(info, { seed: e[1], tier: e[2], kind: e[3], style: e[4] });
      if (!q || PAL.bank.fp(q) !== e[5]) { stale++; continue; } // 엔진이 바뀌어 다른 문제가 된 것은 뺀다
    }
    if (seenFp.has(e[5]) || quarantine.has(e[5])) continue; seenFp.add(e[5]);
    entries.push([infoIdx(x), e[1], e[2], e[3], e[4], e[5], e[6], e[7]].concat(e[8] ? [e[8]] : [])); kept++; if (e[8]) { const sk = sigKey(x, e); sc[sk] = (sc[sk] || 0) + 1; } const bk = bucket(x, e); bc[bk] = (bc[bk] || 0) + 1;
  }
}
let sigDup = 0; const issues = [];
for (const line of fs.readFileSync(cand, 'utf8').split('\n')) {
  if (!line.trim()) continue; total++;
  const c = JSON.parse(line), r = V.get(c.id);
  if (r && (r.status === 'mismatch' || r.status === 'structural_fail')) { if (issues.length < 50) issues.push({ id: c.id, topic: c.q.topic, chapter: c.info.chapter, status: r.status, stem: c.q.stem.slice(0, 120), notes: r.notes }); continue; }
  if (!r || (r.status !== 'verified' && r.status !== 'verified_structure')) continue;
  if (entries.length >= MAX || added >= ADD_MAX) { dropped++; continue; }
  const cinfo = [c.info.level, c.info.grade, c.info.semester, c.info.revision, c.info.chapter], bk = bucket(cinfo, [0, 0, c.o.tier, c.o.kind, c.o.style]);
  const al = ALLOC[cinfo.slice(0, 3).concat([cinfo[4]]).join('|')] || {}, tfs = al.t || [1, 1, 1, 1, 1], band = bk.split('#')[1] === 'B', mult = (al.m || 1) * (band ? (tfs[0] + tfs[1] + tfs[2]) / 3 : tfs[Number(bk.split('#')[1]) - 1] || 1);
  if ((bc[bk] || 0) >= Math.ceil(CAP * (band ? 3 : 1) * mult)) { dropped++; continue; } // 칸마다 상한: 단원·난이도·유형이 고르게 늘도록
  // 결정성 확인: 같은 시드로 다시 만들어 후보와 같은 문제가 나오는지(+ 브라우저용 지문 계산)
  const q2 = regen(c.info, c.o);
  if (!q2 || q2.stem !== c.q.stem || q2.answerText !== c.q.answerText) { dropped++; continue; }
  const bfp = PAL.bank.fp(q2);
  if (seenFp.has(bfp) || quarantine.has(bfp)) { dropped++; continue; } seenFp.add(bfp);
  const lvl = r.status === 'verified' ? 2 : 1, packed = SIG.pack(q2), skx = sigKey(cinfo, [0, 0, 0, c.o.kind, c.o.style, 0, 0, 0, packed]);
  if ((sc[skx] || 0) >= SIGCAP) { dropped++; sigDup++; seenFp.delete(bfp); continue; } // 이 틀은 이 칸에 이미 충분해요 → 다른 틀·성격에 자리를 남겨요
  sc[skx] = (sc[skx] || 0) + 1;
  entries.push([infoIdx([c.info.level, c.info.grade, c.info.semester, c.info.revision, c.info.chapter]), c.o.seed, c.o.tier, c.o.kind, c.o.style, bfp, c.q.ci, lvl, packed]); added++; bc[bk] = (bc[bk] || 0) + 1;
}
io.writeBank({ infos, entries });
const data = { built: new Date().toISOString().slice(0, 10) };
if (opt.issues) fs.writeFileSync(opt.issues, JSON.stringify({ at: data.built, count: issues.length, issues }, null, 1));
console.log(`은행 ${entries.length}문항 (기존 유지 ${kept}, 새로 ${added}, 엔진 변경으로 제외 ${stale}, 중복·비결정·한도 제외 ${dropped}) / 이번 후보 ${total}${issues.length ? ` · 불일치 ${issues.length}건 기록` : ''}`);
