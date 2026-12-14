// Claude 가 쓴 새 문제(주로 독해)를 은행에 넣어요.
//   node bank-add.mjs new-items.json
// 파일 모양: [ { "lv":"middle", "tp":"r-info", "d":2, "p":"지문(영어 60~3600자)", "qs":[ { "s":"질문", "c":["보기1","보기2","보기3","보기4"], "a":1, "why":"해설(한국어)" } ] } ]
//   · 독해 문제만 받아요(어휘·문법은 자동 생성기가 만들어요). 지문 하나에 질문 1~4개(짧은 지문은 1개, 수능형 장문은 3개).
//   · 정답 위치는 여기서 섞어요. 규칙에 어긋나는 문제는 이유와 함께 건너뛰고, 통과한 것만 v=2 로 넣어요.
import fs from 'node:fs';
import { fp, readAll, append, problems, writeMeta, today } from './bank-io.mjs';

const f = process.argv[2]; if (!f) { console.error('사용법: bank-add.mjs new-items.json'); process.exit(2); }
const items = JSON.parse(fs.readFileSync(f, 'utf8')), have = new Set(readAll().map((q) => q.id)), out = [], skip = [];
const SRC = /^[a-z0-9-]{1,20}$/.test(process.env.BANK_SRC || '') ? process.env.BANK_SRC : 'claude';
const heads = new Set(readAll().filter((q) => q.p).map((q) => q.p.trim().slice(0, 80).toLowerCase()));
let seed = Date.now() % 100003; const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
for (const it of items) {
  if (!Array.isArray(it.qs) || it.qs.length < 1 || it.qs.length > 4) { skip.push('질문 개수(1~4) 어긋남: ' + String(it.p).slice(0, 30)); continue; }
  const head = String(it.p || '').trim().slice(0, 80).toLowerCase();
  if (heads.has(head)) { skip.push('이미 있는 지문: ' + head.slice(0, 30)); continue; }
  heads.add(head);
  for (const x of it.qs) {
    const order = x.c.map((_, i) => i).sort(() => rand() - 0.5);
    const q = { lv: it.lv, ty: 'reading', tp: it.tp, d: it.d || 2, s: x.s, c: order.map((i) => x.c[i]), a: order.indexOf(x.a), why: x.why, p: it.p, src: SRC, at: today(), v: 2 };
    q.id = fp(q); const pr = problems(q);
    if (pr.length) { skip.push(`${pr.join(',')} :: ${String(x.s).slice(0, 40)}`); continue; }
    if (have.has(q.id)) { skip.push('중복 :: ' + String(x.s).slice(0, 40)); continue; }
    have.add(q.id); out.push(q);
  }
}
append(out); const m = writeMeta();
console.log(`독해 ${out.length}문항 추가 · 건너뜀 ${skip.length} → 은행 ${m.total}문항`); skip.forEach((s) => console.log('  건너뜀:', s));
