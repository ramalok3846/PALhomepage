// Edu Book 항목 → 문제지 문항 바꾸기 (화면 없이 시험할 수 있게 따로 뒀어요: node palacademy/tests/edubook.test.mjs)
const uid = (n = 8) => Math.random().toString(36).slice(2, 2 + n) + Date.now().toString(36).slice(-3);
export const AREA_NAME = { word: '단어', problem: '문제', grammar: '문법', reading: '리딩', listening: '리스닝' };
export const WORD_MODES = { ko: '영어 → 뜻 쓰기', en: '뜻 → 영어 쓰기', choice: '영어 → 뜻 고르기 (객관식)' };
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const br = (s) => esc(s).replace(/\r?\n/g, '<br>');   // $수식$ 은 그대로 둬요 (편집기가 $…$ 를 수식으로 그려요)

/** 책 안의 항목들 → 가져올 수 있는 문항 목록 */
export function flattenItems(bid, items) {
  const out = [];
  Object.entries(items || {}).filter(([, v]) => v && typeof v === 'object').sort((a, b) => (a[1].ord || 0) - (b[1].ord || 0) || (a[1].at || 0) - (b[1].at || 0)).forEach(([iid, it]) => {
    const d = it && it.d; if (!d || !AREA_NAME[it.area]) return;
    if (it.area === 'word') { if (d.word && d.meaning) out.push({ id: `${bid}:${iid}:0`, area: 'word', title: '', unit: d.unit || '', tier: 0, no: '', passage: '', stem: String(d.word), choices: [], answer: String(d.meaning), explain: '', steps: [], pron: String(d.pron || ''), pos: String(d.pos || ''), example: String(d.example || ''), exampleKo: String(d.exampleKo || '') }); return; }
    const ctx = it.area === 'reading' ? d.passage : it.area === 'listening' ? d.script : '';
    const list = it.area === 'problem' ? [d] : (Array.isArray(d.questions) ? d.questions : []);
    list.forEach((q, k) => {
      if (!q || !q.stem) return;
      out.push({ id: `${bid}:${iid}:${k}`, figKey: it.area === 'problem' && d.fig && d.fig.key ? String(d.fig.key) : '', area: it.area, title: d.title || '', unit: d.unit || '', tier: Math.max(0, Math.min(5, Number(d.difficulty) || 0)), no: q.no || '', passage: String(ctx || ''), stem: String(q.stem), choices: Array.isArray(q.choices) ? q.choices.map(String) : [], answer: q.answer == null ? '' : String(q.answer), explain: String(q.explain || ''), steps: Array.isArray(d.steps) ? d.steps.map(String) : [] });
    });
  });
  return out;
}
const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
/** 단어 → 문제지 문항. mode: ko(영→뜻 쓰기) · en(뜻→영 쓰기) · choice(영→뜻 객관식, 오답 보기는 pool 의 다른 뜻에서 — 같은 단어는 같은 보기가 나와요) */
function wordProblem(q, mode, pool) {
  const ex = q.example ? [{ title: '예문', body: br(q.example) + (q.exampleKo ? '<br>' + br(q.exampleKo) : '') }] : [];
  const head = br(q.stem) + (q.pron ? ' ' + br(q.pron) : '') + (q.pos ? ' (' + br(q.pos) + ')' : '');
  const base = { id: uid(), bank: 'eb:' + q.id, section: '', fig: '', note: '', difficulty: 2, unit: q.unit || '단어', source: '', points: 0, sols: ex };
  if (mode === 'en') return Object.assign(base, { type: '단답형', stem: '다음 뜻에 알맞은 영어 단어를 쓰세요.<br>' + br(q.answer), choices: [], answer: br(q.stem) });
  if (mode === 'choice') {
    const seen = new Set([q.answer.trim()]), wrong = [];
    (pool || []).filter((x) => x.area === 'word' && x.id !== q.id).sort((a, b) => hash(q.id + a.id) - hash(q.id + b.id)).forEach((x) => { const m = x.answer.trim(); if (wrong.length < 3 && m && !seen.has(m)) { seen.add(m); wrong.push(x.answer); } });
    if (wrong.length === 3) {
      const all = [q.answer].concat(wrong).sort((a, b) => hash(q.id + a) - hash(q.id + b));
      return Object.assign(base, { type: '객관식', stem: '다음 영어 단어의 뜻으로 알맞은 것은?<br>' + head, choices: all.map(br), answer: String(all.indexOf(q.answer) + 1) });
    }
  }
  return Object.assign(base, { type: '단답형', stem: '다음 영어 단어의 뜻을 쓰세요.<br>' + head, choices: [], answer: br(q.answer) });
}
/** Realtime Database 에 조각으로 저장된 그림(배열 또는 {0:…,1:…}) → 이어 붙인 base64 문자열 */
export function joinChunks(v) {
  if (!v) return '';
  const list = Array.isArray(v) ? v : Object.keys(v).sort((a, b) => Number(a) - Number(b)).map((k) => v[k]);
  return list.filter((x) => typeof x === 'string').join('');
}
/** 문제지 문항 모양으로 바꾸기 (enbank.jsx 의 toEnProblem 과 같은 모양) */
export function toEbProblem(q, opt) {
  if (q.area === 'word') return wordProblem(q, (opt && opt.wordMode) || 'ko', opt && opt.pool);
  const obj = q.choices.length > 0, ans = String(q.answer || '').trim();
  const sols = q.steps.length ? [{ title: '풀이', body: q.steps.map(br).join('<br>') }] : q.explain ? [{ title: '해설', body: br(q.explain) }] : [];
  return {
    id: uid(), bank: 'eb:' + q.id, section: '', type: obj ? '객관식' : '단답형',
    stem: (q.passage ? br(q.passage) + '<br><br>' : '') + br(q.stem), fig: '', choices: obj ? q.choices.map(br) : [],
    answer: obj ? (/^\d+$/.test(ans) ? ans : br(ans)) : br(ans), sols, note: '', difficulty: q.tier || 3, unit: q.unit || q.title || AREA_NAME[q.area], source: '', points: 0,
  };
}

