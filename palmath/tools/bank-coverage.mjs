// 문제은행 균등·충분성 점검: 단원 × 난이도(1~5) × 유형(객관식·단답형·정답多·서술형) 칸마다 검증된 문제가 몇 개인지 세어요.
// 사용: node palmath/tools/bank-coverage.mjs [bank.json] [--floor 50] [--json 출력.json]
import fs from 'node:fs';
const a = process.argv.slice(2); const opt = {}; const pos = [];
for (let i = 0; i < a.length; i++) { if (a[i].startsWith('--')) opt[a[i].slice(2)] = a[++i]; else pos.push(a[i]); }
import { createRequire } from 'node:module';
const bank = createRequire(import.meta.url)('./bank-io.js').readBank();
import path from 'node:path';
const stateFile = path.join(process.env.PALMATH_DATA_DIR || path.join(path.dirname(new URL(import.meta.url).pathname), '../data'), 'bank-state.json');
const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {}; const FLOOR = Number(opt.floor || process.env.PALMATH_BASE_FLOOR || 200);
const KINDS = ['choice', 'short', 'multi', 'essay']; // 정답多 = style multi/many(kind multi)
const kindOf = (e) => (e[4] === 'multi' ? 'multi' : e[3]);
const grid = {}; // chapter -> tier -> kind -> n
bank.entries.forEach((e) => { const ch = bank.infos[e[0]].slice(0, 3).join('|') + '|' + bank.infos[e[0]][4]; const o = ((grid[ch] = grid[ch] || {})[e[2]] = grid[ch][e[2]] || {}); o[kindOf(e)] = (o[kindOf(e)] || 0) + 1; });
const chapters = Object.keys(grid); let cells = 0, ok = 0; const short = [];
chapters.forEach((ch) => [1, 2, 3, 4, 5].forEach((t) => KINDS.forEach((k) => { cells++; const n = (grid[ch][t] || {})[k] || 0; if (n >= FLOOR) ok++; else short.push({ ch, t, k, n }); })));
const need = short.reduce((s, x) => s + (FLOOR - x.n), 0);
if (!opt['print-floor']) console.log(`단원 ${chapters.length}개 × 난이도 5 × 유형 4 = ${cells}칸 중 ${FLOOR}문제 이상 ${ok}칸 (${(100 * ok / cells).toFixed(1)}%), 부족한 문제 합계 ${need}`);
// 생성기 한계로 표시된 칸(state.sat)은 "열린 칸"에서 빼요. 다음 목표 = (열린 칸 중 가장 적은 문제 수) + 10, 최소 50
const sk = (ch, t, k) => `${ch}#${t <= 3 ? 'B' : t}#${k}`;
const open = short.filter((x) => !(state[sk(x.ch, x.t, x.k)] || {}).sat), satN = short.length - open.length;
// 난이도 1~3 은 한 덩어리(band)로 세요: (1+2+3 합계)/3 이 "한 난이도당 문제 수"예요 (재배정 전에는 한 난이도에 몰려 있어도 같아요)
let minOpen = Infinity; chapters.forEach((ch) => KINDS.forEach((k) => {
  if (!(state[sk(ch, 1, k)] || {}).sat) minOpen = Math.min(minOpen, Math.floor([1, 2, 3].reduce((s, t) => s + ((grid[ch][t] || {})[k] || 0), 0) / 3));
  [4, 5].forEach((t) => { if (!(state[sk(ch, t, k)] || {}).sat) minOpen = Math.min(minOpen, (grid[ch][t] || {})[k] || 0); });
}));
const BASE = Number(opt.base || process.env.PALMATH_BASE_FLOOR || 200); // 기본 목표: 단원×난이도×유형 칸마다 200문제
const nextFloor = Math.max(BASE, (minOpen === Infinity ? BASE : minOpen) + 10);
if (opt['print-floor']) { console.log(nextFloor); process.exit(0); }
console.log(`생성기 한계로 표시된 칸 ${satN}개 · 가장 적은 열린 칸 ${minOpen === Infinity ? '-' : minOpen}문제 → 다음 목표 ${nextFloor}`);
const byK = {}; short.forEach((x) => { byK[x.k + '/t' + x.t] = (byK[x.k + '/t' + x.t] || 0) + 1; });
console.log('부족 칸(유형/난이도별):', JSON.stringify(byK));
if (opt.json) fs.writeFileSync(opt.json, JSON.stringify({ floor: FLOOR, cells, ok, need, satN, nextFloor, short: short.slice(0, 400) }));
