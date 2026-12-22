// PAL 학습 현황 공유(js/pal-academy-share.js): 요약에 문제 내용이 안 들어가는지 · 동의한 과목·학원에만 보내는지 · 5분에 한 번만 보내는지
const S = require('../../js/pal-academy-share.js');
let bad = 0; const tick = (c, n, ...d) => { if (c) console.log('PASS', n); else { bad++; console.log('FAIL', n, ...d); } };

const today = new Date(), key = (d) => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
const doc = { xp: 250, wrong: [{ id: 'a', q: { stem: '비밀 문제 지문' } }, { id: 'b' }], streak: { cur: 4, best: 9, days: { [key(today)]: { n: 12, c: 9 } } },
  progress: {
    k1: { info: { level: 'middle', grade: 1, semester: 1, chapter: '정수와 유리수' }, total: 20, correct: 8, last: 1000 },
    k2: { info: { level: 'middle', grade: 1, semester: 1, chapter: '일차방정식' }, total: 10, correct: 9, last: 3000 },
    k3: { info: { level: 'middle', grade: 1, semester: 2, chapter: '도형' }, total: 3, correct: 0, last: 2000 }
  } };
const sm = S.summarize(doc);
tick(sm.solved === 33 && sm.correct === 17, '푼 문제·맞힌 문제 합계', JSON.stringify(sm));
tick(sm.wrong === 2 && sm.xp === 250 && sm.streak.cur === 4 && sm.streak.best === 9, '오답 수·XP·연속 학습일');
tick(sm.weak.length === 2 && sm.weak[0].ch === '정수와 유리수' && sm.weak[0].rate === 40, '약한 단원은 5문제 이상 푼 것만(정답률 낮은 순)', JSON.stringify(sm.weak));
tick(sm.recent[0].ch === '일차방정식', '최근 학습 단원은 최근 순');
tick(sm.week.length === 7 && sm.week[6][0] === 12 && sm.week[6][1] === 9, '지난 7일 푼 수');
tick(!JSON.stringify(sm).includes('비밀 문제 지문'), '요약에 문제 내용이 없음');

// 보내기: 가짜 DB
const writes = {}; const mineData = { 'acad1': { sid: 's1', aname: '가나다학원', name: '민수', scopes: { math: true, english: false, science: true } }, 'acad2': { sid: 's9', aname: '라마바학원', name: '민수' } };
globalThis.palDb = { get: async (p) => (p === 'palacademy/plink/mine/u1' ? mineData : null), set: async (p, v) => { writes[p] = v; } };
(async () => {
  await S.push('math', doc, 'u1');
  tick(Object.keys(writes).sort().join('|') === 'palacademy/plink/summary/acad1/s1/math|palacademy/plink/summary/acad2/s9/math', '연결한 두 학원에 수학 요약을 보냄', Object.keys(writes).join(','));
  Object.keys(writes).forEach((k) => delete writes[k]);
  await S.push('math', doc, 'u1');
  tick(Object.keys(writes).length === 0, '5분 안에 다시 부르면 보내지 않음');
  await S.push('english', doc, 'u1');
  tick(Object.keys(writes).join(',') === 'palacademy/plink/summary/acad2/s9/english', '영어를 공유하지 않기로 한 학원(acad1)에는 안 보냄', Object.keys(writes).join(','));
  Object.keys(writes).forEach((k) => delete writes[k]);
  globalThis.palDb = { get: async () => ({}), set: async (p, v) => { writes[p] = v; } };
  await S.push('science', doc, 'u2');
  tick(Object.keys(writes).length === 0, '연결한 학원이 없으면 아무것도 보내지 않음');
  await S.push('chemistry', doc, 'u1');
  tick(Object.keys(writes).length === 0, '모르는 과목은 보내지 않음');
  if (bad) { console.log(`✗ 실패 ${bad}건`); process.exit(1); } else console.log('✓ PAL 학습 연결 시험 통과');
})();
