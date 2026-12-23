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

  /* ---------- 시험 코드로 나눠 주기 (palmath/ebexam/{코드}, 규칙: docs/PALMATH-EBEXAM-RULES.md) ---------- */
  const LIM = { qs: 150000, key: 60000, n: 80, figs: 12 };
  /** 문제 목록 → { meta, qs(JSON 글, 정답 없음), key(JSON 글), figKeys }. 크기가 한도를 넘으면 Error */
  function makeExam(list, o) {
    if (!list.length) throw new Error('문제를 골라 주세요');
    if (list.length > LIM.n) throw new Error('한 시험에는 최대 ' + LIM.n + '문제까지 담을 수 있어요');
    const kindOf = (q) => (q.choice ? 'c' : gradable(q) ? 't' : 's'), now = o.now !== undefined ? o.now : Date.now(), days = Math.max(1, Math.min(90, Math.round(Number(o.days) || 7)));
    const qs = list.map((q) => { const r = { s: q.stem }; if (q.choice) r.c = q.choices; if (q.figKey) r.f = q.figKey; return r; });
    const key = list.map((q) => ({ k: kindOf(q), a: q.choice ? q.answerNo : q.answer, st: q.steps, e: q.explain }));
    const figKeys = Array.from(new Set(list.map((q) => q.figKey).filter(Boolean)));
    if (figKeys.length > LIM.figs) throw new Error('그림이 있는 문제가 너무 많아요(최대 ' + LIM.figs + '개)');
    const qj = JSON.stringify(qs), kj = JSON.stringify(key);
    if (qj.length > LIM.qs) throw new Error('문제 글이 너무 길어요. 문제 수를 줄여 주세요');
    if (kj.length > LIM.key) throw new Error('정답·풀이 글이 너무 길어요. 문제 수를 줄여 주세요');
    return { meta: { title: String(o.title || '수학 시험').slice(0, 120), n: list.length, owner: o.uid, until: now + days * 86400000 - 60000, at: now, released: false, kinds: key.map((k) => k.k).join('') }, qs: qj, key: kj, figKeys };
  }
  /** 학생 한 명 채점: answers = 문항별 응답(객관식은 보기 번호, 나머지는 글) → { marks: [1 정답 | 0 오답 | -1 스스로 확인], correct, total(자동 채점 문항 수) } */
  function gradeStudent(key, answers) {
    const marks = key.map((k, i) => { if (k.k === 's') return -1; const r = answers[i]; if (r === undefined || r === null || r === '') return 0; return check({ choice: k.k === 'c', answerNo: k.k === 'c' ? Number(k.a) : 0, answer: String(k.a) }, r) ? 1 : 0; });
    return { marks, correct: marks.filter((m) => m === 1).length, total: marks.filter((m) => m !== -1).length };
  }
  /** 코드 만들기: 헷갈리는 글자(0 O 1 I) 뺀 10자 */
  const newCode = (rnd) => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 10; i++) c += A[Math.floor((rnd ? rnd() : Math.random()) * A.length)]; return c; };
  const joinChunks = (v) => (!v ? '' : (Array.isArray(v) ? v : Object.keys(v).sort((a, b) => a - b).map((k) => v[k])).filter((x) => typeof x === 'string').join(''));
  /** 긴 글(그림 base64)을 규칙 한도(조각 ≤ 400000자, 조각 번호 0~9)에 맞게 쪼개요 */
  const chunk = (str) => { const out = {}; const n = Math.ceil(str.length / 300000); if (n > 10) throw new Error('그림이 너무 커요'); for (let i = 0; i < n; i++) out[i] = str.slice(i * 300000, (i + 1) * 300000); return out; };
  PAL.edubook = { flatten, norm, num, gradable, check, makeExam, gradeStudent, newCode, joinChunks, chunk, LIM };
  if (typeof module !== 'undefined') module.exports = PAL.edubook;
})(typeof window !== 'undefined' ? window : globalThis);
