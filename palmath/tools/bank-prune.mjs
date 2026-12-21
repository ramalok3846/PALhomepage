// 같은 틀(숫자만 다른) 반복 문제 정리 — 칸(학교급·학년·학기·단원·유형)마다 같은 틀은 --cap 개까지만 남겨요.
// 사용: node palmath/tools/bank-prune.mjs [--cap 8]            → 얼마나 줄어드는지만 보여 줘요(아무것도 바꾸지 않아요)
//       node palmath/tools/bank-prune.mjs --cap 8 --apply     → 실제로 정리해요 (git 기록에 남아 있어서 되돌릴 수 있어요)
// 성격(cat)별로 남는 수도 같이 보여 줘서, 서술형·문장형·창의·사고가 줄지 않는지 확인할 수 있어요.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const io = require('./bank-io.js'), SIG = require('./bank-sig.js');
const i = process.argv.indexOf('--cap'), CAP = i > 0 ? Number(process.argv[i + 1]) : 8, apply = process.argv.includes('--apply');
const bank = io.readBank(); const seen = {}, keep = [], cats = { before: {}, after: {} }; let noSig = 0;
for (const e of bank.entries) {
  const c = (e[8] || '0')[0]; cats.before[c] = (cats.before[c] || 0) + 1;
  if (!e[8]) { noSig++; keep.push(e); cats.after[c] = (cats.after[c] || 0) + 1; continue; } // 서명이 없으면(bank-sig.mjs 먼저) 건드리지 않아요
  const x = bank.infos[e[0]], k = [x[0], x[1], x[2], x[4], e[4] === 'multi' ? 'multi' : e[3], SIG.sigOfPacked(e[8])].join('|');
  seen[k] = (seen[k] || 0) + 1; if (seen[k] > CAP) continue;
  keep.push(e); cats.after[c] = (cats.after[c] || 0) + 1;
}
const name = { 1: '기본 계산', 2: '문장형', 3: '서술형', 4: '창의·사고', 0: '서명 없음' };
console.log(`CAP ${CAP}: ${bank.entries.length} → ${keep.length}문항 (제거 ${bank.entries.length - keep.length}, 서명 없어 유지 ${noSig})`);
Object.keys(cats.before).sort().forEach((c) => console.log(`  ${name[c] || c}: ${cats.before[c]} → ${cats.after[c] || 0}`));
if (apply) { bank.entries = keep; io.writeBank(bank); console.log('정리했어요'); } else console.log('(미리보기예요 — 적용하려면 --apply)');
