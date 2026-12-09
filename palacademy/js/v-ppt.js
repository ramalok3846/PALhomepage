/* PAL 아카데미 — PPT 만들기: AI(주제·파일·문제지) → 슬라이드 편집 → 파워포인트(.pptx)·PDF 내려받기
 * 저장: data/{aid}/decks/{id} = { title, subtitle, json: "[{title, bullets:[], notes, kind}]", updatedAt, from? } */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, fld, busy, db, P, S } = AC;

  async function aiDeck(opts, file, text) {
    const r = await AC.ai('slides', { opts, file, text });
    if (!r.slides.length) throw new Error('AI가 슬라이드를 만들지 못했어요. 주제를 더 자세히 적어 주세요.');
    return r;
  }
  async function newDeck() {
    const sets = AC.list(await db().get(P('sets'))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const f = { topic: el('textarea', { rows: 2, placeholder: '예: 페르마 작은정리 — 교과 풀이 vs 경시 풀이 (중3~고1 경시반)' }), aud: el('input', { type: 'text', placeholder: '중2 심화반' }), n: el('input', { type: 'number', min: 3, max: 30, value: 10 }), ins: el('input', { type: 'text', placeholder: '예: 예제 2개, 마지막 장은 숙제 안내' }), file: el('input', { type: 'file', accept: '.pdf,.png,.jpg,.jpeg,.webp,.docx,.hwpx,.txt' }), set: el('select', {}, el('option', { value: '' }, '문제지에서 만들지 않음'), sets.map((s) => el('option', { value: s.id }, s.title))) };
    let made = null;
    await modal('🤖 AI로 PPT 만들기', el('div', {}, fld('주제', f.topic), el('div', { class: 'grid g2' }, fld('대상', f.aud), fld('장수', f.n)), fld('추가 요청', f.ins), fld('참고 파일 (PDF·사진·한글·워드, 선택)', f.file), fld('또는 문제지 내용으로', f.set)),
      [{ label: '빈 PPT', onclick: async () => { made = await save0({ title: '새 발표', subtitle: S.academy.name, slides: [{ title: '목차', bullets: ['첫 번째', '두 번째'] }] }); } }, { label: '취소' }, { label: '만들기', primary: true, onclick: async () => {
        if (!f.topic.value.trim() && !f.file.files[0] && !f.set.value) { toast('주제를 적거나 파일·문제지를 골라 주세요', 'err'); return false; }
        let file = null, text = '';
        const fl = f.file.files[0];
        if (fl) { const n = fl.name.toLowerCase(); if (/\.(pdf|png|jpe?g|webp)$/.test(n)) { if (fl.size > 3 * 1024 * 1024) { toast('파일이 3MB보다 커요', 'err'); return false; } file = { mime: n.endsWith('.pdf') ? 'application/pdf' : n.endsWith('.png') ? 'image/png' : n.endsWith('.webp') ? 'image/webp' : 'image/jpeg', data: await AC.fileToB64(fl) }; } else text = await AC.office.readText(fl); }
        if (f.set.value) { const s = await db().get(P('sets/' + f.set.value)); try { const j = JSON.parse(s.json || '[]'); text += '\n[문제지] ' + s.title + '\n' + JSON.stringify(Array.isArray(j) ? j : j.problems).slice(0, 30000); } catch (e) {} }
        toast('AI가 슬라이드를 만드는 중이에요… (20~60초)');
        const r = await aiDeck({ topic: f.topic.value.trim() || (f.set.value ? '문제지 풀이 수업' : '첨부 자료 수업'), audience: f.aud.value, count: Number(f.n.value) || 10, instruction: f.ins.value }, file, text);
        made = await save0(r);
      } }], { wide: true });
    if (made) AC.go('#/ppt/' + made);
  }
  async function save0(r) { const id = AC.rid(10); await db().set(P('decks/' + id), { title: r.title || '발표', subtitle: r.subtitle || '', json: JSON.stringify(r.slides || []), updatedAt: Date.now() }); return id; }

  AC.route('ppt', async (main, [id]) => {
    if (!id) {
      const decks = AC.list(await db().get(P('decks'))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      return mount(main, AC.head('SLIDES', 'PPT 만들기', el('button', { class: 'btn btn-primary', onclick: newDeck }, '+ AI로 PPT 만들기')),
        el('p', { class: 'muted', style: 'margin-bottom:12px' }, '주제만 적거나 교재 PDF·사진·한글 파일, 또는 만든 문제지를 고르면 AI가 수업용 슬라이드를 만들어요. 고친 뒤 파워포인트(.pptx)로 내려받아요. 문제지 화면의 "PPT 만들기"를 누르면 문제·풀이·정답이 한 장씩 들어가요.'),
        decks.length ? el('div', { class: 'grid g3' }, decks.map((d) => el('a', { class: 'card set-card', href: '#/ppt/' + d.id }, el('b', {}, d.title || '제목 없음'), el('div', { class: 'muted' }, (JSON.parse(d.json || '[]').length + 1) + '장' + (d.subtitle ? ' · ' + d.subtitle : '')), el('div', { class: 'faint', style: 'font-size:.82rem' }, AC.fmtDT(d.updatedAt))))) : el('div', { class: 'card empty' }, '만든 PPT가 없어요.'));
    }
    const raw = await db().get(P('decks/' + id));
    if (!raw) return mount(main, el('div', { class: 'card empty' }, '없는 PPT예요. ', el('a', { href: '#/ppt' }, '목록')));
    const deck = { title: raw.title || '', subtitle: raw.subtitle || '', slides: [] };
    try { deck.slides = JSON.parse(raw.json || '[]'); } catch (e) {}
    let dirty = false, timer = null, undo = null;
    const state = el('span', { class: 'faint save-state' }, '저장됨');
    const save = async () => { clearTimeout(timer); if (!dirty) return; state.textContent = '저장 중…'; try { await db().update(P('decks/' + id), { title: deck.title, subtitle: deck.subtitle, json: JSON.stringify(deck.slides), updatedAt: Date.now() }); dirty = false; state.textContent = '저장됨'; } catch (e) { state.textContent = '저장 실패'; } };
    const touch = () => { dirty = true; state.textContent = '저장 대기…'; clearTimeout(timer); timer = setTimeout(save, 1200); };
    g.addEventListener('hashchange', () => { if (dirty) save(); }, { once: true });
    const list = el('div', { class: 'slides' });
    const thumb = (s, n) => { const t = el('div', { class: 'thumb' }, el('div', { class: 'th-bar' }, el('span', {}, s.title || ''), el('i', {}, n)), el('ul', {}, (s.bullets || []).filter((b) => String(b).trim()).slice(0, 8).map((b) => el('li', { class: s.kind === 'problem' ? 'nob' : '' }, b)))); setTimeout(() => AC.typeset(t), 0); return t; };
    const draw = () => mount(list,
      el('div', { class: 'slide-row' }, el('div', { class: 'thumb cover' }, el('small', {}, S.academy.name), el('b', {}, deck.title), el('span', {}, deck.subtitle)), el('div', { class: 'slide-ed' }, fld('표지 제목', el('input', { type: 'text', value: deck.title, oninput: (e) => { deck.title = e.target.value; touch(); } })), fld('부제', el('input', { type: 'text', value: deck.subtitle, oninput: (e) => { deck.subtitle = e.target.value; touch(); } })))),
      deck.slides.map((s, i) => { const tb = el('div', {}, thumb(s, i + 2)); const re = () => mount(tb, thumb(s, i + 2));
        return el('div', { class: 'slide-row' }, tb, el('div', { class: 'slide-ed' },
          el('div', { class: 'row' }, el('input', { type: 'text', value: s.title || '', 'aria-label': '슬라이드 제목', oninput: (e) => { s.title = e.target.value; touch(); re(); } }), el('button', { class: 'btn btn-ghost btn-xs', 'aria-label': '위로', onclick: () => { if (i) { [deck.slides[i - 1], deck.slides[i]] = [deck.slides[i], deck.slides[i - 1]]; touch(); draw(); } } }, '↑'), el('button', { class: 'btn btn-ghost btn-xs', 'aria-label': '아래로', onclick: () => { if (i < deck.slides.length - 1) { [deck.slides[i + 1], deck.slides[i]] = [deck.slides[i], deck.slides[i + 1]]; touch(); draw(); } } }, '↓'), el('button', { class: 'btn btn-ghost btn-xs', onclick: () => { deck.slides.splice(i + 1, 0, JSON.parse(JSON.stringify(s))); touch(); draw(); } }, '복제'), el('button', { class: 'btn btn-ghost btn-xs', 'aria-label': '삭제', onclick: () => { deck.slides.splice(i, 1); touch(); draw(); } }, '✕')),
          el('textarea', { rows: Math.min(8, Math.max(3, (s.bullets || []).length + 1)), value: (s.bullets || []).join('\n'), placeholder: '한 줄에 글머리표 하나', oninput: (e) => { s.bullets = e.target.value.split('\n'); touch(); re(); } }),
          el('input', { type: 'text', value: s.notes || '', placeholder: '선생님 메모 (발표자 노트용, 파일에는 안 들어가요)', oninput: (e) => { s.notes = e.target.value; touch(); } }))); }),
      el('button', { class: 'btn btn-ghost', onclick: () => { deck.slides.push({ title: '새 슬라이드', bullets: [''] }); touch(); draw(); } }, '+ 슬라이드'));
    const ins = el('input', { type: 'text', placeholder: '예: 예제를 2개 더 넣어 줘 / 중학생 눈높이로 쉽게 / 8장으로 줄여 줘' });
    const pdf = () => { const w = g.open('', '_blank'); if (!w) return toast('팝업을 허용해 주세요', 'err'); const K = location.origin + '/palmath/vendor/katex/'; const e = AC.esc;
      w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${e(deck.title)}</title><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css"><link rel="stylesheet" href="${K}katex.min.css"><style>@page{size:297mm 167mm;margin:0}body{margin:0;font-family:Pretendard,sans-serif}.s{width:297mm;height:167mm;position:relative;overflow:hidden;break-after:page;background:#fff}.c{background:#16284A;color:#fff;padding:40mm 22mm}.c small{color:#F5B37A;font-size:20px;font-weight:800}.c h1{font-size:44px;margin:8px 0}.c p{color:#D6DCEA;font-size:20px}.bar{background:#16284A;color:#fff;padding:9mm 16mm;font-size:28px;font-weight:800}ul{font-size:22px;color:#1B2B52;padding:8mm 20mm 0 26mm;line-height:1.6}li::marker{color:#F5A25D}.p li{list-style:none}.f{position:absolute;bottom:6mm;left:16mm;color:#8A93A8;font-size:12px}</style></head><body><div class="s c"><small>${e(S.academy.name)}</small><h1>${e(deck.title)}</h1><p>${e(deck.subtitle)}</p></div>${deck.slides.map((s) => `<div class="s"><div class="bar">${e(s.title)}</div><ul class="${s.kind === 'problem' ? 'p' : ''}">${(s.bullets || []).filter((b) => String(b).trim()).map((b) => `<li>${e(b)}</li>`).join('')}</ul><div class="f">${e(S.academy.name)}</div></div>`).join('')}<script src="${K}katex.min.js"><\/script><script src="${K}auto-render.min.js"><\/script><script>onload=function(){try{renderMathInElement(document.body,{delimiters:[{left:'$',right:'$',display:false}],throwOnError:false})}catch(e){}setTimeout(function(){print()},400)}<\/script></body></html>`); w.document.close(); };
    mount(main, el('div', { class: 'phead' }, el('div', {}, el('div', { class: 'kicker' }, el('a', { href: '#/ppt' }, 'PPT'), ' › ', state), el('h1', {}, deck.title || 'PPT')),
      el('div', { class: 'row' }, el('button', { class: 'btn btn-primary btn-sm', onclick: async () => { await save(); AC.download(`${deck.title || '발표'}.pptx`, AC.office.pptx({ title: deck.title, subtitle: deck.subtitle, academy: S.academy.name, slides: deck.slides })); } }, '파워포인트(.pptx)'), el('button', { class: 'btn btn-ghost btn-sm', onclick: pdf }, 'PDF·인쇄'),
        el('button', { class: 'btn btn-danger btn-sm', onclick: async () => { if (await confirmBox('PPT 삭제', `"${deck.title}"을 지울까요?`, '삭제', true)) { dirty = false; await db().remove(P('decks/' + id)); AC.go('#/ppt'); } } }, '삭제'))),
      el('div', { class: 'card ai-panel sec' }, el('div', { class: 'row' }, el('b', {}, '🤖 AI로 고치기'), ins, el('button', { class: 'btn btn-primary btn-sm', onclick: (e) => busy(e.currentTarget, async () => { if (!ins.value.trim()) return toast('어떻게 고칠지 적어 주세요', 'err'); const r = await aiDeck({ topic: deck.title, count: deck.slides.length + 1, instruction: '아래 슬라이드를 이 요청대로 고쳐 줘: ' + ins.value.trim() }, null, JSON.stringify({ title: deck.title, subtitle: deck.subtitle, slides: deck.slides })); undo = JSON.stringify(deck); deck.slides = r.slides; if (r.title) deck.title = r.title; if (r.subtitle) deck.subtitle = r.subtitle; touch(); draw(); toast('고쳤어요', 'ok'); }) }, '고치기'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { if (!undo) return toast('되돌릴 것이 없어요'); Object.assign(deck, JSON.parse(undo)); undo = null; touch(); draw(); } }, '되돌리기'))),
      list);
    draw();
  });
})(window);
