/* PAL 아카데미 — 문제지 · 학습지 인쇄 디자인 (data/{aid}/docDesigns/{id} = {name, accent, logo, watermark, footer, thick, updatedAt, by})
 * 문서 편집기(doc.jsx, editors.js 로 빌드됨)의 인쇄 화면에서 AC.docDesigns() · AC.pickDocDesign() · AC.docDesignCss() · AC.applyDocFooter() 를 불러 써요. */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, modal, confirmBox, fld, db, P, S, esc } = AC;
  const DEF = { id: '', name: '기본', accent: '#222222', bg: '#ffffff', font: '', logo: '', watermark: '', footer: '', thick: 2 };
  const FONTS = [['', '기본 (맑은 고딕)'], ["'나눔명조','Nanum Myeongjo',serif", '명조체'], ["Georgia,'맑은 고딕',serif", '세리프'], ["'돋움',Dotum,sans-serif", '돋움']];

  const loadDesigns = () => db().get(P('docDesigns')).then(AC.list).catch(() => []);
  AC.docDesigns = loadDesigns;

  /** 인쇄용 추가 CSS (강조색 · 로고 · 워터마크) */
  AC.docDesignCss = (d) => {
    if (!d || !d.id) return '';
    const acc = d.accent || '#222', th = Math.max(1, Math.min(6, Number(d.thick) || 2));
    let css = `.hd-exam hr{border-top-color:${acc};border-top-width:${th}px}.hd-work .ttl{border-bottom-color:${acc};border-bottom-width:${th}px}.pg-hd{border-bottom-color:${acc}}.sech b{color:${acc}}.anshead b{color:${acc}}`;
    if (d.bg && d.bg.toLowerCase() !== '#ffffff') css += `.pg{background:${d.bg}}`;
    if (d.font) css += `.wd-pages{font-family:${d.font}}`;
    if (d.logo) css += `.pg::before{content:url(${JSON.stringify(d.logo)});position:absolute;top:14px;right:60px;height:28px;z-index:5}`;
    if (d.watermark) css += `.pg::after{content:${JSON.stringify(d.watermark)};position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:58pt;font-weight:700;color:${acc};opacity:.08;transform:rotate(-28deg);pointer-events:none;white-space:nowrap;overflow:hidden;z-index:1}`;
    return css;
  };
  /** 쪽 바닥글을 디자인의 바닥글 문구로 바꿔치기 (없으면 그대로) */
  AC.applyDocFooter = (html, d) => (d && d.id && d.footer ? html.replace(/<div class="pg-ft">[\s\S]*?<\/div>/g, '<div class="pg-ft">' + esc(d.footer) + '</div>') : html);
  /** 저장된 디자인이 있으면 어떤 디자인으로 인쇄할지 물어봄. 돌려주는 값: 고른 디자인(기본이면 null), 취소하면 undefined */
  AC.pickDocDesign = async (saved) => {
    if (!saved || !saved.length) return null;
    let chosen = null;
    const opts = [DEF].concat(saved);
    const body = el('div', { class: 'grid g2' }, opts.map((d, i) => el('label', { class: 'chk cd-pick' }, el('input', { type: 'radio', name: 'dd-pick', checked: i === 0, onchange: () => { chosen = d.id ? d : null; } }), ' ', d.name || '이름 없음')));
    const v = await modal('어떤 학습지 디자인으로 인쇄할까요?', body, [{ label: '취소' }, { label: '인쇄', primary: true }]);
    return v === '인쇄' ? chosen : undefined;
  };

  async function imgToDataUrl(fl) {
    if (!/^image\//.test(fl.type)) { AC.toast('그림 파일만 올릴 수 있어요', 'err'); return ''; }
    const url = URL.createObjectURL(fl);
    try {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('그림을 읽지 못했어요')); i.src = url; });
      const s = Math.min(1, 160 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * s)); c.height = Math.max(1, Math.round(im.naturalHeight * s));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return c.toDataURL('image/png');
    } finally { URL.revokeObjectURL(url); }
  }

  /** 디자인 하나를 만들거나 고쳐요. 저장하면 true */
  async function designEditor(existing) {
    if (!AC.need('students')) return false;
    const d = Object.assign({}, DEF, existing || {}, { id: (existing && existing.id) || AC.rid(10), name: (existing && existing.name) || '' });
    const f = {
      name: el('input', { type: 'text', maxlength: 30, value: d.name, placeholder: '예) 2026 봄학기' }),
      accent: el('input', { type: 'color', value: d.accent }),
      bg: el('input', { type: 'color', value: d.bg || '#ffffff' }),
      font: el('select', {}, FONTS.map(([v, label]) => el('option', { value: v, selected: (d.font || '') === v }, label))),
      thick: el('input', { type: 'range', min: 1, max: 6, value: d.thick }),
      watermark: el('input', { type: 'text', maxlength: 20, value: d.watermark || '', placeholder: '예) 진주수과람학원 (비우면 없음)' }),
      footer: el('input', { type: 'text', maxlength: 60, value: d.footer || '', placeholder: '비우면 쪽번호(- 1 -)가 그대로 나와요' }),
    };
    const prev = el('div', {});
    const refresh = () => mount(prev, el('style', { html: AC.docDesignCss(Object.assign({}, d, { id: 'x', accent: f.accent.value, bg: f.bg.value, font: f.font.value, thick: f.thick.value, logo: d.logo, watermark: f.watermark.value })) }),
      el('div', { class: 'dd-prev', style: 'position:relative;overflow:hidden;padding:8px' },
        el('div', { class: 'hd-work' }, el('div', { class: 'ttl' }, el('span', {}, '샘플 학습지 제목')), el('div', { class: 'sub' }, '단원 테스트')),
        el('div', { class: 'pg-ft', style: 'position:static;margin-top:10px' }, f.footer.value || '- 1 -')));
    const logoBox = el('div', { class: 'row' });
    const drawLogo = () => mount(logoBox, d.logo ? [el('img', { src: d.logo, style: 'height:28px;border:1px solid #ddd;border-radius:4px' }), el('button', { type: 'button', class: 'btn btn-ghost btn-xs', onclick: () => { d.logo = ''; drawLogo(); refresh(); } }, '로고 지우기')]
      : el('button', { type: 'button', class: 'btn btn-ghost btn-xs', onclick: async () => { const fl = await AC.pickFile('image/*'); if (!fl) return; d.logo = await imgToDataUrl(fl); drawLogo(); refresh(); } }, '로고 올리기 (선택, 쪽마다 오른쪽 위)'));
    drawLogo();
    [f.name, f.accent, f.bg, f.font, f.thick, f.watermark, f.footer].forEach((n) => n.addEventListener('input', refresh));
    refresh();
    const body = el('div', { class: 'grid g2' },
      el('div', {}, fld('디자인 이름', f.name), fld('강조색 (제목 밑줄 · 대단원 글자)', f.accent), fld('배경색', f.bg), fld('글꼴', f.font), fld('밑줄 두께', f.thick), fld('로고', logoBox), fld('워터마크 글자', f.watermark), fld('쪽 바닥글', f.footer)),
      el('div', {}, el('p', { class: 'faint', style: 'font-size:.85rem;margin-bottom:6px' }, '미리보기 (일부)'), prev));
    const v = await modal(existing ? '학습지 디자인 고치기' : '새 학습지 디자인', body, [{ label: '취소' }, { label: '저장', primary: true }], { wide: true });
    if (v !== '저장') return false;
    await db().set(P('docDesigns/' + d.id), { name: f.name.value.trim() || '이름 없는 디자인', accent: f.accent.value, bg: f.bg.value, font: f.font.value, thick: Number(f.thick.value) || 2, logo: d.logo, watermark: f.watermark.value.trim(), footer: f.footer.value.trim(), updatedAt: Date.now(), by: S.user.displayName || S.user.email || '' });
    return true;
  }
  /** 디자인 목록 관리 (만들기 · 고치기 · 지우기) */
  async function manageDesigns() {
    if (!AC.need('students')) return;
    const box = el('div', { class: 'cd-list' });
    const draw = async () => {
      const saved = await loadDesigns();
      mount(box,
        el('div', { class: 'row between cd-row' }, el('b', {}, '기본'), el('span', { class: 'faint' }, '꾸미지 않은 기본 모양')),
        saved.map((d) => el('div', { class: 'row between cd-row' }, el('b', {}, d.name || '이름 없음'),
          el('div', { class: 'row' },
            el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { if (await designEditor(d)) draw(); } }, '고치기'),
            el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { if (!(await confirmBox('디자인 지우기', `'${d.name || '이름 없음'}' 디자인을 지울까요?`, '지우기', true))) return; await db().remove(P('docDesigns/' + d.id)); draw(); } }, '지우기')))),
        el('button', { class: 'btn btn-ghost btn-sm wfull', style: 'margin-top:8px', onclick: async () => { if (await designEditor(null)) draw(); } }, '+ 새 디자인 만들기'));
    };
    await draw();
    modal('학습지 · 문제지 인쇄 디자인 관리', box, [{ label: '닫기' }], { wide: true });
  }
  AC.manageDocDesigns = manageDesigns;
})(window);
