// 만 14세 미만(법정대리인 동의) 관련 점검: 나이 계산(화면·서버 일치), 약관 개정안의 필수 내용, 규칙 파일의 minors 노드 (npm run test:minor)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; 
// 프로필(사진·생일)·혜택 규칙
const pf = rules.profiles && rules.profiles.$uid;
ok(pf && /auth\.uid === \$uid/.test(pf['.read']) && pf['.write'] === "auth != null && auth.uid === $uid", 'profiles: 본인(과 읽기는 관리자)만, 쓰기는 본인만');
ok(pf && pf.photo['.validate'].includes('data:image') && pf.photo['.validate'].includes('40000'), 'profiles: 사진은 data:image 만, 크기 제한');
ok(pf && pf.birthday['.validate'].includes("'agreed').val() === true") && pf.birthday['.validate'].includes('(0[1-9]|1[0-2])') && pf.$other['.validate'] === false, 'profiles: 생일은 MM-DD + 동의(agreed) 필수, 다른 칸은 못 만듦');
ok(rules.benefits && rules.benefits.$uid['.write'] === false && rules.benefitConfig['.read'] === true && /billing/.test(rules.benefitConfig['.write']), 'benefits: 서버만 쓰기, benefitConfig: 요금 담당만 쓰기');
console.log('FAIL ' + m); } else console.log('PASS ' + m); };

// 1) 나이 계산: 화면(js/age-gate.js)과 서버(lib/minor.js)가 같은 결과를 내야 해요 (한국 시간 기준)
const win = { document: {} }; win.window = win;
vm.runInNewContext(fs.readFileSync(path.join(root, 'js/age-gate.js'), 'utf8'), { window: win, document: { createElement() { return {}; } }, location: { origin: 'https://x' }, Date, Math, Number, String, Array, Date });
const { ageOf } = win.PalAgeGate;
const { ageOn } = require('../lib/minor.js');
const now = Date.UTC(2026, 10, 24, 3, 0, 0); // 2026-11-24 12:00 KST
const cases = [['2012-11-24', 14], ['2012-11-25', 13], ['2012-12-31', 13], ['2013-11-24', 13], ['2026-11-24', 0], ['2000-02-29', 26], ['2012-02-29', 14], ['2011-11-24', 15]];
for (const [b, exp] of cases) {
  const [y, m, d] = b.split('-').map(Number);
  ok(ageOf(y, m, d, now) === exp && ageOn(b, now) === exp, `만 나이 ${b} → ${exp}세 (화면=${ageOf(y, m, d, now)}, 서버=${ageOn(b, now)})`);
}
// 한국 시간 자정 경계: UTC 2026-11-23 15:00 = KST 11-24 0:00
const edge = Date.UTC(2026, 10, 23, 15, 0, 0);
ok(ageOf(2012, 11, 24, edge) === 14 && ageOn('2012-11-24', edge) === 14 && ageOf(2012, 11, 24, edge - 1) === 13, '한국 시간 자정에 만 14세가 됨');
ok(ageOn('abc', now) === null, '잘못된 생년월일은 null');

{ const v = /var VERSION = '([0-9-]+)'/.exec(fs.readFileSync(path.join(root, 'js/consent.js'), 'utf8'))[1];
  const tm = require('../lib/terms.js');
  ok(tm.VERSION === v, '약관 버전: 서버(lib/terms.js)와 화면(js/consent.js)이 같음');
  const dbOf = (c) => ({ ref: () => ({ get: async () => ({ val: () => c }) }) });
  const prev = { version: '2026-11-04', terms: true, privacy: true, age14: true };
  ok(await tm.needsAgree(dbOf(prev), 'u') && !(await tm.needsAgree(dbOf({ ...prev, version: v }), 'u')) && !(await tm.needsAgree(dbOf(null), 'u')), '새 약관 대상 서비스: 이전 버전 동의 회원만 동의 전까지 제한');
}

// 2) 약관 개정안(js/legal-drafts.json): 필요한 내용이 들어 있는지
const dr = JSON.parse(fs.readFileSync(path.join(root, 'js/legal-drafts.json'), 'utf8'));
const t = dr.terms.body, p = dr.privacy.body, r = dr.refund.body;
ok(!/만 14세 미만은 가입할 수 없습니다/.test(t) && !/만 14세 미만 아동의 회원가입을 받지 않습니다/.test(p), '예전의 "만 14세 미만 가입 불가" 문구가 남아 있지 않음');
ok(/법정대리인/.test(t) && /이메일 인증/.test(p) && /만 14세 미만 아동의 개인정보/.test(p), '약관·처리방침에 법정대리인 동의 내용');
ok(/pal_sso/.test(p) && /pal_active/.test(p), '처리방침 쿠키 표에 pal_sso · pal_active');
ok(/싱가포르/.test(p) && /개인정보 관련 문의/.test(p), '국외 이전 표에 이전 국가(데이터베이스 위치)와 문의처 열');
ok(/유료 결제.{0,20}를 이용할 수 없/.test(t) && /유료 결제.{0,20}를 이용할 수 없/.test(r) && /민법/.test(r), '미성년 결제 제한·취소 안내(약관·환불 정책)');
ok(!/1시간 동안 화면|일정 시간\(1시간\)/.test(t + p), '자동 로그아웃 시간을 1시간으로 못박은 문구 없음');
ok(!/동의한 것으로 보며, LAGO에는 별도 절차 없이/.test(t) && !/LAGO의 약관에도 동의한 것으로 보며/.test(p), '다른 서비스 약관에 "동의한 것으로 보는" 간주 동의 문구 없음');
const mk = [t, p, r].join('\n').match(/【입력 필요[^】]*】/g) || [];
ok(mk.length === 0, `운영자 정보 등 빈칸(【입력 필요】)이 남아 있지 않음: ${mk.length}곳`);
for (const [id, d] of Object.entries(dr)) ok(d.title && d.body && d.updated, `${id}: 제목·본문·수정일 있음`);

// 3) Firebase 규칙: minors 노드
const rules = JSON.parse(fs.readFileSync(path.join(root, 'database.rules.all.json'), 'utf8')).rules;
const mn = rules.minors && rules.minors.$uid;
ok(!!mn && /auth.uid === \$uid/.test(mn['.read']) && /email_verified === true/.test(mn['.read']), 'minors 읽기: 본인·이메일 인증된 보호자·관리자');
ok(/!data.exists\(\) && newData.child\('status'\).val\(\) === 'pending'/.test(mn['.write']), 'minors 쓰기: 아동 본인은 처음 만들 때 pending 으로만');
ok(/'approved'/.test(mn['.write']) && /email_verified === true/.test(mn['.write']) && /guardian'\).child\('email'\).val\(\) === data/.test(mn['.write']), 'minors 쓰기: 승인·거절은 이메일 인증된 보호자만, 보호자 이메일·생년월일은 바꿀 수 없음');
ok(mn.$other && mn.$other['.validate'] === false && mn.guardian.email['.validate'].includes('toLowerCase'), 'minors 검증: 정해진 칸만, 보호자 이메일은 소문자');
ok(!JSON.stringify(rules.users).includes('minors'), 'users 규칙과 분리(아동이 users 아래에서 승인 상태를 못 바꿈)');

console.log(fail ? `\n${fail}건 실패` : '\n만 14세 미만 점검 모두 통과'); process.exit(fail ? 1 : 0);
