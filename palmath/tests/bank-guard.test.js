// 잘못된 문제 방지 장치 점검: ① 신고 3명·정답률 5% 이하 → 격리 ② 전체 재검증이 망가진(위조) 항목을 빼고, 한 번에 많이 빠지면 멈추는지
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const root = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-')); let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('PASS', m); };
const env = Object.assign({}, process.env, { PALMATH_DATA_DIR: tmp });
// ① 격리
fs.writeFileSync(path.join(tmp, 's.json'), JSON.stringify({ aaaaaaaaaaaaaaaa: { n: 40, c: 1 }, bbbbbbbbbbbbbbbb: { n: 40, c: 20 }, cccccccccccccccc: { n: 10, c: 0 } }));
fs.writeFileSync(path.join(tmp, 'r.json'), JSON.stringify({ 1: { id: 'dddddddddddddddd', uid: 'u1' }, 2: { id: 'dddddddddddddddd', uid: 'u2' }, 3: { id: 'dddddddddddddddd', uid: 'u3' }, 4: { id: 'eeeeeeeeeeeeeeee', uid: 'u1' }, 5: { id: 'eeeeeeeeeeeeeeee', uid: 'u1' } }));
cp.execFileSync('node', [path.join(root, 'tools/bank-guard.mjs')], { env: Object.assign({}, env, { PALMATH_STATS_FILE: path.join(tmp, 's.json'), PALMATH_REPORTS_FILE: path.join(tmp, 'r.json') }), stdio: 'pipe' });
const q = JSON.parse(fs.readFileSync(path.join(tmp, 'bank-quarantine.json'), 'utf8')).ids;
ok(q.includes('aaaaaaaaaaaaaaaa') && q.includes('dddddddddddddddd'), '정답률 5% 이하·서로 다른 3명 신고는 격리');
ok(!q.includes('bbbbbbbbbbbbbbbb') && !q.includes('cccccccccccccccc') && !q.includes('eeeeeeeeeeeeeeee'), '정상 정답률·표본 적음·같은 사람 중복 신고는 격리하지 않음');
// ② 재검증
const io = require('../tools/bank-io.js'); const real = io.readBank(path.join(root, 'data'));
const pick = []; for (let i = 0; i < real.entries.length && pick.length < 600; i += Math.floor(real.entries.length / 600)) pick.push(real.entries[i]);
process.env.PALMATH_DATA_DIR = tmp; delete require.cache[require.resolve('../tools/bank-io.js')]; const io2 = require('../tools/bank-io.js');
const sub = (entries) => ({ infos: real.infos, entries: entries.map((e) => e.slice()) });
const run = (cmd, a) => cp.execFileSync(cmd, a, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
function recheck(entries) {
  io2.writeBank(sub(entries)); const d = path.join(tmp, 'c.jsonl'), v = path.join(tmp, 'v.json');
  run('node', [path.join(root, 'tools/bank-recheck.mjs'), 'dump', d]); try { run('python3', [path.join(root, 'tools/bank-verify.py'), d, v]); } catch (e) { /* 불일치가 있으면 종료코드 1 */ }
  try { run('node', [path.join(root, 'tools/bank-recheck.mjs'), 'apply', v]); return io2.readBank().entries.length; } catch (e) { return -1; }
}
ok(recheck(pick) === pick.length, `정상 항목 ${pick.length}개는 전부 재검증을 통과`);
const forged = pick.map((e) => e.slice()); forged[3][5] = '0000000000000000';              // 지문이 다른 위조 1개(0.17%)
const n1 = recheck(forged); ok(n1 === pick.length - 1, `지문이 다른 위조 항목 1개는 빠짐 (${n1})`);
const many = pick.map((e, i) => { const x = e.slice(); if (i % 10 === 0) x[5] = '1111111111111111'; return x; }); // 10% 위조
ok(recheck(many) === -1, '한 번에 2% 넘게 빠지면 아무것도 바꾸지 않고 멈춤');
process.exit(bad ? 1 : 0);
