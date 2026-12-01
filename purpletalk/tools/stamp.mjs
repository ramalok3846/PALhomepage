// 새 빌드 표시: env.js · sw.js · version.json · html 의 ?v= 를 한 번에 바꿔요.   node purpletalk/tools/stamp.mjs [빌드이름]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); const d = new Date(Date.now() + 9 * 3600e3);
const pad = (n) => String(n).padStart(2, '0'); const build = process.argv[2] || `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${String.fromCharCode(97 + (d.getUTCHours() % 26))}`;
const edit = (f, fn) => { const p = path.join(root, f); const s = fs.readFileSync(p, 'utf8'); const t = fn(s); if (s !== t) fs.writeFileSync(p, t); };
edit('js/env.js', (s) => s.replace(/BUILD = '[^']*'/, `BUILD = '${build}'`)); edit('sw.js', (s) => s.replace(/const BUILD = '[^']*'/, `const BUILD = '${build}'`));
for (const f of ['index.html', 'app/index.html', 'admin/index.html']) edit(f, (s) => s.replace(/(purpletalk\/(?:css|js)\/[a-z.]+\.(?:css|js))\?v=[0-9a-z]+/g, `$1?v=${build}`).replace(/(\/js\/view-guard\.js)\?v=[0-9a-z]+/, '$1?v=' + build));
const v = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')); v.build = build; v.date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} KST`; fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify(v) + '\n');
console.log('PurpleTalk 빌드 →', build);
