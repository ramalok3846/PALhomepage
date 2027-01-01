// 동기화 시험: 진짜 서버 코드(가짜 저장소) + 리눅스용 시험 빌드
//   cargo build --features dev && node apps/pal-drive-desktop/tests/sync.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { start } from '../../../scripts/paldrive-dev.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const exe = process.env.PALDRIVE_EXE || path.join(here, '../target/debug/pal-drive');
const s = await start(8791), site = 'http://localhost:8791', tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-'));
const A = path.join(tmp, 'A'), B = path.join(tmp, 'B');
const run = (dir, uid = 'me') => new Promise((ok, no) => { const c = spawn(exe, ['refresh-' + uid, uid, dir], { env: { ...process.env, PALDRIVE_SITE: site } }); let o = ''; c.stdout.on('data', (d) => o += d); c.stderr.on('data', (d) => o += d); c.on('close', (code) => code ? no(new Error(`exit ${code}\n${o}`)) : ok(o)); });
const both = async () => { const a = await run(A); const b = await run(B); return a + '---\n' + b; };
const call = async (action, body = {}, uid = 'me') => (await fetch(site + '/api/paldrive', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + uid }, body: JSON.stringify({ action, ...body }) })).json();
const put = (d, p, t) => { const f = path.join(d, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); const old = new Date(Date.now() - 5000 - Math.random() * 1e6); fs.utimesSync(f, old, old); };
const tree = (d, p = '') => fs.readdirSync(path.join(d, p), { withFileTypes: true }).filter((x) => x.name !== '.paldrive').flatMap((x) => x.isDirectory() ? [p + x.name + '/', ...tree(d, p + x.name + '/')] : [p + x.name + '=' + fs.readFileSync(path.join(d, p + x.name), 'utf8').slice(0, 40)]).sort();
const live = async (uid) => (await call('list', {}, uid)).items.filter((i) => !i.trashedAt);
const id = async (name) => (await live()).find((i) => i.name === name).id;
let n = 0; const t = async (name, f) => { try { await f(); n++; console.log('PASS', name); } catch (e) { console.error('FAIL', name, '\n', e.message); process.exitCode = 1; } };

await t('올리고 받기 (폴더 · 한글 · 빈 폴더 · 빈 파일)', async () => {
  put(A, '문서/보고서.txt', '하나'); put(A, 'a.txt', 'A'); put(A, '빈파일.txt', ''); fs.mkdirSync(path.join(A, '빈폴더')); await both();
  assert.deepEqual(tree(B), tree(A)); assert.ok(tree(B).includes('문서/보고서.txt=하나') && tree(B).includes('빈폴더/'));
});
await t('바뀐 것이 없으면 다시 올리지 않음', async () => { const p = s.stat.puts; await both(); assert.equal(s.stat.puts, p); });
await t('고치면 같은 파일이 새 내용으로 (사본이 늘지 않음)', async () => { put(B, 'a.txt', 'A2'); await run(B); await run(A); assert.ok(tree(A).includes('a.txt=A2')); assert.equal((await live()).filter((i) => i.name === 'a.txt').length, 1); });
await t('시각만 바뀐 파일은 올리지 않음', async () => { const p = s.stat.puts; put(A, 'a.txt', 'A2'); await run(A); assert.equal(s.stat.puts, p); });
await t('이름 바꾸기 · 옮기기 · 폴더 이름 바꾸기는 다시 올리지 않음', async () => {
  const p = s.stat.puts, was = await id('보고서.txt'); fs.renameSync(path.join(A, '문서'), path.join(A, '서류')); await run(A); fs.renameSync(path.join(A, 'a.txt'), path.join(A, '서류/b.txt')); await both();
  assert.equal(s.stat.puts, p); assert.equal(await id('보고서.txt'), was); assert.deepEqual(tree(B), tree(A)); assert.ok(tree(B).includes('서류/b.txt=A2'));
});
await t('웹에서 이름 바꾸고 옮기면 이 PC 에서도', async () => { await call('rename', { id: await id('b.txt'), name: 'c.txt' }); await call('move', { id: await id('c.txt'), parent: '' }); await both(); assert.ok(tree(A).includes('c.txt=A2')); assert.deepEqual(tree(B), tree(A)); });
await t('웹에서 서로 이름을 바꿔도 내용이 섞이지 않음', async () => {
  put(A, 'x.txt', 'X'); put(A, 'y.txt', 'Y'); await both(); const x = await id('x.txt'), y = await id('y.txt');
  await call('rename', { id: x, name: 'z.txt' }); await call('rename', { id: y, name: 'x.txt' }); await call('rename', { id: x, name: 'y.txt' }); await both();
  for (const d of [A, B]) assert.ok(tree(d).includes('x.txt=Y') && tree(d).includes('y.txt=X'), tree(d).join());
});
await t('이 PC 에서 지우면 휴지통으로, 되살리면 돌아옴', async () => {
  const i = await id('x.txt'); fs.rmSync(path.join(A, 'x.txt')); await both(); assert.ok(!tree(B).some((f) => f.startsWith('x.txt'))); assert.ok((await call('list')).items.find((f) => f.id === i).trashedAt);
  await call('restore', { id: i }); await both(); assert.ok(tree(A).includes('x.txt=Y') && tree(B).includes('x.txt=Y'));
});
await t('웹에서 폴더를 지우면 이 PC 것은 보관함으로', async () => { await call('trash', { id: await id('서류') }); await both(); for (const d of [A, B]) assert.ok(!tree(d).some((f) => f.startsWith('서류'))); assert.ok(fs.readdirSync(path.join(A, '.paldrive/removed')).length); });
await t('둘 다 고치면 둘 다 남김', async () => {
  put(A, 'c.txt', 'from A'); put(B, 'c.txt', 'from B!'); await run(A); await run(B); await both();
  for (const d of [A, B]) { const c = tree(d).filter((f) => f.startsWith('c')).join(); assert.ok(c.includes('from A') && c.includes('from B!'), c); } assert.deepEqual(tree(B), tree(A));
});
await t('한쪽에서 지우고 한쪽에서 고치면 고친 것이 남음', async () => { await call('trash', { id: await id('y.txt') }); put(A, 'y.txt', 'keep me'); await both(); assert.ok(tree(B).includes('y.txt=keep me')); });
await t('웹에서 지운 폴더에 이 PC 에서 새 파일을 넣었으면 살림', async () => { put(A, 'dir/one.txt', '1'); await both(); await call('trash', { id: await id('dir') }); put(A, 'dir/two.txt', '2'); await both(); assert.ok(tree(B).includes('dir/two.txt=2')); assert.ok(!tree(B).includes('dir/one.txt=1')); });
await t('같은 이름 · Windows 에 안 되는 이름', async () => {
  const up = async (name, text) => { const u = await call('upload', { name, size: text.length, parent: '' }); await fetch(u.url, { method: 'PUT', body: text, headers: u.headers || {} }); return call('done', { id: u.id }); };
  await up('dup.txt', 'one'); await up('dup.txt', 'two'); await up('CON.txt', 'con'); await both();
  const a = tree(A); assert.ok(a.some((f) => f.startsWith('dup.txt=')) && a.some((f) => f.startsWith('dup (2).txt=')), a.join()); assert.ok(a.includes('_CON.txt=con'), a.join());
  const k = (await live()).length; await both(); assert.equal((await live()).length, k); assert.ok((await live()).some((f) => f.name === 'CON.txt'));
});
await t('막힌 확장자 · 임시 파일은 올리지 않고 알려 줌', async () => { const b = (await call('list')).block[0]; put(A, 'bad.' + b, 'x'); put(A, '~$tmp.docx', 'x'); const o = await run(A); assert.match(o, new RegExp(`PROBLEM bad\\.${b}`)); assert.ok(!(await live()).some((i) => /^bad|^~/.test(i.name))); fs.rmSync(path.join(A, 'bad.' + b)); });
await t('폴더가 통째로 없어져도 드라이브는 그대로, 다시 받음', async () => { const k = (await live()).length; fs.rmSync(B, { recursive: true }); await run(B); assert.equal((await live()).length, k); assert.deepEqual(tree(B), tree(A).filter((f) => !f.startsWith('~$'))); });
await t('다른 계정으로 쓰던 폴더의 상태는 쓰지 않음', async () => { const C = path.join(tmp, 'C'); await run(C); const k = (await live()).length; await run(C, 'alice'); assert.equal((await live()).length, k); });
await t('관리자는 10MB 넘는 파일도', async () => { const C = path.join(tmp, 'adm'); put(C, 'big.txt', 'a'.repeat(30 << 20)); const o = await run(C, 'admin'); assert.ok(!/PROBLEM/.test(o), o); assert.equal((await live('admin'))[0].size, 30 << 20); });
console.log(n, 'passed'); fs.rmSync(tmp, { recursive: true }); await s.close();
