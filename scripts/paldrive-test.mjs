// PAL Drive 서버 테스트: node scripts/paldrive-test.mjs
import { createRequire } from 'module';
import assert from 'assert/strict';
import { generateKeyPairSync, createVerify, createHash } from 'crypto';
import { fakeDb } from './palmail-fake-db.mjs';
const require = createRequire(import.meta.url);
const drive = require('../lib/paldrive-core.js');

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const contents = new Map();
const env = { FIREBASE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: 'svc@p.iam.gserviceaccount.com', FIREBASE_PRIVATE_KEY: privateKey, FIREBASE_STORAGE_BUCKET: 'b' };
const db = fakeDb(), files = new Map();
let now = Date.parse('2026-12-24T03:00:00Z');
const admin = () => ({ database: () => db, auth: () => ({
  verifyIdToken: async (t) => ({ uid: t, email: t + '@x.kr', email_verified: t !== 'N', auth_time: t === 'Old' ? 1 : Math.floor(now / 1000) }),
  getUser: async (u) => ({ uid: u, email: u + '@x.kr' }), getUserByEmail: async (e) => ({ uid: e.split('@')[0] }),
}) });

/** 가짜 저장소: 서명(헤더 포함)까지 확인해요 */
function verify(url, method, headers) {
  const u = new URL(url), q = [...u.searchParams].filter(([k]) => k !== 'X-Goog-Signature');
  const r = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const cqs = q.map(([k, v]) => [r(k), r(v)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => k + '=' + v).join('&');
  const all = { host: u.host, ...headers }, names = u.searchParams.get('X-Goog-SignedHeaders').split(';');
  const creq = [method, u.pathname, cqs, names.map((n) => `${n}:${all[n]}\n`).join(''), names.join(';'), 'UNSIGNED-PAYLOAD'].join('\n');
  const date = u.searchParams.get('X-Goog-Date');
  const sts = ['GOOG4-RSA-SHA256', date, `${date.slice(0, 8)}/auto/storage/goog4_request`, createHash('sha256').update(creq).digest('hex')].join('\n');
  return createVerify('RSA-SHA256').update(sts).verify(publicKey, u.searchParams.get('X-Goog-Signature'), 'hex');
}
const keyOf = (url) => decodeURIComponent(new URL(url).pathname.slice(3));
let gen = 0, vtBad = 0;
let vtCalls = 0;
const doFetch = async (url, o) => {
  if (url.startsWith('https://www.virustotal.com/')) return vtCalls++,  { ok: vtBad > 0, status: vtBad ? 200 : 404, json: async () => ({ data: { attributes: { last_analysis_stats: { malicious: vtBad } } } }) };
  assert.ok(verify(url, o.method, {}), 'signature ' + o.method);
  const k = keyOf(url);
  if (o.method === 'DELETE') return { ok: files.delete(k), status: 404, headers: new Headers() };
  if (!files.has(k)) return { ok: false, status: 404, headers: new Headers() };
  if (o.method === 'GET') { const c = contents.get(k) || new Uint8Array(1); return { ok: true, status: 206, arrayBuffer: async () => c.slice().buffer }; }
  return { ok: true, status: 200, headers: new Headers({ 'content-length': String(files.get(k)), 'x-goog-generation': String(++gen), 'x-goog-hash': 'crc32c=AAAAAA==,md5=1B2M2Y8AsgTpgAmY7PhCfg==' }) };
};
const handler = drive.createHandler(admin, () => env, () => now, { fetch: doFetch });
const call = (uid, body) => new Promise((done) => {
  const res = { c: 200, setHeader() {}, status(c) { this.c = c; return this; }, json(b) { done({ s: this.c, ...b }); } };
  handler({ method: 'POST', headers: uid ? { authorization: 'Bearer ' + uid } : {}, body }, res);
});
const put = (r, n, body) => { assert.ok(verify(r.url, 'PUT', r.headers), 'put signature'); files.set(keyOf(r.url), n); contents.set(keyOf(r.url), body || new Uint8Array(1)); };
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('PASS', name); };

await t('로그인 없으면 401', async () => assert.equal((await call('', { action: 'list' })).s, 401));
let dir, file;
await t('폴더 만들기 · 업로드 · 목록', async () => {
  dir = (await call('A', { action: 'mkdir', name: '숙제' })).id;
  const r = await call('A', { action: 'upload', name: '보고서 (1).pdf', size: 100, type: 'application/pdf', parent: dir });
  assert.equal(r.s, 200); assert.equal(r.headers['x-goog-content-length-range'], '0,100');
  assert.equal((await call('A', { action: 'list' })).items.length, 1, '끝나기 전에는 안 보여요');
  assert.equal((await call('A', { action: 'done', id: r.id })).s, 409);
  put(r, 100); file = r.id;
  assert.equal((await call('A', { action: 'done', id: r.id })).s, 200);
  const l = await call('A', { action: 'list' });
  assert.equal(l.items.length, 2); assert.equal(l.used, 100);
});
await t('내려받기 링크 · 한글 이름', async () => {
  const r = await call('A', { action: 'download', id: file });
  assert.ok(verify(r.url, 'GET', {}));
  assert.match(new URL(r.url).searchParams.get('response-content-disposition'), /^attachment; filename\*=UTF-8''%EB/);
});
await t('남의 파일은 못 봐요', async () => {
  assert.equal((await call('B', { action: 'list' })).items.length, 0);
  for (const action of ['download', 'rename', 'remove', 'done']) assert.equal((await call('B', { action, id: file, name: 'x' })).s, 404, action);
  assert.equal((await call('B', { action: 'mkdir', name: 'x', parent: dir })).s, 404);
});
await t('이름 · 크기 · 용량 제한', async () => {
  assert.equal((await call('A', { action: 'rename', id: file, name: '  ' })).s, 400);
  assert.equal((await call('A', { action: 'rename', id: file, name: 'a/b' })).error, 'ext_locked');
  assert.equal((await call('A', { action: 'rename', id: file, name: 'a/b.pdf.exe' })).error, 'ext_locked');
  assert.equal((await call('A', { action: 'rename', id: file, name: 'a/b.PDF. ' })).s, 200);
  assert.equal((await call('A', { action: 'upload', name: 'big', size: drive.LIMIT.file + 1 })).s, 413);
  for (let i = 0; i < 10; i++) assert.equal((await call('C', { action: 'upload', name: 'f', size: drive.LIMIT.file })).s, 200);
  assert.equal((await call('C', { action: 'upload', name: 'f', size: drive.LIMIT.file })).error, 'drive_full');
});
await t('끝내지 못한 업로드는 1시간 뒤 정리', async () => {
  now += drive.LIMIT.stale + 1;
  assert.equal((await call('C', { action: 'list' })).used, 0);
});
await t('폴더 삭제는 안의 파일까지 · 링크가 살아 있을 때 다시 올린 파일도 정리', async () => {
  const r = await call('A', { action: 'upload', name: 'z', size: 5, parent: dir }); put(r, 5); await call('A', { action: 'done', id: r.id });
  assert.equal((await call('A', { action: 'remove', id: dir })).error, 'not_trashed');
  await call('A', { action: 'trash', id: dir });
  assert.equal((await call('A', { action: 'remove', id: dir })).n, 3);
  assert.equal(files.size, 0);
  put(r, 5);
  now += drive.LIMIT.putSec * 1000 + 1;
  await call('A', { action: 'list' });
  assert.equal(files.size, 0);
});
await t('휴지통 · 복원 · 비우기 · 30일 뒤 자동 삭제', async () => {
  const d = (await call('D', { action: 'mkdir', name: 'd' })).id;
  const r = await call('D', { action: 'upload', name: 'x.png', size: 3, parent: d }); put(r, 3); await call('D', { action: 'done', id: r.id });
  await call('D', { action: 'trash', id: d });
  assert.equal((await call('D', { action: 'download', id: r.id })).s, 400);
  assert.equal((await call('D', { action: 'preview', id: r.id })).s, 400);
  assert.equal((await call('D', { action: 'mkdir', name: 'y', parent: d })).s, 404);
  assert.equal((await call('D', { action: 'list' })).used, 3, '휴지통도 용량에 들어가요');
  await call('D', { action: 'restore', id: d });
  assert.equal((await call('D', { action: 'download', id: r.id })).s, 200);
  await call('D', { action: 'trash', id: r.id }); await call('D', { action: 'trash', id: d });
  assert.equal((await call('D', { action: 'restore', id: r.id })).moved, true, '폴더가 휴지통이면 내 드라이브로');
  assert.equal((await call('D', { action: 'empty' })).n, 1);
  assert.equal(files.size, 1);
  await call('D', { action: 'trash', id: r.id });
  now += drive.LIMIT.trashDays * 864e5 + 1;
  assert.equal((await call('D', { action: 'list' })).items.length, 0);
  assert.equal(files.size, 0);
});
const up = async (who, name, type) => { const r = await call(who, { action: 'upload', name, size: 1, type }); put(r, 1); await call(who, { action: 'done', id: r.id }); return r.id; };
await t('미리보기 형식 · SVG 는 이미지로만', async () => {
  const img = await call('E', { action: 'preview', id: await up('E', 'a.JPG', '') });
  assert.equal(img.kind, 'image'); assert.ok(verify(img.url, 'GET', {}));
  assert.equal(new URL(img.url).searchParams.get('response-content-type'), 'image/jpeg');
  const svg = await call('E', { action: 'preview', id: await up('E', 'a.svg', 'text/html') });
  assert.equal(svg.tab, false); assert.match(new URL(svg.url).searchParams.get('response-content-disposition'), /^attachment/);
  for (const [n, k] of [['v.mkv', 'video'], ['v.mp4', 'video'], ['s.m4a', 'audio'], ['t.txt', 'text'], ['d.doc', 'doc'], ['d.docx', 'doc']]) assert.equal((await call('E', { action: 'preview', id: await up('E', n) })).kind, k, n);
  assert.equal((await call('E', { action: 'preview', id: await up('E', 'x.exe') })).error, 'no_preview');
});
await db.ref('usernames').set({ alice: 'F', bobby: 'G', child: 'K' });
await db.ref('users/F/username').set('alice');
await db.ref('minors/K').set({ status: 'approved', birth: '2020-01-01' });
await t('공유 링크: 로그인 없이 열기 · 기간 · 끊기 · 휴지통', async () => {
  const id = await up('F', 'p.png');
  assert.equal((await call('N', { action: 'link', id: await up('N', 'n.txt') })).error, 'email_unverified');
  const l = await call('F', { action: 'link', id, days: 1 });
  const o = await call('', { action: 'open', token: l.token });
  assert.equal(o.name, 'p.png'); assert.ok(verify(o.url, 'GET', {})); assert.equal(o.view.kind, 'image');
  await call('F', { action: 'trash', id });
  assert.equal((await call('', { action: 'open', token: l.token })).s, 404);
  await call('F', { action: 'restore', id });
  for (let i = 1; i < drive.LIMIT.linkOpens; i++) await call('', { action: 'open', token: l.token });
  assert.equal((await call('', { action: 'open', token: l.token })).s, 429);
  now += 864e5 + 1;
  assert.equal((await call('', { action: 'open', token: l.token })).s, 404);
  const l2 = await call('F', { action: 'link', id });
  await call('F', { action: 'unlink', id });
  assert.equal((await call('', { action: 'open', token: l2.token })).s, 404);
  assert.equal((await call('', { action: 'open', token: '../x' })).s, 404);
});
await t('PAL 아이디 공유 · 빼기 · 차단 · 어린이', async () => {
  const id = await up('F', 'h.txt');
  assert.equal((await call('F', { action: 'share', id, to: 'child' })).error, 'cannot_share');
  assert.equal((await call('F', { action: 'share', id, to: 'nobody' })).error, 'cannot_share');
  assert.equal((await call('F', { action: 'share', id, to: 'bobby@ramalok.kr' })).s, 200);
  assert.equal((await call('G', { action: 'inbox' })).items[0].from, 'alice');
  assert.equal((await call('G', { action: 'download', id, shared: true })).s, 200);
  assert.equal((await call('H', { action: 'download', id, shared: true })).s, 404);
  for (const action of ['rename', 'trash', 'remove', 'share']) assert.equal((await call('G', { action, id, name: 'x', to: 'alice' })).s, 404, action);
  await call('F', { action: 'unshare', id, toUid: 'G' });
  assert.equal((await call('G', { action: 'download', id, shared: true })).s, 404);
  await call('F', { action: 'share', id, to: 'bobby' });
  await call('G', { action: 'leave', id, block: true });
  assert.equal((await call('G', { action: 'inbox' })).items.length, 0);
  assert.equal((await call('F', { action: 'share', id, to: 'bobby' })).error, 'cannot_share');
});
await t('계정 병합 · 삭제해도 저장소와 공유가 정리돼요', async () => {
  await db.ref('paldrive/users/G/blocked').remove();
  for (const k of [...files.keys()]) if (!k.startsWith('paldrive/F/')) files.delete(k);
  const id = await up('F', 'm.txt'); await call('F', { action: 'share', id, to: 'bobby' });
  const l = await call('F', { action: 'link', id });
  await drive.moveDrive(db, 'F', 'M');
  assert.equal((await call('F', { action: 'list' })).items.length, 0);
  assert.equal((await call('', { action: 'open', token: l.token })).s, 200);
  const d = await call('G', { action: 'download', id, shared: true });
  assert.ok(files.has(keyOf(d.url)), '저장소 위치는 그대로');
  await drive.closeDrive(db, env, 'M', doFetch, () => now);
  assert.equal(files.size, 0);
  assert.equal((await db.ref(`paldrive/links/${l.token}`).get()).val(), null);
  assert.equal((await call('G', { action: 'inbox' })).items.length, 0);
});
const full = async (who, name, body, size) => { const n = size || body.length; const r = await call(who, { action: 'upload', name, size: n }); if (r.s !== 200) return r; put(r, n, body); return { ...(await call(who, { action: 'done', id: r.id })), id: r.id }; };
const bytes = (...a) => { const b = new Uint8Array(64); b.set(a); return b; };
const EXE = bytes(0x4d, 0x5a, 0x90);
await t('exe · apk · zip · 7z 는 올라가고, 실행 형식만 내려받을 때 한 번 경고', async () => {
  for (const [name, body, warns] of [['setup.exe', EXE, 1], ['app.apk', bytes(0x50, 0x4b, 3, 4), 1], ['a.zip', bytes(0x50, 0x4b, 3, 4), 0], ['a.7z', bytes(0x37, 0x7a, 0xbc, 0xaf), 0], ['noext', bytes(1), 0], ['mz.txt', new TextEncoder().encode('MZ is a text that starts with letters'), 0]]) {
    const u = await full('P', name, body); assert.equal(u.s, 200, name);
    const d = await call('P', { action: 'download', id: u.id });
    assert.equal((d.warn || []).length, warns, name); assert.equal(!d.url, !!warns, name);
    const d2 = await call('P', { action: 'download', id: u.id, ack: true });
    assert.ok(d2.url && verify(d2.url, 'GET', {}), name); assert.ok(new URL(d2.url).searchParams.get('generation'), '검사한 버전에 고정');
  }
});
await t('차단: 목록 · 위장 실행 파일 · EICAR · VirusTotal', async () => {
  for (const n of ['x.scr', 'x.VBS', 'x.lnk. ']) assert.equal((await call('P', { action: 'upload', name: n, size: 1 })).error, 'blocked', n);
  const before = files.size;
  assert.equal((await full('P', 'photo.jpg', EXE)).error, 'blocked');
  assert.equal((await full('P', 'e.txt', new TextEncoder().encode('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'))).error, 'blocked');
  env.VIRUSTOTAL_API_KEY = 'k'; vtBad = 5;
  assert.equal((await full('P', 'v.zip', bytes(1))).error, 'blocked');
  vtBad = 0; delete env.VIRUSTOTAL_API_KEY;
  assert.equal(files.size, before, '차단한 파일은 저장소에 남지 않아요');
});
await t('관리자만 정책을 바꿔요 · 바꾸면 이미 올린 파일에도 적용', async () => {
  assert.equal((await call('P', { action: 'setPolicy', policy: {} })).s, 403);
  await db.ref('admins/Z').set(true);
  const u = await full('P', 'keep.zip', bytes(1));
  const r = await call('Z', { action: 'setPolicy', policy: { block: 'zip, .scr', warn: '', fileMB: 9999, totalGB: 2, warnMB: 10 } });
  const { block, warn, warnMB, fileMB, totalGB } = r.policy;
  assert.deepEqual({ block, warn, warnMB, fileMB, totalGB }, { block: ['zip', 'scr'], warn: [], warnMB: 10, fileMB: 500, totalGB: 2 });
  assert.equal((await call('P', { action: 'download', id: u.id, ack: true })).error, 'blocked');
  assert.deepEqual((await call('P', { action: 'list' })).warn, []);
  await db.ref('paldrive/config').remove();
  for (const k of [...files.keys()]) if (k.startsWith('paldrive/P/')) files.delete(k);
});
await t('관리자 권한 · 재로그인 · 등급', async () => {
  for (const action of ['adminMe', 'policy', 'adminStats', 'adminFind', 'adminWipe', 'adminLog']) assert.equal((await call('P', { action })).s, 403, action);
  await db.ref('admins').update({ Old: true, V: true, S: true });
  await db.ref('adminRoles/V').set({ grade: 'viewer' });
  await db.ref('adminRoles/S').set({ grade: 'support' });
  assert.equal((await call('V', { action: 'policy' })).s, 403);
  assert.equal((await call('S', { action: 'setPolicy', policy: {} })).s, 403);
  assert.equal((await call('Old', { action: 'setPolicy', policy: {} })).error, 'reauth_required');
  assert.equal((await call('Old', { action: 'policy' })).s, 200);
  assert.equal((await call('S', { action: 'adminFind', q: 'Z' })).error, 'protected_admin');
  assert.equal((await call('Z', { action: 'adminMe' })).me.grade, 'owner');
});
await t('기능 끄기 · 점검 · VirusTotal 방식과 한도', async () => {
  const set = (policy) => call('Z', { action: 'setPolicy', policy });
  const a = await full('Q', 'a.png', bytes(1)); const l = await call('Q', { action: 'link', id: a.id });
  await set({ shareLink: false, preview: false, upload: false });
  for (const body of [{ action: 'link', id: a.id }, { action: 'preview', id: a.id }, { action: 'upload', name: 'b.txt', size: 1 }]) assert.equal((await call('Q', body)).error, 'feature_off', body.action);
  assert.equal((await call('', { action: 'open', token: l.token })).s, 404);
  await set({ shareLink: true, preview: true, upload: true, service: false, notice: '점검' });
  assert.equal((await call('Q', { action: 'list' })).message, '점검');
  assert.equal((await call('Z', { action: 'list' })).s, 200);
  env.VIRUSTOTAL_API_KEY = 'k'; vtBad = 0;
  await set({ service: true, notice: '', vtMode: 'risky' });
  let n = vtCalls; await full('Q', 'p.png', bytes(1)); assert.equal(vtCalls, n, '사진은 조회하지 않음');
  await full('Q', 'p.zip', bytes(1)); assert.equal(vtCalls, n + 1);
  await db.ref('paldrive/stats/vt').remove();
  await set({ vtMode: 'all', vtDaily: 1, vtFail: 'warn' });
  await full('Q', 'q.png', bytes(1));
  const over = await full('Q', 'r.png', bytes(1));
  assert.match((await call('Q', { action: 'download', id: over.id })).warn[0], /검사를 하지 못한/);
  delete env.VIRUSTOTAL_API_KEY;
});
await t('사용자 제한 · 파일 삭제 · 링크 끊기 · 기록', async () => {
  await db.ref('paldrive/config').remove();
  const a = await full('Q', 's.png', bytes(1)); const l = await call('Q', { action: 'link', id: a.id });
  const f = await call('Z', { action: 'adminFind', q: 'Q' });
  assert.equal(f.user.uid, 'Q'); assert.ok(f.files.some((x) => x.name === 's.png')); assert.ok(!('url' in f.files[0]));
  await call('Z', { action: 'adminSetUser', uid: 'Q', status: 'readonly', totalGB: 3 });
  assert.equal((await call('Q', { action: 'mkdir', name: 'x' })).error, 'readonly');
  assert.equal((await call('Q', { action: 'list' })).limit, 3 * 1024 ** 3);
  await call('Z', { action: 'adminSetUser', uid: 'Q', status: 'blocked' });
  assert.equal((await call('Q', { action: 'list' })).error, 'suspended');
  assert.equal((await call('', { action: 'open', token: l.token })).s, 404);
  await call('Z', { action: 'adminSetUser', uid: 'Q', status: 'ok' });
  assert.ok((await call('Z', { action: 'adminLinks' })).items.some((x) => x.token === l.token));
  await call('Z', { action: 'adminRevokeLink', token: l.token });
  assert.equal((await call('', { action: 'open', token: l.token })).s, 404);
  assert.equal((await call('Z', { action: 'adminDeleteFile', uid: 'Q', id: a.id })).n, 1);
  assert.equal((await call('Z', { action: 'adminWipe', uid: 'Q' })).error, 'confirm_required');
  await call('Z', { action: 'adminWipe', uid: 'Q', confirm: '삭제' });
  assert.equal((await db.ref('paldrive/users/Q').get()).val(), null);
  assert.ok((await call('Z', { action: 'adminStats' })).users >= 0);
  for (const k of [...files.keys()]) files.delete(k);
});
await t('기존 주소 이동 설정: 공개 읽기 · 관리자만 변경', async () => {
  let r = await call('', { action: 'siteRedirects' });
  assert.equal(r.rules.drive.mode, 'auto'); assert.equal(r.rules.drive.pages.admin, false);
  assert.equal((await call('P', { action: 'setRedirects', rules: {} })).s, 403);
  await call('Z', { action: 'setRedirects', rules: { mail: { mode: 'off', from: { m: false } }, drive: { mode: 'evil' } } });
  r = await call('', { action: 'siteRedirects' });
  assert.equal(r.rules.mail.mode, 'off'); assert.equal(r.rules.mail.from.m, false); assert.equal(r.rules.drive.mode, 'auto');
});
await t('자녀 보호: 기본 · 차단 · 부분 허용', async () => {
  const set = (v) => db.ref('paldrive/guardian/K').set(v);
  await db.ref('minors/K').set({ status: 'approved', birth: '2015-01-01' });
  await db.ref('usernames').update({ pal_q: 'Q', pal_k: 'K' }); await db.ref('users/K/username').set('pal_k'); await db.ref('users/Q/username').set('pal_q');
  const a = await full('K', 'a.png', bytes(1));
  assert.equal((await call('K', { action: 'link', id: a.id })).error, 'share_minor');
  await set({ mode: 'block' });
  assert.equal((await call('K', { action: 'list' })).error, 'guardian_blocked');
  await set({ mode: 'partial', upload: true, download: false, types: { video: false }, shareIn: true, friends: ['pal_q'], fileMB: 1 });
  assert.equal((await call('K', { action: 'download', id: a.id })).error, 'guardian_limited');
  assert.equal((await call('K', { action: 'upload', name: 'm.mp4', size: 1 })).error, 'guardian_limited');
  assert.equal((await call('K', { action: 'upload', name: 'b.png', size: 2 * 1024 * 1024 })).error, 'file_too_big');
  const q = await full('Q', 'q.png', bytes(1));
  assert.equal((await call('Q', { action: 'share', id: q.id, to: 'pal_k' })).s, 200);
  assert.equal((await call('K', { action: 'inbox' })).items.length, 1);
  await set({ mode: 'partial', shareIn: true, friends: [] });
  assert.equal((await call('K', { action: 'inbox' })).items.length, 0);
  assert.equal((await call('Q', { action: 'share', id: q.id, to: 'pal_k' })).error, 'cannot_share');
  await set({ mode: 'allow' });
  assert.equal((await call('K', { action: 'link', id: a.id })).s, 200);
  await db.ref('minors/K').remove();
  await drive.closeDrive(db, env, 'K', doFetch, () => now); await drive.closeDrive(db, env, 'Q', doFetch, () => now);
  for (const k of [...files.keys()]) files.delete(k);
});
await t('옮기기: 폴더 안으로 · 자기 안으로는 안 됨 · 남의 폴더 안 됨', async () => {
  const d1 = (await call('M', { action: 'mkdir', name: '하나' })).id, d2 = (await call('M', { action: 'mkdir', name: '둘', parent: d1 })).id, other = (await call('O', { action: 'mkdir', name: 'x' })).id;
  const r = await call('M', { action: 'upload', name: 'a.txt', size: 1 }); put(r, 1); await call('M', { action: 'done', id: r.id });
  assert.equal((await call('M', { action: 'move', id: r.id, parent: d2 })).s, 200);
  assert.equal((await call('M', { action: 'list' })).items.find((i) => i.id === r.id).parent, d2);
  assert.equal((await call('M', { action: 'move', id: d1, parent: d2 })).error, 'bad_parent');
  assert.equal((await call('M', { action: 'move', id: r.id, parent: other })).s, 404);
  assert.equal((await call('O', { action: 'move', id: r.id, parent: '' })).s, 404);
});
await t('데스크톱: 바뀐 표시(rev) · 고친 파일로 바꾸면 공유 링크가 이어지고 예전 것은 휴지통', async () => {
  const rev = async () => (await call('M', { action: 'rev' })).rev; const r0 = await rev(); assert.ok(r0); assert.equal(await rev(), r0);
  const old = (await call('M', { action: 'list' })).items.find((i) => i.name === 'a.txt').id, k = await call('M', { action: 'link', id: old }); assert.equal(k.s, 200);
  const r = await call('M', { action: 'upload', name: 'a.txt', size: 2, replace: old }); put(r, 2); assert.equal((await call('M', { action: 'done', id: r.id })).s, 200);
  assert.notEqual(await rev(), r0); const l = (await call('M', { action: 'list' })).items;
  assert.ok(l.find((i) => i.id === old).trashedAt); assert.ok(!l.find((i) => i.id === r.id).trashedAt); assert.ok(l.find((i) => i.id === r.id).link && !l.find((i) => i.id === old).link);
  assert.equal(Object.values((await db.ref('paldrive/links').get()).val()).filter((x) => x.uid === 'M')[0].id, r.id);
  assert.equal((await call('O', { action: 'upload', name: 'a.txt', size: 2, replace: old })).s, 404);
});
await t('관리자는 크기 · 용량 제한이 없고, 차단 확장자는 그대로', async () => {
  await db.ref('admins/Big').set(true); const l = await call('Big', { action: 'list' }); assert.equal(l.limit, null); assert.equal(l.fileLimit, null); assert.equal(l.unlimited, true);
  for (let i = 0; i < 12; i++) assert.equal((await call('Big', { action: 'upload', name: 'f.iso', size: 50 * 2 ** 30 })).s, 200);
  assert.equal((await call('Big', { action: 'upload', name: 'x.scr', size: 1 })).s, 403); await db.ref('admins/Big').remove();
  assert.equal((await call('Big', { action: 'upload', name: 'f', size: 1 })).ok, undefined, '관리자에서 빠지면 다시 제한');
});
await t('미리보기 종류', () => { for (const [n, k] of [['a.hwp', 'doc'], ['a.docx', 'doc'], ['mcp.json', 'text'], ['a.mcpb', 'zip'], ['a.zip', 'zip'], ['a.bat', 'text'], ['a.exe', undefined]]) assert.equal((drive.viewOf({ name: n }) || {}).kind, k, n); });
await drive.closeDrive(db, env, 'M', doFetch, () => now); await drive.closeDrive(db, env, 'O', doFetch, () => now); await drive.closeDrive(db, env, 'Big', doFetch, () => now); files.clear();
await t('탈퇴하면 파일과 목록을 지워요', async () => {
  const r = await call('A', { action: 'upload', name: 'q', size: 1 }); put(r, 1);
  await drive.closeDrive(db, env, 'A', doFetch, () => now);
  assert.equal(files.size, 0); assert.equal((await db.ref('paldrive/users/A').get()).val(), null);
});
console.log(`PAL Drive 테스트 ${n}개 통과`);
