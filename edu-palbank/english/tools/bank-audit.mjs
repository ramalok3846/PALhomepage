// 은행 자동 점검: node bank-audit.mjs [--dry]
//  ① 같은 문제(문장·지문이 같은데) 정답이 서로 다른 것 → 보기가 둘 다 들어갈 수 있다는 뜻이라 모두 격리해요.
//  ② 어휘 문제인데 정답 단어가 문제 문장에 그대로 보이는 것 → 격리해요.
// 격리는 data/bank-quarantine.json 에 이유와 함께 남고, 화면에서는 숨겨져요(파일에서 지우지는 않아요).
import { readAll, readQuarantine, writeQuarantine, writeMeta } from './bank-io.mjs';
const dry = process.argv.includes('--dry'), rows = readAll(), qr = readQuarantine(); qr.ids = qr.ids || {};
const add = (r, why) => { if (qr.ids[r.id]) return 0; qr.ids[r.id] = why; return 1; };
let n = 0; const by = new Map();
rows.forEach((r) => { const k = r.s + '\u0001' + (r.p || ''); (by.get(k) || by.set(k, []).get(k)).push(r); });
for (const list of by.values()) if (list.length > 1 && new Set(list.map((r) => r.c[r.a].toLowerCase())).size > 1) list.forEach((r) => { n += add(r, '같은 문제에 정답이 둘 이상 가능(' + [...new Set(list.map((x) => x.c[x.a]))].join('/') + ')'); });
rows.filter((r) => r.ty === 'vocab' && r.w).forEach((r) => { if (new RegExp('\\b' + r.w + '\\b', 'i').test(r.s.split('\n').slice(1).join(' '))) n += add(r, '정답 단어가 문제 문장에 그대로 보임'); });
console.log(`새로 격리할 문제 ${n}개 (이미 격리 ${Object.keys(qr.ids).length - n}개)`);
if (!dry && n) { writeQuarantine(qr); const m = writeMeta(); console.log(`→ 은행 ${m.total}문항, 격리 ${m.quarantined}`); }
