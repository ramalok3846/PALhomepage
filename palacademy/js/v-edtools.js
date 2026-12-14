/* PAL 아카데미 — 한글 · 워드 편집기 도우미: 문제은행 넣기 + AI 글쓰기
 *  AC.edTools.make(adapter) → { buttons: [문제은행, AI 도우미], panel }  (편집기 옆에 panel 을 붙여 쓰세요)
 *  adapter: { selection(): Promise<string>, text(): Promise<string>, put(text, mode 'replace'|'after'): Promise<boolean>, title, subject } */
(function (g) {
  'use strict';
  const AC = g.AC, { el, toast } = AC;

  /* ----- 수식(LaTeX) → 읽기 쉬운 글 ----- */
  const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', n: 'ⁿ', '-': '⁻', '+': '⁺' };
  const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };
  const SYM = { times: '×', div: '÷', cdot: '·', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', pm: '±', mp: '∓', pi: 'π', theta: 'θ', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', lambda: 'λ', mu: 'μ', sigma: 'σ', omega: 'ω', infty: '∞', circ: '°', angle: '∠', triangle: '△', therefore: '∴', because: '∵', in: '∈', cup: '∪', cap: '∩', subset: '⊂', to: '→', rightarrow: '→', Rightarrow: '⇒', Leftrightarrow: '⇔', sum: 'Σ', int: '∫', degree: '°', parallel: '∥', perp: '⊥', sim: '∽', equiv: '≡', approx: '≈', ldots: '…', cdots: '⋯', log: 'log', sin: 'sin', cos: 'cos', tan: 'tan', lim: 'lim', quad: ' ', qquad: '  ' };
  function tex2text(t) {
    let s = String(t);
    for (let i = 0; i < 6; i++) s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (m, a, b) => (/^[\w.]+$/.test(a) ? a : '(' + a + ')') + '/' + (/^[\w.]+$/.test(b) ? b : '(' + b + ')')).replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, '$1√($2)').replace(/\\sqrt\s*\{([^{}]*)\}/g, (m, a) => '√' + (/^[\w.]+$/.test(a) ? a : '(' + a + ')'));
    s = s.replace(/\\(?:left|right|displaystyle|mathrm|text|textbf|mathbf|operatorname)\s*(?:\{([^{}]*)\})?/g, (m, a) => a || '').replace(/\\([a-zA-Z]+)/g, (m, n) => (n in SYM ? SYM[n] : n)).replace(/\\[,;:! ]/g, ' ').replace(/\\([{}|%$&#_])/g, '$1');
    s = s.replace(/\^\s*\{([^{}]*)\}|\^\s*([\w+-])/g, (m, a, b) => { const x = a != null ? a : b; return [...x].every((c) => SUP[c]) ? [...x].map((c) => SUP[c]).join('') : '^(' + x + ')'; });
    s = s.replace(/_\s*\{([^{}]*)\}|_\s*(\w)/g, (m, a, b) => { const x = a != null ? a : b; return [...x].every((c) => SUB[c]) ? [...x].map((c) => SUB[c]).join('') : '_' + x; });
    return s.replace(/[{}]/g, '').replace(/ {2,}/g, ' ').trim();
  }
  /** 문제 HTML($수식$ · <br> · <svg> 들어 있음) → 글 */
  function html2text(html) {
    const box = document.createElement('div'); box.innerHTML = String(html == null ? '' : html);
    box.querySelectorAll('svg,script,style').forEach((n) => n.remove());
    box.querySelectorAll('[data-tex]').forEach((n) => n.replaceWith('$' + n.getAttribute('data-tex') + '$'));
    box.querySelectorAll('br').forEach((n) => n.replaceWith('\n')); box.querySelectorAll('p,div,li').forEach((n) => n.append('\n'));
    return box.textContent.replace(/\\\(([^]*?)\\\)/g, (m, a) => '$' + a + '$').replace(/\$\$([^$]+)\$\$|\$([^$]+)\$/g, (m, a, b) => tex2text(a || b)).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  const NUM = '①②③④⑤⑥⑦⑧⑨⑩';
  /** 문항들 → 시험지처럼 보이는 글. opt.ans: 정답, opt.sol: 풀이 */
  function problemsText(list, opt) {
    opt = opt || {}; const out = [];
    list.forEach((p, i) => {
      const L = [`${i + 1}. ${html2text(p.stem)}`];
      (p.choices || []).forEach((c, k) => L.push(`${NUM[k] || k + 1 + ')'} ${html2text(c)}`));
      if (opt.ans && p.answer) { const a = String(p.answer); L.push('정답: ' + ((p.choices || []).length && /^[\d,]+$/.test(a) ? a.split(',').map((x) => NUM[Number(x) - 1] || x).join(', ') : html2text(a))); }
      if (opt.sol) (p.sols || []).forEach((s) => L.push('풀이: ' + html2text(s.body)));
      out.push(L.join('\n'));
    });
    return out.join('\n\n');
  }

  /* ----- AI 글쓰기 ----- */
  const QUICK = [['다듬기', '고른 글을 자연스럽고 정확한 문장으로 다듬어 줘. 뜻은 바꾸지 마.'], ['요약', '고른 글(없으면 문서 전체)을 핵심만 3~5줄로 요약해 줘.'], ['쉽게', '초·중학생도 이해하도록 쉬운 말로 풀어 써 줘.'], ['늘리기', '내용을 더 자세히 풀어서 늘려 써 줘.'], ['영어로', '자연스러운 영어로 번역해 줘.'], ['한국어로', '자연스러운 한국어로 번역해 줘.'], ['오탈자', '오탈자와 띄어쓰기만 고쳐 줘. 다른 건 바꾸지 마.'], ['문제 만들기', '이 내용으로 확인 문제 5개(객관식 ①~⑤ 보기 포함)와 정답을 만들어 줘.']];
  function make(a) {
    const out = el('textarea', { class: 'edt-out', rows: 9, placeholder: 'AI 가 쓴 글이 여기에 나와요. 고쳐서 문서에 넣을 수 있어요.' });
    const ins = el('textarea', { class: 'edt-ins', rows: 3, placeholder: '무엇을 할까요? 예: 이 문단을 더 쉽게 써 줘 / 제곱근 개념 설명을 5줄로 써 줘' });
    const state = el('div', { class: 'edt-state faint' }, ''), selBox = el('div', { class: 'edt-sel faint' }, '');
    let busy = false, lastSel = '';
    const readSel = async () => { try { lastSel = (await a.selection()) || ''; } catch (e) { lastSel = ''; } selBox.textContent = lastSel ? `고른 글 ${lastSel.length}자: “${lastSel.slice(0, 40).replace(/\s+/g, ' ')}${lastSel.length > 40 ? '…' : ''}”` : '고른 글이 없어요 — 문서 글을 참고하거나 새로 써 줘요.'; return lastSel; };
    async function run(instruction) {
      if (busy) return; if (!String(instruction || '').trim()) return toast('요청을 적어 주세요.', 'err');
      busy = true; state.textContent = 'AI 가 쓰는 중…'; panel.classList.add('busy');
      try {
        const selection = lastSel || await readSel();
        const doc = selection ? null : { text: String(await a.text().catch(() => '')).slice(0, 12000) };
        const r = await AC.ai('write', { instruction, selection, doc: Object.assign({ title: a.title && a.title(), subject: a.subject && a.subject() }, doc || {}) });
        out.value = r.text || ''; state.textContent = r.note || (r.text ? '다 썼어요. 읽어 보고 문서에 넣으세요.' : '결과가 비었어요. 요청을 바꿔 보세요.');
      } catch (e) { state.textContent = ''; toast(e.message || String(e), 'err'); } finally { busy = false; panel.classList.remove('busy'); }
    }
    const put = async (mode) => { const t = out.value.trim(); if (!t) return toast('넣을 글이 없어요.', 'err'); let ok = false; try { ok = await a.put(t, mode); } catch (e) { /* 아래 안내 */ } if (ok) toast(mode === 'replace' ? '고른 글을 바꿨어요' : '문서에 넣었어요', 'ok'); else toast('문서에 넣지 못했어요. 글을 복사해서 붙여 넣어 주세요.', 'err'); };
    const panel = el('aside', { class: 'edt-panel' },
      el('div', { class: 'edt-head' }, el('b', {}, 'AI 도우미'), el('span', { class: 'grow' }), el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => setOn(false) }, '닫기')),
      el('div', { class: 'edt-quick' }, QUICK.map(([n, q]) => el('button', { type: 'button', class: 'chip', onclick: () => { ins.value = q; run(q); } }, n))),
      selBox, ins,
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => run(ins.value) }, '써 줘'), el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: readSel }, '고른 글 다시 읽기')), state, out,
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'btn btn-primary btn-sm', title: '고른 글을 이 글로 바꿔요', onclick: () => put('replace') }, '고른 글 바꾸기'), el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => put('after') }, '아래에 넣기'),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => { try { await navigator.clipboard.writeText(out.value); toast('복사했어요', 'ok'); } catch (e) { toast('복사하지 못했어요', 'err'); } } }, '복사')),
      el('p', { class: 'faint', style: 'font-size:.78rem' }, 'AI 는 틀릴 수 있어요. 넣기 전에 꼭 읽어 보세요. 하루 이용 횟수에 한도가 있어요.'));
    const setOn = (v) => { panel.classList.toggle('on', v); if (panel.parentElement) panel.parentElement.classList.toggle('ai-on', v); aiBtn.classList.toggle('on', v); };
    const aiBtn = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'AI 로 다듬기 · 요약 · 번역 · 문제 만들기', onclick: async () => { setOn(!panel.classList.contains('on')); if (panel.classList.contains('on')) { readSel(); ins.focus(); AC.ai('status').then((s) => { if (s && s.enabled === false) state.textContent = '관리자가 AI 를 꺼 두었어요.'; else if (s && !s.configured) state.textContent = 'AI 키가 아직 등록되지 않았어요. 관리자 콘솔 > PAL 아카데미에서 넣어 주세요.'; }).catch(() => {}); } } }, 'AI 도우미');

    async function bank() {
      try { if (!g.ACEditors || !g.ACEditors.bank) throw new Error('문제은행을 아직 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.'); } catch (e) { return toast(e.message, 'err'); }
      const host = el('div', {}); document.body.appendChild(host);
      g.ACEditors.bank(host, { grade: a.grade ? a.grade() : '', kind: a.subject && /영어/.test(a.subject() || '') ? 'en' : 'math',
        onClose: () => host.remove(),
        onInsert: async (list) => {
          host.remove(); if (!list || !list.length) return;
          const ans = await AC.modal('문제 넣기', el('p', {}, `${list.length}문항을 문서에 넣어요. (그림은 글로 옮길 수 없어서 빠져요)`), [{ label: '취소' }, { label: '문제만', primary: true }, { label: '정답 포함' }, { label: '정답·풀이 포함' }]);
          if (!ans || ans === '취소') return;
          const t = problemsText(list, { ans: /정답/.test(ans), sol: /풀이/.test(ans) });
          let ok = false; try { ok = await a.put('\n' + t + '\n', 'after'); } catch (e) { /* 아래 안내 */ }
          if (ok) toast(`${list.length}문항을 넣었어요`, 'ok');
          else { try { await navigator.clipboard.writeText(t); toast('바로 넣지 못해 복사해 두었어요. 문서에서 붙여 넣기(Ctrl+V) 하세요.', 'err'); } catch (e) { toast('문서에 넣지 못했어요.', 'err'); } }
        } });
    }
    const bankBtn = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'PAL 문제은행(수학 · 영어)에서 문제를 골라 문서에 넣어요', onclick: bank }, '문제은행');
    return { buttons: [bankBtn, aiBtn], panel, run };
  }
  AC.edTools = { make, tex2text, html2text, problemsText };
})(window);
