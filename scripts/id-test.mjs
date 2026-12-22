// PAL 아이디 서버 기능 테스트: 가짜 Firebase(메모리)로 만들기 · 중복 · 바꾸기 · 지우기 · 아이디 로그인 · 실패 제한을 확인해요.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const core = require('../lib/id-core.js');
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };

const data = {}; // 메모리 DB
const get = (p) => p.split('/').reduce((o, k) => (o == null ? o : o[k]), data);
const put = (p, v) => { const ks = p.split('/'); let o = data; ks.slice(0, -1).forEach((k) => { o[k] = o[k] || {}; o = o[k]; }); if (v === null || v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = v; };
const users = { U1: { uid: 'U1', email: 'a@x.com', providerData: [{ providerId: 'password' }] }, U2: { uid: 'U2', email: 'b@x.com', providerData: [{ providerId: 'google.com' }] }, U3: { uid: 'U3', email: 'c@x.com', providerData: [{ providerId: 'password' }], disabled: true }, U4: { uid: 'U4', email: 'owner@x.com', providerData: [{ providerId: 'password' }] } };
data.admins = { U4: true };
const PW = { 'a@x.com': 'secret12', 'owner@x.com': 'ownerpw1' };
const admin = {
  auth: () => ({
    verifyIdToken: async (t) => { if (!users[t]) throw new Error('bad'); return { uid: t }; },
    getUser: async (u) => { if (!users[u]) throw new Error('nf'); return users[u]; },
    createCustomToken: async (u) => 'CT_' + u,
  }),
  database: () => ({ ref: (p) => ({
    get: async () => ({ val: () => (get(p) === undefined ? null : get(p)) }),
    set: async (v) => put(p, v), remove: async () => put(p, null),
    transaction: async (fn) => { const cur = get(p) === undefined ? null : get(p); const nx = fn(cur); if (nx === undefined) return { committed: false }; put(p, nx); return { committed: true }; },
  }) }),
};
const fetchStub = async (url, init) => { const b = JSON.parse(init.body); return { ok: PW[b.email] === b.password, json: async () => ({}) }; };
const env = { FIREBASE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: 'e@p', FIREBASE_PRIVATE_KEY: 'k' };
const handler = core.createHandler(() => admin, () => env, () => Date.now(), { fetch: fetchStub });
const call = async (body, token, ip) => { let out; const res = { setHeader() {}, status(c) { this.c = c; return this; }, json(b) { out = { status: this.c, body: b }; } }; await handler({ method: 'POST', headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(ip ? { 'x-forwarded-for': ip } : {}) }, body }, res); return out; };

let r = await call({ action: 'check', id: 'Kim_01' }); ok(r.body.valid && r.body.available, '쓸 수 있는 아이디 (대문자는 소문자로)');
r = await call({ action: 'check', id: 'ab' }); ok(!r.body.valid, '너무 짧은 아이디는 쓸 수 없어요');
r = await call({ action: 'check', id: 'admin' }); ok(!r.body.valid && r.body.reason === 'reserved', '예약 아이디는 쓸 수 없어요');
r = await call({ action: 'set', id: 'kim_01' }, 'U1'); ok(r.status === 200 && r.body.id === 'kim_01' && get('usernames/kim_01') === 'U1' && get('users/U1/username') === 'kim_01', '아이디 만들기');
r = await call({ action: 'set', id: 'kim_01' }, 'U2'); ok(r.status === 409 && r.body.error === 'id_taken', '이미 쓰는 아이디는 다른 사람이 못 만들어요');
r = await call({ action: 'check', id: 'kim_01' }, 'U1'); ok(r.body.available && r.body.mine, '내 아이디는 쓸 수 있다고 나와요');
r = await call({ action: 'check', id: 'kim_01' }); ok(!r.body.available, '다른 사람에겐 쓸 수 없다고 나와요');
r = await call({ action: 'set', id: 'kim_02' }, 'U1'); ok(r.status === 200 && get('usernames/kim_01') === undefined && get('usernames/kim_02') === 'U1', '아이디를 바꾸면 이전 아이디는 비워져요');
r = await call({ action: 'set', id: 'x' }, 'U1'); ok(r.status === 400, '형식이 틀리면 거절');
r = await call({ action: 'set', id: 'zzzz' }, null); ok(r.status === 401, '로그인 없이는 만들 수 없어요');
r = await call({ action: 'login', id: 'kim_02', password: 'secret12' }); ok(r.status === 200 && r.body.customToken === 'CT_U1', '아이디 + 비밀번호로 로그인');
r = await call({ action: 'login', id: 'kim_02', password: 'wrong' }, null, '1.1.1.1'); const e1 = r.body.error; ok(r.status === 401 && e1 === 'invalid_credentials', '비밀번호가 틀리면 거절');
r = await call({ action: 'login', id: 'nobody', password: 'secret12' }, null, '1.1.1.2'); ok(r.status === 401 && r.body.error === e1, '없는 아이디도 똑같은 오류 (아이디가 있는지 알 수 없어요)');
put('usernames/gonly', 'U2'); r = await call({ action: 'login', id: 'gonly', password: 'x' }); ok(r.status === 401 && r.body.error === 'no_password_login', '비밀번호 로그인이 없는 계정은 안내');
put('usernames/off_user', 'U3'); r = await call({ action: 'login', id: 'off_user', password: 'x' }); ok(r.status === 403, '비활성 계정은 막아요');
put('minors/U1', { status: 'pending', birth: '2020-01-01' }); r = await call({ action: 'login', id: 'kim_02', password: 'secret12' }); ok(r.status === 403 && r.body.error === 'guardian_consent_required', '만 14세 미만 동의 대기는 막아요');
put('minors/U1', null);
for (let i = 0; i < 9; i++) await call({ action: 'login', id: 'kim_02', password: 'bad' + i }, null, '9.9.9.9');
r = await call({ action: 'login', id: 'kim_02', password: 'secret12' }, null, '8.8.8.8'); ok(r.status === 429, '많이 틀리면 잠시 막아요 (아이디 기준)');
r = await call({ action: 'set', id: 'ramalok' }, 'U1'); ok(r.status === 400 && r.body.error === 'reserved', '일반 회원은 PAL 이름(ramalok)을 못 써요');
r = await call({ action: 'set', id: 'admin' }, 'U4'); ok(r.status === 400, '관리자도 admin 같은 시스템 예약어는 못 써요');
r = await call({ action: 'check', id: 'ramalok' }, 'U4'); ok(r.body.valid && r.body.available, '관리자에게는 ramalok 이 쓸 수 있다고 나와요');
r = await call({ action: 'set', id: 'ramalok' }, 'U4'); ok(r.status === 200 && get('usernames/ramalok') === 'U4', '관리자는 ramalok 아이디를 만들 수 있어요');
r = await call({ action: 'login', id: 'ramalok', password: 'ownerpw1' }); ok(r.status === 200 && r.body.customToken === 'CT_U4', 'ramalok 아이디로 로그인');
r = await call({ action: 'login', id: 'RamaLok@ramalok.kr', password: 'ownerpw1' }); ok(r.status === 200 && r.body.customToken === 'CT_U4', '아이디@ramalok.kr 메일 주소 모양으로도 로그인');
r = await call({ action: 'remove' }, 'U1'); ok(r.status === 200 && get('usernames/kim_02') === undefined && get('users/U1/username') === undefined, '아이디 지우기');
// 자동 만들기
const okc = { terms: true, privacy: true };
const add = (uid, email, c = okc) => { users[uid] = { uid, email, providerData: [{ providerId: 'google.com' }] }; if (c) put(`users/${uid}/consent`, c); };
r = await call({ action: 'get' }, 'U1'); ok(r.body.id === '', '지운 아이디는 다시 자동으로 만들지 않아요');
add('A1', 'Hong.Gil+x@gmail.com'); r = await call({ action: 'get' }, 'A1'); ok(r.body.id === 'hong_gil' && r.body.auto === true && get('usernames/hong_gil') === 'A1', '이메일 앞부분으로 자동 만들기');
r = await call({ action: 'get' }, 'A1'); ok(r.body.id === 'hong_gil', '다시 불러도 그대로');
add('A2', 'hong.gil@naver.com'); r = await call({ action: 'get' }, 'A2'); ok(r.body.id === 'hong_gil1', '겹치면 숫자를 붙여요');
add('A3', 'admin@x.com'); r = await call({ action: 'get' }, 'A3'); ok(/^user\d{4,5}$/.test(r.body.id), '예약어는 피해요');
add('A9', 'support2@x.com'); r = await call({ action: 'get' }, 'A9'); ok(/^user\d{4,5}$/.test(r.body.id), '고객지원 주소(support2)는 자동으로 만들지 않아요');
add('A4', '1234@x.com'); r = await call({ action: 'get' }, 'A4'); ok(/^user\d{4,5}$/.test(r.body.id), '숫자뿐인 이메일');
add('A5', 'new5@x.com', null); r = await call({ action: 'get' }, 'A5'); ok(r.body.id === '' && get('usernames/new5') === undefined, '약관 동의 전에는 만들지 않아요');
add('A6', 'kid6@x.com'); put('minors/A6', { status: 'pending', birth: '2020-01-01' }); r = await call({ action: 'get' }, 'A6'); ok(r.body.id === '', '보호자 동의 대기는 만들지 않아요');
add('A7', 'oldmail@x.com'); put('palmail/addresses/oldmail', '#closed'); r = await call({ action: 'get' }, 'A7'); ok(r.body.id === 'oldmail1', '남이 쓰던 메일 주소는 피해요');
add('A8', 'race@x.com'); const two = await Promise.all([call({ action: 'get' }, 'A8'), call({ action: 'get' }, 'A8')]); ok(two[0].body.id === two[1].body.id && Object.values(data.usernames).filter((v) => v === 'A8').length === 1, '동시에 불러도 하나만');
r = await call({ action: 'set', id: 'my_own' }, 'A8'); r = await call({ action: 'get' }, 'A8'); ok(r.body.id === 'my_own' && r.body.auto === false, '직접 바꾸면 자동 표시가 없어져요');
const db = admin.database();
await core.releaseId(db, 'A1'); ok(get('usernames/hong_gil') === undefined, '탈퇴하면 아이디 기록을 지워요');
put('users/K1/username', 'hong_gil1'); await core.releaseId(db, 'A2', 'K1'); ok(get('usernames/hong_gil1') === 'K1', '계정을 합칠 때 이어받은 아이디는 남길 계정으로');
console.log(fail ? fail + '건 실패' : '아이디 서버 테스트 모두 통과'); process.exit(fail ? 1 : 0);
