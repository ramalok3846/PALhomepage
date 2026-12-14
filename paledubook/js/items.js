/* PAL Edu Book — 정리한 내용 보기 · 고치기 (단어장 · 리스닝 대본/문제 · 리딩 지문/문제 · 문제)
 *  items/{bid}/{iid} = { area, page, ord, at, d }
 *   word      d = { word, pron, pos, meaning, example, exampleKo, etym, syn[], ant[], unit }
 *   listening d = { title, kind, script, scriptKo, keywords[{word,meaning,etym}], questions[Q] }
 *   reading   d = { title, passage, passageKo, keywords[], questions[Q] }
 *   grammar   d = { title, point, explanation, table[[]], examples[{en, ko, wrong}], tips[], questions[Q] }
 *   problem   d = Q + { unit, difficulty, type, steps[], fig{box, key} }   Q = { no, stem, choices[], answer, explain }
 *   concept   d = { title, unit, body, formulas[], examples[{q, sol, answer}], tips[], fig{box, key} }   (수학 개념)
 *   수식은 LaTeX ($...$ · $$...$$) 로 쓰고 KaTeX 로 그려요. fig.key = 'f_'+iid 그림(페이지에서 잘라 낸 도형 · 그래프)
 *   answer    d = { label, list[{no, answer, explain}] }   (답지 — 답 맞추기로 문제에 채워 넣어요) */
(function (g) {
  'use strict';
  const PEB = g.PEB, { el, mount, toast, modal, fld, arr, speak, typeset, texErrors } = PEB;
  const CIRC = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
  const circ = (n) => CIRC[Number(n) - 1] || n;
  const lines = (s) => String(s || '').split('\n');

  /* ---------- 수학 조각 ---------- */
  function figNode(d) {
    if (!d || !d.fig || !d.fig.key) return null;
    const im = el('img', { class: 'eb-fig', alt: '그림', loading: 'lazy' });
    PEB.imageUrl(d.fig.key).then((u) => { if (u) im.src = u; else im.remove(); }, () => im.remove());
    return im;
  }
  /** 수식 오류 찾기 (문제 · 개념) → [{tex, msg}] */
  function texIssues(it) {
    const d = (it && it.d) || {}; let t = [];
    if (it.area === 'problem') t = [d.stem, d.answer, d.explain].concat(arr(d.choices), arr(d.steps));
    else if (it.area === 'concept') t = [d.title, d.body].concat(arr(d.formulas).map((f) => '$$' + f + '$$'), arr(d.tips), ...arr(d.examples).map((x) => [x.q, x.sol, x.answer]));
    else return [];
    return t.filter(Boolean).reduce((a, x) => a.concat(texErrors(x)), []);
  }
  const errBadge = (it) => { const e = texIssues(it); return e.length ? el('span', { class: 'pill eb-texerr', title: e.map((x) => x.tex + '  →  ' + x.msg).join('\n') }, '수식 오류 ' + e.length) : null; };
  const stars = (n) => el('span', { class: 'eb-dif', title: '난이도 ' + n }, '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n)));

  /* ---------- 공통 조각 ---------- */
  const sayBtn = (text, opts, label) => el('button', { class: 'btn btn-ghost btn-xs', type: 'button', title: '읽어 주기', onclick: (e) => { e.stopPropagation(); speak(text, opts); } }, label || '듣기');
  function scriptNode(text) { // 화자 표시(M:, Professor:)를 굵게
    return el('div', { class: 'eb-script' }, lines(text).map((ln) => { const m = /^([A-Za-z][A-Za-z .()]{0,24}|[MW]):\s*(.*)$/.exec(ln); return el('p', {}, m ? [el('b', {}, m[1] + ': '), m[2]] : ln || ' '); }));
  }
  const passageNode = (text) => el('div', { class: 'eb-passage' }, String(text || '').split(/\n{2,}/).map((p) => el('p', {}, p.replace(/__(.+?)__/g, '$1'))));
  function toggle(label, node) { node.hidden = true; const b = el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: () => { node.hidden = !node.hidden; b.classList.toggle('on', !node.hidden); } }, label); return [b, node]; }
  function keywordsNode(kws) {
    kws = arr(kws); if (!kws.length) return null;
    return el('div', { class: 'eb-kw' }, el('h4', {}, '주요 어휘'), el('table', { class: 'tbl' }, el('tbody', {}, kws.map((k) => el('tr', {}, el('td', {}, el('b', {}, k.word), ' ', sayBtn(k.word, null, '♪')), el('td', {}, k.meaning || ''), el('td', { class: 'faint' }, k.etym ? '어원 · ' + k.etym : ''))))));
  }
  function questionsNode(qs, bare) {
    qs = arr(qs); if (!qs.length) return null;
    const box = el('ol', { class: 'eb-qs' }, qs.map((q) => {
      const ans = el('div', { class: 'eb-ans', hidden: true }, el('b', {}, '정답 '), /^\d+$/.test(q.answer) && arr(q.choices).length ? CIRC[Number(q.answer) - 1] || q.answer : q.answer || '—', q.explain ? el('div', { class: 'muted pre' }, q.explain) : null);
      return el('li', { class: 'eb-q' }, el('div', { class: 'eb-stem pre' }, q.no ? el('span', { class: 'eb-no' }, q.no + '. ') : null, q.stem), figNode(q),
        arr(q.choices).length ? el('ol', { class: 'eb-ch' + (arr(q.choices).every((c) => String(c).length <= 14) ? ' short' : '') }, arr(q.choices).map((c, i) => el('li', {}, el('span', { class: 'eb-ci' }, CIRC[i] || i + 1), ' ', c))) : null,
        el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: (e) => { ans.hidden = !ans.hidden; e.currentTarget.textContent = ans.hidden ? '정답 보기' : '정답 숨기기'; } }, '정답 보기'), ans);
    }));
    return bare ? box : el('div', {}, el('h4', {}, `문제 ${qs.length}개`), box);
  }

  /* ---------- 영역별 보기 ---------- */
  function wordRow(it, o) {
    const d = it.d || {}; o = o || {};
    const node = el('div', { class: 'eb-word' + (o.hide ? ' hide-' + o.hide : '') },
      el('div', { class: 'eb-wh' }, el('span', { class: 'eb-w' }, d.word), d.pron ? el('span', { class: 'faint' }, d.pron) : null, d.pos ? el('span', { class: 'tag' }, d.pos) : null, sayBtn(d.word), el('span', { class: 'grow' }), d.unit ? el('span', { class: 'pill' }, d.unit) : null),
      el('div', { class: 'eb-m', onclick: (e) => e.currentTarget.classList.add('peek') }, d.meaning || el('span', { class: 'faint' }, '(뜻 없음)')),
      d.example ? el('div', { class: 'eb-ex' }, el('span', {}, d.example), ' ', sayBtn(d.example, null, '♪'), d.exampleKo ? el('div', { class: 'faint' }, d.exampleKo) : null) : null,
      d.etym ? el('div', { class: 'eb-etym' }, el('b', {}, '어원 '), d.etym) : null,
      arr(d.syn).length || arr(d.ant).length ? el('div', { class: 'eb-syn faint' }, arr(d.syn).length ? ['유의어 ', el('span', {}, arr(d.syn).join(', '))] : null, arr(d.syn).length && arr(d.ant).length ? ' · ' : null, arr(d.ant).length ? ['반의어 ', el('span', {}, arr(d.ant).join(', '))] : null) : null,
      o.tools ? el('div', { class: 'eb-wfoot' }, o.tools) : null);
    return node;
  }
  function blockCard(it, o) {
    const d = it.d || {}; o = o || {};
    if (it.area === 'listening') {
      const [tb, tr] = toggle('해석', d.scriptKo ? el('div', { class: 'eb-tr pre' }, d.scriptKo) : el('div', { class: 'faint' }, '해석이 없어요.'));
      return el('div', { class: 'card sec eb-block' }, el('div', { class: 'row between' }, el('h3', {}, d.title || '리스닝'), el('div', { class: 'row' }, d.kind && d.kind !== 'other' ? el('span', { class: 'pill' }, d.kind === 'lecture' ? '강의' : '대화') : null, o.tools || null)),
        d.script ? [el('div', { class: 'row', style: 'margin-bottom:6px' }, sayBtn(d.script, { script: true }, '대본 듣기'), el('button', { class: 'btn btn-ghost btn-xs', type: 'button', onclick: () => g.speechSynthesis && g.speechSynthesis.cancel() }, '멈춤'), tb), scriptNode(d.script), tr] : el('p', { class: 'faint' }, '대본이 없는 페이지예요.'),
        keywordsNode(d.keywords), questionsNode(d.questions));
    }
    if (it.area === 'answer') { // 답지: 구분(label)마다 번호 · 정답 · 해설
      return el('div', { class: 'card sec eb-block eb-ans' }, el('div', { class: 'row between' }, el('h3', {}, d.label || '답지'), el('div', { class: 'row' }, el('span', { class: 'pill' }, arr(d.list).length + '문항'), o.tools || null)),
        el('div', { class: 'eb-anslist' }, arr(d.list).map((a) => el('div', { class: 'eb-ansrow' }, el('b', { class: 'eb-ansno' }, a.no || '·'), el('span', { class: 'eb-ansv' }, /^\d+$/.test(a.answer || '') ? circ(a.answer) : (a.answer || '')), a.explain ? el('span', { class: 'eb-ansx faint' }, a.explain) : null))));
    }
    if (it.area === 'grammar') {
      const tbl = arr(d.table).filter((r) => arr(r).length);
      return el('div', { class: 'card sec eb-block eb-gram' }, el('div', { class: 'row between' }, el('h3', {}, d.title || '문법'), o.tools || null),
        d.point ? el('div', { class: 'eb-point' }, d.point) : null,
        d.explanation ? el('div', { class: 'eb-expl' }, lines(d.explanation).map((ln) => el('p', {}, ln || '\u00A0'))) : null,
        tbl.length ? el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl eb-gtbl' }, el('thead', {}, el('tr', {}, arr(tbl[0]).map((c) => el('th', {}, c)))), el('tbody', {}, tbl.slice(1).map((r) => el('tr', {}, arr(r).map((c) => el('td', {}, c))))))) : null,
        arr(d.examples).length ? el('div', {}, el('h4', {}, '예문'), el('ul', { class: 'eb-exs' }, arr(d.examples).map((x) => el('li', { class: x.wrong ? 'wrong' : '' }, el('span', { class: 'eb-en' }, x.en), x.wrong ? el('span', { class: 'tag', style: 'margin-left:4px;color:var(--neg)' }, '틀린 문장') : sayBtn(x.en, null, '♪'), x.ko ? el('div', { class: 'faint' }, x.ko) : null)))) : null,
        arr(d.tips).length ? el('div', { class: 'eb-tips' }, el('b', {}, '주의 '), el('ul', {}, arr(d.tips).map((t) => el('li', {}, t)))) : null,
        questionsNode(d.questions));
    }
    if (it.area === 'reading') {
      const [tb, tr] = toggle('해석', d.passageKo ? el('div', { class: 'eb-tr pre' }, d.passageKo) : el('div', { class: 'faint' }, '해석이 없어요.'));
      return el('div', { class: 'card sec eb-block' }, el('div', { class: 'row between' }, el('h3', {}, d.title || '리딩'), el('div', { class: 'row' }, tb, o.tools || null)),
        passageNode(d.passage), tr, keywordsNode(d.keywords), questionsNode(d.questions));
    }
    if (it.area === 'concept') { // 수학 개념: 설명 · 꼭 외울 공식 · 예제 · 주의
      const n = el('div', { class: 'card sec eb-block eb-concept' },
        el('div', { class: 'row between' }, el('div', { class: 'row', style: 'gap:8px' }, el('span', { class: 'eb-ctag' }, '개념'), el('h3', {}, d.title || '개념')), el('div', { class: 'row' }, d.unit ? el('span', { class: 'pill' }, d.unit) : null, errBadge(it), o.tools || null)),
        d.body ? el('div', { class: 'eb-cbody' }, lines(d.body).map((ln) => el('p', {}, ln || '\u00A0'))) : null,
        figNode(d),
        arr(d.formulas).length ? el('div', { class: 'eb-formulas' }, el('b', { class: 'eb-flabel' }, '꼭 외울 공식'), arr(d.formulas).map((f) => el('div', { class: 'eb-formula' }, '$$' + f + '$$'))) : null,
        arr(d.examples).map((x, i) => { const [tb, tr] = toggle('풀이 보기', el('div', { class: 'eb-csol pre' }, x.sol || '', x.answer ? el('div', { class: 'eb-cans' }, el('b', {}, '답 '), x.answer) : null)); return el('div', { class: 'eb-cex' }, el('div', { class: 'row between' }, el('b', {}, '예제 ' + (i + 1)), tb), el('div', { class: 'pre' }, x.q), tr); }),
        arr(d.tips).length ? el('div', { class: 'eb-tips' }, el('b', {}, '주의 '), el('ul', {}, arr(d.tips).map((t) => el('li', {}, t)))) : null,
        o.related || null);
      typeset(n); return n;
    }
    // problem (수학이면 단원 · 유형 · 난이도 · 그림 · 단계별 풀이)
    const st = arr(d.steps), [sb, sn] = st.length ? toggle('단계별 풀이', el('ol', { class: 'eb-steps' }, st.map((x) => el('li', { class: 'pre' }, x)))) : [null, null];
    const n = el('div', { class: 'card sec eb-block' }, el('div', { class: 'row between' }, el('div', { class: 'row eb-mchips' }, d.unit ? el('span', { class: 'pill' }, d.unit) : null, d.type ? el('span', { class: 'tag' }, d.type) : null, d.difficulty ? stars(Number(d.difficulty)) : null, errBadge(it)), o.tools || null),
      questionsNode([d], true), sb ? el('div', { style: 'margin-top:6px' }, sb, sn) : null);
    typeset(n); return n;
  }
  function itemNode(it, o) { return it.area === 'word' ? wordRow(it, o) : blockCard(it, o); }

  /* ---------- 고치기 ---------- */
  const ta = (v, rows, ph) => el('textarea', { rows: rows || 3, placeholder: ph || '' }, v || '');
  const inp = (v, ph) => el('input', { type: 'text', value: v || '', placeholder: ph || '' });
  function qEditor(qs, single) {
    let list = arr(qs).map((q) => Object.assign({}, q));
    if (single && !list.length) list = [{ no: '', stem: '', choices: [], answer: '', explain: '' }];
    const box = el('div', { class: 'eb-qed' });
    function draw() {
      mount(box, list.map((q, i) => {
        const no = inp(q.no, '번호'), stem = ta(q.stem, 3, '문제'), ch = ta(arr(q.choices).join('\n'), 4, '보기 (한 줄에 하나, 없으면 비워 두기)'), an = inp(q.answer, '정답 (보기 번호 1~ 또는 답)'), ex = ta(q.explain, 2, '해설');
        [no, stem, ch, an, ex].forEach((x) => x.addEventListener('input', () => { q.no = no.value.trim(); q.stem = stem.value; q.choices = ch.value.split('\n').map((s) => s.trim()).filter(Boolean); q.answer = an.value.trim(); q.explain = ex.value; }));
        return el('div', { class: 'eb-qedi' }, el('div', { class: 'row between' }, el('b', {}, single ? '문제' : `문제 ${i + 1}`), single ? null : el('button', { class: 'btn btn-danger btn-xs', type: 'button', onclick: () => { list.splice(i, 1); draw(); } }, '빼기')),
          el('div', { class: 'grid', style: 'grid-template-columns:90px 1fr;gap:8px' }, no, an), stem, ch, ex);
      }), single ? null : el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { list.push({ no: String(list.length + 1), stem: '', choices: [], answer: '', explain: '' }); draw(); } }, '+ 문제 추가'));
    }
    draw();
    return { node: box, get: () => list.filter((q) => String(q.stem || '').trim()) };
  }
  const kwText = (k) => arr(k).map((x) => [x.word, x.meaning, x.etym].map((s) => s || '').join(' | ').replace(/( \| )+$/, '')).join('\n');
  const kwParse = (s) => String(s || '').split('\n').map((ln) => { const [word, meaning, etym] = ln.split('|').map((x) => (x || '').trim()); return { word, meaning: meaning || '', etym: etym || '' }; }).filter((k) => k.word);
  const csvList = (s) => String(s || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean);

  /** editItem(area, d) → Promise(새 d | null) */
  function editItem(area, d0) {
    const d = Object.assign({}, d0 || {}); let get;
    let body;
    if (area === 'word') {
      const f = { word: inp(d.word, 'abate'), pron: inp(d.pron, '/əˈbeɪt/'), pos: inp(d.pos, 'v.'), meaning: ta(d.meaning, 2, '줄어들다; 약해지다'), example: ta(d.example, 2), exampleKo: ta(d.exampleKo, 2), etym: inp(d.etym, 'ab(떨어져) + bate(치다) → 기세를 꺾다'), syn: inp(arr(d.syn).join(', '), 'lessen, subside'), ant: inp(arr(d.ant).join(', ')), unit: inp(d.unit, 'Day 01') };
      body = el('div', {}, el('div', { class: 'grid g3' }, fld('단어', f.word), fld('발음', f.pron), fld('품사', f.pos)), fld('뜻', f.meaning), fld('예문', f.example), fld('예문 해석', f.exampleKo), fld('어원', f.etym), el('div', { class: 'grid g3' }, fld('유의어 (쉼표로)', f.syn), fld('반의어 (쉼표로)', f.ant), fld('Day · Unit', f.unit)));
      get = () => { if (!f.word.value.trim()) throw new Error('단어를 입력해 주세요'); return { word: f.word.value.trim(), pron: f.pron.value.trim(), pos: f.pos.value.trim(), meaning: f.meaning.value.trim(), example: f.example.value.trim(), exampleKo: f.exampleKo.value.trim(), etym: f.etym.value.trim(), syn: csvList(f.syn.value), ant: csvList(f.ant.value), unit: f.unit.value.trim() }; };
    } else if (area === 'answer') {
      const label = inp(d.label, 'UNIT 03 p.24 Exercise A'), rows = ta(arr(d.list).map((a) => [a.no, a.answer, a.explain].map((x) => x || '').join(' | ').replace(/( \| )+$/, '')).join('\n'), 12, '1 | 3 | 해설\n2 | have lived');
      body = el('div', {}, fld('구분 (단원 · 쪽 · 연습문제)', label), fld('번호 | 정답 | 해설 (한 줄에 하나)', rows, '객관식 정답은 보기 번호(1~5)로 써요.'));
      get = () => ({ label: label.value.trim(), list: rows.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [no, answer, ...ex] = l.split('|').map((c) => c.trim()); return { no: no || '', answer: answer || '', explain: ex.join(' | ') }; }) });
    } else if (area === 'grammar') {
      const title = inp(d.title, 'Unit 3 현재완료'), point = inp(d.point, '핵심 한 줄'), ex = ta(d.explanation, 7, '• 설명 (줄마다)');
      const tbl = ta(arr(d.table).map((r) => arr(r).join(' | ')).join('\n'), 4, '머리글1 | 머리글2\n칸 | 칸');
      const exs = ta(arr(d.examples).map((x) => (x.wrong ? '* ' : '') + [x.en, x.ko].filter(Boolean).join(' | ')).join('\n'), 4, 'I have lived here. | 나는 여기 살아 왔다.\n(틀린 문장은 앞에 * )');
      const tips = ta(arr(d.tips).join('\n'), 2, '주의할 점 (줄마다)'), qe = qEditor(d.questions);
      body = el('div', {}, fld('제목', title), fld('핵심', point), fld('설명', ex), fld('표', tbl), fld('예문 (영어 | 해석)', exs), fld('주의할 점', tips), el('h4', {}, '연습문제'), qe.node);
      get = () => ({ title: title.value.trim(), point: point.value.trim(), explanation: ex.value.trim(),
        table: tbl.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.split('|').map((c) => c.trim())),
        examples: exs.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const wrong = /^\*\s*/.test(l); const [en, ko] = l.replace(/^\*\s*/, '').split('|').map((c) => (c || '').trim()); return { en, ko: ko || '', wrong }; }).filter((x) => x.en),
        tips: tips.value.split('\n').map((l) => l.trim()).filter(Boolean), questions: qe.get() });
    } else if (area === 'listening' || area === 'reading') {
      const L = area === 'listening';
      const title = inp(d.title, L ? 'Lecture 1 – Biology' : 'Passage 1'), kind = el('select', {}, [['lecture', '강의'], ['conversation', '대화'], ['other', '기타']].map(([v, t]) => el('option', { value: v, selected: d.kind === v }, t)));
      const main = ta(L ? d.script : d.passage, 10, L ? 'Professor: Today we…\nStudent: …' : '문단은 빈 줄로 나눠요'), tr = ta(L ? d.scriptKo : d.passageKo, 5), kw = ta(kwText(d.keywords), 4, '단어 | 뜻 | 어원 (한 줄에 하나)'), qe = qEditor(d.questions);
      body = el('div', {}, el('div', { class: 'grid', style: 'grid-template-columns:1fr 140px;gap:10px' }, fld('제목', title), L ? fld('종류', kind) : el('span')), fld(L ? '대본 (스크립트 원문)' : '지문', main, L ? '화자를 "M:", "Professor:" 처럼 줄 앞에 쓰면 목소리를 바꿔 읽어 줘요.' : null), fld('해석', tr), fld('주요 어휘', kw), el('h4', {}, '문제'), qe.node);
      get = () => Object.assign({ title: title.value.trim(), keywords: kwParse(kw.value), questions: qe.get() }, L ? { kind: kind.value, script: main.value.trim(), scriptKo: tr.value.trim() } : { passage: main.value.trim(), passageKo: tr.value.trim() });
    } else if (area === 'concept') {
      const title = inp(d.title, '곱셈 공식'), unit = inp(d.unit, 'Ⅰ. 다항식 > 1. 다항식의 연산'), bd = ta(d.body, 6, '• 설명 (줄마다, 수식은 $x^{2}$ 처럼)'), fm = ta(arr(d.formulas).join('\n'), 4, '(a+b)^{2}=a^{2}+2ab+b^{2}\n(한 줄에 공식 하나, $ 없이)'), tips = ta(arr(d.tips).join('\n'), 2, '주의할 점 (줄마다)');
      let exs = arr(d.examples).map((x) => Object.assign({}, x)); const exBox = el('div');
      const drawEx = () => mount(exBox, exs.map((x, i) => { const q = ta(x.q, 2, '예제'), so = ta(x.sol, 3, '풀이'), an = inp(x.answer, '답');
        [q, so, an].forEach((f) => f.addEventListener('input', () => { x.q = q.value; x.sol = so.value; x.answer = an.value.trim(); }));
        return el('div', { class: 'eb-qedi' }, el('div', { class: 'row between' }, el('b', {}, '예제 ' + (i + 1)), el('button', { class: 'btn btn-danger btn-xs', type: 'button', onclick: () => { exs.splice(i, 1); drawEx(); bump(); } }, '빼기')), q, so, an); }),
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => { exs.push({ q: '', sol: '', answer: '' }); drawEx(); } }, '+ 예제 추가'));
      drawEx();
      body = el('div', {}, el('div', { class: 'grid g2' }, fld('개념 이름', title), fld('단원', unit)), fld('설명', bd), fld('꼭 외울 공식', fm, '수식만 LaTeX 로 — 아래 미리보기에서 바로 확인해요.'), el('h4', {}, '예제'), exBox, fld('주의할 점', tips));
      get = () => { const o2 = { title: title.value.trim(), unit: unit.value.trim(), body: bd.value.trim(), formulas: fm.value.split('\n').map((l) => l.trim().replace(/^\$+|\$+$/g, '')).filter(Boolean), examples: exs.filter((x) => String(x.q || '').trim()), tips: tips.value.split('\n').map((l) => l.trim()).filter(Boolean) }; if (!o2.title && !o2.body && !o2.formulas.length) throw new Error('개념 이름이나 설명을 입력해 주세요'); if (d.fig) o2.fig = d.fig; return o2; };
    } else {
      const qe = qEditor([d], true), unit = inp(d.unit, '단원'), type = inp(d.type, '유형 (예: 나머지정리 활용)'), steps = ta(arr(d.steps).join('\n'), 4, '단계별 풀이 (한 줄에 한 단계)\n$x^{2}-5x+6=0$ 에서 인수분해\n$(x-2)(x-3)=0$ 이므로 $x=2$ 또는 $x=3$'), dif = el('select', {}, [1, 2, 3, 4, 5].map((n) => el('option', { value: n, selected: Number(d.difficulty || 3) === n }, '난이도 ' + n)));
      body = el('div', {}, qe.node, fld('단계별 풀이', steps), el('div', { class: 'grid g3' }, fld('단원', unit), fld('유형', type), fld('난이도', dif)));
      get = () => { const q = qe.get()[0]; if (!q) throw new Error('문제를 입력해 주세요'); return Object.assign(q, { unit: unit.value.trim(), type: type.value.trim(), steps: steps.value.split('\n').map((l) => l.trim()).filter(Boolean), difficulty: Number(dif.value) || 3 }); };
    }
    // 수학(문제 · 개념): 수식 도우미 + 그려 보기(미리보기 · 수식 오류)
    let bump = () => {};
    if (area === 'problem' || area === 'concept') {
      const pv = el('div', { class: 'eb-preview' }), pal = palette(body); let tm = 0;
      bump = () => { clearTimeout(tm); tm = setTimeout(() => { try { const it = { area, d: get() }; const e = texIssues(it); mount(pv, el('div', { class: 'row between' }, el('b', {}, '미리보기'), e.length ? el('span', { class: 'c-neg' }, '수식 오류 ' + e.length + ' · ' + e.slice(0, 2).map((x) => x.tex.slice(0, 30) + ' → ' + x.msg).join(' / ')) : el('span', { class: 'c-pos' }, '수식 이상 없음')), blockCard(it, {})); } catch (er) { mount(pv, el('span', { class: 'faint' }, '미리보기: ' + er.message)); } }, 250); };
      body.addEventListener('input', bump); body.addEventListener('click', (e) => { if (e.target.closest('button')) bump(); });
      body = el('div', {}, pal, body, pv); bump();
    }
    let out = null;
    return modal((d0 ? '고치기 · ' : '직접 추가 · ') + PEB.AREAS[area], body, [{ label: '취소' }, { label: '저장', primary: true, onclick: () => { out = get(); } }], { wide: area !== 'word' }).then((v) => (v === '저장' ? out : null));
  }

  /* ---------- 수식 도우미 (마지막으로 누른 칸에 LaTeX 넣기) ---------- */
  const PAL = [['$ $', '$|$', '수식 칸'], ['a/b', '\\frac{|}{}', '분수'], ['√', '\\sqrt{|}', '루트'], ['ⁿ√', '\\sqrt[n]{|}', 'n제곱근'], ['x²', '^{|}', '거듭제곱'], ['xₙ', '_{|}', '아래첨자'], ['×', '\\times ', ''], ['÷', '\\div ', ''], ['±', '\\pm ', ''], ['≤', '\\le ', ''], ['≥', '\\ge ', ''], ['≠', '\\ne ', ''], ['π', '\\pi ', ''], ['θ', '\\theta ', ''], ['∞', '\\infty ', ''], ['∠', '\\angle ', ''], ['°', '^{\\circ}', ''], ['△', '\\triangle ', ''], ['∥', '\\parallel ', ''], ['⊥', '\\perp ', ''], ['∈', '\\in ', ''], ['⊂', '\\subset ', ''], ['∪', '\\cup ', ''], ['∩', '\\cap ', ''], ['log', '\\log_{|}', '로그'], ['sin', '\\sin ', ''], ['cos', '\\cos ', ''], ['tan', '\\tan ', ''], ['Σ', '\\sum_{k=1}^{n} |', '시그마'], ['lim', '\\lim_{x \\to |}', '극한'], ['∫', '\\int_{|}^{} \\,dx', '적분'], ['f′', "f'(x)", '미분'], ['→a', '\\vec{|}', '벡터'], ['|x|', '\\left| | \\right|', '절댓값'], ['{ 연립', '\\begin{cases} | \\\\ \\end{cases}', '연립'], ['( 행렬', '\\begin{pmatrix} | & \\\\ & \\end{pmatrix}', '행렬'], ['nCr', '{}_{n}\\mathrm{C}_{|}', '조합']];
  function palette(scope) {
    let last = null; scope.addEventListener('focusin', (e) => { if (/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) last = e.target; });
    const put = (snip) => {
      const f = last || scope.querySelector('textarea'); if (!f) return;
      const a = f.selectionStart || 0, z = f.selectionEnd || a, v = f.value, inMath = ((v.slice(0, a).match(/\$/g) || []).length % 2) === 1;
      let t = snip; if (snip !== '$|$' && !inMath) t = '$' + snip + '$';
      const cur = t.indexOf('|'), txt = t.replace('|', ''), pos = a + (cur < 0 ? txt.length : cur);
      f.value = v.slice(0, a) + txt + v.slice(z); f.focus(); f.setSelectionRange(pos, pos); f.dispatchEvent(new Event('input', { bubbles: true }));
    };
    return el('div', { class: 'eb-pal', title: '수식 도우미 — 고른 칸의 글쇠 자리에 넣어요' }, PAL.map(([lab, snip, tip]) => el('button', { type: 'button', class: 'eb-palb', title: tip || snip, onmousedown: (e) => e.preventDefault(), onclick: () => put(snip) }, lab)));
  }

  /* ---------- 단어 암기 카드 ---------- */
  function flashcards(words) {
    if (!words.length) return toast('단어가 없어요', 'warn');
    let i = 0, flip = false; const order = words.slice();
    const card = el('div', { class: 'eb-fc', onclick: () => { flip = !flip; draw(); } }), info = el('div', { class: 'faint center' });
    const draw = () => { const d = order[i].d || {}; mount(card, flip ? el('div', {}, el('div', { class: 'eb-fc-m' }, d.meaning), d.etym ? el('div', { class: 'eb-etym' }, '어원 · ' + d.etym) : null, d.example ? el('div', { class: 'faint', style: 'margin-top:10px' }, d.example) : null) : el('div', {}, el('div', { class: 'eb-fc-w' }, d.word), el('div', { class: 'faint' }, [d.pron, d.pos].filter(Boolean).join(' '))));
      info.textContent = `${i + 1} / ${order.length} · 카드를 누르면 뒤집혀요`; if (!flip) speak(d.word); };
    const nav = (k) => { i = (i + k + order.length) % order.length; flip = false; draw(); };
    const body = el('div', {}, card, info, el('div', { class: 'row', style: 'justify-content:center;margin-top:12px' },
      el('button', { class: 'btn btn-ghost', onclick: () => nav(-1) }, '이전'), el('button', { class: 'btn btn-ghost', onclick: () => { for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; } i = 0; flip = false; draw(); } }, '섞기'), el('button', { class: 'btn btn-primary', onclick: () => nav(1) }, '다음')));
    const onKey = (e) => { if (e.key === 'ArrowRight') nav(1); else if (e.key === 'ArrowLeft') nav(-1); else if (e.key === ' ') { e.preventDefault(); flip = !flip; draw(); } };
    document.addEventListener('keydown', onKey); draw();
    modal('암기 카드', body, [{ label: '닫기' }], { wide: true, nofocus: true }).then(() => document.removeEventListener('keydown', onKey));
  }

  PEB.items = { itemNode, wordRow, blockCard, editItem, flashcards, questionsNode, texIssues, figNode, CIRC };
})(window);
