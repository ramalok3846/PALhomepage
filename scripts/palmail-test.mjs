// PAL Mail 서버 기능 테스트 (npm run check 에 포함): 시작 · 회원끼리 · 외부 보내기/받기 · 권한 · 주소 재사용 방지 · 탈퇴/통합
import { createRequire } from 'node:module';
import { fakeDb } from './palmail-fake-db.mjs';
import inbound from '../worker/palmail/index.js';
import { handleApi } from '../lib/worker-api.mjs';
const require = createRequire(import.meta.url);
const pm = require('../lib/palmail-core.js');
const accounts = require('../lib/admin-accounts-core.js'), idCore = require('../lib/id-core.js');
let fail = 0; const ok = (c, m, x) => { if (!c) { fail++; console.log('FAIL ' + m, x === undefined ? '' : JSON.stringify(x)); } else console.log('PASS ' + m); };

const db = fakeDb({ users: { A: { username: 'alice' }, B: { username: 'bob_1' }, K: { username: 'kid_1' }, P: { username: 'pend' }, W: { username: 'webmaster' }, N: {} }, minors: { K: { status: 'approved', birth: '2016-01-01' }, P: { status: 'pending', birth: '2016-01-01' } } });
const env = { FIREBASE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: 'e', FIREBASE_PRIVATE_KEY: 'k' };
let now = Date.parse('2026-12-22T03:00:00Z'), ext = [], extStatus = 202;
const admin = { auth: () => ({ verifyIdToken: async (t) => { if (!/^[A-Z]$/.test(t)) throw new Error('bad'); return { uid: t, name: '이름' + t, email_verified: t !== 'B' }; } }), database: () => db };
const h = pm.createHandler(() => admin, () => env, () => now, { sleep: async () => {}, fetch: async (u, o) => { ext.push({ u, b: JSON.parse(o.body) }); return new Response('{}', { status: extStatus }); } });
const raw = async (req) => { let out; await h(req, { setHeader() {}, status(c) { this.c = c; return this; }, json(b) { out = { s: this.c, ...b }; } }); return out; };
const call = (u, action, d) => { now += 1000; return raw({ method: 'POST', headers: u ? { authorization: 'Bearer ' + u } : {}, body: { ...d, action } }); };
const boxOf = async (u, f) => (await call(u, 'list')).items.filter((i) => i.folder === f);

let r = await call('', 'list'); ok(r.s === 401, '로그인 없이는 거절');
r = await call('A', 'status'); ok(r.s === 200 && !r.active && r.id === 'alice', '시작 전 상태');
r = await call('A', 'list'); ok(r.error === 'not_started', '시작 전에는 메일함 없음');
r = await call('A', 'open'); ok(!r.active, '동의 없이 시작 안 됨', r);
for (const u of 'ABK') { r = await call(u, 'open', { agree: true }); ok(r.active && r.address.endsWith('@ramalok.kr'), u + ' 시작', r); }
ok((await call('A', 'status')).external.why !== '' && !(await call('A', 'status')).external.agreed, '외부 메일은 동의 전에는 꺼져 있어요');
ok((await call('A', 'agreeExternal', { agree: true, version: 'x' })).error === 'agree_required', '버전이 다르면 동의 거절');
for (const u of 'AB') ok((await call(u, 'agreeExternal', { agree: true, version: '2026-12-25' })).s === 200, u + ' 외부 메일 동의');
ok((await call('K', 'agreeExternal', { agree: true, version: '2026-12-25' })).error === 'external_minor', '14세 미만은 동의 불가');
await db.ref('palmail/config').set({ extDay: 20 });
ok((await call('W', 'open', { agree: true })).error === 'address_reserved', '도메인 관리용 주소(webmaster)는 못 가져요');
ok((await call('N', 'open', { agree: true })).error === 'no_id', '아이디 없으면 안내');
ok((await call('P', 'status')).error === 'guardian_consent_required', '보호자 동의 대기 계정은 막음');

r = await call('A', 'send', { to: 'bob_1, "밥" <BOB_1@ramalok.kr>', subject: '안녕\r\nBcc: x@y.z', text: '본문', files: [{ name: '../a.txt', type: 'text/plain', data: Buffer.from('hello').toString('base64') }] });
ok(r.s === 200, '회원에게 보내기', r);
let [m] = await boxOf('B', 'inbox'); ok(m.from === 'alice@ramalok.kr' && !/[\r\n]/.test(m.subject) && m.files === 1 && !m.read, '한 통만 도착 · 제목 줄바꿈 제거', m);
ok((await boxOf('B', 'inbox')).length === 2, '중복 주소는 한 번만 (환영 메일 + 1)');
r = await call('B', 'get', { id: m.id }); ok(r.body.text === '본문' && r.body.atts[0].name === '.._a.txt' && r.item.read, '읽기 · 읽음 표시', r);
ok(Buffer.from((await call('B', 'att', { id: m.id, n: 0 })).data, 'base64').toString() === 'hello', '첨부 받기');
ok((await call('A', 'get', { id: m.id })).s === 404, '남의 메일은 못 읽음');
ok((await call('A', 'get', { id: '../../B/list' })).s === 400, '경로 조작 거절');
ok((await call('A', 'send', { to: 'nobody_x', text: 'x' })).error === 'unknown_recipient', '없는 회원');
ok((await call('A', 'send', { to: 'a@b.com', text: 'x' })).error === 'external_off', '외부 발송은 켜기 전에는 막힘');

await call('B', 'block', { address: 'alice@ramalok.kr' }); await call('A', 'send', { to: 'bob_1', text: '차단?' });
ok((await boxOf('B', 'spam')).length === 1, '차단한 사람 메일은 스팸으로'); await call('B', 'block', { address: 'alice@ramalok.kr', on: false });
await call('B', 'mark', { ids: [m.id], folder: 'trash' }); ok((await boxOf('B', 'trash')).length === 1, '휴지통');
await call('B', 'mark', { ids: [m.id], folder: 'inbox' }); ok((await boxOf('B', 'inbox')).some((i) => i.id === m.id), '복원');
ok((await call('B', 'delete', { ids: [m.id] })).n === 0, '받은 메일은 바로 완전 삭제 안 됨');
await call('B', 'mark', { ids: [m.id], folder: 'trash' }); now += 31 * 864e5; await call('B', 'list'); ok(!db.tree.palmail.boxes.B.body[m.id] && !(db.tree.palmail.boxes.B.att || {})[m.id], '30일 지난 휴지통 비움 (첨부 포함)');
await call('A', 'send', { to: 'bob_1', text: '보관 시험' }); m = (await boxOf('B', 'inbox')).find((i) => i.snippet === '보관 시험');
await call('B', 'mark', { ids: [m.id], folder: 'archive' }); ok((await boxOf('B', 'archive')).length === 1, '보관함');
await call('B', 'mark', { ids: [m.id], folder: 'trash' }); await call('B', 'mark', { ids: [m.id], folder: 'inbox' }); ok((await boxOf('B', 'archive')).length === 1, '보관함에서 버린 메일은 보관함으로 복원');
await call('B', 'mark', { ids: [m.id], folder: 'inbox' });
r = await call('B', 'labels', { labels: [{ name: ' 학교 ', color: 99 }, { name: '' }] }); const lid = r.labels[0].id; ok(r.labels.length === 1 && r.labels[0].name === '학교' && r.labels[0].color === 5, '라벨 만들기', r);
await call('B', 'mark', { ids: [m.id], label: lid }); ok((await boxOf('B', 'inbox')).find((i) => i.id === m.id).labels[lid] && (await call('B', 'status')).labels.length === 1, '라벨 붙이기');
ok((await call('B', 'mark', { ids: [m.id], label: 'lnothing1' })).error === 'bad_label', '없는 라벨 거절');
await call('B', 'mark', { ids: [m.id], label: lid, on: false }); ok(!((await boxOf('B', 'inbox')).find((i) => i.id === m.id).labels || {})[lid], '라벨 떼기');
r = await call('A', 'draft', { to: 'bob_1', subject: '초안', text: '1' }); const d1 = r.id; r = await call('A', 'draft', { id: d1, to: 'bob_1', subject: '초안', text: '2' });
ok(r.id === d1 && (await boxOf('A', 'drafts')).length === 1, '임시 보관은 한 통으로'); await call('A', 'send', { to: 'bob_1', text: '2', draftId: d1 }); ok(!(await boxOf('A', 'drafts')).length, '보내면 임시 보관 정리');
const sum = (u) => Object.values(db.tree.palmail.boxes[u].list).reduce((a, i) => a + i.size, 0); ok(sum('A') === db.tree.palmail.boxes.A.bytes && sum('B') === db.tree.palmail.boxes.B.bytes, '사용량 계산이 맞음');

// ---- 외부로 ----
Object.assign(env, { PALMAIL_EXTERNAL: 'on', SENDGRID_API_KEY: 'x' });
r = await call('A', 'send', { to: 'x@gmail.com', cc: 'bob_1', subject: 's', text: '<b>' }); ok(r.s === 200 && ext[0].b.from.email === 'alice@ramalok.kr' && ext[0].b.content[1].value.includes('&lt;b&gt;'), '외부 발송(SendGrid)', r);
ok((await call('B', 'send', { to: 'x@gmail.com', text: 'x' })).error === 'email_unverified', '이메일 인증 안 한 계정은 외부 발송 불가');
ok((await call('K', 'send', { to: 'x@gmail.com', text: 'x' })).error === 'external_minor' && (await call('K', 'send', { to: 'alice', text: 'x' })).s === 200, '14세 미만은 회원에게만');
extStatus = 500; const before = (await boxOf('B', 'inbox')).length; r = await call('A', 'send', { to: 'x@gmail.com, bob_1', text: 'x' });
ok(r.error === 'external_failed' && (await boxOf('B', 'inbox')).length === before && db.tree.palmail.extDay.n === 1, '외부 발송 실패 → 아무에게도 안 감 · 한도 되돌림', r); extStatus = 202;
for (let i = 0; i < 19; i++) await call('A', 'send', { to: 'x@gmail.com', text: 'x' }); ok((await call('A', 'send', { to: 'x@gmail.com', text: 'x' })).error === 'daily_limit', '하루 외부 한도');
delete env.SENDGRID_API_KEY; env.RESEND_API_KEY = 'y'; now += 864e5; await call('A', 'send', { to: 'x@gmail.com', text: 'x' }); ok(ext.at(-1).b.from === '"이름A" <alice@ramalok.kr>', 'Resend 형식');
env.SENDGRID_API_KEY = 'x'; await call('A', 'send', { to: 'x@gmail.com', text: 'x' }); ok(ext.at(-1).b.from === '"이름A" <alice@ramalok.kr>', '키가 둘 다 있으면 Resend 로 보내요'); delete env.SENDGRID_API_KEY;

// ---- 외부에서 (Cloudflare Worker → API) ----
const mime = (o) => Buffer.from([...(o.auth === '' ? [] : ['Authentication-Results: ' + (o.auth || 'mx.cloudflare.net; spf=pass; dmarc=pass')]), 'From: =?UTF-8?B?' + Buffer.from('친구').toString('base64') + `?= <${o.from || 'f@gmail.com'}>`, 'To: alice@ramalok.kr', 'Subject: =?UTF-8?B?' + Buffer.from('반가워').toString('base64') + '?=', 'Message-ID: <m1@gmail.com>', ...(o.more || []), 'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary=b', '', '--b', 'Content-Type: text/html; charset=utf-8', '', '<p>안녕<script>1</script></p>', '--b', 'Content-Type: application/pdf; name=a.pdf', 'Content-Disposition: attachment; filename=a.pdf', 'Content-Transfer-Encoding: base64', '', 'aGVsbG8=', '--b--', ''].join('\r\n'));
const SECRET = 'test-secret-test-secret-1234'; const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => { const x = await raw({ method: 'POST', headers: o.headers, body: Buffer.from(o.body) }); const { s, ...b } = x; return new Response(JSON.stringify(b), { status: s }); };
const recv = async (o = {}) => { now += 1000; const buf = mime(o); let rej = '', thrown = ''; const secret = o.secret || SECRET; try { await inbound.email({ to: o.to || 'alice@ramalok.kr', from: 'env@x', rawSize: o.size || buf.length, raw: new Response(buf).body, setReject: (x) => { rej = x; } }, { PALMAIL_INBOUND_SECRET: secret }); } catch (e) { thrown = e.message; } return { rej, thrown }; };
ok((await recv()).thrown.includes('503'), '받기 설정 전: 일시 오류(나중에 재시도)'); env.PALMAIL_INBOUND_SECRET = SECRET;
ok((await recv({ secret: 'wrong' })).thrown.includes('401'), '비밀값이 틀리면 거절');
r = await recv(); [m] = await boxOf('A', 'inbox'); ok(!r.rej && !r.thrown && m.subject === '반가워' && m.fromName === '친구' && m.ext && m.files === 1 && m.snippet === '안녕', '외부 메일 받기 (한글 제목 · 첨부)', [r, m]);
await call('A', 'send', { to: 'f@gmail.com', text: 're', replyId: m.id }); ok(ext.at(-1).b.headers['In-Reply-To'] === '<m1@gmail.com>', '답장이 원래 메일과 이어짐', ext.at(-1).b.headers);
await recv({ from: 'bob_1@ramalok.kr', auth: 'mx.cloudflare.net; spf=pass; dmarc=none' }); [m] = await boxOf('A', 'spam'); ok(m && (await call('A', 'get', { id: m.id })).body.warn === 'forged', '회원 주소 흉내 → 스팸 + 경고');
await recv({ from: 'bob_1@ramalok.kr', auth: 'evil.com; dmarc=pass', more: ['Authentication-Results: mx.cloudflare.net; dmarc=pass'] }); ok((await boxOf('A', 'spam')).length === 2, '보낸 쪽이 지어낸 인증 결과는 안 믿음');
ok((await recv({ to: 'nobody@ramalok.kr' })).rej && (await recv({ to: 'webmaster@ramalok.kr' })).rej && (await recv({ to: 'kid_1@ramalok.kr' })).rej && (await recv({ size: 9e6 })).rej, '없는 주소 · 관리용 주소 · 14세 미만 · 큰 메일 거절');
ok(!(await recv({ to: 'alice+shop@ramalok.kr' })).rej, '아이디+태그 주소');
globalThis.fetch = realFetch;

// ---- 동의 · 개별 발송 · 중요 표시 · 관리자 설정 ----
now += 864e5; env.PALMAIL_EXTERNAL = 'on'; env.SENDGRID_API_KEY = 'x'; delete env.RESEND_API_KEY;
await db.ref('palmail/boxes/A/meta/extAgreed').remove();
ok((await call('A', 'send', { to: 'x@gmail.com', text: 'x' })).error === 'terms_required', '동의 전에는 외부 발송 불가');
globalThis.fetch = async (u, o) => { const x = await raw({ method: 'POST', headers: o.headers, body: Buffer.from(o.body) }); const { s, ...b } = x; return new Response(JSON.stringify(b), { status: s }); };
ok((await recv()).rej, '동의 전에는 외부 메일 반송'); globalThis.fetch = realFetch;
await call('A', 'agreeExternal', { agree: true, version: '2026-12-25' });
let n0 = ext.length; r = await call('A', 'send', { to: 'x@gmail.com, y@naver.com', cc: 'bob_1', subject: '개별', text: 'x', individual: true, important: true });
ok(r.s === 200 && ext.length === n0 + 2 && ext.slice(n0).every((e) => e.b.personalizations[0].to.length === 1 && !e.b.personalizations[0].cc && e.b.headers['X-Priority'] === '1'), '개별 발송: 한 사람에 한 통 · 중요 헤더', r);
[m] = await boxOf('B', 'inbox'); let got = await call('B', 'get', { id: m.id }); ok(m.important && got.body.to.join() === 'bob_1@ramalok.kr' && !got.body.cc.length, '회원도 자기 주소만 보임', got.body);
[m] = await boxOf('A', 'sent'); ok(m.individual && m.to.length === 3, '보낸 메일함에는 전체 목록');
ok((await call('A', 'adminConfig')).error === 'forbidden', '설정은 관리자만');
await db.ref('admins/A').set(true); r = await call('A', 'adminConfig'); ok(r.config.intDay === 50 && r.config.to === 10, '기본 한도', r);
ok((await call('A', 'setAdminConfig', { config: { intDay: 1 } })).error === 'reauth_required', '오래된 로그인으로는 못 바꿔요');

// ---- 주소 재사용 방지 · 탈퇴 · 통합 ----
db.tree.users.A.username = 'alice2'; r = await call('A', 'status'); ok(r.address === 'alice2@ramalok.kr' && r.addresses.length === 2, '아이디를 바꾸면 새 주소 + 예전 주소 유지', r);
db.tree.users.N.username = 'alice'; ok((await call('N', 'open', { agree: true })).error === 'address_used', '남이 쓰던 주소는 못 가져요');
db.tree.users.N.username = 'newbie'; await call('N', 'open', { agree: true }); const nA = Object.keys(db.tree.palmail.boxes.A.list).length;
await pm.moveMailbox(db, 'A', 'N'); ok(!db.tree.palmail.boxes.A && Object.keys(db.tree.palmail.boxes.N.list).length === nA + 1 && db.tree.palmail.addresses.alice === 'N' && db.tree.palmail.boxes.N.meta.address === 'newbie' && sum('N') === db.tree.palmail.boxes.N.bytes, '계정 통합: 메일·주소 이동');
await pm.closeMailbox(db, 'N'); ok(!db.tree.palmail.boxes.N && db.tree.palmail.addresses.alice === '#closed', '탈퇴: 메일함 삭제 · 주소 닫힘');
ok((await call('B', 'send', { to: 'alice', text: 'x' })).error === 'unknown_recipient', '닫힌 주소로는 못 보냄');
ok(typeof accounts.createHandler === 'function' && idCore.validate('ab') === 'format', '서로 불러오는 모듈(admin-accounts ↔ id ↔ palmail) 정상');
r = await handleApi(new Request('https://x/api/palmail', { method: 'POST', body: '{}' }), {}, '/api/palmail'); ok(r.status === 500 && (await r.json()).error === 'server_misconfigured', 'Cloudflare 쪽 라우팅');
// ---- 만 14세 미만: 보호자 허용 · 허용 주소 ----
{
  now += 864e5; await db.ref('minors/K').set({ status: 'approved', birth: '2015-01-01', guardian: { name: '부모', email: 'mom@x.kr' }, requestedAt: 1 });
  const g = (email, extra) => pm.createHandler(() => ({ database: () => db, auth: () => ({ verifyIdToken: async () => ({ uid: 'G', email, email_verified: true, auth_time: Math.floor(now / 1000), ...extra }), getUser: async () => ({ email: 'kid@x.kr' }) }) }), () => env, () => now);
  const gcall = async (d, email = 'mom@x.kr', extra) => { let out; await g(email, extra)({ method: 'POST', headers: { authorization: 'Bearer z' }, body: { child: 'K', ...d } }, { setHeader() {}, status(c) { this.c = c; return this; }, json(b) { out = { s: this.c, ...b }; } }); return out; };
  ok((await gcall({ action: 'guardianGet' }, 'other@x.kr')).error === 'not_guardian', '다른 이메일은 관리 불가');
  ok((await gcall({ action: 'guardianGet' }, 'mom@x.kr', { auth_time: 1 })).error === 'reauth_required', '오래된 확인은 다시');
  const base = { action: 'guardianSet', external: true, version: '2026-12-25', name: '부모', allow: [{ address: 'Grandma@naver.com', label: '할머니' }] };
  ok((await gcall(base)).error === 'agree_required', '동의 없이 허용 불가');
  let x = await gcall({ ...base, agree: true }); ok(x.external && x.allow[0].address === 'grandma@naver.com', '보호자 허용', x);
  ok((await call('K', 'send', { to: 'x@gmail.com', text: 'x' })).error === 'external_not_allowed', '허용 안 된 주소는 차단');
  r = await call('K', 'send', { to: 'grandma@naver.com', text: 'x' }); ok(r.s === 200, '허용 주소에는 발송', r);
  globalThis.fetch = async (u, o) => { const y = await raw({ method: 'POST', headers: o.headers, body: Buffer.from(o.body) }); const { s: st, ...body } = y; return new Response(JSON.stringify(body), { status: st }); };
  ok((await recv({ to: 'kid_1@ramalok.kr', from: 'x@gmail.com' })).rej, '허용 안 된 주소의 메일은 반송');
  ok((await recv({ to: 'kid_1@ramalok.kr', from: 'grandma@naver.com', auth: 'mx.cloudflare.net; dmarc=none' })).rej, '주소 확인 안 되면 반송');
  ok(!(await recv({ to: 'kid_1@ramalok.kr', from: 'grandma@naver.com' })).rej, '허용 주소의 메일은 받음');
  await gcall({ action: 'guardianSet', external: false, allow: [] });
  ok((await gcall({ action: 'guardianSet', external: false, drive: { mode: 'allow' } })).error === 'agree_required', '드라이브 전체 허용도 동의 필요');
  x = await gcall({ action: 'guardianSet', external: false, drive: { mode: 'block' } }); ok(x.drive.mode === 'block' && db.tree.paldrive.guardian.K.mode === 'block', '드라이브 차단 저장', x);
  ok((await recv({ to: 'kid_1@ramalok.kr', from: 'grandma@naver.com' })).rej && (await call('K', 'send', { to: 'grandma@naver.com', text: 'x' })).error === 'external_minor', '거부하면 다시 차단');
  globalThis.fetch = realFetch;
}

console.log(fail ? `\n${fail}건 실패` : '\nPAL Mail 테스트 모두 통과'); process.exit(fail ? 1 : 0);
