// 진짜 Windows 에서 앱 전체 시험: 설치 → 로그인 → P: → 열 때 받기 → bat 실행 → 삭제 (GitHub Actions 의 windows 작업)
//   PALDRIVE_EXE=…/pal-drive.exe(dev) node apps/pal-drive-desktop/tests/app.mjs [화면 그림을 넣을 폴더]
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict'; import { execFile, spawn } from 'node:child_process';
import { start } from '../../../scripts/paldrive-dev.mjs';
const s = await start(8772), site = 'http://localhost:8772', exe = path.resolve(process.env.PALDRIVE_EXE), shots = process.argv[2];
const env = { ...process.env, PALDRIVE_SITE: site, PALDRIVE_YES: '1' }, root = path.join(process.env.USERPROFILE, 'PAL Drive'), me = path.join(process.env.LOCALAPPDATA, 'Programs', 'PAL Drive');
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), until = async (what, f, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(400)) { try { if (await f()) return; } catch { /* 아직 */ } } throw new Error('기다려도 안 됨: ' + what); };
const sh = (c, cwd) => new Promise((ok) => execFile('cmd.exe', ['/d', '/c', c], { cwd, env, windowsVerbatimArguments: true }, (e, out, err) => ok({ code: e ? e.code : 0, out: out + err })));
const ps = (c) => new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-Command', c], { env }, (e, out, err) => ok((out + err).trim())));
const call = async (action, b = {}, url = '/api/paldrive') => (await fetch(site + url, { method: 'POST', headers: { authorization: 'Bearer me', 'content-type': 'application/json' }, body: JSON.stringify({ action, ...b }) })).json();
const up = async (name, body) => { const u = await call('upload', { name, size: Buffer.byteLength(body), parent: '' }); assert.ok(u.url, JSON.stringify(u)); await fetch(u.url, { method: 'PUT', body, headers: u.headers || {} }); return call('done', { id: u.id }); };
const shot = (n) => shots && ps(`Add-Type -A System.Windows.Forms,System.Drawing; $b=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${path.join(path.resolve(shots), n)}')`);
let bad = 0; const t = async (n, f) => { try { const r = await f(); console.log('PASS', n, r || ''); } catch (e) { bad++; console.log('FAIL', n, '\n', e.message); } };
const used = (f) => fs.statSync(f).blocks, big = Buffer.alloc(12 << 20, '구름'); let app = '', P = 'P:';
if (shots) fs.mkdirSync(shots, { recursive: true });
await up('큰 파일.bin', big); await up('hello.bat', '@echo off\r\necho hi from drive\r\n'); await up('keep.txt', 'keep me'); await up('메모.txt', '메모예요');
await t('설치', async () => { spawn(exe, ['--install'], { env, detached: true, stdio: 'ignore' }).unref(); await until('설치된 파일', () => { app = [me, path.join(process.env.LOCALAPPDATA, 'PAL Drive')].flatMap((d) => fs.existsSync(d) ? fs.readdirSync(d).map((f) => path.join(d, f)) : []).find((f) => f.endsWith('.exe')); return app; }); await sleep(2500); return app; });
await t('로그인', () => new Promise((ok, no) => { const c = spawn(app, ['cli', 'login'], { env }); let o = '', sent = false; const on = async (d) => { o += d; const m = o.match(/([A-Z0-9]{4})-([A-Z0-9]{4})/); if (m && !sent) { sent = true; const r = await call('link-approve', { code: m[1] + m[2] }, '/api/download'); if (!r.ok) no(new Error(JSON.stringify(r))); } }; c.stdout.on('data', on); c.stderr.on('data', on); c.on('close', (k) => k ? no(new Error(o)) : ok()); setTimeout(() => no(new Error('시간 초과 ' + o)), 30000); }));
await t('목록이 생기고 내용은 아직 안 받음', async () => { await until('목록', () => fs.existsSync(path.join(root, '큰 파일.bin')) && fs.existsSync(path.join(root, '메모.txt'))); assert.equal(fs.statSync(path.join(root, '큰 파일.bin')).size, big.length); assert.equal(used(path.join(root, '큰 파일.bin')), 0); });
await t('P: 에서 dir · bat · type', async () => { const r = await sh(`${app.includes(' ') ? `""${app}" cli path"` : `${app} cli path`}`); P = (r.out.match(/[A-Z]:/) || ['P:'])[0]; await until(P, () => fs.existsSync(P + '\\')); const d = await sh('dir', P + '\\'); assert.match(d.out, /hello\.bat/); assert.match((await sh(`${P}&& hello.bat`)).out, /hi from drive/); assert.match((await sh(`type ${P}\\keep.txt`)).out, /keep me/); return P; });
await shot('1.png');
await t('P: 에서 열면 내용이 옴', async () => { assert.ok((await fs.promises.readFile(P + '\\큰 파일.bin')).equals(big)); });
await t('새 파일은 올라가고 표시가 붙음', async () => { fs.writeFileSync(P + '\\new.txt', 'from pc'); await until('올리기', async () => (await call('list')).items.some((i) => i.name === 'new.txt' && !i.pending)); return ps(`(Get-Item '${root}\\new.txt').Attributes.value__`); });
await t('탐색기 등록', async () => { const k = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\SyncRootManager'; const o = await ps(`Get-ChildItem '${k}' -Recurse | Out-String -Width 200; (Get-Acl '${k}').Access | % { "$($_.IdentityReference) $($_.RegistryRights)" }`); console.log(o); assert.match(o, /PALDrive!/); });
await ps(`Start-Process explorer.exe '${root}'`); await sleep(5000); await shot('2.png');
await t('삭제: 받은 파일은 남고, 안 받은 파일은 목록에서만 빠짐', async () => {
  const n = (await call('list')).items.filter((i) => !i.trashedAt).length, seen = used(path.join(root, '메모.txt')) > 0; const c = spawn(app, ['uninstall'], { env, stdio: 'ignore' }); await new Promise((ok) => c.on('close', ok));
  assert.equal(fs.readFileSync(path.join(root, 'keep.txt'), 'utf8'), 'keep me'); fs.writeFileSync(path.join(root, 'keep.txt'), 'edit'); if (!seen) assert.ok(!fs.existsSync(path.join(root, '메모.txt'))); assert.ok(fs.readFileSync(path.join(root, '큰 파일.bin')).equals(big)); await sleep(3000);
  assert.ok(!fs.existsSync(P + '\\')); assert.ok(!fs.existsSync(app)); assert.equal((await call('list')).items.filter((i) => !i.trashedAt).length, n); return fs.readdirSync(root).join(' ') + (seen ? ' (메모는 탐색기가 읽었어요)' : '');
});
await s.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
