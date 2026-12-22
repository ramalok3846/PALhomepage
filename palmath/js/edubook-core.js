/* PALMath × PAL Edu Book: Edu Book 책장의 수학 문제(items/{bid}/{iid}, area=problem)를 팔매스에서 풀고 시험지로 만드는 변환 · 채점.
 * 읽기만 해요(본인 책장). 화면: /palmath/edubook/ · 시험: node palmath/tests/edubook.test.js */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const strTex = (s) => String(s == null ? '' : s);
  /** 책 안의 항목들 → 문제 목록 (ord 순). choices 가 있으면 객관식 */
  function flatten(bid, items) {
    return Object.entries(items || {}).filter(([, v]) => v && typeof v === 'object' && v.area === 'problem' && v.d && v.d.stem)
      .sort((a, b) => (a[1].ord || 0) - (b[1].ord || 0) || (a[1].at || 0) - (b[1].at || 0))
      .map(([iid, it]) => {
        const d = it.d, ch = Array.isArray(d.choices) ? d.choices.map(strTex).filter((x) => x !== '') : [], ans = strTex(d.answer).trim();
        const no = /^\d+$/.test(ans) ? Number(ans) : 0;
        return { id: bid + ':' + iid, bid, iid, no: d.no || '', unit: strTex(d.unit), type: strTex(d.type), tier: Math.max(1, Math.min(5, Number(d.difficulty) || 3)), stem: strTex(d.stem), choices: ch,
          choice: ch.length >= 2 && no >= 1 && no <= ch.length, answerNo: ch.length >= 2 && no >= 1 && no <= ch.length ? no : 0, answer: ans, steps: Array.isArray(d.steps) ? d.steps.map(strTex) : [], explain: strTex(d.explain), figKey: d.fig && d.fig.key ? String(d.fig.key) : '' };
      });
  }
  /** 비교용으로 다듬기: $ · 공백 · 단위 앞뒤 공백 · 같은 뜻의 기호를 맞춰요 */
  const norm = (s) => strTex(s).replace(/\$/g, '').replace(/\\left|\\right|\\,|\\!|\\;|\\ /g, '').replace(/\\dfrac|\\tfrac/g, '\\frac').replace(/−|–/g, '-').replace(/[×·]/g, '*').replace(/\s+/g, '').replace(/[.。]$/, '').toLowerCase();
  /** 숫자(정수·소수·분수)로 읽을 수 있으면 값, 아니면 null */
  function num(s) {
    s = norm(s).replace(/\\frac\{(-?\d+)\}\{(-?\d+)\}/g, '$1/$2'); const m = /^(-?\d+(?:\.\d+)?)(?:\/(-?\d+))?$/.exec(s); if (!m) return null;
    const v = m[2] ? Number(m[1]) / Number(m[2]) : Number(m[1]); return Number.isFinite(v) ? v : null;
  }
  /** 자동 채점할 수 있는 문제인가? 객관식이거나, 정답이 숫자·단순한 글이면 true. 식·긴 풀이 답이면 false(스스로 확인) */
  const gradable = (q) => q.choice || (!!q.answer && (num(q.answer) !== null || (norm(q.answer).length <= 12 && !/[\\^_{}=<>]/.test(norm(q.answer)))));
  /** 채점. 객관식은 보기 번호(1부터), 주관식은 글 */
  function check(q, resp) {
    if (q.choice) return Number(resp) === q.answerNo;
    const a = num(q.answer), r = num(resp); if (a !== null && r !== null) return Math.abs(a - r) < 1e-9;
    return norm(resp) !== '' && norm(resp) === norm(q.answer);
  }
  PAL.edubook = { flatten, norm, num, gradable, check };
  if (typeof module !== 'undefined') module.exports = PAL.edubook;
})(typeof window !== 'undefined' ? window : globalThis);
