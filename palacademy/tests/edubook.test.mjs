// Edu Book 가져오기 변환 시험: node palacademy/tests/edubook.test.mjs
import assert from 'node:assert'; import { flattenItems, toEbProblem } from '../src/edubook-core.mjs';
let pass = 0; const t = (n, f) => { try { f(); pass++; console.log('PASS', n); } catch (e) { console.log('FAIL', n, e.message); process.exitCode = 1; } };
const items = {
  i2: { area: 'reading', ord: 2, d: { title: 'Passage 1', passage: 'Hello <world>.\n\nSecond.', questions: [{ no: '1', stem: 'What?', choices: ['a', 'b', 'c'], answer: '2', explain: '이유' }, { no: '2', stem: 'Why?', choices: [], answer: 'because', explain: '' }] } },
  i1: { area: 'problem', ord: 1, d: { stem: '$x^2=4$ 일 때 x?', choices: ['$2$', '$-2$'], answer: '1', steps: ['양변에 루트', '$x=\\pm2$'], difficulty: 4, unit: '이차방정식' } },
  i3: { area: 'word', ord: 3, d: { word: 'abate' } }, i4: { area: 'problem', ord: 4, d: { stem: '' } }, i5: null,
};
const L = flattenItems('b1', items);
t('순서(ord)대로, 단어·빈 문제·null 제외', () => { assert.equal(L.length, 3); assert.equal(L[0].area, 'problem'); assert.equal(L[1].id, 'b1:i2:0'); assert.equal(L[2].id, 'b1:i2:1'); });
t('객관식 변환: 번호 정답·수식 유지·bank 키', () => { const p = toEbProblem(L[1]); assert.equal(p.type, '객관식'); assert.equal(p.answer, '2'); assert.equal(p.bank, 'eb:b1:i2:0'); assert.equal(p.choices.length, 3); });
t('지문은 문제 앞에, HTML 은 막고 줄바꿈은 <br>', () => { const p = toEbProblem(L[1]); assert.ok(p.stem.startsWith('Hello &lt;world&gt;.<br><br>Second.<br><br>What?')); });
t('수식은 $…$ 그대로, 단계별 풀이를 풀이로', () => { const p = toEbProblem(L[0]); assert.equal(p.stem, '$x^2=4$ 일 때 x?'); assert.equal(p.sols[0].body, '양변에 루트<br>$x=\\pm2$'); assert.equal(p.difficulty, 4); assert.equal(p.unit, '이차방정식'); });
t('보기 없으면 단답형', () => { const p = toEbProblem(L[2]); assert.equal(p.type, '단답형'); assert.equal(p.answer, 'because'); assert.deepEqual(p.choices, []); });
t('해설이 없으면 풀이 없음', () => { assert.deepEqual(toEbProblem(L[2]).sols, []); assert.equal(toEbProblem(L[1]).sols[0].title, '해설'); });
console.log(pass + ' 통과');
