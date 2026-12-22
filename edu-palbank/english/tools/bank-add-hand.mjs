// 손으로 쓴 고등 어휘·문법 문제를 은행에 넣어요: node bank-add-hand.mjs   (hand-high.mjs 의 VOCAB · GRAMMAR)
// 규칙에 어긋나거나 이미 있는 문제는 건너뛰고, 통과한 것만 v=2 로 넣어요. 같은 파일로 여러 번 돌려도 중복되지 않아요.
import { fp, readAll, append, problems, writeMeta, today } from './bank-io.mjs';
import { VOCAB, GRAMMAR } from './hand-high.mjs';
let seed = 20261222; const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const shuffle = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const all = readAll(), have = new Set(all.map((q) => q.id)), haveWords = new Set(all.filter((q) => q.lv === 'high' && q.ty === 'vocab').map((q) => q.w));
const out = [], skip = [];
const put = (q) => { q.id = fp(q); const pr = problems(q); if (pr.length) return skip.push(`${pr.join(',')} :: ${q.s.slice(0, 40)}`); if (have.has(q.id)) return skip.push('중복 :: ' + q.s.slice(0, 40)); have.add(q.id); out.push(q); };
for (const [w, pos, ko, sent] of VOCAB) {
  if (haveWords.has(w)) { skip.push('이미 있는 단어: ' + w); continue; }
  const re = new RegExp('\\b' + w + '\\b'); if (!re.test(sent)) { skip.push('문장에 단어 없음: ' + w); continue; }
  const others = shuffle(VOCAB.filter((x) => x[1] === pos && x[0] !== w && !haveWords.has(x[0]) || (x[1] === pos && x[0] !== w))).slice(0, 3).map((x) => x[0]);
  const c = shuffle([w].concat(others));
  put({ lv: 'high', ty: 'vocab', tp: 'v-cloze', d: pos === 'v' ? 2 : 3, s: `빈칸에 알맞은 단어는? (${ko})\n${sent.replace(re, '_____')}`, c, a: c.indexOf(w), w, why: `정답: ${w} = ${ko}\n완성된 문장: ${sent}`, src: 'hand', at: today(), v: 2 });
}
for (const [tp, d, sent, ch, a, why] of GRAMMAR) {
  const c = shuffle(ch.map((t, i) => [t, i])), ans = ch[a];
  put({ lv: 'high', ty: 'grammar', tp, d, s: `빈칸에 알맞은 말은?\n${sent}`, c: c.map((x) => x[0]), a: c.findIndex((x) => x[1] === a), why: `정답: ${ans}\n${why}\n완성된 문장: ${sent.replace('_____', ans)}`, src: 'hand', at: today(), v: 2 });
}
append(out); const m = writeMeta();
console.log(`추가 ${out.length}문항 · 건너뜀 ${skip.length} → 은행 ${m.total}문항 (고등 어휘 ${m.byLevel.high.vocab} · 고등 문법 ${m.byLevel.high.grammar})`); skip.forEach((s) => console.log('  건너뜀:', s));
