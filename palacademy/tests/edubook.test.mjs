// Edu Book 가져오기 변환 시험: node palacademy/tests/edubook.test.mjs
import assert from 'node:assert'; import { flattenItems, joinChunks, toEbProblem } from '../src/edubook-core.mjs';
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

const W = flattenItems('b2', { w1: { area: 'word', ord: 1, d: { word: 'abate', pron: '[əˈbeɪt]', pos: 'v.', meaning: '줄어들다', example: 'The storm abated.', exampleKo: '폭풍이 잦아들었다.' } }, w2: { area: 'word', ord: 2, d: { word: 'brisk', meaning: '활발한' } }, w3: { area: 'word', ord: 3, d: { word: 'candid', meaning: '솔직한' } }, w4: { area: 'word', ord: 4, d: { word: 'dwell', meaning: '살다' } }, w5: { area: 'word', ord: 5, d: { word: 'x' } } });
t('단어: 뜻 없는 단어는 제외', () => assert.equal(W.length, 4));
t('단어 뜻 쓰기(ko): 발음·품사 표시, 예문은 풀이로', () => { const p = toEbProblem(W[0], { wordMode: 'ko' }); assert.equal(p.type, '단답형'); assert.ok(p.stem.includes('abate [əˈbeɪt] (v.)')); assert.equal(p.answer, '줄어들다'); assert.equal(p.sols[0].title, '예문'); assert.ok(p.sols[0].body.includes('폭풍')); });
t('단어 영어 쓰기(en): 뜻이 문제, 단어가 정답', () => { const p = toEbProblem(W[1], { wordMode: 'en' }); assert.ok(p.stem.includes('활발한')); assert.equal(p.answer, 'brisk'); });
t('단어 객관식(choice): 보기 4개·정답 1개·같은 입력은 같은 보기', () => { const a = toEbProblem(W[0], { wordMode: 'choice', pool: W }), b = toEbProblem(W[0], { wordMode: 'choice', pool: W }); assert.equal(a.type, '객관식'); assert.equal(a.choices.length, 4); assert.equal(new Set(a.choices).size, 4); assert.equal(a.choices[Number(a.answer) - 1], '줄어들다'); assert.deepEqual(a.choices, b.choices); });
t('단어 객관식: 단어가 4개 미만이면 뜻 쓰기로', () => { const p = toEbProblem(W[0], { wordMode: 'choice', pool: W.slice(0, 2) }); assert.equal(p.type, '단답형'); });

t('그림 키: 문제만, d.fig.key 가 있을 때만', () => { const L2 = flattenItems('b3', { a: { area: 'problem', ord: 1, d: { stem: '그림 보고 답?', fig: { box: [0, 0, 1, 1], key: 'f_a' } } }, b: { area: 'problem', ord: 2, d: { stem: '그림 없음' } }, c: { area: 'reading', ord: 3, d: { passage: 'x', fig: { key: 'f_c' }, questions: [{ stem: 'q' }] } } }); assert.equal(L2[0].figKey, 'f_a'); assert.equal(L2[1].figKey, ''); assert.equal(L2[2].figKey, ''); });
t('그림 조각 이어 붙이기: 배열 · 객체 · 숫자 순서 · 빈 값', () => { assert.equal(joinChunks(['ab', 'cd']), 'abcd'); assert.equal(joinChunks({ 10: 'z', 2: 'b', 0: 'a' }), 'abz'); assert.equal(joinChunks(null), ''); assert.equal(joinChunks([null, 'x', 5]), 'x'); });
console.log(pass + ' 통과');
