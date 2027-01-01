// 동기화 시험: 진짜 서버 코드(가짜 저장소) + 리눅스용 시험 빌드
//   cargo build --features dev && node apps/pal-drive-desktop/tests/sync.mjs
//   Windows 에서 PALDRIVE_CLOUD=1 이면 "열 때만 받기"까지 시험해요 (GitHub Actions 의 windows 작업)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { start } from '../../../scripts/paldrive-dev.mjs';

import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
const here = path.dirname(fileURLToPath(import.meta.url)), CLOUD = !!process.env.PALDRIVE_CLOUD;
const exe = process.env.PALDRIVE_EXE || path.join(here, '../target/debug/pal-drive');
const s = await start(8791), site = 'http://localhost:8791', tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-'));
const A = path.join(tmp, 'A'), B = path.join(tmp, 'B');
const procs = new Map(); // 폴더마다 앱 하나를 계속 켜 둬요 (열 때 내용을 받아 주려면 켜져 있어야 해요)
const old = new Set(); // 이 폴더는 예전 버전(모두 받기)처럼
const open = (dir, uid) => { const c = spawn(exe, ['serve', 'refresh-' + uid, uid, dir], { env: { ...process.env, PALDRIVE_SITE: site, ...(old.has(dir) ? { PALDRIVE_CLOUD: undefined } : {}) } }); const p = { c, o: '', wait: null, uid }; const on = (d) => { p.o += d; if (p.wait && /^END\r?$/m.test(p.o)) { const w = p.wait; p.wait = null; w.ok(p.o.replace(/END\r?\n/, '')); } }; c.stdout.on('data', on); c.stderr.on('data', on); c.on('close', (k) => { procs.delete(dir); if (p.wait) p.wait.no(new Error(`exit ${k}\n${p.o}`)); }); procs.set(dir, p); return p; };
const stop = (dir) => new Promise((ok) => { const p = procs.get(dir); if (!p) return ok(); p.c.on('close', ok); p.c.stdin.end('quit\n'); });
const run = async (dir, uid = 'me', cmd = 'go') => { if (procs.has(dir) && procs.get(dir).uid !== uid) await stop(dir); const p = procs.get(dir) || open(dir, uid); p.o = ''; const o = await new Promise((ok, no) => { p.wait = { ok, no }; p.c.stdin.write(cmd + '\n'); }); if (/^ERR/m.test(o)) throw new Error(o); return o; };
const both = async () => { const a = await run(A); const b = await run(B); return a + '---\n' + b; };
const call = async (action, body = {}, uid = 'me') => (await fetch(site + '/api/paldrive', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + uid }, body: JSON.stringify({ action, ...body }) })).json();
const put = (d, p, t) => { const f = path.join(d, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); const old = new Date(Date.now() - 5000 - Math.random() * 1e6); fs.utimesSync(f, old, old); };
const tree = async (d, p = '') => (await Promise.all(fs.readdirSync(path.join(d, p), { withFileTypes: true }).filter((x) => x.name !== '.paldrive').map(async (x) => x.isDirectory() ? [p + x.name + '/', ...await tree(d, p + x.name + '/')] : [p + x.name + '=' + (await fs.promises.readFile(path.join(d, p + x.name), 'utf8')).slice(0, 40)]))).flat().sort();
const live = async (uid) => (await call('list', {}, uid)).items.filter((i) => !i.trashedAt);
const id = async (name) => (await live()).find((i) => i.name === name).id;
let n = 0; const t = async (name, f) => { try { await f(); n++; console.log('PASS', name); } catch (e) { console.error('FAIL', name, '\n', e.message); process.exitCode = 1; } };

await t('올리고 받기 (폴더 · 한글 · 빈 폴더 · 빈 파일)', async () => {
  put(A, '문서/보고서.txt', '하나'); put(A, 'a.txt', 'A'); put(A, '빈파일.txt', ''); fs.mkdirSync(path.join(A, '빈폴더')); await both();
  assert.deepEqual(await tree(B), await tree(A)); assert.ok((await tree(B)).includes('문서/보고서.txt=하나') && (await tree(B)).includes('빈폴더/'));
});
await t('바뀐 것이 없으면 다시 올리지 않음', async () => { const p = s.stat.puts; await both(); assert.equal(s.stat.puts, p); });
await t('고치면 같은 파일이 새 내용으로 (사본이 늘지 않음)', async () => { put(B, 'a.txt', 'A2'); await run(B); await run(A); assert.ok((await tree(A)).includes('a.txt=A2')); assert.equal((await live()).filter((i) => i.name === 'a.txt').length, 1); });
await t('시각만 바뀐 파일은 올리지 않음', async () => { const p = s.stat.puts; put(A, 'a.txt', 'A2'); await run(A); assert.equal(s.stat.puts, p); });
await t('이름 바꾸기 · 옮기기 · 폴더 이름 바꾸기는 다시 올리지 않음', async () => {
  const p = s.stat.puts, was = await id('보고서.txt'); fs.renameSync(path.join(A, '문서'), path.join(A, '서류')); await run(A); fs.renameSync(path.join(A, 'a.txt'), path.join(A, '서류/b.txt')); await both();
  assert.equal(s.stat.puts, p); assert.equal(await id('보고서.txt'), was); assert.deepEqual(await tree(B), await tree(A)); assert.ok((await tree(B)).includes('서류/b.txt=A2'));
});
await t('웹에서 이름 바꾸고 옮기면 이 PC 에서도', async () => { await call('rename', { id: await id('b.txt'), name: 'c.txt' }); await call('move', { id: await id('c.txt'), parent: '' }); await both(); assert.ok((await tree(A)).includes('c.txt=A2')); assert.deepEqual(await tree(B), await tree(A)); });
await t('웹에서 서로 이름을 바꿔도 내용이 섞이지 않음', async () => {
  put(A, 'x.txt', 'X'); put(A, 'y.txt', 'Y'); await both(); const x = await id('x.txt'), y = await id('y.txt');
  await call('rename', { id: x, name: 'z.txt' }); await call('rename', { id: y, name: 'x.txt' }); await call('rename', { id: x, name: 'y.txt' }); await both();
  for (const d of [A, B]) assert.ok((await tree(d)).includes('x.txt=Y') && (await tree(d)).includes('y.txt=X'), (await tree(d)).join());
});
await t('이 PC 에서 지우면 휴지통으로, 되살리면 돌아옴', async () => {
  const i = await id('x.txt'); fs.rmSync(path.join(A, 'x.txt')); await both(); assert.ok(!(await tree(B)).some((f) => f.startsWith('x.txt'))); assert.ok((await call('list')).items.find((f) => f.id === i).trashedAt);
  await call('restore', { id: i }); await both(); assert.ok((await tree(A)).includes('x.txt=Y') && (await tree(B)).includes('x.txt=Y'));
});
await t('웹에서 폴더를 지우면 이 PC 것은 보관함으로', async () => { await call('trash', { id: await id('서류') }); await both(); for (const d of [A, B]) assert.ok(!(await tree(d)).some((f) => f.startsWith('서류'))); assert.ok(fs.readdirSync(path.join(A, '.paldrive/removed')).length); });
await t('둘 다 고치면 둘 다 남김', async () => {
  put(A, 'c.txt', 'from A'); put(B, 'c.txt', 'from B!'); await run(A); await run(B); await both();
  for (const d of [A, B]) { const c = (await tree(d)).filter((f) => f.startsWith('c')).join(); assert.ok(c.includes('from A') && c.includes('from B!'), c); } assert.deepEqual(await tree(B), await tree(A));
});
await t('한쪽에서 지우고 한쪽에서 고치면 고친 것이 남음', async () => { await call('trash', { id: await id('y.txt') }); put(A, 'y.txt', 'keep me'); await both(); assert.ok((await tree(B)).includes('y.txt=keep me')); });
await t('웹에서 지운 폴더에 이 PC 에서 새 파일을 넣었으면 살림', async () => { put(A, 'dir/one.txt', '1'); await both(); await call('trash', { id: await id('dir') }); put(A, 'dir/two.txt', '2'); await both(); assert.ok((await tree(B)).includes('dir/two.txt=2')); assert.ok(!(await tree(B)).includes('dir/one.txt=1')); });
await t('같은 이름 · Windows 에 안 되는 이름', async () => {
  const up = async (name, text) => { const u = await call('upload', { name, size: text.length, parent: '' }); await fetch(u.url, { method: 'PUT', body: text, headers: u.headers || {} }); return call('done', { id: u.id }); };
  await up('dup.txt', 'one'); await up('dup.txt', 'two'); await up('CON.txt', 'con'); await both();
  const a = await tree(A); assert.ok(a.some((f) => f.startsWith('dup.txt=')) && a.some((f) => f.startsWith('dup (2).txt=')), a.join()); assert.ok(a.includes('_CON.txt=con'), a.join());
  const k = (await live()).length; await both(); assert.equal((await live()).length, k); assert.ok((await live()).some((f) => f.name === 'CON.txt'));
});
await t('막힌 확장자 · 임시 파일은 올리지 않고 알려 줌', async () => { const b = (await call('list')).block[0]; put(A, 'bad.' + b, 'x'); put(A, '~$tmp.docx', 'x'); const o = await run(A); assert.match(o, new RegExp(`PROBLEM bad\\.${b}`)); assert.ok(!(await live()).some((i) => /^bad|^~/.test(i.name))); fs.rmSync(path.join(A, 'bad.' + b)); });
await t('폴더가 통째로 없어져도 드라이브는 그대로, 다시 받음', async () => { const k = (await live()).length; await stop(B); fs.rmSync(B, { recursive: true }); await run(B); assert.equal((await live()).length, k); assert.deepEqual(await tree(B), (await tree(A)).filter((f) => !f.startsWith('~$'))); });
await t('다른 계정으로 쓰던 폴더의 상태는 쓰지 않음', async () => { const C = path.join(tmp, 'C'); await run(C); const k = (await live()).length; await run(C, 'alice'); assert.equal((await live()).length, k); });
await t('관리자는 10MB 넘는 파일도', async () => { const C = path.join(tmp, 'adm'); put(C, 'big.txt', 'a'.repeat(30 << 20)); const o = await run(C, 'admin'); assert.ok(!/PROBLEM/.test(o), o); assert.equal((await live('admin'))[0].size, 30 << 20); });

if (CLOUD) {
  const used = (f) => fs.statSync(f).blocks, sh = (c, cwd) => new Promise((ok) => execFile('cmd.exe', ['/d', '/c', c], { cwd, windowsVerbatimArguments: true }, (e, out, err) => ok({ code: e ? e.code : 0, out: out + err })));
  const X = path.join(tmp, 'X'), Y = path.join(tmp, 'Y'), big = Buffer.alloc((20 << 20) + 12345); for (let i = 0; i < big.length; i += 4) big.writeUInt32LE((i * 2654435761) >>> 0, Math.min(i, big.length - 4));
  const f = (n) => path.join(Y, n), hex = (b) => createHash('sha256').update(b).digest('hex'), go = () => run(Y, 'alice');
  await t('온라인: 목록만 생기고 PC 공간을 쓰지 않음', async () => {
    fs.mkdirSync(X, { recursive: true }); put(X, 'big.bin', big); put(X, '폴더/한글 이름.txt', '안녕 '.repeat(5000)); put(X, 'hi.bat', '@echo off\r\necho hello %1\r\nexit /b 7\r\n'); await run(X, 'alice'); await go();
    assert.equal(fs.statSync(f('big.bin')).size, big.length); assert.equal(used(f('big.bin')), 0); assert.equal(used(f('폴더/한글 이름.txt')), 0);
  });
  await t('온라인: 열면 내용이 그대로 옴 (20MB)', async () => { assert.equal(hex(await fs.promises.readFile(f('big.bin'))), hex(big)); assert.ok(used(f('big.bin')) > 0); assert.equal((await fs.promises.readFile(f('폴더/한글 이름.txt'), 'utf8')).length, 15000); });
  await t('온라인: bat 은 받기 전에도 바로 실행', async () => { const r = await sh('hi.bat 2027', Y); assert.match(r.out, /hello 2027/); assert.equal(r.code, 7); });
  await t('온라인: 열어 봐도 다시 올리지 않음', async () => { const p = s.stat.puts; await go(); assert.equal(s.stat.puts, p); });
  await t('온라인: 공간 확보 → 다시 열기', async () => { await run(Y, 'alice', 'free'); assert.equal(used(f('big.bin')), 0); await go(); assert.equal(hex(await fs.promises.readFile(f('big.bin'))), hex(big)); });
  await t('온라인: 고치면 올라가고, 비웠다 열어도 고친 내용', async () => {
    put(Y, 'hi.bat', '@echo edited\r\n'); await go(); const o = await run(Y, 'alice', 'free'); assert.equal(used(f('hi.bat')), 0, o); assert.match((await sh('hi.bat', Y)).out, /edited/); await run(X, 'alice'); assert.match(await fs.promises.readFile(path.join(X, 'hi.bat'), 'utf8'), /edited/);
  });
  await t('온라인: 이 PC 에서 올린 파일도 비울 수 있음', async () => { await run(X, 'alice', 'free'); assert.equal(used(path.join(X, 'big.bin')), 0); assert.equal(used(path.join(X, '폴더/한글 이름.txt')), 0); assert.equal(hex(await fs.promises.readFile(path.join(X, 'big.bin'))), hex(big)); });
  await t('온라인: 탐색기의 공간 확보 · 항상 유지 표시', async () => {
    await fs.promises.readFile(f('big.bin')); await sh('attrib +U -P big.bin', Y); await go(); assert.equal(used(f('big.bin')), 0); await sh('attrib -U +P big.bin', Y); await go(); assert.ok(used(f('big.bin')) > 0); await run(Y, 'alice', 'free'); assert.ok(used(f('big.bin')) > 0, '항상 유지는 비우지 않아요'); await sh('attrib -P big.bin', Y);
  });
  await t('온라인: 안 받은 채 이름 · 확장자 · 폴더를 바꿔도 내용이 남음', async () => {
    await run(Y, 'alice', 'free'); assert.equal(used(f('big.bin')), 0); const p = s.stat.puts; fs.renameSync(f('big.bin'), f('폴더/big2.bin')); await go(); assert.equal(s.stat.puts, p); assert.equal(used(f('폴더/big2.bin')), 0);
    fs.renameSync(f('폴더/big2.bin'), f('폴더/big2.dat')); await go(); await run(X, 'alice'); assert.equal(hex(await fs.promises.readFile(path.join(X, '폴더/big2.dat'))), hex(big)); assert.ok(!fs.existsSync(path.join(X, '폴더/big2.bin')));
  });
  await t('온라인: 안 받은 파일을 지우면 휴지통, 앱을 껐다 켜도 그대로', async () => {
    await run(Y, 'alice', 'free'); await stop(Y); const k = (await live('alice')).length; await go(); assert.equal((await live('alice')).length, k); assert.equal(hex(await fs.promises.readFile(f('폴더/big2.dat'))), hex(big));
    await run(Y, 'alice', 'free'); fs.rmSync(f('hi.bat')); await go(); assert.equal((await live('alice')).length, k - 1);
  });
  await t('온라인: 예전 버전(모두 받기)에서 올라오기', async () => {
    const Z = path.join(tmp, 'Z'); old.add(Z); await run(Z, 'alice'); put(Z, '아직 안 올린 것.txt', 'not yet'); const b = await tree(Z), n = s.stat.puts; assert.ok(used(path.join(Z, '폴더/big2.dat')) > 0); await stop(Z); old.delete(Z);
    await run(Z, 'alice'); await run(Z, 'alice', 'free'); assert.equal(s.stat.puts, n + 1); assert.equal(used(path.join(Z, '폴더/big2.dat')), 0); assert.deepEqual(await tree(Z), b); assert.equal(hex(await fs.promises.readFile(path.join(Z, '폴더/big2.dat'))), hex(big));
  });
  await t('온라인: 내용을 못 받으면 오류만 나고 파일은 그대로', async () => {
    await run(Y, 'alice', 'free'); const k = (await live('alice')).length, keep = [...s.files]; s.files.clear(); const t0 = Date.now(); await assert.rejects(fs.promises.readFile(f('폴더/big2.dat'))); assert.ok(Date.now() - t0 < 20000, '너무 오래 멈춤'); await go(); assert.equal((await live('alice')).length, k);
    for (const [a, b] of keep) s.files.set(a, b); assert.equal(hex(await fs.promises.readFile(f('폴더/big2.dat'))), hex(big));
  });
}
for (const d of [...procs.keys()]) await stop(d);
console.log(n, 'passed'); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }); await s.close();
