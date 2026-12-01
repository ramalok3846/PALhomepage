// PurpleTalk 모듈 점검: (1) 각 .js 문법  (2) './x.js' 에서 가져오는 이름이 실제로 export 되는지  (3) 쓰지 않는 import 알림
// 실행: node purpletalk/tools/check-modules.mjs   (npm run check 에서도 돌아요)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process'; import os from 'node:os';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'js'); let bad = 0, warn = 0;
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')); const src = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ptchk-'));
function exportsOf(code) {
  const ex = new Set();
  for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z0-9_$]+)/g)) ex.add(m[1]);
  for (const m of code.matchAll(/export\s*\{([^}]*)\}/g)) m[1].split(',').forEach((x) => { const n = x.trim().split(/\s+as\s+/).pop(); if (n) ex.add(n); });
  return ex;
}
for (const f of files) {
  const t = path.join(tmp, f.replace(/\.js$/, '.mjs')); fs.writeFileSync(t, src[f]);
  try { execFileSync(process.execPath, ['--check', t], { stdio: 'pipe' }); } catch (e) { bad++; console.error('문법 오류 ' + f + '\n' + String(e.stderr || e.message).split('\n').slice(0, 6).join('\n')); }
  for (const m of src[f].matchAll(/import\s*\{([^}]*)\}\s*from\s*'\.\/([a-z-]+\.js)'/g)) {
    const target = m[2]; if (!src[target]) { bad++; console.error(`${f}: 없는 파일 ${target}`); continue; }
    const ex = exportsOf(src[target]);
    for (const raw of m[1].split(',')) { const name = raw.trim().split(/\s+as\s+/)[0].trim(); if (name && !ex.has(name)) { bad++; console.error(`${f}: './${target}' 에 export 가 없는 이름 → ${name}`); } }
  }
  for (const m of src[f].matchAll(/import\s*\{([^}]*)\}\s*from\s*'[^']+'/g)) for (const raw of m[1].split(',')) { const n = raw.trim().split(/\s+as\s+/).pop().trim(); if (!n) continue; const uses = (src[f].match(new RegExp('\\b' + n.replace('$', '\\$') + '\\b', 'g')) || []).length; if (uses < 2) { warn++; console.warn(`${f}: 쓰지 않는 import → ${n}`); } }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `PurpleTalk 모듈 점검 실패 (${bad}건)` : `PurpleTalk 모듈 점검 통과 (파일 ${files.length}개, 경고 ${warn}개)`); process.exit(bad ? 1 : 0);
