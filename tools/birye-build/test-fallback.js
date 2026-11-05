#!/usr/bin/env node
// 자체(Firebase) 백엔드 통합 테스트 — 메모리 저장소로 API 전체 흐름을 검사합니다.  node tools/birye-build/test-fallback.js
process.env.BIRYE_MODE = 'firebase';
process.env.BIRYE_STORE = 'memory';
process.env.BIRYE_TEACHER_ENTRY_PASSWORD = 'entry-pass-2026';
process.env.BIRYE_SESSION_SECRET = 'test-secret';
const assert = require('assert');
const { createHandler } = require('../../api/_birye/handler.js');
const handler = createHandler({ state: { downUntil: 0 }, env: process.env });

class Jar { constructor() { this.c = {}; } set(arr) { (arr || []).forEach((s) => { const [kv] = s.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i); const v = kv.slice(i + 1); if (/Max-Age=0/.test(s)) delete this.c[k]; else this.c[k] = v; }); } header() { return Object.entries(this.c).map(([k, v]) => `${k}=${v}`).join('; '); } }
async function call(jar, method, path, body, headers = {}) {
  const req = { method, url: '/api/birye/' + path, headers: { cookie: jar.header(), 'content-type': 'application/json', ...headers }, body };
  const out = { status: 200, headers: {}, body: null };
  const res = { setHeader(k, v) { out.headers[k.toLowerCase()] = v; }, getHeader(k) { return out.headers[k.toLowerCase()]; }, status(c) { out.status = c; return res; }, json(o) { out.body = o; return res; }, send(b) { out.body = typeof b === 'string' ? b : b; return res; } };
  await handler(req, res);
  jar.set(out.headers['set-cookie']);
  return out;
}
let n = 0;
const ok = (name) => console.log('  ✓', name, ++n);

(async () => {
  const T = new Jar(), S = new Jar(), S2 = new Jar();
  const tomorrow = new Date(Date.now() + 9 * 3600e3 + 30 * 864e5).toISOString().slice(0, 10);
  const basis = { mode: Object.keys(require('../../api/_birye/fallback/engine.generated.js').Xa)[0], verifiedOn: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), method: '', evidence: '학교 학급 명단 확인', confirmed: true };
  const E = require('../../api/_birye/fallback/engine.generated.js');
  if (basis.mode === 'guardian') basis.method = Object.keys(E.Za)[0];

  // --- 진입/계정
  assert.strictEqual((await call(T, 'GET', 'teacher-entry')).body.allowed, false); ok('entry closed');
  assert.strictEqual((await call(T, 'GET', 'teacher')).body.entryRequired, true); ok('teacher needs entry');
  assert.strictEqual((await call(T, 'POST', 'teacher-entry', { password: 'nope' })).status, 401); ok('wrong entry pw');
  assert.strictEqual((await call(T, 'POST', 'teacher-entry', { password: 'entry-pass-2026' })).body.allowed, true); ok('entry ok');
  assert.strictEqual((await call(T, 'GET', 'teacher')).status, 401); ok('teacher needs login');
  let r = await call(T, 'POST', 'teacher-account', { action: 'register', username: 'Ariul_T', password: 'entry-pass-2026', acceptedPolicy: true });
  assert.strictEqual(r.status, 400); ok('entry pw cannot be personal pw');
  r = await call(T, 'POST', 'teacher-account', { action: 'register', username: 'Ariul_T', password: 'teacherPass!9', acceptedPolicy: true });
  assert.strictEqual(r.status, 200); const recovery = r.body.recoveryCode; assert(/^[0-9A-F]{5}(-[0-9A-F]{5}){5}$/.test(recovery)); ok('register + recovery code');
  assert.strictEqual((await call(new Jar(), 'POST', 'teacher-account', { action: 'register', username: 'x', password: 'y' })).body.entryRequired, true); ok('register needs entry');

  // --- 학급/학생
  const exp = tomorrow;
  r = await call(T, 'POST', 'teacher', { action: 'createClass', name: '6학년 4반', code: 'ARIUL64', expires: exp });
  assert.strictEqual(r.status, 200); const cid = r.body.id; ok('createClass');
  assert.strictEqual((await call(T, 'POST', 'teacher', { action: 'createClass', name: 'x', code: 'ariul64', expires: exp })).status, 409); ok('duplicate code');
  r = await call(T, 'POST', 'teacher', { classId: cid, action: 'addStudent', name: '김셰프', password: '1234', nickname: '별빛셰프', registration: basis });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); ok('addStudent');
  r = await call(T, 'POST', 'teacher', { classId: cid, action: 'bulkAddStudents', rows: [{ name: '이요리', password: '2222' }, { name: '박맛', password: '3333', nickname: '맛있는박' }], registration: basis });
  assert.strictEqual(r.body.count, 2); ok('bulkAddStudents');
  assert.strictEqual((await call(T, 'POST', 'teacher', { classId: cid, action: 'addStudent', name: '김셰프', password: '1234', registration: basis })).status, 400); ok('duplicate student name');
  r = await call(T, 'GET', 'teacher');
  assert.strictEqual(r.body.classes.length, 1); assert.strictEqual(r.body.students.length, 3); assert.strictEqual(r.body.classes[0].role, 'owner');
  assert(r.body.students.every((s) => s.state && E.no(s.basis))); ok('dashboard shape');

  // --- 학생 로그인/게임
  assert.strictEqual((await call(S, 'POST', 'student', { code: 'ariul64', name: '김셰프', password: '9999' })).status, 401); ok('student wrong pw');
  r = await call(S, 'POST', 'student', { code: 'ariul64', name: '김셰프', password: '1234' });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.student.name, '김셰프'); assert.strictEqual(r.body.revision, 0); ok('student login');
  assert.strictEqual((await call(S, 'GET', 'student')).body.student.name, '김셰프'); ok('student GET');
  let rev = 0, st = r.body.state;
  r = await call(S, 'POST', 'game', { revision: rev, action: { type: 'order', orderId: st.orderId } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.revision, 1); rev = 1; ok('game order');
  r = await call(S, 'POST', 'game', { revision: 0, action: { type: 'check' } });
  assert.strictEqual(r.status, 409); assert.strictEqual(r.body.revision, 1); assert(r.body.state); ok('revision conflict returns state');
  r = await call(S, 'POST', 'game', { revision: 1, action: { type: 'nonsense' } });
  assert.strictEqual(r.status, 400); assert(/[가-힣]/.test(r.body.error)); ok('invalid action = 400 (Korean msg)');
  r = await call(S, 'POST', 'game', { revision: rev, action: { type: 'accept' } }); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); rev = r.body.revision; assert.strictEqual(r.body.state.orderAccepted, true); ok('accept order');
  const rec = E.Ri(st); // 첫 주문 = 복숭아 탄산 주스 (target 200 / 400)
  for (const [i, ing] of rec.ingredients.entries()) {
    r = await call(S, 'POST', 'game', { revision: rev, action: { type: 'pour', ingredient: ing, amount: rec.target[i] } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.body)); rev = r.body.revision;
  }
  ok('pour correct amounts');
  r = await call(S, 'POST', 'game', { revision: rev, action: { type: 'check' } }); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); rev = r.body.revision; assert.strictEqual(r.body.state.checked, true); ok('check (correct)');
  const coinsBefore = r.body.state.coins;
  r = await call(S, 'POST', 'game', { revision: rev, action: { type: 'sell' } }); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); rev = r.body.revision;
  assert(r.body.state.coins > coinsBefore); assert.strictEqual(r.body.state.history.length, 1); ok('sell -> coins + history (coins ' + coinsBefore + ' -> ' + r.body.state.coins + ')');
  assert.strictEqual((await call(S, 'GET', 'student')).body.revision, rev); ok('server revision persisted');
  assert.strictEqual((await call(new Jar(), 'POST', 'game', { revision: 0, action: { type: 'check' } })).status, 401); ok('game needs session');

  // --- 개인정보 요청
  r = await call(S, 'POST', 'student', { action: 'rights', kind: '열람', message: '내 기록을 보고 싶어요' }); assert.strictEqual(r.status, 200); ok('rights request');
  const priv = await (async () => { const rq = { method: 'GET', url: '/api/birye/student?view=privacy', headers: { cookie: S.header() } }; const o = {}; await handler(rq, { setHeader() {}, getHeader() {}, status(c) { o.status = c; return this; }, json(b) { o.body = b; return this; }, send() { return this; } }); return o; })();
  assert.strictEqual(priv.body.profile.className, '6학년 4반'); assert.strictEqual(priv.body.requests.length, 1); ok('privacy view');
  const dash = (await call(T, 'GET', 'teacher')).body; assert.strictEqual(dash.requests.length, 1);
  r = await call(T, 'POST', 'teacher', { classId: cid, action: 'resolveRequest', studentId: dash.requests[0].student_id, requestId: dash.requests[0].id, status: '처리 완료', response: '기록을 확인해 드렸어요.' });
  assert.strictEqual(r.status, 200); ok('resolveRequest');

  // --- 랭킹 / 집 / 전국
  await call(S2, 'POST', 'student', { code: 'ARIUL64', name: '이요리', password: '2222' });
  r = await call(S, 'GET', 'ranking'); assert.strictEqual(r.body.rows.length, 3); assert.strictEqual(r.body.rows.filter((x) => x.isMe).length, 1); assert(r.body.rows.every((x) => 'stars' in x && 'coins' in x && 'outfits' in x && x.avatarId)); ok('class ranking');
  r = await call(S, 'GET', 'class-houses'); assert.strictEqual(r.body.students.length, 3); assert.strictEqual(r.body.viewerRole, 'student');
  const other = r.body.students.find((x) => !x.isMe);
  const visit = await (async () => { const rq = { method: 'GET', url: '/api/birye/class-houses?studentId=' + other.id, headers: { cookie: S.header() } }; const o = {}; await handler(rq, { setHeader() {}, getHeader() {}, status(c) { o.status = c; return this; }, json(b) { o.body = b; return this; }, send() { return this; } }); return o; })();
  assert.strictEqual(visit.body.house.version, 1); assert(Array.isArray(visit.body.characterProps)); ok('class houses');
  r = await call(T, 'POST', 'teacher-play', { classId: cid, revision: 0, action: { type: 'order', orderId: st.orderId } });
  assert.strictEqual(r.status, 200); ok('teacher-play action');
  const nat = await (async (q) => { const rq = { method: 'GET', url: '/api/birye/national-ranking?' + q, headers: { cookie: S.header() } }; const o = {}; await handler(rq, { setHeader() {}, getHeader() {}, status(c) { o.status = c; return this; }, json(b) { o.body = b; return this; }, send() { return this; } }); return o; })('scope=class&metric=learning');
  assert.strictEqual(nat.status, 200, JSON.stringify(nat.body)); assert.strictEqual(nat.body.classes, 1); assert.strictEqual(nat.body.rows.length, 1); ok('national class ranking');
  const nat2 = await (async () => { const rq = { method: 'GET', url: '/api/birye/national-ranking?scope=individual&metric=outfits', headers: { cookie: S.header() } }; const o = {}; await handler(rq, { setHeader() {}, getHeader() {}, status(c) { o.status = c; return this; }, json(b) { o.body = b; return this; }, send() { return this; } }); return o; })();
  assert(nat2.body.rows.length >= 3); assert(nat2.body.rows.filter((x) => x.isMe).length === 1); ok('national individual ranking');
  r = await call(T, 'POST', 'national-ranking/settings', { classId: cid, enabled: true, publicName: '해바라기 반' }); assert.strictEqual(r.body.publicName, '해바라기 반'); ok('national settings');

  // --- 교사 도구
  r = await call(T, 'POST', 'teacher', { classId: cid, action: 'settings', maxStage: 1, advanced: false, ranking: true }); assert.strictEqual(r.status, 200);
  const d2 = (await call(T, 'GET', 'teacher')).body; assert.deepStrictEqual(d2.classes[0].settings, { maxStage: 1, advanced: false, ranking: true }); ok('settings');
  const sid = d2.students.find((s) => s.name === '박맛').id;
  assert.strictEqual((await call(T, 'POST', 'teacher', { classId: cid, action: 'resetPassword', studentId: sid, password: '4444' })).status, 200);
  assert.strictEqual((await call(new Jar(), 'POST', 'student', { code: 'ARIUL64', name: '박맛', password: '4444' })).status, 200); ok('resetPassword + login');
  assert.strictEqual((await call(T, 'POST', 'teacher', { classId: cid, action: 'suspend', studentId: sid, suspended: true })).status, 200);
  assert.strictEqual((await call(new Jar(), 'POST', 'student', { code: 'ARIUL64', name: '박맛', password: '4444' })).status, 403); ok('suspend');
  assert.strictEqual((await call(T, 'POST', 'teacher', { classId: cid, action: 'rename', studentId: sid, name: '박맛나' })).status, 200);
  assert.strictEqual((await call(T, 'POST', 'teacher', { classId: cid, action: 'nickname', studentId: sid, nickname: '새닉네임' })).status, 200); ok('rename + nickname');
  r = await call(T, 'POST', 'teacher', { classId: cid, action: 'downloadStudent', studentId: sid }); assert(r.body.record.state); ok('downloadStudent');

  // --- 공동 교사
  const T2 = new Jar(); await call(T2, 'POST', 'teacher-entry', { password: 'entry-pass-2026' });
  await call(T2, 'POST', 'teacher-account', { action: 'register', username: 'co_teacher', password: 'coTeacher#77', acceptedPolicy: true });
  assert.strictEqual((await call(T, 'POST', 'teacher', { classId: cid, action: 'addTeacher', username: 'co_teacher', current: 'wrong-pass' })).status, 400);
  assert.strictEqual((await call(T, 'POST', 'teacher', { classId: cid, action: 'addTeacher', username: 'co_teacher', current: 'teacherPass!9' })).status, 200);
  r = await call(T2, 'GET', 'teacher'); assert.strictEqual(r.body.classes[0].role, 'co'); assert.strictEqual(r.body.students.length, 3); ok('co-teacher added');
  assert.strictEqual((await call(T2, 'POST', 'teacher', { classId: cid, action: 'deleteClass', confirm: '6학년 4반' })).status, 403); ok('co-teacher cannot delete class');
  r = await call(T, 'POST', 'teacher', { classId: cid, action: 'members' }); assert.strictEqual(r.body.members.length, 2); ok('members');
  assert.strictEqual((await call(T2, 'POST', 'teacher', { classId: cid, action: 'leaveClass' })).status, 200); ok('leaveClass');

  // --- 계정 복구 / 비밀번호 변경
  const T3 = new Jar(); await call(T3, 'POST', 'teacher-entry', { password: 'entry-pass-2026' });
  r = await call(T3, 'POST', 'teacher-account', { action: 'recover', username: 'ariul_t', recoveryCode: recovery, password: 'brandNew#2026' });
  assert.strictEqual(r.status, 200); assert.notStrictEqual(r.body.recoveryCode, recovery); ok('recover (new code issued)');
  assert.strictEqual((await call(T, 'GET', 'teacher')).status, 401); ok('old session revoked after recover');
  assert.strictEqual((await call(T3, 'POST', 'teacher-account', { action: 'recover', username: 'ariul_t', recoveryCode: recovery, password: 'another#Pass1' })).status, 401); ok('old recovery code invalid');
  assert.strictEqual((await call(T3, 'GET', 'teacher')).status, 200);

  // --- 운영자
  assert.strictEqual((await call(new Jar(), 'GET', 'operator')).body.firebaseLoginRequired, true); ok('operator needs firebase login');
  r = await call(new Jar(), 'POST', 'operator', { password: 'x' }, { authorization: 'Bearer test-admin:u1' });
  assert.deepStrictEqual(r.body.metrics, { classesCreatedTotal: 1, currentClasses: 1, currentStudents: 3, activeTeacherAccounts: 2 }); ok('operator metrics');
  r = await call(new Jar(), 'GET', 'operator/answer-reconciliation?limit=25', undefined, { authorization: 'Bearer test-admin:u1' }); assert.strictEqual(r.body.policy, E.Eo); ok('reconciliation empty');

  // --- 삭제
  assert.strictEqual((await call(T3, 'POST', 'teacher', { classId: cid, action: 'deleteStudent', studentId: sid, confirm: '잘못' })).status, 400);
  assert.strictEqual((await call(T3, 'POST', 'teacher', { classId: cid, action: 'deleteStudent', studentId: sid, confirm: '박맛나' })).status, 200); ok('deleteStudent');
  assert.strictEqual((await call(T3, 'POST', 'teacher', { classId: cid, action: 'deleteClass', confirm: '6학년 4반' })).status, 200); ok('deleteClass');
  assert.strictEqual((await call(S, 'GET', 'student')).body.student, null); ok('student session gone after class delete');
  assert.strictEqual((await call(new Jar(), 'POST', 'student', { code: 'ARIUL64', name: '김셰프', password: '1234' })).status, 401); ok('code freed/invalid');
  console.log(`\nALL ${n} CHECKS PASSED`);
})().catch((e) => { console.error('\nFAILED:', e && e.stack || e); process.exit(1); });
