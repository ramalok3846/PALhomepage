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
console.log(pass + ' 통과');
