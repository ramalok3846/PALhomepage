// 공장 저장소(pal-english-inbox)에서 "검수 통과(v≥2)이고 격리 안 된" 문제를 Pal 은행으로 가져와요. (23:00 edu-english-release 워크플로)
//   node release-pull.mjs <공장 저장소를 clone 한 폴더>
//   · 공장의 data/bank-{학교급}-{유형}.ndjson 중 Pal 이 아는 유형(어휘·문법·독해)만 가져와요. 리스닝은 Pal 화면이 준비되면 열어요.
//   · Pal 에 없는 id → 규칙 검사(problems) 후 추가 / Pal 에 v=1 로 있던 문제가 공장에서 통과 → v=2 로 올림
//   · 공장에서 격리된 id 가 Pal 에 있으면 Pal 에서도 숨겨요(격리).
//   · 공장 파일 내용은 "문제 데이터"로만 읽고, 어떤 것도 실행하지 않아요.
import fs from 'node:fs';
import path from 'node:path';
import { LEVELS, TYPES, readAll, readFile, writeFile, append, problems, readQuarantine, writeQuarantine, writeMeta } from './bank-io.mjs';

const dir = process.argv[2]; if (!dir || !fs.existsSync(path.join(dir, 'data'))) { console.error('사용법: release-pull.mjs <공장 폴더>'); process.exit(2); }
const fdata = path.join(dir, 'data');
const parse = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean) : []);
const fq = (() => { try { return JSON.parse(fs.readFileSync(path.join(fdata, 'bank-quarantine.json'), 'utf8')).ids || {}; } catch (e) { return {}; } })();
const have = new Map(readAll().map((q) => [q.id, q])), add = [], skipped = {}; let upgraded = 0, hidden = 0;
const bump = (k) => { skipped[k] = (skipped[k] || 0) + 1; };

for (const lv of LEVELS) for (const ty of TYPES) {
  for (const q of parse(path.join(fdata, `bank-${lv}-${ty}.ndjson`))) {
    if (q.v < 2) { bump('검수 전'); continue; }
    if (fq[q.id]) { bump('격리'); continue; }
    if (have.has(q.id)) continue;
    const pr = problems(q); if (pr.length) { bump('규칙 위반(' + pr.join(',') + ')'); continue; }
    have.set(q.id, q); add.push(q);
  }
}
// 이미 Pal 에 v=1 로 있던 문제를 공장 판정대로 반영
const fvals = new Map(); for (const lv of LEVELS) for (const ty of TYPES) for (const q of parse(path.join(fdata, `bank-${lv}-${ty}.ndjson`))) fvals.set(q.id, q);
for (const lv of LEVELS) for (const ty of TYPES) {
  const rows = readFile(lv, ty); let ch = false;
  for (const q of rows) { const f = fvals.get(q.id); if (f && f.v >= 2 && q.v === 1 && !fq[q.id]) { q.v = 2; if (f.x) q.x = f.x; upgraded++; ch = true; } }
  if (ch) writeFile(lv, ty, rows);
}
const pq = readQuarantine();
for (const id of Object.keys(fq)) if (have.has(id) && !pq.ids[id]) { pq.ids[id] = String(fq[id]).slice(0, 120) || '공장 검수에서 제외'; hidden++; }
if (hidden) writeQuarantine(pq);
append(add); const m = writeMeta();
console.log(`공장에서 새 문제 ${add.length} · 검수 통과로 올림 ${upgraded} · 숨김 ${hidden} → Pal 은행 ${m.total}문항 (검수 ${m.reviewed})`);
if (Object.keys(skipped).length) console.log('  가져오지 않은 것:', JSON.stringify(skipped));
