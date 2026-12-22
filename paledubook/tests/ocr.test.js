// OCR 규칙 나누기 시험: node paledubook/tests/ocr.test.js   (브라우저·Tesseract 없이 parse* 함수만 시험)
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const g = { PEB: { el() {}, mount() {}, toast() {}, modal() {}, arr: (x) => x || [] } };
g.window = g; vm.createContext(g);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/ocr.js'), 'utf8'), g);
const O = g.PEB.ocr; let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '\n   ', e.message.split('\n').slice(0, 4).join('\n    ')); } };

t('단어: 한 줄 단어 [발음] 품사 뜻', () => { const w = O.parseWords('abate [əˈbeɪt] v. 줄어들다'); assert.equal(w.length, 1); assert.equal(w[0].word, 'abate'); assert.equal(w[0].meaning, '줄어들다'); assert.equal(w[0].pos, 'v.'); });
t('단어: 번호 + 예문·해석 줄', () => { const w = O.parseWords('1. abandon v. 버리다\nHe abandoned the plan.\n그는 계획을 포기했다.'); assert.equal(w.length, 1); assert.equal(w[0].example, 'He abandoned the plan.'); assert.equal(w[0].exampleKo, '그는 계획을 포기했다.'); });
t('단어: 두 단어짜리 숙어', () => { const w = O.parseWords('give up v. 포기하다'); assert.equal(w[0].word, 'give up'); });
t('단어: 뜻이 여러 품사', () => { const w = O.parseWords('light n. 빛 a. 가벼운'); assert.equal(w.length, 1); assert.ok(/빛/.test(w[0].meaning)); });
t('단어: 하이픈·아포스트로피', () => { const w = O.parseWords("well-known a. 유명한\no'clock ad. 시"); assert.equal(w.length, 2); });
t('단어: 콜론 뜻', () => { const w = O.parseWords('apple: 사과'); assert.equal(w[0].meaning, '사과'); });
t('단어: 하이픈·등호 구분', () => { const w = O.parseWords('apple - 사과\nbanana = 바나나\ncat：고양이'); assert.deepEqual(w.map((x) => x.word + '/' + x.meaning), ['apple/사과', 'banana/바나나', 'cat/고양이']); });
t('문제: ①~⑤ 보기', () => { const r = O.parseProblems('1. 다음 중 알맞은 것은?\n① a ② b ③ c ④ d ⑤ e'); assert.equal(r.problems.length, 1); assert.equal(r.problems[0].choices.length, 5); assert.equal(r.problems[0].stem, '다음 중 알맞은 것은?'); });
t('문제: 두 문제', () => { const r = O.parseProblems('1. 가?\n① a ② b ③ c ④ d\n2. 나?\n① e ② f ③ g ④ h'); assert.equal(r.problems.length, 2); assert.equal(r.problems[1].no, '2'); });
t('문제: (1)~(4) 보기', () => { const r = O.parseProblems('3. 고르시오.\n(1) cat (2) dog (3) pig (4) cow'); assert.equal(r.problems[0].choices.length, 4); });
t('문제: ©로 잘못 읽힌 보기', () => { const r = O.parseProblems('1. 고르시오.\n© a ② b ③ c ④ d'); assert.equal(r.problems[0].choices.length, 4); });
t('문제: 줄바꿈된 보기', () => { const r = O.parseProblems('1. 고르시오.\n① go\n② went\n③ gone\n④ going'); assert.deepEqual(r.problems[0].choices, ['go', 'went', 'gone', 'going']); });
t('문제: 지문(첫 문제 앞)', () => { const r = O.parseProblems('Read the passage.\n\n1. What?\n① a ② b'); assert.ok(r.before.startsWith('Read')); });
t('문제: 본문 속 숫자 마침표는 문제로 안 봄', () => { const r = O.parseProblems('1. The price is\n3.5 dollars. 무엇?\n① a ② b ③ c'); assert.equal(r.problems.length, 1); });
t('답지: "1 ③ 2 ④"', () => { const a = O.parseAnswers('1 ③ 2 ④ 3 ①'); assert.deepEqual(a[0].list.map((x) => x.answer), ['3', '4', '1']); });
t('답지: 서술형 답', () => { const a = O.parseAnswers('1 ③ 2 have lived 3 ④'); assert.equal(a[0].list.length, 3); assert.equal(a[0].list[1].answer, 'have lived'); });
t('답지: 1) ③ 형식, 줄 나눔', () => { const a = O.parseAnswers('1) ③\n2) ④\n3) ②'); assert.equal(a[0].list.length, 3); });
t('parse: 빈 글', () => { assert.deepEqual(O.parse('word', '  '), []); });
t('parse: reading 제목·문단', () => { const r = O.parse('reading', 'Title Here\nParagraph one line a\nline b.\n\nParagraph two.\n\n1. Q?\n① a ② b'); assert.equal(r[0][1].title, 'Title Here'); assert.equal(r[0][1].questions.length, 1); });


// ---- 실제 글자 읽기 결과(합성 교재 이미지를 Tesseract 로 읽은 글, fixtures/ocr-sample.json)로 나누기 시험 ----
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/ocr-sample.json'), 'utf8'));
const WORDS = ['abandon', 'benefit', 'compare', 'decline', 'evidence', 'flexible', 'generate', 'hesitate', 'imply', 'journey', 'knowledge', 'landscape', 'manage', 'neglect', 'observe', 'patient', 'quality', 'require', 'resolve', 'sudden'];
const pf = Object.keys(FX).filter((k) => k.startsWith('probs')), vf = Object.keys(FX).filter((k) => k.startsWith('vocab'));
t('실제 읽기 결과: 문제 50개 모두 찾고 보기 5개 완전한 것이 42개 이상 (' + pf.length + '장)', () => { let cnt = 0, full = 0; pf.forEach((k) => { const r = O.parseProblems(FX[k]).problems; cnt += r.length; full += r.filter((q) => q.choices.length === 5).length; }); assert.equal(cnt, 50); assert.ok(full >= 42, '보기 5개 완전: ' + full + '/50'); });
t('실제 읽기 결과: 단어 200개 중 185개 이상 찾음 (' + vf.length + '장)', () => { let hit = 0; vf.forEach((k) => { const w = O.parseWords(FX[k]).map((x) => x.word.toLowerCase().replace(/[^a-z]/g, '')); hit += WORDS.filter((x) => w.includes(x)).length; }); assert.ok(hit >= 185, '단어: ' + hit + '/200'); });
t('보기 표시 바로잡기: B · D · (3) · 8) 이 섞여도', () => { const r = O.parseProblems('1. 고르시오.\nD go @ went @ been @ going © goes').problems[0]; assert.equal(r.choices.length, 5); assert.equal(r.choices[0], 'go'); });
t('보기 줄이 0) 로 시작해도 새 문제로 안 봄', () => { const r = O.parseProblems('4. 다음 중 알맞은 것은?\n0) I want to go. @ It is time. @ She has a plan. @ To read is fun. ® He decided.'); assert.equal(r.problems.length, 1); assert.equal(r.problems[0].choices.length, 5); });
t('문장 속 B · D 는 건드리지 않음(믿을 만한 표시가 없으면)', () => { const r = O.parseProblems('1. Vitamin B and D are needed.\n① a ② b ③ c'); assert.equal(r.problems[0].stem, 'Vitamin B and D are needed.'); });
console.log(`\n${pass} 통과 / ${fail} 실패`); process.exit(fail ? 1 : 0);
