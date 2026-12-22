// 과제 문제 고르기(palacademy/js/assign-core.js): 은행 조각 읽기 · 조건 거르기 · 같은 틀 안 겹치게 고르기 · 저장 모양
const K = require('../../palacademy/js/assign-core.js');
let bad = 0; const tick = (c, n, ...d) => { if (c) console.log('PASS', n); else { bad++; console.log('FAIL', n, ...d); } };
const head = JSON.stringify({ v: 3, infos: [['middle', 1, 1, '2022', '1. 정수'], ['middle', 1, 2, '2022', '3. 방정식']] });
const lines = [head];
for (let i = 0; i < 40; i++) lines.push(JSON.stringify([i % 2, 'S' + i, 1 + (i % 3), 'choice', 'single', 'fp' + String(i).padStart(4, '0'), 0, 2, '1' + (i < 30 ? 'aaaaa' : 'b' + String(i).padStart(4, '0'))]));
lines.push(JSON.stringify([0, 'E1', 2, 'essay', 'single', 'fpE', 0, 2, '3zzzzz'])); lines.push('깨진 줄');
const sh = K.parseShard(lines.join('\n'));
tick(sh.infos.length === 2 && sh.entries.length === 41, '조각 파일을 읽고 깨진 줄은 건너뜀', sh.entries.length);
tick(K.count(sh, { semester: '1' }) === 21, '학기 조건', K.count(sh, { semester: '1' }));
tick(K.count(sh, { chapter: '3. 방정식' }) === 20 && K.count(sh, { kind: 'essay' }) === 1, '단원·유형 조건');
tick(K.count(sh, { tier: '2', verified: true }) > 0 && K.filter(sh, { cat: '3' }).length === 1, '난이도·성격 조건');
const p = K.pick(sh, { semester: '1' }, 8, () => 0.37);
tick(p.length === 8 && new Set(p.map((x) => x.fp)).size === 8, '요청한 개수만큼, 중복 없이 고름', p.length);
const sigs = K.filter(sh, { semester: '1' }); // 같은 틀(1aaaaa)이 많아도, 다른 틀이 있으면 먼저 고름
const p2 = K.pick(sh, { semester: '1' }, 6, () => 0.5), uniq = new Set(p2.map((x) => x.fp));
tick(p2.length === 6 && uniq.size === 6, '틀이 모자라면 같은 틀도 채움');
const q = K.unpack(K.pack(p[0]));
tick(q.info.level === 'middle' && q.seed === p[0].seed && q.fp === p[0].fp && q.tier === p[0].tier, '저장했다 풀어도 같은 문제', JSON.stringify(q));
tick(JSON.stringify(K.pack(p[0])).length < 140, '과제에 저장하는 한 문제는 작아요', JSON.stringify(K.pack(p[0])).length);
tick(K.pick(sh, { chapter: '없는 단원' }, 5).length === 0, '조건에 맞는 문제가 없으면 빈 목록');
if (bad) { console.log(`✗ 실패 ${bad}건`); process.exit(1); } else console.log('✓ 과제 고르기 시험 통과');
