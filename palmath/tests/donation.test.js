// 문제 기부: 읽기(parse) → 검증소(독립 검증) → 은행에 들어갈 고정 문제 모양까지 확인해요.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const parser = require('../js/donate-parse.js');
let bad = 0; const fail = (...a) => { bad++; console.log('FAIL', ...a); }; const pass = (n) => console.log('PASS', n);
const tick = (c, n, ...d) => (c ? pass(n) : fail(n, ...d));

// 1) 읽기
const text = `[문제] 다음을 계산하시오. $3 + 4 \\times 2$
① 10  ② 11  ③ 14  ④ 12  ⑤ 9
[정답] ②
[풀이] 곱셈 먼저
---
[문제] 방정식 $2x + 3 = 11$ 의 해를 구하시오.
[정답] x = 4
---
[문제] 정답이 없는 문제입니다 정말로`;
const r = parser.parse(text);
tick(r.items.length === 3, '문제 3개를 읽음', r.items.length);
tick(r.items[0].choices.length === 5 && r.items[0].answer === '②', '객관식 보기·정답을 읽음', JSON.stringify(r.items[0]));
tick(r.items[1].choices.length === 0 && /x\s*=\s*4/.test(r.items[1].answer), '단답형을 읽음');
tick(r.errors.some((e) => /3번/.test(e) && /정답/.test(e)), '정답 빠진 문제를 알려 줌', r.errors.join('|'));
tick(parser.parse('[{"stem":"$1+1$ 을 계산하시오","answer":"2"}]').items.length === 1, 'JSON 입력도 읽음');
tick(parser.parse('1. 다음을 계산하시오 $2+2$\n(1) 3 (2) 4 (3) 5\n[정답] 2\n\n2. 다음을 계산하시오 $5-1$\n[정답] 4').items.length === 2, '번호 매긴 글도 읽음');

// 2) 검증소 (python3 + sympy 가 없으면 건너뜀)
const have = spawnSync('python3', ['-c', 'import sympy']);
if (have.status !== 0) console.log('SKIP python3/sympy 가 없어 검증소 시험은 건너뜀');
else {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dontest-')), fin = path.join(tmp, 'in.json'), fout = path.join(tmp, 'out.json');
  const items = [
    { stem: '다음을 계산하시오. $3 + 4 \\times 2$', choices: ['10', '11', '14', '12', '9'], answer: '②' },
    { stem: '다음을 계산하시오. $3 + 4 \\times 2$', choices: ['10', '11', '14', '12', '9'], answer: '③' },
    { stem: '방정식 $2x + 3 = 11$ 의 해를 구하시오.', choices: [], answer: 'x = 4' },
    { stem: '방정식 $x^2 - 5x + 6 = 0$ 의 해를 구하시오.', choices: [], answer: '2' },
    { stem: '철수가 사과를 3개 샀습니다. 영희는 2개 샀습니다. 모두 몇 개?', choices: [], answer: '5' },
    { stem: "계산하시오. $__import__('os').system('id')$", choices: [], answer: '1' },
    { stem: '계산하시오. $9^{99999999}$', choices: [], answer: '1' },
    { stem: '문의 010-1234-5678 번호로 연락. $1+1$ 을 계산', choices: [], answer: '2' },
    { stem: '링크 http://evil.example 를 보고 $1+1$ 을 계산', choices: [], answer: '2' }
  ];
  fs.writeFileSync(fin, JSON.stringify(items));
  const p = spawnSync('python3', ['-I', path.join(__dirname, '../tools/donation-verify.py'), fin, fout], { encoding: 'utf8', timeout: 120000 });
  tick(p.status === 0, '검증소 실행', p.stderr);
  const o = JSON.parse(fs.readFileSync(fout, 'utf8')), st = o.map((x) => x.status);
  tick(st[0] === 'verified', '맞는 정답은 통과', st[0]);
  tick(st[1] === 'rejected', '틀린 정답은 반려(독립 계산이 다르면 은행에 안 들어감)', st[1]);
  tick(st[2] === 'verified', '일차방정식 풀이 일치 → 통과', st[2]);
  tick(st[3] === 'rejected', '해가 둘인데 하나만 적으면 반려', st[3]);
  tick(st[4] === 'review', '풀 수 없는 문장형은 사람 확인 대기(은행에 안 넣음)', st[4]);
  tick(st[5] === 'review' && !o[5].value, '코드 실행 시도는 계산되지 않음', st[5]);
  tick(st[6] === 'review', '터무니없이 큰 거듭제곱은 계산하지 않음', st[6]);
  tick(st[7] === 'rejected', '개인정보 모양은 반려', st[7]);
  tick(st[8] === 'rejected', '링크가 들어 있으면 반려', st[8]);

  // 3) 서버 흐름: 은행에 들어가는 건 통과분뿐
  const dd = path.join(tmp, 'data'); fs.mkdirSync(dd);
  const don = { u1: { d1: { status: 'pending', title: '시험', level: 'middle', grade: 1, chapter: '정수', credit: '시험', createdAt: 1, items: JSON.stringify(items) } } };
  fs.writeFileSync(path.join(tmp, 'don.json'), JSON.stringify(don));
  const s = spawnSync('node', [path.join(__dirname, '../tools/donation-verify.mjs')], { env: Object.assign({}, process.env, { PALMATH_DONATION_FILE: path.join(tmp, 'don.json'), PALMATH_DONATION_OUT: path.join(tmp, 'don-out.json'), PALMATH_DATA_DIR: dd }), encoding: 'utf8', timeout: 180000 });
  tick(s.status === 0, '검증소 서버 흐름 실행', s.stderr);
  const res = JSON.parse(fs.readFileSync(path.join(tmp, 'don-out.json'), 'utf8'))['u1/d1'];
  tick(res.summary.pass === 2, '통과 2문제', JSON.stringify(res.summary));
  const lines = fs.readFileSync(path.join(dd, 'bank-donated.ndjson'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  tick(lines.length === 2 && lines.every((x) => x.lvl === 2 && x.stem && x.answer), '은행에는 통과한 2문제만 고정 문제로 들어감', String(lines.length));
  tick(lines[0].correct === 1 && lines[0].choices.length === 5, '객관식 정답 번호가 맞음');
  // 같은 기부를 다시 돌려도 중복으로 들어가지 않음
  fs.writeFileSync(path.join(tmp, 'don2.json'), JSON.stringify({ u2: { d9: Object.assign({}, don.u1.d1) } }));
  spawnSync('node', [path.join(__dirname, '../tools/donation-verify.mjs')], { env: Object.assign({}, process.env, { PALMATH_DONATION_FILE: path.join(tmp, 'don2.json'), PALMATH_DONATION_OUT: path.join(tmp, 'out2.json'), PALMATH_DATA_DIR: dd }), encoding: 'utf8', timeout: 180000 });
  tick(fs.readFileSync(path.join(dd, 'bank-donated.ndjson'), 'utf8').trim().split('\n').length === 2, '같은 문제를 또 기부해도 은행에 두 번 들어가지 않음');
}
if (bad) { console.log(`✗ 실패 ${bad}건`); process.exit(1); } else console.log('✓ 문제 기부 시험 통과');
