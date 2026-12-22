// PAL 첫 화면(랜딩) 렌더러 — 관리자 '사이트 설정'에서 편집한 값(settings/home/landing)으로 화면을 그려요.
//  - 공개 화면(landing.js)과 관리자 미리보기가 같은 코드를 써서 보이는 그대로 저장돼요.
//  - 값이 없으면 기본값(DEFAULT)이고, 이 기본값은 정적 HTML 과 같은 모양이에요.
//  - HTML 은 이 파일이 직접 만들고, 모든 글자는 이스케이프해요. 주소는 안전한 것(/ # https mailto)만 써요.
(function (root) {
  'use strict';

  var ICONS = {
    plus: '<path d="M5 12h14M12 5v14"/><rect x="3" y="3" width="18" height="18" rx="3"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    bag: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 14h18"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
    ticket: '<path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3z"/><path d="M14 6v12" stroke-dasharray="2 3"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
    none: ''
  };
  var ICON_LIST = Object.keys(ICONS);

  var DEFAULT = {
    on: true,
    style: { primary: '', accent: '', radius: 24, width: 1000, pad: 96, heroAlign: 'center', heroHeight: 86, blobs: true, cardStyle: 'soft', font: 100, css: '' },
    banner: { on: true, id: 'pal_banner_x_integration_1231', title: 'PAL·LAGO 통합 안내', text: '2026년 12월 31일 0시부터 PAL과 LAGO AI가 하나의 서비스로 통합돼요.', linkLabel: '자세히 보기', linkUrl: '/integration', closable: true, bg: '', color: '' },
    brand: { name: 'PAL', mark: 'P', logo: '' },
    nav: { aboutLabel: 'PAL 소개', aboutUrl: '#about', servicesLabel: '서비스', newsLabel: '소식', newsUrl: '/notice', links: [], services: [] },
    dock: { on: false, items: [{ label: '홈', url: '/', icon: 'home' }, { label: '서비스', url: '/services', icon: 'grid' }, { label: '소식', url: '/notice', icon: 'bell' }, { label: '마이', url: '/account', icon: 'user' }] },
    hero: {
      on: true, fixed: 'NOW PAL', words: ['BETTER PAL', 'NEW PAL'],
      lead: 'PAL은 하나의 계정으로 여러 서비스를 이어서 쓸 수 있게 만든 서비스 모음이에요.',
      buttons: [{ label: 'PAL 알아보기', url: '#about', style: 'primary' }, { label: '무료로 시작하기', url: 'login', style: 'ghost' }]
    },
    sections: [
      { type: 'text', on: true, id: 'about', alt: false, title: '공부하고, 만들고, 물어보는 일을\n한 곳에서 이어서 해요.', paragraphs: ['PAL은 학습, 자료 만들기, 대화형 AI, 일상 도구를 만드는 팀이에요. 서비스마다 따로 가입하고 따로 로그인할 필요 없이, PAL 계정 하나로 모두 이어서 쓸 수 있어요.', '처음 오셨다면 위쪽 메뉴의 **서비스**에서 필요한 곳으로 바로 가거나, 아래로 내려가며 PAL이 어떤 곳인지 먼저 둘러보세요.'] },
      { type: 'cards', on: true, id: 'what', alt: true, title: '필요한 순간마다 쓰는\n네 가지 도구', paragraphs: [], items: [
        { icon: 'plus', title: '배우기', text: '[PALMath](/palmath/)는 초·중·고 학년에 맞춰 수학을 연습해요. [폴란드 퀴즈](/poland-quiz)로는 문화와 상식을 가볍게 즐기며 배워요.', url: '' },
        { icon: 'pen', title: '만들기', text: '[PAL Canva](/pal-canva)는 웹에서 바로 쓰는 프레젠테이션 편집기예요. 발표 자료를 설치 없이 만들고 고칠 수 있어요.', url: '' },
        { icon: 'chat', title: '물어보기', text: '[빨드 AI](/bbald_ai)에게 궁금한 것을 대화로 물어보세요. 막힌 문제, 글쓰기, 아이디어 정리까지 도와줘요.', url: '' },
        { icon: 'bag', title: '일상 도구', text: '가볍고 빠른 [PAL 브라우저](/pal_browser), 영수증을 모으는 [putreceipt](/putreceipt), 프로그램을 내려받는 [PALmonitor](/pal_monitor)가 있어요.', url: '' }] },
      { type: 'cards', on: true, id: 'account', alt: false, title: '한 번 로그인하면\n모든 서비스에서 이어져요.', paragraphs: ['구글 또는 이메일로 가입하면 PAL의 서비스에서 로그인이 이어져요. 내 요금제, 크레딧, 쿠폰도 계정 하나에서 한꺼번에 볼 수 있어요.'], items: [
        { icon: 'key', title: '하나의 계정', text: '서비스마다 새로 가입하지 않아도 돼요.', url: '' },
        { icon: 'ticket', title: '필요한 만큼만', text: '기본 이용은 무료예요. 더 쓰고 싶을 때만 요금제나 쿠폰을 쓰면 돼요.', url: '' },
        { icon: 'shield', title: '안전하게', text: '꼭 필요한 정보만 받고, 오래 쓰지 않으면 자동으로 로그아웃돼요.', url: '' }] },
      { type: 'steps', on: true, id: 'start', alt: true, title: '시작은 세 걸음이면 돼요.', paragraphs: [], items: [
        { title: 'PAL 계정 만들기', text: '오른쪽 위 로그인에서 구글 또는 이메일로 가입해요.' },
        { title: '서비스 고르기', text: '위쪽 메뉴(폰은 아래 독)의 서비스에서 필요한 곳을 골라요.' },
        { title: '이어서 쓰기', text: '다른 서비스로 옮겨 가도 로그인이 그대로 이어져요.' }] },
      { type: 'faq', on: true, id: 'faq', alt: false, title: '궁금한 점이 있나요?', paragraphs: [], items: [
        { title: 'PAL 계정은 무료인가요?', text: '가입과 기본 이용은 무료예요. 일부 서비스의 추가 기능은 요금제나 크레딧이 필요할 수 있어요.' },
        { title: '로그인이 자꾸 풀려요.', text: '안전을 위해 일정 시간 활동이 없으면 자동으로 로그아웃돼요. 다시 로그인하면 바로 이어서 쓸 수 있어요.' },
        { title: '개인정보는 어떻게 보호되나요?', text: '필요한 최소한만 수집하고, 탈퇴하면 지체 없이 지워요. 자세한 내용은 [개인정보처리방침](/privacy)에서 확인하세요.' },
        { title: '환불할 수 있나요?', text: '결제 후 7일 이내에 쓰지 않았다면 전액 환불돼요. 자세한 기준은 [환불 정책](/refund)을 확인해 주세요.' }] },
      { type: 'cta', on: true, id: 'join', alt: false, title: '지금 PAL을 만나 보세요', paragraphs: [], buttons: [{ label: '로그인 · 가입하기', url: 'login', style: 'primary' }, { label: '문의하기', url: '/support', style: 'ghost' }] }
    ],
    footer: { on: true, links: [{ label: '이용약관', url: '/terms' }, { label: '개인정보처리방침', url: '/privacy' }, { label: '환불 정책', url: '/refund' }, { label: '고객지원', url: '/support' }], text: '© {year} PAL. All rights reserved.' }
  };
  var TYPES = { text: '글', cards: '카드', steps: '단계', faq: '자주 묻는 질문', cta: '행동 유도(버튼)', hero: '맨 위 큰 화면 자리', promo: '큰 배너 자리', video: '소개 영상 자리' };
  var SLOTS = { hero: 1, promo: 1, video: 1 }; // 내용이 없는 "자리" 구역 — 위아래로 옮겨서 화면에 나오는 순서를 정해요

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function str(x, n) { return (typeof x === 'string' ? x : '').slice(0, n || 2000); }
  function bool(x, d) { return typeof x === 'boolean' ? x : d; }
  function num(x, lo, hi, d) { x = Number(x); return isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; }
  function hex(x) { return /^#[0-9a-f]{6}$/i.test(x || '') ? x : ''; }

  function safeUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (u === 'login' || u === 'signup') return u;
    if (/^(\/(?!\/)|#|mailto:|tel:)/.test(u) || /^https:\/\/[^\s]+$/i.test(u)) return u;
    return '';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // **굵게**, [글자](주소), 줄바꿈
  function fmt(s) {
    return esc(s).replace(/\[([^\]\n]{1,80})\]\(([^)\s]{1,300})\)/g, function (m, t, u) {
      u = safeUrl(u.replace(/&amp;/g, '&'));
      return u && u !== 'login' && u !== 'signup' ? '<a href="' + esc(u) + '">' + t + '</a>' : t;
    }).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  }

  // 알 수 없는 값은 버리고 모자란 값은 기본값으로 채워요 (섹션·카드는 모두 편집한 그대로 유지해요)
  function normalize(raw) {
    var r = obj(raw), d = DEFAULT;
    var st = obj(r.style), bn = obj(r.banner), br = obj(r.brand), nv = obj(r.nav), dk = obj(r.dock), hr = obj(r.hero), ft = obj(r.footer);
    var hasSec = Array.isArray(r.sections);
    var btn = function (b) { b = obj(b); return { label: str(b.label, 40), url: str(b.url, 300), style: b.style === 'ghost' ? 'ghost' : 'primary' }; };
    var out = {
      on: bool(r.on, true),
      style: {
        primary: hex(st.primary), accent: hex(st.accent), radius: num(st.radius, 0, 40, d.style.radius), width: num(st.width, 720, 1200, d.style.width),
        pad: num(st.pad, 32, 160, d.style.pad), heroAlign: st.heroAlign === 'left' ? 'left' : 'center', heroHeight: num(st.heroHeight, 30, 100, d.style.heroHeight),
        font: num(st.font, 85, 125, 100), css: str(st.css, 6000).replace(/[<>]/g, '').replace(/@import[^;]*;?/gi, '').replace(/expression\s*\(|javascript:/gi, ''), blobs: bool(st.blobs, true), cardStyle: ['soft', 'line', 'flat'].indexOf(st.cardStyle) > -1 ? st.cardStyle : 'soft'
      },
      banner: { on: bool(bn.on, d.banner.on), id: str(bn.id, 80) || d.banner.id, title: 'title' in bn ? str(bn.title, 80) : d.banner.title, text: 'text' in bn ? str(bn.text, 300) : d.banner.text, linkLabel: 'linkLabel' in bn ? str(bn.linkLabel, 30) : d.banner.linkLabel, linkUrl: 'linkUrl' in bn ? str(bn.linkUrl, 300) : d.banner.linkUrl, closable: bool(bn.closable, true), bg: hex(bn.bg), color: hex(bn.color) },
      brand: { name: 'name' in br ? str(br.name, 30) : d.brand.name, mark: 'mark' in br ? str(br.mark, 3) : d.brand.mark, logo: safeUrl(br.logo) },
      nav: {
        aboutLabel: 'aboutLabel' in nv ? str(nv.aboutLabel, 20) : d.nav.aboutLabel, aboutUrl: 'aboutUrl' in nv ? str(nv.aboutUrl, 300) : d.nav.aboutUrl,
        servicesLabel: 'servicesLabel' in nv ? str(nv.servicesLabel, 20) : d.nav.servicesLabel, newsLabel: 'newsLabel' in nv ? str(nv.newsLabel, 20) : d.nav.newsLabel, newsUrl: 'newsUrl' in nv ? str(nv.newsUrl, 300) : d.nav.newsUrl,
        links: arr(nv.links).slice(0, 8).map(function (l) { l = obj(l); return { label: str(l.label, 20), url: str(l.url, 300) }; }),
        services: arr(nv.services).slice(0, 12).map(function (l) { l = obj(l); return { name: str(l.name, 30), desc: str(l.desc, 60), url: safeUrl(l.url) }; }).filter(function (l) { return l.name && l.url; })
      },
      dock: { on: bool(dk.on, false), items: Array.isArray(dk.items) ? dk.items.slice(0, 5).map(function (l) { l = obj(l); return { label: str(l.label, 8), url: str(l.url, 300), icon: ICONS[l.icon] != null ? l.icon : 'grid' }; }) : clone(d.dock.items) },
      hero: {
        on: bool(hr.on, true), fixed: 'fixed' in hr ? str(hr.fixed, 40) : d.hero.fixed,
        words: Array.isArray(hr.words) ? hr.words.slice(0, 8).map(function (w) { return str(w, 40); }).filter(Boolean) : clone(d.hero.words),
        lead: 'lead' in hr ? str(hr.lead, 500) : d.hero.lead,
        buttons: Array.isArray(hr.buttons) ? hr.buttons.slice(0, 3).map(btn) : clone(d.hero.buttons)
      },
      sections: (hasSec ? r.sections : d.sections).slice(0, 30).map(function (s, i) {
        s = obj(s);
        var t = TYPES[s.type] ? s.type : 'text';
        var o = { type: t, on: bool(s.on, true), id: str(s.id, 30).replace(/[^\w-]/g, ''), alt: bool(s.alt, false), bg: hex(s.bg), color: hex(s.color), align: s.align === 'left' || s.align === 'center' ? s.align : '', cols: [0, 2, 3, 4].indexOf(Number(s.cols)) > -1 ? Number(s.cols) : 0, pad: num(s.pad, 0, 200, 0), hideM: bool(s.hideM, false), hideD: bool(s.hideD, false), title: str(s.title, 200), paragraphs: arr(s.paragraphs).slice(0, 8).map(function (p) { return str(p, 1200); }) };
        if (t === 'cards') o.items = arr(s.items).slice(0, 12).map(function (c) { c = obj(c); return { icon: ICONS[c.icon] != null ? c.icon : 'star', title: str(c.title, 80), text: str(c.text, 600), url: str(c.url, 300) }; });
        if (t === 'steps' || t === 'faq') o.items = arr(s.items).slice(0, 20).map(function (c) { c = obj(c); return { title: str(c.title, 120), text: str(c.text, 800) }; });
        if (t === 'cta') o.buttons = arr(s.buttons).slice(0, 3).map(btn);
        return o;
      }),
      footer: { on: bool(ft.on, true), links: Array.isArray(ft.links) ? ft.links.slice(0, 10).map(function (l) { l = obj(l); return { label: str(l.label, 30), url: str(l.url, 300) }; }) : clone(d.footer.links), text: 'text' in ft ? str(ft.text, 200) : d.footer.text }
    };
    return out;
  }

  function icon(n) { return '<svg class="ldi" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[n] || '') + '</svg>'; }
  function button(b, path) {
    if (!b.label) return '';
    var u = safeUrl(b.url), cls = 'btn btn-' + (b.style === 'ghost' ? 'ghost' : 'primary');
    var ed = path ? ' data-edit="' + path + '"' : '';
    if (u === 'login' || u === 'signup') return '<button type="button" class="' + cls + '" data-auth="' + u + '"' + ed + '>' + esc(b.label) + '</button>';
    return '<a class="' + cls + '" href="' + esc(u || '#') + '"' + ed + '>' + esc(b.label) + '</a>';
  }

  function bannerHtml(c) {
    var b = c.banner;
    if (!b.on || (!b.title && !b.text)) return '';
    var lu = safeUrl(b.linkUrl);
    return '<div class="banner" role="region" aria-label="공지" data-bk="' + esc(b.id) + '" data-edit="banner"' + ((b.bg || b.color) ? ' style="' + (b.bg ? 'background:' + b.bg + ';' : '') + (b.color ? 'color:' + b.color : '') + '"' : '') + '><div class="banner-in"><p>' + (b.title ? '<strong>' + esc(b.title) + '</strong>' : '') + (b.title && b.text ? '<span class="sep">—</span>' : '') + esc(b.text) + '</p>' +
      (b.linkLabel && lu ? '<a class="banner-link" href="' + esc(lu) + '">' + esc(b.linkLabel) + '</a>' : '') + '</div>' + (b.closable ? '<button type="button" class="banner-x" aria-label="공지 닫기">×</button>' : '') + '</div>';
  }
  function heroHtml(c) {
    var h = c.hero;
    if (!h.on) return '';
    var words = h.words, n = words.length;
    var all = [h.fixed].concat(words).filter(Boolean).join(', ');
    var title = '';
    if (h.fixed || n) {
      title = '<h1 class="rot-h" aria-label="' + esc(all) + '" data-edit="hero.fixed">' + (h.fixed ? '<span class="rot-fixed" aria-hidden="true">' + esc(h.fixed) + '</span>' : '') +
        (n ? '<span class="rot-box" aria-hidden="true" style="--n:' + n + '">' + words.map(function (w, i) { return '<span class="rot-w grad" style="--i:' + i + '">' + esc(w) + '</span>'; }).join('') + '</span>' : '') + '</h1>';
    }
    return '<section class="ld-hero" data-edit="hero"><div>' + title + (h.lead ? '<div class="lead" data-edit="hero.lead"><p>' + fmt(h.lead) + '</p></div>' : '') +
      (h.buttons.length ? '<div class="cta">' + h.buttons.map(function (b, i) { return button(b, 'hero.buttons.' + i); }).join('') + '</div>' : '') + '</div></section>';
  }
  function sectionHtml(s, i, c) {
    if (!s.on) return '';
    if (s.type === 'hero') return c ? heroHtml(c) : '';
    if (s.type === 'promo' || s.type === 'video') return '<div class="ld-slot" data-ld-slot="' + s.type + '" data-edit="sections.' + i + '"></div>';
    var p = 'sections.' + i, id = s.id ? ' id="' + esc(s.id) + '"' : '';
    var xs = (s.bg ? 'background:' + s.bg + ';' : '') + (s.color ? 'color:' + s.color + ';' : '') + (s.align ? 'text-align:' + s.align + ';' : '') + (s.pad ? 'padding-block:' + s.pad + 'px;' : '');
    var xc = (s.hideM ? ' hm' : '') + (s.hideD ? ' hd' : '');
    var xa = (xs ? ' style="' + xs + '"' : '');
    var head = (s.title ? '<h2 class="rv d1" data-edit="' + p + '.title">' + fmt(s.title) + '</h2>' : '') + s.paragraphs.filter(Boolean).map(function (t, k) { return '<p class="big rv d2" data-edit="' + p + '.paragraphs">' + fmt(t) + '</p>'; }).join('');
    var body = '';
    if (s.type === 'cards') {
      body = '<div class="ld-cols"' + (s.cols ? ' style="grid-template-columns:repeat(' + s.cols + ',minmax(0,1fr))"' : '') + '>' + s.items.map(function (c, k) {
        var inner = (c.icon && c.icon !== 'none' ? '<span class="e">' + icon(c.icon) + '</span>' : '') + (c.title ? '<h3>' + esc(c.title) + '</h3>' : '') + (c.text ? '<p>' + fmt(c.text) + '</p>' : '');
        var u = safeUrl(c.url);
        return u && u !== 'login' && u !== 'signup' ? '<a class="ld-card rv d' + (k % 3) + '" href="' + esc(u) + '" data-edit="' + p + '.items.' + k + '">' + inner + '</a>' : '<article class="ld-card rv d' + (k % 3) + '" data-edit="' + p + '.items.' + k + '">' + inner + '</article>';
      }).join('') + '</div>';
    } else if (s.type === 'steps') {
      body = '<div class="ld-steps">' + s.items.map(function (c, k) { return '<div class="ld-step rv d' + (k % 3) + '" data-edit="' + p + '.items.' + k + '"><div><b>' + esc(c.title) + '</b><p>' + fmt(c.text) + '</p></div></div>'; }).join('') + '</div>';
    } else if (s.type === 'faq') {
      body = '<div class="ld-faq rv d2">' + s.items.map(function (c, k) { return '<details class="faq-i" data-edit="' + p + '.items.' + k + '"><summary>' + esc(c.title) + '</summary><p>' + fmt(c.text) + '</p></details>'; }).join('') + '</div>';
    }
    if (s.type === 'cta') {
      return '<section class="ld-cta rv' + xc + '"' + id + xa + ' data-edit="' + p + '">' + (s.title ? '<h2>' + fmt(s.title) + '</h2>' : '') + s.paragraphs.filter(Boolean).map(function (t) { return '<p class="big">' + fmt(t) + '</p>'; }).join('') +
        (s.buttons.length ? '<div class="cta">' + s.buttons.map(function (b, k) { return button(b, p + '.buttons.' + k); }).join('') + '</div>' : '') + '</section>';
    }
    if (s.alt) return '<section class="ld-sec alt' + xc + '"' + id + xa + ' data-edit="' + p + '"><div class="in">' + head + body + '</div></section>';
    return '<section class="ld-sec' + xc + '"' + id + xa + ' data-edit="' + p + '">' + head + body + '</section>';
  }
  function footerHtml(c) {
    var f = c.footer;
    if (!f.on) return '';
    var links = f.links.filter(function (l) { return l.label && safeUrl(l.url); });
    return '<footer class="ld-foot" data-edit="footer">' + (links.length ? '<nav aria-label="약관 및 정책">' + links.map(function (l) { return '<a href="' + esc(safeUrl(l.url)) + '">' + esc(l.label) + '</a>'; }).join('') + '</nav>' : '') +
      (f.text ? '<p>' + esc(f.text).replace('{year}', '<span class="yr">' + new Date().getFullYear() + '</span>') + '</p>' : '') + '</footer>';
  }
  // 첫 화면은 기본으로 맨 위에 나와요. 구역에 "맨 위 큰 화면 자리"를 넣으면 그 순서로 옮겨져요.
  function mainHtml(c) { var placed = c.sections.some(function (x) { return x.type === 'hero'; }); return (placed ? '' : heroHtml(c)) + c.sections.map(function (x, i) { return sectionHtml(x, i, c); }).join(''); }

  // 색·모양은 CSS 변수로만 바꿔요 (기존 토큰 위에 덮어써요)
  function styleCss(c) {
    var s = c.style, v = [];
    if (s.primary) v.push('--primary:' + s.primary, '--primary-deep:' + s.primary, '--tint:color-mix(in srgb,' + s.primary + ' 12%,transparent)');
    if (s.primary || s.accent) v.push('--grad:linear-gradient(120deg,' + (s.primary || 'var(--primary)') + ',' + (s.accent || s.primary) + ')');
    v.push('--ld-r:' + s.radius + 'px', '--ld-w:' + s.width + 'px', '--ld-pad:' + s.pad + 'px', '--ld-hh:' + s.heroHeight + 'vh');
    var css = (s.font !== 100 ? 'html{font-size:' + s.font + '%}' : '') + '.ld{' + v.join(';') + '}';
    if (s.heroAlign === 'left') css += '.ld .ld-hero{place-items:center start;text-align:left}.ld .ld-hero .lead{margin-left:0}.ld .ld-hero .cta{justify-content:flex-start}';
    if (!s.blobs) css += '.ld .bg{display:none}';
    if (s.cardStyle === 'line') css += '.ld .ld-card,.ld .ld-step{box-shadow:none}';
    if (s.cardStyle === 'flat') css += '.ld .ld-card,.ld .ld-step{box-shadow:none;border-color:transparent;background:var(--card-soft)}';
    return css + (s.css ? '\n' + s.css : '');
  }

  root.PalLanding = { DEFAULT: DEFAULT, ICONS: ICONS, ICON_LIST: ICON_LIST, TYPES: TYPES, normalize: normalize, safeUrl: safeUrl, esc: esc, fmt: fmt,
    bannerHtml: bannerHtml, mainHtml: mainHtml, footerHtml: footerHtml, styleCss: styleCss, icon: icon, clone: clone };
})(typeof window !== 'undefined' ? window : this);
