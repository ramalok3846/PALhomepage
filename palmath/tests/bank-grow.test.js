// 자동 확장 배분(bank-grow.mjs) 점검: 가짜 통계로 "많이 푸는 단원·정답률 낮은/높은 단원" 배분이 의도대로 바뀌는지
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const root = path.join(__dirname, '..');
const bank = require('../tools/bank-io.js').readBank();
const byCh = {}; bank.entries.forEach((e) => { const k = bank.infos[e[0]][4]; (byCh[k] = byCh[k] || []).push(e); });
const chs = Object.keys(byCh); let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('PASS', m); };
const [hot, weak, easy] = [chs[0], chs[1], chs[2]];
const stats = {};
byCh[hot].forEach((e) => { stats[e[5]] = { n: 200, c: 120 }; });   // 많이 풀고 정답률 60%
byCh[weak].forEach((e) => { stats[e[5]] = { n: 60, c: 15 }; });    // 정답률 25%
byCh[easy].forEach((e) => { stats[e[5]] = { n: 60, c: 57 }; });    // 정답률 95%
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grow-')), sf = path.join(tmp, 's.json'), of = path.join(tmp, 'a.json');
fs.writeFileSync(sf, JSON.stringify(stats));
cp.execFileSync('node', [path.join(root, 'tools/bank-grow.mjs'), path.join(root, 'data'), of], { env: Object.assign({}, process.env, { PALMATH_STATS_FILE: sf }), stdio: 'pipe' });
const A = JSON.parse(fs.readFileSync(of, 'utf8')), get = (ch) => { const k = Object.keys(A).find((x) => x.split('|')[3] === ch); return A[k]; };
ok(get(hot).m > 1.5, `많이 푸는 단원은 더 많이 만든다 (m=${get(hot).m})`);
ok(get(weak).t[0] > 1 && get(weak).m > 1, '정답률이 낮은 단원은 쉬운 단계를 더 만든다');
ok(get(easy).t[2] > 1 && get(easy).t[4] > 1, '정답률이 높은 단원은 어려운 단계를 더 만든다');
const idle = chs.slice(5).map(get).filter(Boolean);
ok(idle.every((a) => a.m < 1), '안 푸는 단원은 천천히 만든다');
// 개인 맞춤: 회원 기록에서 "약한 회원이 많은 단원"을 더 만들고, 개인별 값은 배분에 남기지 않는다
const uf = path.join(tmp, 'u.json'), of2 = path.join(tmp, 'a2.json'), info = bank.infos.find((x) => x[0] === 'middle' && x[1] === 2);
const mk = (tot, cor) => JSON.stringify({ progress: { a: { info: { level: info[0], grade: info[1], semester: info[2], chapter: info[4] }, total: tot, correct: cor } } });
fs.writeFileSync(uf, JSON.stringify({ u1: { doc: { json: mk(40, 10) } }, u2: { doc: { json: mk(12, 3) } }, u3: { doc: { json: mk(30, 28) } } }));
cp.execFileSync('node', [path.join(root, 'tools/bank-grow.mjs'), '-', of2], { env: Object.assign({}, process.env, { PALMATH_USERS_FILE: uf, PALMATH_STATS_FILE: sf }), stdio: 'pipe' });
const A2 = JSON.parse(fs.readFileSync(of2, 'utf8')), k2 = Object.keys(A2).find((x) => x.split('|')[3] === info[4] && x.startsWith('middle|2|'));
ok(k2 && A2[k2].m > (A[Object.keys(A).find((x) => x === k2)] || { m: 1 }).m, `약한 회원이 많은 단원은 더 만든다 (m=${k2 && A2[k2].m})`);
ok(!/u1|u2|u3/.test(JSON.stringify(A2)), '배분 파일에 회원 식별자가 들어가지 않는다');
process.exit(bad ? 1 : 0);
