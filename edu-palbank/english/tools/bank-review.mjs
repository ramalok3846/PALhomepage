// 자동 생성 문제 검수 도구 (Claude 예약 작업이 써요)
//   node bank-review.mjs list [--limit 80]           아직 검수 안 된(v=1) 문제를 JSON 줄로 보여 줘요 (정답 번호 a 는 일부러 숨기고, 원문 문장 fullsentence 만 보여 줘요)
//   node bank-review.mjs apply decisions.json        { "문제id": "ok" | "multi: 보기, 보기" | "drop: 이유" } → ok 는 v=2(통과), multi 는 정답과 같이 인정할 보기(글자)를 적어 v=2 로 통과(복수 정답), drop 은 격리(화면에서 숨김)
import fs from 'node:fs';
import { readAll, writeFile, readFile, LEVELS, TYPES, readQuarantine, writeQuarantine, writeMeta } from './bank-io.mjs';

const [cmd, a1] = process.argv.slice(2);
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
if (cmd === 'list') {
  const qr = readQuarantine().ids, lim = Number(arg('limit', 80));
  const rows = readAll().filter((q) => q.v === 1 && !qr[q.id]).slice(0, lim);
  rows.forEach((q) => console.log(JSON.stringify({ id: q.id, lv: q.lv, tp: q.tp, s: q.s, c: q.c, 정답: q.c[q.a] })));
  console.error(`검수 대기 ${readAll().filter((q) => q.v === 1 && !qr[q.id]).length}개 중 ${rows.length}개 출력`);
} else if (cmd === 'apply' && a1) {
  const dec = JSON.parse(fs.readFileSync(a1, 'utf8')), qr = readQuarantine();
  let ok = 0, drop = 0, unknown = 0; const ids = new Set(Object.keys(dec));
  for (const lv of LEVELS) for (const ty of TYPES) {
    const rows = readFile(lv, ty); let changed = false;
    for (const q of rows) {
      const d = dec[q.id]; if (!d) continue; ids.delete(q.id);
      if (d === 'ok') { q.v = 2; ok++; changed = true; }
      else if (String(d).startsWith('multi')) {
        const want = String(d).replace(/^multi:?\s*/, '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
        const x = want.map((w) => q.c.findIndex((c) => c.trim().toLowerCase() === w)).filter((i) => i >= 0 && i !== q.a);
        if (x.length && x.length === want.length && x.length <= 2 && x.length <= q.c.length - 2) { q.x = x; q.v = 2; delete qr.ids[q.id]; ok++; changed = true; } else unknown++;
      }
      else if (String(d).startsWith('drop')) { qr.ids[q.id] = String(d).replace(/^drop:?\s*/, '').slice(0, 120) || '검수에서 제외'; drop++; changed = true; }
    }
    if (changed) writeFile(lv, ty, rows);
  }
  unknown += ids.size; writeQuarantine(qr); const m = writeMeta();
  console.log(`통과 ${ok} · 격리 ${drop} · 모르는 id ${unknown} → 은행 ${m.total}문항 (검수 ${m.reviewed})`);
} else { console.log('사용법: bank-review.mjs list [--limit N] | apply decisions.json'); process.exit(2); }
