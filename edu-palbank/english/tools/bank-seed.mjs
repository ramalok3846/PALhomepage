// 처음 은행을 채우는 기본 문제: js/content.js (직접 쓴 30개 단원)를 은행 모양으로 바꿔요. 한 번만 돌리면 되고, 다시 돌려도 중복은 들어가지 않아요.
//   node bank-seed.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, fp, readAll, append, problems, writeMeta, today } from './bank-io.mjs';

const g = {}; // content.js 는 브라우저용(IIFE)이라 가짜 window 로 불러와요
new Function('window', fs.readFileSync(path.join(ROOT, 'js/content.js'), 'utf8').replace("(typeof window !== 'undefined' ? window : globalThis)", '(window)'))(g);
// (위 replace 가 맞지 않으면 아래에서 바로 알려 줘요)
const C = (g.PAL || {}).content;
if (!C) { console.error('content.js 를 읽지 못했어요'); process.exit(1); }
const have = new Set(readAll().map((q) => q.id)), out = [], AT = today();
const poolOf = (lv) => C.units.filter((u) => u.type === 'vocab' && u.level === lv).flatMap((u) => u.items);
const TOPIC = { 'e-r1': 'r-story', 'e-r2': 'r-story', 'm-r1': 'r-info', 'm-r2': 'r-story', 'h-r1': 'r-essay', 'h-r2': 'r-info' };
const add = (q) => { q.at = AT; q.v = 2; q.src = 'seed'; q.id = fp(q); if (have.has(q.id)) return; const p = problems(q); if (p.length) { console.log('건너뜀', p.join(','), q.s.slice(0, 40)); return; } have.add(q.id); out.push(q); };
let rnd = 7; const rand = () => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd / 0x7fffffff; };
const shuffle = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

for (const u of C.units) {
  if (u.type === 'vocab') {
    const pool = poolOf(u.level);
    for (const [w, ko, ex] of u.items) {
      const re = new RegExp('\\b' + w + '\\b', 'i'); if (!re.test(ex)) continue;
      const dist = shuffle(pool.filter((r) => r[0] !== w)).slice(0, 3).map((r) => r[0]);
      const opts = shuffle([w, ...dist]);
      add({ lv: u.level, ty: 'vocab', tp: 'v-cloze', d: 1, s: `빈칸에 알맞은 단어는? (${ko})\n` + ex.replace(re, '_____'), c: opts, a: opts.indexOf(w), w, why: `정답: ${w} = ${ko}\n완성된 문장: ${ex}` });
    }
  } else if (u.type === 'grammar') {
    for (const it of u.items) add({ lv: u.level, ty: 'grammar', tp: 'g-basic', d: 2, s: '빈칸에 알맞은 말은?\n' + it.s.replace(/___/g, '_____'), c: it.c.slice(), a: it.a, why: `정답: ${it.c[it.a]}\n${it.why}` });
  } else {
    for (const it of u.items) add({ lv: u.level, ty: 'reading', tp: TOPIC[u.id] || 'r-story', d: 2, s: it.q, c: it.c.slice(), a: it.a, why: `정답: ${it.c[it.a]}\n${it.why}`, p: u.passage });
  }
}
append(out); const m = writeMeta();
console.log(`기본 문제 ${out.length}개 추가 → 은행 전체 ${m.total}문항`);
