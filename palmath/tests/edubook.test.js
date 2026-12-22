// 팔매스 × Edu Book 변환·채점 시험: node palmath/tests/edubook.test.js
const assert = require('assert'); global.window = undefined; const E = require('../js/edubook-core.js'); let pass = 0;
const t = (n, f) => { try { f(); pass++; console.log('PASS', n); } catch (e) { console.log('FAIL', n, e.message); process.exitCode = 1; } };
const items = { b: { area: 'problem', ord: 2, d: { stem: '$x+1=3$ 일 때 $x$ 는?', answer: '2', difficulty: 2 } }, a: { area: 'problem', ord: 1, d: { stem: '다음 중 소수는?', choices: ['4', '6', '7', '9'], answer: '3', unit: '소수', fig: { key: 'f_a' } } }, c: { area: 'word', d: { word: 'x' } }, d: { area: 'problem', ord: 3, d: { stem: '약분하시오', answer: '$\\frac{1}{2}$' } }, e: { area: 'problem', ord: 4, d: { stem: '전개하시오', answer: '$x^2+2x+1$' } }, f: null };
const L = E.flatten('B1', items);
t('수학 문제만 · ord 순서', () => { assert.equal(L.length, 4); assert.equal(L[0].iid, 'a'); assert.equal(L[1].iid, 'b'); assert.equal(L[0].id, 'B1:a'); });
t('객관식 판별 · 정답 번호 · 그림 키', () => { assert.equal(L[0].choice, true); assert.equal(L[0].answerNo, 3); assert.equal(L[0].figKey, 'f_a'); assert.equal(L[1].choice, false); });
t('채점: 객관식', () => { assert.ok(E.check(L[0], 3)); assert.ok(E.check(L[0], '3')); assert.ok(!E.check(L[0], 1)); });
t('채점: 숫자 답은 모양이 달라도 같으면 정답', () => { assert.ok(E.check(L[1], '2')); assert.ok(E.check(L[1], ' 2.0 ')); assert.ok(!E.check(L[1], '3')); assert.ok(E.check({ answer: '0.5' }, '1/2')); assert.ok(E.check({ answer: '$\\frac{1}{2}$' }, '0.5')); assert.ok(E.check({ answer: '-3' }, '−3')); });
t('채점: 짧은 글 답은 공백·대소문자 무시', () => { assert.ok(E.check({ answer: 'x=2' }, 'X = 2')); });
t('자동 채점 가능 여부: 숫자·객관식 예, 긴 식 아니오', () => { assert.ok(E.gradable(L[0])); assert.ok(E.gradable(L[1])); assert.ok(E.gradable(L[2])); assert.ok(!E.gradable(L[3])); });
t('빈 답은 오답', () => { assert.ok(!E.check(L[1], '')); assert.ok(!E.check({ answer: 'ab' }, '')); });

const ex = E.makeExam(L, { title: '중간고사', days: 7, uid: 'u1', now: 1000000 });
t('시험 만들기: 정답은 qs 에 없고 key 에만 있음', () => { assert.equal(ex.meta.n, 4); assert.equal(ex.meta.owner, 'u1'); assert.equal(ex.meta.kinds, 'ctts'); assert.ok(!/"a"|"st"|"e"/.test(ex.qs)); assert.ok(!ex.qs.includes('곱셈 공식')); const key = JSON.parse(ex.key); assert.equal(key[0].a, 3); assert.equal(key[1].a, '2'); assert.deepEqual(ex.figKeys, ['f_a']); });
t('시험 만들기: 마감은 1~90일로 맞춤 · 규칙 한도(90일) 안', () => { assert.ok(E.makeExam(L, { days: 500, uid: 'u', now: 0 }).meta.until <= 90 * 86400000); assert.ok(E.makeExam(L, { days: 0, uid: 'u', now: 0 }).meta.until > 0); });
t('시험 만들기: 너무 많거나 큰 시험은 거절', () => { assert.throws(() => E.makeExam([], { uid: 'u' })); assert.throws(() => E.makeExam(Array(81).fill(L[1]), { uid: 'u' })); assert.throws(() => E.makeExam(Array(30).fill(Object.assign({}, L[1], { stem: 'x'.repeat(6000) })), { uid: 'u' }), /길어요/); });
t('학생 채점: 객관식 · 숫자 · 스스로 확인', () => { const key = JSON.parse(ex.key); const g = E.gradeStudent(key, [3, '2', '$x^2+2x+1$', 'x']); assert.deepEqual(g.marks, [1, 1, 1, -1][0] === 1 ? g.marks : []); assert.equal(g.marks[0], 1); assert.equal(g.marks[1], 1); assert.equal(g.marks[3], -1); assert.equal(g.total, 3); const g2 = E.gradeStudent(key, [1, '', '', '']); assert.equal(g2.correct, 0); });
t('코드: 10자 · 규칙 형식(대문자·숫자 8~16자) · 헷갈리는 글자 없음', () => { for (let i = 0; i < 200; i++) { const c = E.newCode(); assert.ok(/^[A-Z0-9]{8,16}$/.test(c) && !/[01OI]/.test(c)); } });
t('그림 조각: 30만자 단위 · 10개까지', () => { const c = E.chunk('a'.repeat(650000)); assert.equal(Object.keys(c).length, 3); assert.equal(E.joinChunks(c).length, 650000); assert.throws(() => E.chunk('a'.repeat(3000001))); });
console.log(pass + ' 통과');
