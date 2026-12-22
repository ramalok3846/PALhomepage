// Edu Book 항목 → 문제지 문항 바꾸기 (화면 없이 시험할 수 있게 따로 뒀어요: node palacademy/tests/edubook.test.mjs)
const uid = (n = 8) => Math.random().toString(36).slice(2, 2 + n) + Date.now().toString(36).slice(-3);
export const AREA_NAME = { problem: '문제', grammar: '문법', reading: '리딩', listening: '리스닝' };
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const br = (s) => esc(s).replace(/\r?\n/g, '<br>');   // $수식$ 은 그대로 둬요 (편집기가 $…$ 를 수식으로 그려요)

/** 책 안의 항목들 → 가져올 수 있는 문항 목록 */
export function flattenItems(bid, items) {
  const out = [];
  Object.entries(items || {}).filter(([, v]) => v && typeof v === 'object').sort((a, b) => (a[1].ord || 0) - (b[1].ord || 0) || (a[1].at || 0) - (b[1].at || 0)).forEach(([iid, it]) => {
    const d = it && it.d; if (!d || !AREA_NAME[it.area]) return;
    const ctx = it.area === 'reading' ? d.passage : it.area === 'listening' ? d.script : '';
    const list = it.area === 'problem' ? [d] : (Array.isArray(d.questions) ? d.questions : []);
    list.forEach((q, k) => {
      if (!q || !q.stem) return;
      out.push({ id: `${bid}:${iid}:${k}`, area: it.area, title: d.title || '', unit: d.unit || '', tier: Math.max(0, Math.min(5, Number(d.difficulty) || 0)), no: q.no || '', passage: String(ctx || ''), stem: String(q.stem), choices: Array.isArray(q.choices) ? q.choices.map(String) : [], answer: q.answer == null ? '' : String(q.answer), explain: String(q.explain || ''), steps: Array.isArray(d.steps) ? d.steps.map(String) : [] });
    });
  });
  return out;
}
/** 문제지 문항 모양으로 바꾸기 (enbank.jsx 의 toEnProblem 과 같은 모양) */
export function toEbProblem(q) {
  const obj = q.choices.length > 0, ans = String(q.answer || '').trim();
  const sols = q.steps.length ? [{ title: '풀이', body: q.steps.map(br).join('<br>') }] : q.explain ? [{ title: '해설', body: br(q.explain) }] : [];
  return {
    id: uid(), bank: 'eb:' + q.id, section: '', type: obj ? '객관식' : '단답형',
    stem: (q.passage ? br(q.passage) + '<br><br>' : '') + br(q.stem), fig: '', choices: obj ? q.choices.map(br) : [],
    answer: obj ? (/^\d+$/.test(ans) ? ans : br(ans)) : br(ans), sols, note: '', difficulty: q.tier || 3, unit: q.unit || q.title || AREA_NAME[q.area], source: '', points: 0,
  };
}

