// PALMathBank → 시험: 은행 문제로 만든 시험(cfg.picks)이 시험지·OMR·인코딩에서 같은 문제를 다시 만들어 내는지, 개념(ci) 필터가 단원 개념 이름과 맞는지
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../js');
['core', 'figures', 'engine', 'curriculum'].concat(fs.readdirSync(dir).filter((f) => /^topics-.*\.js$/.test(f)).map((f) => f.replace('.js', '')), ['bank', 'examgen']).forEach((f) => require(path.join(dir, f + '.js')));
const io = require('../tools/bank-io.js'), bank = io.readBank(); let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('PASS', m); };
// 개념별로 골라 시험 만들기
const info0 = bank.infos.find((x) => x[0] === 'middle' && x[1] === 2), idx0 = bank.infos.indexOf(info0);
const es = bank.entries.filter((e) => e[0] === idx0).slice(0, 60), pi = [info0], picks = es.slice(0, 15).map((e) => [0, e[1], e[2], e[3], e[4]]);
const cfg = PAL.examgen.defaults({ v: 2, seed: 'TESTCODE', title: 'PALMathBank 시험', items: [], pi, picks, order: 'tier', points: { total: 100, mode: 'tier' } });
const b1 = PAL.examgen.build(cfg), b2 = PAL.examgen.build(PAL.examgen.defaults(PAL.examgen.decode(PAL.examgen.encode(cfg))));
ok(b1.items.length === 15, `은행 문제 15개로 시험을 만든다 (${b1.items.length})`);
ok(b1.items.every((it, i) => it.q.stem === b2.items[i].q.stem && it.q.answerText === b2.items[i].q.answerText), '인코딩했다 다시 열어도 같은 문제·같은 정답');
ok(Math.abs(b1.items.reduce((a, it) => a + it.pts, 0) - 100) < 0.01, '배점 합이 100점');
ok(PAL.examgen.meta(b1.items, b1.title).n === 15, 'OMR 메타가 만들어진다');
// 은행 항목의 지문 해시와 시험 문제가 일치(검증된 그 문제)
const byFp = new Map(es.map((e) => [e[5], e]));
ok(b1.items.every((it) => byFp.has(PAL.bank.fp(it.q))), '시험 문제는 모두 은행의 검증된 문제와 지문이 같다');
// 개념 이름과 번호: 모든 단원에서 ci 가 개념 개수 안에 들어온다
let badCi = 0, checked = 0; const seen = new Set();
bank.entries.forEach((e) => { if (e[6] === undefined) return; const k = e[0]; if (seen.has(k + '|' + e[6])) return; seen.add(k + '|' + e[6]); const x = bank.infos[k]; try { const n = PAL.engine.outline({ level: x[0], grade: x[1], semester: x[2], revision: x[3], chapter: x[4] }).sections.length; checked++; if (e[6] < 0 || e[6] >= n) badCi++; } catch (er) { /* 개념 정보 없는 단원은 건너뜀 */ } });
ok(badCi === 0, `개념 번호가 단원의 개념 개수 안에 있다 (검사 ${checked}, 벗어남 ${badCi})`);
process.exit(bad ? 1 : 0);
