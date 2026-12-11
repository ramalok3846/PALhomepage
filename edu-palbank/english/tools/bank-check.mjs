// 은행 무결성 검사: node edu-palbank/english/tools/bank-check.mjs   (CI·예약 작업이 커밋 전에 돌려요. 문제가 있으면 종료코드 1)
import { readAll, problems, fp, readQuarantine, writeMeta } from './bank-io.mjs';
const rows = readAll(), seen = new Map(), bad = [];
for (const q of rows) {
  const p = problems(q);
  if (!p.length && fp(q) !== q.id) p.push('id≠지문해시');
  if (seen.has(q.id)) p.push('중복(' + q.id + ')'); seen.set(q.id, 1);
  if (p.length) bad.push(`${q.id} [${q.lv}/${q.ty}] ${p.join(',')} :: ${String(q.s).slice(0, 50)}`);
}
const qr = Object.keys(readQuarantine().ids).filter((id) => !seen.has(id));
if (qr.length) bad.push('격리 목록에 있지만 은행에 없는 id: ' + qr.slice(0, 5).join(','));
if (bad.length) { console.log('✖ 문제 ' + bad.length + '건'); bad.slice(0, 40).forEach((b) => console.log('  ' + b)); process.exit(1); }
const m = writeMeta();
console.log(`✔ 은행 ${rows.length}문항 정상 (검수 ${m.reviewed} · 격리 ${m.quarantined})`);
