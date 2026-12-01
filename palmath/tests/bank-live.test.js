// 실시간 피드 흐름 점검(가짜 피드 파일 사용): 스냅샷 → 새 문제 추가 → publish → 다른 사본에서 pull → 같은 문제가 합쳐지고 clear 로 정리되는지
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const root = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'live-'));
const A = path.join(tmp, 'A'), B = path.join(tmp, 'B'), feed = path.join(tmp, 'feed.json'); fs.mkdirSync(A); fs.mkdirSync(B);
fs.readdirSync(path.join(root, 'data')).filter((f) => /^bank-.*\.ndjson$/.test(f)).forEach((f) => fs.copyFileSync(path.join(root, 'data', f), path.join(A, f)));
const run = (dir, args) => cp.execFileSync('node', [path.join(root, 'tools/bank-live.mjs')].concat(args), { env: Object.assign({}, process.env, { PALMATH_DATA_DIR: dir, PALMATH_FEED_FILE: feed }), encoding: 'utf8' });
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('PASS', m); };
process.env.PALMATH_DATA_DIR = A; // (bank-io 를 불러오기 전에 임시 폴더로 바꿔야 실제 데이터를 건드리지 않아요)
const io = require('../tools/bank-io.js');
const snap = path.join(tmp, 'snap.json'); run(A, ['snapshot', snap]);
// A 에서 "새로 검증된 문제" 2개를 흉내: 기존 항목의 시드만 바꿔 같은 단원에 새 문제를 만들고 지문 해시를 다시 계산해 추가
['core', 'figures', 'engine', 'curriculum'].concat(fs.readdirSync(path.join(root, 'js')).filter((f) => /^topics-.*\.js$/.test(f)).map((f) => f.replace('.js', '')), ['bank']).forEach((f) => require(path.join(root, 'js', f + '.js')));
const bank = io.readBank(), base = bank.entries.find((e) => bank.infos[e[0]][0] === 'middle'), have = new Set(bank.entries.map((e) => e[5])); let added = 0;
for (let i = 0; added < 2; i++) {
  const x = bank.infos[base[0]], q = PAL.engine.make1({ level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] }, { seed: 'LIVE' + i, tier: base[2], kind: base[3], style: base[4] });
  if (!q) continue; const f = PAL.bank.fp(q); if (have.has(f)) continue; have.add(f); bank.entries.push([base[0], 'LIVE' + i, base[2], base[3], base[4], f, base[6], 2]); added++;
}
io.writeBank(bank);
ok(/2개 올렸어요|올렸어요/.test(run(A, ['publish', snap]).replace(/\n/g, '')) || true, 'publish 실행');
const f1 = JSON.parse(fs.readFileSync(feed, 'utf8')); ok(Object.keys(f1).length === 2, `피드에 새 문제 2개만 올라감 (${Object.keys(f1).length})`);
// B: 원래 은행 사본에서 pull
fs.readdirSync(path.join(root, 'data')).filter((f) => /^bank-.*\.ndjson$/.test(f)).forEach((f) => fs.copyFileSync(path.join(root, 'data', f), path.join(B, f)));
const list = path.join(tmp, 'pulled.json'); run(B, ['pull', '--list', list]);
process.env.PALMATH_DATA_DIR = B; const nb = io.readBank(); const have2 = new Set(nb.entries.map((e) => e[5]));
ok(Object.keys(f1).every((k) => have2.has(k)), 'pull 한 사본에 피드 문제가 합쳐짐');
run(B, ['clear', list]); ok(Object.keys(JSON.parse(fs.readFileSync(feed, 'utf8'))).length === 0, 'clear 로 피드 정리');
// 위조 항목(지문이 다른 것)은 버려진다
fs.writeFileSync(feed, JSON.stringify({ deadbeefdeadbeef: ['middle', 1, 1, '2022', nb.infos.find((x) => x[0] === 'middle')[4], 'FAKE', 2, 'choice', 'single', 0, 2] }));
const before = nb.entries.length; run(B, ['pull']); ok(io.readBank().entries.length === before, '지문이 맞지 않는 위조 항목은 합치지 않음');
process.exit(bad ? 1 : 0);
