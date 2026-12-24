// PAL Drive 서버 테스트: node scripts/paldrive-test.mjs
import { createRequire } from 'module';
import assert from 'assert/strict';
import { generateKeyPairSync, createVerify, createHash } from 'crypto';
import { fakeDb } from './palmail-fake-db.mjs';
const require = createRequire(import.meta.url);
const drive = require('../lib/paldrive-core.js');

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const env = { FIREBASE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: 'svc@p.iam.gserviceaccount.com', FIREBASE_PRIVATE_KEY: privateKey, FIREBASE_STORAGE_BUCKET: 'b' };
const db = fakeDb(), files = new Map();
let now = Date.parse('2026-12-24T03:00:00Z');
const admin = () => ({ database: () => db, auth: () => ({ verifyIdToken: async (t) => ({ uid: t }) }) });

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
const doFetch = async (url, o) => {
  assert.ok(verify(url, o.method, {}), 'signature ' + o.method);
  const k = keyOf(url);
  if (o.method === 'DELETE') return { ok: files.delete(k), status: 404, headers: new Headers() };
  return files.has(k) ? { ok: true, status: 200, headers: new Headers({ 'content-length': String(files.get(k)) }) } : { ok: false, status: 404, headers: new Headers() };
};
const handler = drive.createHandler(admin, () => env, () => now, { fetch: doFetch });
const call = (uid, body) => new Promise((done) => {
  const res = { c: 200, setHeader() {}, status(c) { this.c = c; return this; }, json(b) { done({ s: this.c, ...b }); } };
  handler({ method: 'POST', headers: uid ? { authorization: 'Bearer ' + uid } : {}, body }, res);
});
const put = (r, n) => { assert.ok(verify(r.url, 'PUT', r.headers), 'put signature'); files.set(keyOf(r.url), n); };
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
  assert.equal((await call('A', { action: 'rename', id: file, name: 'a/b' })).s, 200);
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
await t('미리보기는 사진 · PDF 만', async () => {
  const up = async (name, type) => { const r = await call('E', { action: 'upload', name, size: 1, type }); put(r, 1); await call('E', { action: 'done', id: r.id }); return r.id; };
  const img = await call('E', { action: 'preview', id: await up('a.JPG', '') });
  assert.equal(img.type, 'image/jpeg'); assert.ok(verify(img.url, 'GET', {}));
  assert.equal(new URL(img.url).searchParams.get('response-content-type'), 'image/jpeg');
  for (const [n, ty] of [['a.svg', 'image/svg+xml'], ['a.html', 'text/html']]) assert.equal((await call('E', { action: 'preview', id: await up(n, ty) })).error, 'no_preview');
  for (const k of [...files.keys()]) files.delete(k);
});
await t('탈퇴하면 파일과 목록을 지워요', async () => {
  const r = await call('A', { action: 'upload', name: 'q', size: 1 }); put(r, 1);
  await drive.closeDrive(db, env, 'A', doFetch, () => now);
  assert.equal(files.size, 0); assert.equal((await db.ref('paldrive/users/A').get()).val(), null);
});
console.log(`PAL Drive 테스트 ${n}개 통과`);
