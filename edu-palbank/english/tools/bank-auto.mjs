// PALEnglishBank 어휘·문법 문제 자동 생성 (매일 GitHub Actions 가 돌려요)
//   node bank-auto.mjs --sentences eng_sentences.tsv --freq google-10000.txt [--per 30] [--date 2026-12-11]
//   · 문장: Tatoeba 영어 문장(CC BY 2.0 FR, https://tatoeba.org) — "번호<TAB>언어<TAB>문장" 모양
//   · 단어 빈도표: 자주 쓰는 영어 단어 순서(윗줄일수록 쉬운 단어)
// 만드는 법: 문장 속 단어 하나를 빈칸으로 만들고 정답은 원문 그대로. 오답 보기는 빈도·길이·어미가 비슷한 다른 단어(어휘)나
// 같은 문법 묶음의 다른 형태(문법)예요. 정답이 원문이라 틀릴 수 없지만 "오답 보기도 들어갈 수 있는" 모호함은 남을 수 있어서
// v=1(검수 전)로 넣고, 매일 Claude 예약 작업이 읽어 보고 v=2(통과) 또는 격리해요.
import fs from 'node:fs';
import { fp, readAll, append, readQuarantine, today, problems, writeMeta } from './bank-io.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const PER = Number(arg('per', 30)), DATE = arg('date', today());
const sentFile = arg('sentences'), freqFile = arg('freq');
if (!sentFile || !freqFile) { console.error('사용법: node bank-auto.mjs --sentences <tsv> --freq <txt> [--per 30] [--date YYYY-MM-DD]'); process.exit(2); }

// 날짜가 같으면 같은 결과가 나오도록 씨앗 있는 난수
function rng(seed) { let h = 1779033703 ^ seed.length; for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } let a = h >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng('edu-english-' + DATE);
const pick = (a) => a[Math.floor(R() * a.length)];
const shuffle = (a) => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

const words = fs.readFileSync(freqFile, 'utf8').split(/\r?\n/).map((w) => w.trim().toLowerCase()).filter((w) => /^[a-z]+$/.test(w));
const rank = new Map(); words.forEach((w, i) => { if (!rank.has(w)) rank.set(w, i + 1); });
const CONTR = new Set(["i'm", "don't", "it's", "can't", "isn't", "he's", "she's", "that's", "didn't", "i'll", "you're", "we're", "they're", "let's", "doesn't", "won't", "there's", "what's", "wasn't", "i've", "i'd", "aren't", "couldn't", "wouldn't", "haven't"]);

const PREPS = ['in', 'on', 'at', 'to', 'for', 'with', 'of', 'from', 'by', 'about', 'into', 'over', 'under', 'between', 'through', 'during', 'before', 'after', 'near', 'across'];
const CLOSED = new Set([...PREPS, 'the', 'a', 'an', 'i', 'me', 'my', 'mine', 'you', 'your', 'he', 'him', 'his', 'she', 'her', 'hers', 'it', 'its', 'we', 'us', 'our', 'they', 'them', 'their', 'this', 'that', 'these', 'those', 'and', 'but', 'or', 'so', 'if', 'when', 'while', 'because', 'than', 'then', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'do', 'does', 'did', 'have', 'has', 'had', 'will', 'would', 'can', 'could', 'should', 'may', 'might', 'must', 'not', 'no', 'yes', 'what', 'who', 'where', 'why', 'how', 'which', 'there', 'here', 'very', 'too', 'also', 'just', 'some', 'any', 'all', 'one', 'two', 'three', 'out', 'up', 'down', 'off', 'as', 'like', 'more', 'most', 'much', 'many']);
const GROUPS = [
  { tp: 'g-be', set: ['am', 'is', 'are'], d: 1, note: '주어에 맞는 be동사: I → am, he/she/it/단수 → is, you/we/they/복수 → are.' },
  { tp: 'g-have', set: ['has', 'have'], d: 2, note: '주어가 3인칭 단수(he, she, it)이면 has, 그 밖에는 have 예요. (do/does/will/to 뒤에는 항상 have)' },
  { tp: 'g-pron', set: ['I', 'me', 'my'], d: 1, note: '주어 자리는 I, 목적어 자리는 me, 명사 앞(소유)은 my 예요.' },
  { tp: 'g-pron', set: ['he', 'him', 'his'], d: 1, note: '주어 he / 목적어 him / 소유 his.' },
  { tp: 'g-pron', set: ['she', 'her', 'hers'], d: 1, note: '주어 she / 목적어·소유 her / 소유대명사 hers.' },
  { tp: 'g-pron', set: ['we', 'us', 'our'], d: 1, note: '주어 we / 목적어 us / 소유 our.' },
  { tp: 'g-pron', set: ['they', 'them', 'their'], d: 1, note: '주어 they / 목적어 them / 소유 their.' },
  { tp: 'g-art', set: ['a', 'an'], d: 1, note: '다음 단어가 자음 소리로 시작하면 a, 모음 소리로 시작하면 an.' },
  { tp: 'g-prep', set: PREPS, d: 2, note: '전치사는 뒤의 말과 함께 굳어진 표현이 많아요. 문장 전체의 뜻을 보고 골라요.', pick4: true }
];

/* ---------- 문장 고르기 ---------- */
const sentences = []; // {id, text, toks:[{w,lw,i,j}], lv}
for (const line of fs.readFileSync(sentFile, 'utf8').split('\n')) {
  const [id, lang, text] = line.split('\t');
  if (!text || (lang && lang !== 'eng')) continue;
  if (!/^[A-Z][A-Za-z ,.'?!-]+[.?!]$/.test(text) || /--|\.\.|\s{2}/.test(text)) continue;
  const toks = []; const re = /[A-Za-z]+(?:'[A-Za-z]+)?/g; let m;
  while ((m = re.exec(text))) toks.push({ w: m[0], lw: m[0].toLowerCase(), i: m.index, j: m.index + m[0].length });
  if (toks.length < 4 || toks.length > 22) continue;
  let maxRank = 0, ok = true;
  toks.forEach((t, k) => {
    if (t.lw.includes("'")) { if (!CONTR.has(t.lw)) ok = false; return; }
    const r = rank.get(t.lw);
    if (!r) { ok = false; return; }
    if (k > 0 && t.w !== t.lw && t.w !== 'I') ok = false; // 문장 중간의 대문자 = 이름 등
    maxRank = Math.max(maxRank, r);
  });
  if (!ok) continue;
  const n = toks.length;
  const lv = n <= 9 && maxRank <= 1500 ? 'elementary' : n <= 15 && maxRank <= 4000 ? 'middle' : maxRank <= 10000 ? 'high' : null;
  if (lv) sentences.push({ id, text, toks, lv });
}
console.log(`쓸 수 있는 문장 ${sentences.length}개 (초 ${sentences.filter((s) => s.lv === 'elementary').length} · 중 ${sentences.filter((s) => s.lv === 'middle').length} · 고 ${sentences.filter((s) => s.lv === 'high').length})`);

const have = new Set(readAll().map((q) => q.id)); Object.keys(readQuarantine().ids).forEach((id) => have.add(id));
const usedSent = new Set(); // 오늘 같은 문장을 두 번 쓰지 않아요
const blank = (s, t) => s.text.slice(0, t.i) + '_____' + s.text.slice(t.j);
const cap = (w, t) => (t.i === 0 ? w[0].toUpperCase() + w.slice(1) : w);
const endClass = (w) => (/ing$/.test(w) ? 'ing' : /ed$/.test(w) ? 'ed' : /ly$/.test(w) ? 'ly' : /(tion|sion)$/.test(w) ? 'tion' : /s$/.test(w) ? 's' : /er$/.test(w) ? 'er' : 'x');

const BAND = { elementary: [200, 1500], middle: [1000, 4000], high: [2500, 10000] };
function makeVocab(s) {
  const [lo, hi] = BAND[s.lv];
  const cands = s.toks.filter((t) => /^[a-z]{4,}$/.test(t.lw) && !CLOSED.has(t.lw) && rank.get(t.lw) >= lo && rank.get(t.lw) <= hi);
  if (!cands.length) return null;
  const t = pick(cands), r = rank.get(t.lw), inSent = new Set(s.toks.map((x) => x.lw));
  const pool = words.filter((w) => { const rw = rank.get(w); return rw >= r * 0.6 && rw <= r * 1.6 && w !== t.lw && !inSent.has(w) && !CLOSED.has(w) && w.length >= 4 && Math.abs(w.length - t.lw.length) <= 2 && endClass(w) === endClass(t.lw) && w.slice(0, 4) !== t.lw.slice(0, 4); });
  if (pool.length < 3) return null;
  const opts = shuffle(pool).slice(0, 3).concat([t.lw]);
  const order = shuffle(opts.map((_, i) => i)), c = order.map((i) => cap(opts[i], t));
  const band = (r - lo) / (hi - lo);
  return { lv: s.lv, ty: 'vocab', tp: 'v-cloze', d: band < 0.33 ? 1 : band < 0.66 ? 2 : 3, s: '빈칸에 알맞은 단어는?\n' + blank(s, t), c, a: order.indexOf(3), w: t.lw, why: `정답: ${t.w}\n완성된 문장: ${s.text}`, src: 'tatoeba:' + s.id };
}
function makeGrammar(s, g) {
  const set = g.set.map((x) => x.toLowerCase());
  const cands = s.toks.filter((t) => set.includes(t.lw) && !t.w.includes("'"));
  if (!cands.length) return null;
  const t = pick(cands);
  let opts;
  if (g.pick4) { const others = shuffle(PREPS.filter((p) => p !== t.lw)).slice(0, 3); opts = [t.lw].concat(others); }
  else opts = [t.lw].concat(set.filter((x) => x !== t.lw));
  const order = shuffle(opts.map((_, i) => i)), c = order.map((i) => (t.w === 'I' || t.i > 0 ? (g.tp === 'g-pron' && opts[i] === 'i' ? 'I' : opts[i]) : cap(opts[i], t)));
  const ans = order.indexOf(0);
  return { lv: s.lv, ty: 'grammar', tp: g.tp, d: g.d, s: '빈칸에 알맞은 말은?\n' + blank(s, t), c: c.map((x) => (x === 'i' ? 'I' : x)), a: ans, why: `정답: ${c[ans]}\n${g.note}\n완성된 문장: ${s.text}`, src: 'tatoeba:' + s.id };
}

/* ---------- 오늘 분량 만들기 ---------- */
const out = [], stat = {};
for (const lv of ['elementary', 'middle', 'high']) {
  const pool = shuffle(sentences.filter((s) => s.lv === lv));
  const want = [['vocab', null, PER]].concat(GROUPS.map((g, i) => ['grammar', g, Math.max(2, Math.round(PER / GROUPS.length))]));
  for (const [ty, g, n] of want) {
    let made = 0;
    for (const s of pool) {
      if (made >= n) break;
      if (usedSent.has(s.id + ty + (g ? g.tp + g.set[0] : ''))) continue;
      const q = ty === 'vocab' ? makeVocab(s) : makeGrammar(s, g);
      if (!q) continue;
      Object.assign(q, { at: DATE, v: 1 }); q.id = fp(q);
      if (have.has(q.id) || problems(q).length) continue;
      have.add(q.id); usedSent.add(s.id + ty + (g ? g.tp + g.set[0] : '')); out.push(q); made++;
    }
    stat[`${lv}/${g ? g.tp : 'vocab'}`] = made;
  }
}
append(out);
const meta = writeMeta();
console.log(`${DATE}: 새 문제 ${out.length}개 추가 → 은행 전체 ${meta.total}문항`);
console.log(JSON.stringify(stat));
