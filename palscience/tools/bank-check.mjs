// 문제은행 점검: node palscience/tools/bank-check.mjs  — 보기 4개 · 서로 다름 · 정답 번호 · id 중복 · 해설의 정답과 보기 일치
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data'); const ids = new Set(); let n = 0, bad = 0;
const err = (r, m) => { bad++; console.log('FAIL', m, '|', (r.s || '').slice(0, 50)); };
for (const f of fs.readdirSync(dir).filter((x) => /^bank-.*\.ndjson$/.test(x))) for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(l); n++;
  if (!['elementary', 'middle', 'high'].includes(r.lv) || !['vocab', 'grammar', 'reading'].includes(r.ty)) err(r, '학교급·유형');
  if (!Array.isArray(r.c) || r.c.length !== 4 || new Set(r.c.map((x) => x.trim())).size !== 4) err(r, '보기');
  else if (!(r.a >= 0 && r.a <= 3)) err(r, '정답 번호');
  else if (!String(r.why).startsWith('정답: ' + r.c[r.a])) err(r, '해설 정답 불일치');
  if (!r.s || !r.id || ids.has(r.id)) err(r, 'id·문제'); ids.add(r.id);
  if (r.ty === 'reading' && !r.p) err(r, '지문 없음');
  const pos = r.a, same = r.c.filter((x, i) => i !== pos && x === r.c[pos]); if (same.length) err(r, '정답과 같은 보기');
}
const dist = [0, 0, 0, 0]; fs.readdirSync(dir).filter((x) => /\.ndjson$/.test(x)).forEach((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).forEach((l) => dist[JSON.parse(l).a]++));
console.log(`문항 ${n}개 · 오류 ${bad}개 · 정답 위치 분포 ${dist.join('/')}`); process.exit(bad ? 1 : 0);
