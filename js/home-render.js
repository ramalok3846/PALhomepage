// PAL 홈페이지 렌더러 — 메인(index.html)과 관리자 미리보기가 같은 파일을 씁니다.
// 데이터는 항상 textContent / 속성 값으로만 넣고(innerHTML 사용 안 함),
// 링크는 허용된 형태(/ , # , http(s) , mailto , tel)만 통과시킵니다.
(function (g) {
  'use strict';

  var SAFE_URL = /^(\/(?!\/)|#|https?:\/\/|mailto:|tel:)/i;

  function safeUrl(u) {
    u = String(u == null ? '' : u).trim();
    return u && SAFE_URL.test(u) ? u : '';
  }
  // PAL 브라우저 카드는 페이지가 생기기 전에 링크 '#' 로 게시됐어요. 비어 있을 때만 소개 페이지로 연결해요.
  function serviceUrl(it) {
    var u = typeof it.url === 'string' ? it.url : '';
    return it.id === 'palbrowser' && (!u || u === '#') ? '/pal_browser' : str(it.url);
  }
  function str(v, d) {
    if (typeof v === 'string') return v;
    if (v == null) return d || '';
    return String(v);
  }
  function arr(v) {
    if (Array.isArray(v)) return v.filter(function (x) { return x != null; });
    if (v && typeof v === 'object') {
      return Object.keys(v).sort(function (a, b) { return a - b; }).map(function (k) { return v[k]; }).filter(function (x) { return x != null; });
    }
    return [];
  }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

  var THEMES = ['system', 'light', 'dark'];
  var THEME_KEY = 'pal_theme';
  var THEME_COLOR = { light: '#F7F6FC', dark: '#0F1219' };
  function themeList(v) {
    var a = arr(v);
    var out = THEMES.filter(function (t) { return a.indexOf(t) > -1; });
    return out.length ? out : THEMES.slice();
  }

  // RTDB는 빈 배열/빈 값을 저장하지 않으므로, 읽을 때마다 항상 같은 모양으로 맞춰줍니다.
  // 공식 홈페이지 템플릿(js/home-templates.json 의 "official")의 자주 묻는 질문·특징 소개.
  // 게시된 홈페이지에 이 두 섹션의 항목이 하나도 없을 때만 대신 보여줘요(저장된 데이터는 건드리지 않아요). 섹션 숨기기 스위치를 켜면 보여주지 않아요.
  // 관리자 화면에서 이 내용을 확인하고 게시하면 실제 데이터로 저장돼요.
  var OFFICIAL = {
    faq: { title: '자주 묻는 질문', items: [
      { q: 'PAL 통합 계정은 무료인가요?', a: '가입과 기본 이용은 무료예요. 일부 서비스의 추가 기능은 요금제나 크레딧이 필요할 수 있어요.' },
      { q: '로그인이 자꾸 풀려요.', a: '안전을 위해 일정 시간 동안 활동이 없으면 자동으로 로그아웃돼요. 다시 로그인하면 바로 이어서 쓸 수 있어요.' },
      { q: '쿠폰은 어떻게 쓰나요?', a: '로그인한 뒤 오른쪽 위 이름을 눌러 "내 요금제 · 크레딧"에서 쿠폰 번호를 등록하세요.' },
      { q: '환불할 수 있나요?', a: '결제 후 7일 이내에 쓰지 않았다면 전액 환불돼요. 자세한 기준은 요금·환불 정책에서 확인하세요.' },
      { q: '제 개인정보는 어떻게 보호되나요?', a: '필요한 최소한만 수집하고 탈퇴하면 지체 없이 지워요. 자세한 내용은 개인정보처리방침을 확인하세요.' },
      { q: 'PAL모니터는 어디서 받나요?', a: '서비스 목록의 PAL모니터에서 로그인 후 내려받을 수 있어요.' },
      { q: 'PAL과 LAGO AI 통합은 어떻게 되나요?', a: 'PAL과 LAGO AI는 같은 계정 정보를 사용하도록 통합돼요. 일정과 달라지는 점은 통합 안내 페이지(/integration)에서 확인하세요.' },
      { q: 'LAGO AI에서 쓰던 계정으로 PAL에 로그인할 수 있나요?', a: '네. 같은 구글 계정이나 이메일로 로그인하면 돼요. 처음 접속하는 서비스에서 약관 동의를 한 번 받아요.' },
      { q: '통합 로그인은 어떤 방식으로 하나요?', a: '구글 또는 이메일 중 한 가지로 로그인해요. 한 번 로그인하면 PAL과 LAGO AI에서 로그인이 이어져요.' }
    ] },
    features: { title: 'PAL 통합 계정', subtitle: '가입 한 번으로 모든 서비스에서', items: [
      { icon: '', title: '한 번 로그인, 모든 서비스', desc: '한 번 로그인하면 연결된 서비스에서 로그인이 이어져요.' },
      { icon: '', title: '안전한 자동 로그아웃', desc: '오래 쓰지 않으면 자동으로 로그아웃돼서 공용 기기에서도 안심이에요.' },
      { icon: '', title: '요금제 · 크레딧 · 쿠폰', desc: '필요한 만큼만 쓰고, 쿠폰으로 혜택을 받아요. Google Pay로 간편 결제.' },
      { icon: '', title: '상담 창으로 바로 문의', desc: '궁금한 점은 화면 왼쪽 아래 상담 창에 남겨 주세요.' }
    ] }
  };

  // ---- 큰 배너(슬라이드) ----
  // 색 조합 프리셋: 관리자 화면의 '배경 색' 선택지와 같아요. custom 은 c1·c2 를 그대로 써요.
  var PROMO_STYLES = {
    indigo: { label: '남색 → 파랑', c1: '#6C5BD0', c2: '#A395EE', ink: 'light' },
    ocean: { label: '파랑 → 청록', c1: '#1556D6', c2: '#14B3C6', ink: 'light' },
    night: { label: '밤하늘', c1: '#151A33', c2: '#6C5BD0', ink: 'light' },
    sunset: { label: '노을', c1: '#F0533C', c2: '#F6A33A', ink: 'light' },
    mint: { label: '민트', c1: '#0E9F7E', c2: '#5CCB6E', ink: 'light' },
    sky: { label: '하늘(밝은 바탕)', c1: '#E6EEFF', c2: '#F4F0FF', ink: 'dark' },
    custom: { label: '직접 고르기', c1: '#6C5BD0', c2: '#A395EE', ink: 'light' }
  };
  var HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
  function hex(v, d) { v = str(v).trim(); return HEX.test(v) ? v : d; }
  function pick(v, list, d) { return list.indexOf(v) > -1 ? v : d; }
  // 게시된 데이터에 promo 가 아예 없을 때만 쓰는 기본 슬라이드 (관리자에서 확인하고 게시하면 실제 데이터로 저장돼요)
  var PROMO_DEFAULT = {
    enabled: true, position: 'middle', height: 'm', autoplay: true, interval: 5,
    slides: [
      { tag: '정식 오픈', title: '빨드 AI가 정식 오픈했어요', text: '궁금한 건 무엇이든 빨드에게 물어보세요.', btnLabel: '빨드 AI 바로가기', url: '/bbald_ai', image: '', style: 'indigo', align: 'left' },
      { tag: '통합 안내', title: 'PAL과 LAGO AI가 하나로', text: '하나의 계정으로 두 서비스를 함께 이용할 수 있어요.', btnLabel: '자세히 보기', url: '/integration', image: '', style: 'night', align: 'left' }
    ]
  };
  function normPromo(raw) {
    if (raw == null) raw = PROMO_DEFAULT;
    var p = obj(raw);
    var iv = Math.round(Number(p.interval));
    return {
      enabled: p.enabled === true,
      position: pick(p.position, ['top', 'middle', 'bottom'], 'middle'),
      height: pick(p.height, ['s', 'm', 'l'], 'm'),
      autoplay: p.autoplay !== false,
      interval: iv >= 2 && iv <= 30 ? iv : 5,
      slides: arr(p.slides).map(function (x) {
        x = obj(x);
        var st = PROMO_STYLES[x.style] ? x.style : 'indigo', ps = PROMO_STYLES[st];
        var ang = Math.round(Number(x.angle));
        return {
          visible: x.visible !== false,
          tag: str(x.tag), title: str(x.title), text: str(x.text),
          btnLabel: str(x.btnLabel), url: str(x.url), image: str(x.image), bgImage: str(x.bgImage),
          full: str(x.full), fullMobile: str(x.fullMobile),
          style: st, c1: hex(x.c1, ps.c1), c2: hex(x.c2, ps.c2),
          angle: ang >= 0 && ang <= 360 ? ang : 120,
          ink: pick(x.ink, ['light', 'dark'], ps.ink),
          align: pick(x.align, ['left', 'center'], 'left')
        };
      })
    };
  }

  // 게시된 데이터에 항목이 하나도 없으면 공식 템플릿 기본 내용으로 채워요 (섹션 숨기기를 켰거나 코드 페이지면 건드리지 않아요).
  function fillOfficial(d) {
    if (d.kind === 'code') return;
    if (!d.faq.off && !d.faq.items.some(function (x) { return x.q && x.a; })) {
      d.faq.items = OFFICIAL.faq.items.map(function (x) { return { q: x.q, a: x.a }; });
      if (!d.faq.title) d.faq.title = OFFICIAL.faq.title;
    }
    if (!d.features.off && !d.features.items.some(function (x) { return x.title; })) {
      d.features.items = OFFICIAL.features.items.map(function (x) { return { icon: x.icon, title: x.title, desc: x.desc }; });
      if (!d.features.title) d.features.title = OFFICIAL.features.title;
      if (!d.features.subtitle) d.features.subtitle = OFFICIAL.features.subtitle;
    }
  }

  // 연결된 서비스(js/connected-services.js, npm run sync 가 만듦) 중 카드에 없는 것을 뒤에 자동으로 붙여요.
  // 카드를 '숨김'으로 두면 있는 걸로 쳐서 다시 나타나지 않아요.
  function urlKey(u) { return String(u || '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase(); }
  function autoServices(on, items) {
    var list = (typeof window !== 'undefined' && window.PalConnected) || [];
    if (!on || !list.length) return items;
    var have = {};
    items.forEach(function (it) { if (it.url) have[urlKey(it.url)] = 1; if (it.id) have['id:' + it.id] = 1; });
    list.forEach(function (c) {
      if (!c || !c.url || !c.name || have[urlKey(c.url)] || have['id:' + c.id]) return;
      items.push({ id: c.id, icon: '', image: c.image || '', name: c.name, desc: c.desc || '', detail: '', url: c.url, visible: true, badge: '', category: '', __auto: true });
    });
    return items;
  }

  // 첫 화면: PAL 소개. NOW PAL 은 고정, BETTER PAL / NEW PAL 은 돌아가며 보여요.
  var INTRO_HERO = {
    badge: 'PAL 소개', title: '', words: ['BETTER PAL', 'NEW PAL'], fixed: 'NOW PAL',
    paragraphs: ['PAL은 하나의 계정으로 여러 서비스를 이어서 쓸 수 있게 만든 서비스 모음이에요.', '공부, 자료 만들기, 대화형 AI, 일상 도구까지 — 필요한 것을 한 곳에서 찾아보세요.'],
    primary: { label: '서비스 둘러보기', url: '#services' }, secondary: { label: '고객지원', url: '/support' }
  };
  var ABOUT = {
    title: 'PAL은 이런 곳이에요',
    subtitle: '각 서비스를 한눈에 알아보세요',
    items: [
      { icon: '🤖', title: '빨드 AI', desc: '궁금한 것을 대화로 물어보는 AI예요. 공부하다 막힌 문제, 글쓰기, 아이디어 정리처럼 일상의 질문을 편하게 던져 보세요.' },
      { icon: '🧮', title: 'PALMath', desc: '초·중·고 학년에 맞춰 수학을 연습하는 학습 서비스예요. 단계별로 풀어 보며 약한 부분을 차근차근 채울 수 있어요.' },
      { icon: '🇵🇱', title: '폴란드 퀴즈', desc: '폴란드에 대한 문제를 풀어 보는 퀴즈예요. 문화와 상식을 가볍게 즐기면서 배워요.' },
      { icon: '📝', title: 'PAL Canva', desc: '웹에서 바로 쓰는 프레젠테이션 편집기예요. 발표 자료를 설치 없이 만들고 고칠 수 있어요.' },
      { icon: '🌐', title: 'PAL 브라우저', desc: '가볍고 빠르게 쓰도록 만든 PAL 전용 브라우저예요.' },
      { icon: '🧾', title: 'putreceipt', desc: '영수증을 한곳에 모아 정리해 두는 서비스예요.' },
      { icon: '🖥️', title: 'PALmonitor', desc: 'PAL 프로그램을 내려받는 다운로드 센터예요.' }
    ],
    points: [
      { title: '하나의 계정', desc: '한 번 로그인하면 연결된 서비스에서 로그인이 이어져요.' },
      { title: '필요한 만큼만', desc: '기본 이용은 무료예요. 더 쓰고 싶을 때만 요금제나 쿠폰을 쓰면 돼요.' },
      { title: '안전하게', desc: '필요한 정보만 받고, 오래 쓰지 않으면 자동으로 로그아웃돼요.' }
    ]
  };
  var INTRO_ON = !!(typeof window !== 'undefined' && window.PAL_INTRO); // 소개형 첫 화면(시험 페이지)에서만 켜져요
  var RENEWAL = /리뉴얼|수정하고 있습니다|호환성 및 성능/;
  function retireRenewal(d) {
    if (!INTRO_ON || d.kind === 'code') return;
    var hs = [d.hero.title].concat(d.hero.paragraphs).join(' ');
    if (RENEWAL.test(hs)) { d.hero = JSON.parse(JSON.stringify(INTRO_HERO)); d.about = JSON.parse(JSON.stringify(ABOUT)); }
    if (RENEWAL.test(d.banner.title + ' ' + d.banner.text)) d.banner.enabled = false;
    if (RENEWAL.test(d.meta.title + ' ' + d.meta.description)) {
      d.meta.title = 'PAL — 하나의 계정으로 모든 서비스를';
      d.meta.description = 'PAL은 하나의 계정으로 빨드 AI, PALMath, 폴란드 퀴즈, PAL Canva 등 여러 서비스를 이어서 쓰는 서비스 모음이에요.';
    }
  }

  function normalize(raw, noAuto) {
    var r = obj(raw);
    var meta = obj(r.meta), brand = obj(r.brand), banner = obj(r.banner), hero = obj(r.hero);
    var services = obj(r.services), footer = obj(r.footer);
    var pri = obj(hero.primary), sec = obj(hero.secondary);
    var gt = obj(r.gate), gs = obj(gt.secret), au = obj(r.auth);
    var sr = obj(r.search), ft = obj(r.features), fq = obj(r.faq), cs = obj(r.consult);
    var hasConsult = r.consult != null && typeof r.consult === 'object';
    var th = obj(r.theme), allowed = themeList(th.allowed);
    var mode = THEMES.indexOf(th.mode) > -1 ? th.mode : 'system';
    if (allowed.indexOf(mode) < 0) mode = allowed[0];
    var cd = obj(r.code);
    var cap = function (v) { return str(v).slice(0, 200000); };
    var out = {
      v: 1,
      kind: r.kind === 'code' ? 'code' : 'data',
      code: { html: cap(cd.html), css: cap(cd.css), js: cap(cd.js) },
      meta: { title: str(meta.title), description: str(meta.description), favicon: str(meta.favicon) },
      theme: { mode: mode, allowSwitch: th.allowSwitch !== false, allowed: allowed },
      auth: { enabled: au.enabled !== false, signup: au.signup !== false },
      gate: {
        enabled: gt.enabled !== false,
        mode: ['none', 'password', 'photo'].indexOf(gt.mode) > -1 ? gt.mode : 'none',
        adminUrl: str(gt.adminUrl), photoUrl: str(gt.photoUrl),
        secret: { kind: str(gs.kind), salt: str(gs.salt), hash: str(gs.hash), iter: Number(gs.iter) || 0 }
      },
      brand: { name: str(brand.name, 'PAL'), mark: str(brand.mark, 'P'), logo: str(brand.logo) },
      banner: {
        enabled: banner.enabled !== false && (banner.title != null || banner.text != null || banner.enabled === true),
        icon: str(banner.icon), title: str(banner.title), text: str(banner.text),
        linkLabel: str(banner.linkLabel), linkUrl: str(banner.linkUrl)
      },
      hero: {
        badge: str(hero.badge), title: str(hero.title),
        fixed: str(hero.fixed, 'NOW PAL'),
        words: !INTRO_ON || hero.rotate === false ? [] : (arr(hero.words).filter(Boolean).length ? arr(hero.words).filter(Boolean).map(function (w) { return str(w); }) : ['BETTER PAL', 'NEW PAL']),
        paragraphs: arr(hero.paragraphs).map(function (p) { return str(p); }),
        primary: { label: str(pri.label), url: str(pri.url) },
        secondary: { label: str(sec.label), url: str(sec.url) }
      },
      services: {
        title: str(services.title), subtitle: str(services.subtitle),
        auto: services.auto !== false,
        items: autoServices(services.auto !== false && !noAuto, arr(services.items).map(function (it, i) {
          it = obj(it);
          return {
            id: str(it.id, 's' + i), icon: str(it.icon), image: str(it.image),
            name: str(it.name), desc: str(it.desc), detail: str(it.detail), url: serviceUrl(it), visible: it.visible !== false,
            badge: str(it.badge), category: str(it.category)
          };
        }))
      },
      search: {
        enabled: sr.enabled === true, placeholder: str(sr.placeholder, '서비스·메뉴 검색'),
        extra: arr(sr.extra).map(function (x) { x = obj(x); return { name: str(x.name), desc: str(x.desc), url: str(x.url) }; })
      },
      features: {
        title: str(ft.title), subtitle: str(ft.subtitle), off: ft.off === true,
        items: arr(ft.items).map(function (x) { x = obj(x); return { icon: str(x.icon), title: str(x.title), desc: str(x.desc) }; })
      },
      faq: {
        title: str(fq.title), off: fq.off === true,
        items: arr(fq.items).map(function (x) { x = obj(x); return { q: str(x.q), a: str(x.a) }; })
      },
      consult: {
        enabled: hasConsult ? cs.enabled !== false : true, title: str(cs.title, '상담'),
        greeting: str(cs.greeting, '궁금한 점을 남겨 주세요. 확인 후 답변드려요.'), notice: str(cs.notice)
      },
      promo: normPromo(r.promo),
      footer: {
        text: str(footer.text),
        links: arr(footer.links).map(function (x) { x = obj(x); return { label: str(x.label), url: str(x.url) }; })
      }
    };
    var lpRaw = r.landing && typeof r.landing === 'object' && !Array.isArray(r.landing) ? r.landing : null;
    out.landing = null;
    if (lpRaw) { try { var lj = JSON.stringify(lpRaw); if (lj.length < 90000) out.landing = JSON.parse(lj); } catch (e) {} }
    fillOfficial(out);
    var ab = obj(r.about);
    out.about = !INTRO_ON || ab.off === true ? null : JSON.parse(JSON.stringify(ABOUT));
    retireRenewal(out);
    return out;
  }

  // ---- 테마: 방문자 선택은 관리자가 정한 범위(allowed) 안에서만 적용됩니다. ----
  function storedTheme() { try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; } }
  function resolveTheme(raw, stored) {
    var t = normalize(raw).theme;
    if (!t.allowSwitch || t.allowed.length < 2) return t.mode;
    return t.allowed.indexOf(stored) > -1 ? stored : t.mode;
  }
  var allowedNow = THEMES.slice();
  var currentData = null;
  var previewMode = false;
  function applyTheme(mode) {
    var de = document.documentElement;
    var explicit = mode === 'light' || mode === 'dark';
    if (explicit) de.setAttribute('data-theme', mode); else de.removeAttribute('data-theme');
    Array.prototype.forEach.call(document.querySelectorAll('meta[name="theme-color"]'), function (m) {
      if (!m.hasAttribute('data-orig')) m.setAttribute('data-orig', m.getAttribute('content') || '');
      m.setAttribute('content', explicit ? THEME_COLOR[mode] : m.getAttribute('data-orig'));
    });
    Array.prototype.forEach.call(document.querySelectorAll('.theme-sw button'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode));
    });
  }
  function setTheme(mode) {
    if (allowedNow.indexOf(mode) < 0) return;
    try { localStorage.setItem(THEME_KEY, mode); } catch (e) {}
    applyTheme(mode);
  }

  function setFavicon(url) {
    if (document.documentElement.getAttribute('data-brand') === 'new') return; // 새 로고 적용 후에는 새 파비콘(pal-brand.js)을 그대로 둬요
    var href = safeUrl(url) || '/favicon.svg?v=20261217';
    var link = document.querySelector('link[rel~="icon"]:not(#pal-new-icon)');
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
    if (link.getAttribute('href') !== href) { link.setAttribute('href', href); if (/\.svg(\?|$)/i.test(href)) link.setAttribute('type', 'image/svg+xml'); else link.removeAttribute('type'); }
  }

  // 정적 기본 화면이든 JS가 다시 그린 화면이든 같은 방식으로 맞춥니다.
  function syncPage(d) {
    if (previewMode) return;
    currentData = d;
    allowedNow = d.theme.allowSwitch && d.theme.allowed.length > 1 ? d.theme.allowed : [d.theme.mode];
    applyTheme(resolveTheme(d, storedTheme()));
    setFavicon(d.meta.favicon);
    var bn = document.querySelector('.banner[data-bk]');
    if (bn) { try { if (sessionStorage.getItem(bn.getAttribute('data-bk'))) bn.remove(); } catch (e) {} }
  }

  function hash(data) {
    var s = JSON.stringify(normalize(data)), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return String(h >>> 0);
  }

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k) || attrs[k] == null || attrs[k] === false) continue;
        if (k === 'class') el.className = attrs[k];
        else if (k === 'text') el.textContent = attrs[k];
        else el.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
      }
    }
    (function add(list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c == null || c === false) continue;
        if (Array.isArray(c)) { add(c); continue; }
        el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
    })(Array.prototype.slice.call(arguments, 2));
    return el;
  }

  // **강조** 표기를 그라데이션 글자로 바꿉니다.
  function accent(text) {
    var frag = document.createDocumentFragment();
    String(text).split(/\*\*(.+?)\*\*/g).forEach(function (part, i) {
      if (!part) return;
      frag.appendChild(i % 2 ? h('span', { class: 'grad', text: part }) : document.createTextNode(part));
    });
    return frag;
  }

  function linkAttrs(url) {
    var u = safeUrl(url);
    var ext = /^https?:\/\//i.test(u) && u.indexOf(location.origin) !== 0;
    return u ? { href: u, target: ext ? '_blank' : null, rel: ext ? 'noopener noreferrer' : null } : { href: '#' };
  }

  function buildBanner(d, opts) {
    var b = d.banner;
    if (!b.enabled || (!b.title && !b.text)) return null;
    var key = 'pal_banner_x_' + hash(b);
    if (!opts.preview) {
      try { if (sessionStorage.getItem(key)) return null; } catch (e) {}
    }
    var textBox = h('p', null,
      b.title ? h('strong', { text: b.title }) : null,
      b.title && b.text ? h('span', { class: 'sep', text: '—' }) : null,
      b.text ? document.createTextNode(b.text) : null
    );
    var link = safeUrl(b.linkUrl) && b.linkLabel ? h('a', Object.assign({ class: 'banner-link', text: b.linkLabel }, linkAttrs(b.linkUrl))) : null;
    var el = h('div', { class: 'banner', role: 'region', 'aria-label': '공지', 'data-edit': 'banner', 'data-bk': key },
      h('div', { class: 'banner-in' },
        b.icon ? h('span', { class: 'banner-ic', 'aria-hidden': 'true', text: b.icon }) : null,
        textBox, link
      )
    );
    if (!opts.preview) el.appendChild(h('button', { class: 'banner-x', type: 'button', 'aria-label': '공지 닫기', text: '×' }));
    return el;
  }

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var THEME_META = {
    system: { label: '시스템', title: '기기 설정 따라가기', d: 'M3 5h18v11H3zM8 20h8M12 16v4' },
    light: { label: '라이트', title: '라이트 모드', d: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41' },
    dark: { label: '다크', title: '다크 모드', d: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z' }
  };
  function themeIcon(d) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
    return svg;
  }
  // 방문자가 테마를 고르는 버튼. 관리자가 허용한 항목만, 허용 여부(allowSwitch)가 꺼져 있으면 아예 그리지 않습니다.
  function buildThemeSwitch(d) {
    var t = d.theme;
    if (!t.allowSwitch || t.allowed.length < 2) return null;
    return h('div', { class: 'theme-sw', role: 'group', 'aria-label': '화면 테마', 'data-edit': 'theme' },
      t.allowed.map(function (m) {
        var b = h('button', { type: 'button', 'data-mode': m, 'aria-pressed': 'false', 'aria-label': '테마: ' + THEME_META[m].label, title: THEME_META[m].title });
        b.appendChild(themeIcon(THEME_META[m].d));
        return b;
      })
    );
  }

  // 미리보기처럼 다른 주소에서 그릴 때, 사이트 안 이미지(/css/..)를 실제 사이트 주소로 바꿔 줍니다.
  function assetUrl(u, base) {
    u = safeUrl(u);
    return u && base && u.charAt(0) === '/' ? String(base).replace(/\/$/, '') + u : u;
  }

  function buildMark(brand, opts) {
    var logo = assetUrl(brand.logo, opts && opts.assetBase);
    if (logo) return h('span', { class: 'mark mark-img', 'aria-hidden': 'true' }, h('img', { src: logo, alt: '', decoding: 'async' }));
    return h('span', { class: 'mark', 'aria-hidden': 'true', text: brand.mark });
  }

  // 로그인/회원 버튼 자리. 실제 동작(로그인 창, 로그인 상태 표시)은 js/home-auth.js 가 맡습니다.
  function buildAuthSlot(d) {
    if (!d.auth.enabled) return null;
    return h('div', { class: 'auth-slot', 'data-edit': 'auth' },
      h('button', { type: 'button', class: 'auth-btn', 'data-auth': 'login', text: '로그인' }));
  }

  function buildHeader(d, visibleItems, opts) {
    return h('header', { class: 'top' },
      h('div', { class: 'top-in' },
        h('a', { class: 'brand', href: '/', 'data-edit': 'brand', 'aria-label': d.brand.name + ' 홈' },
          buildMark(d.brand, opts),
          h('span', { class: 'brand-name', text: d.brand.name })
        ),
        h('div', { class: 'top-r' },
          visibleItems.length ? h('nav', { 'aria-label': '주요 메뉴' }, h('a', { class: 'nav-link', href: '#services', text: d.services.title || '서비스' })) : null,
          buildThemeSwitch(d),
          buildAuthSlot(d)
        )
      )
    );
  }

  // 작은 라벨 앞 아이콘 (확성기)
  function pillIcon() {
    var svg = themeIcon('M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11');
    svg.setAttribute('class', 'pill-ic');
    return svg;
  }

  // 큰 배너(슬라이드). 넘기는 동작은 아래 initPromo 가 맡아요.
  var IMG_OK = /^[^"'()\\\s<>]+$/;
  function buildPromo(d, opts) {
    var p = d.promo;
    if (!p.enabled) return null;
    var slides = p.slides.filter(function (x) { return x.visible && (x.title || x.text || x.image || x.bgImage || safeUrl(x.full)); });
    if (!slides.length) return null;
    var track = h('div', { class: 'promo-track' });
    slides.forEach(function (x, i) {
      var url = safeUrl(x.url);
      var img = assetUrl(x.image, opts.assetBase);
      var body = h('div', { class: 'promo-body' },
        x.tag ? h('span', { class: 'promo-tag', text: x.tag }) : null,
        x.title ? h('h2', { class: 'promo-title', text: x.title }) : null,
        x.text ? h('p', { class: 'promo-text', text: x.text }) : null,
        url && x.btnLabel ? h('span', { class: 'promo-btn', text: x.btnLabel }) : null
      );
      // 통이미지 배너: 이미지 한 장이 배너 전체를 채워요 (문구·색은 쓰지 않아요)
      var full = assetUrl(x.full, opts.assetBase);
      if (full) {
        var fm = assetUrl(x.fullMobile, opts.assetBase);
        var fa = { class: 'promo-slide is-full', role: 'group', 'aria-roledescription': 'slide', 'aria-label': (i + 1) + ' / ' + slides.length };
        var fe = url ? h('a', Object.assign(fa, linkAttrs(url))) : h('div', fa);
        fe.appendChild(h('picture', null,
          fm ? h('source', { media: '(max-width: 560px)', srcset: fm }) : null,
          h('img', { src: full, alt: x.title || x.text || '배너', decoding: 'async', loading: i ? 'lazy' : null })));
        track.appendChild(fe);
        return;
      }
      var attrs = { class: 'promo-slide ink-' + x.ink + ' al-' + x.align + (img ? ' has-img' : ''), role: 'group', 'aria-roledescription': 'slide', 'aria-label': (i + 1) + ' / ' + slides.length };
      var el = url ? h('a', Object.assign(attrs, linkAttrs(url))) : h('div', attrs);
      el.appendChild(h('div', { class: 'promo-in' }, body, img ? h('div', { class: 'promo-art', 'aria-hidden': 'true' }, h('img', { src: img, alt: '', decoding: 'async', loading: i ? 'lazy' : null })) : null));
      el.style.setProperty('--pc1', x.c1);
      el.style.setProperty('--pc2', x.c2);
      el.style.setProperty('--pa', x.angle + 'deg');
      var bg = assetUrl(x.bgImage, opts.assetBase);
      if (bg && IMG_OK.test(bg)) { el.classList.add('has-bg'); el.style.setProperty('--pimg', 'url("' + bg + '")'); }
      track.appendChild(el);
    });
    var many = slides.length > 1;
    var nav = many ? [
      h('button', { type: 'button', class: 'promo-nav prev', 'aria-label': '이전 배너', text: '‹' }),
      h('button', { type: 'button', class: 'promo-nav next', 'aria-label': '다음 배너', text: '›' }),
      h('div', { class: 'promo-dots', role: 'group', 'aria-label': '배너 선택' }, slides.map(function (x, i) {
        return h('button', { type: 'button', 'data-i': String(i), 'aria-label': (i + 1) + '번 배너' + (x.title ? ': ' + x.title : ''), 'aria-current': i ? null : 'true' });
      }))
    ] : null;
    return h('section', {
      class: 'promo pos-' + p.position + ' h-' + p.height, 'data-edit': 'promo', 'aria-roledescription': 'carousel', 'aria-label': '배너',
      'data-auto': p.autoplay && many ? String(p.interval) : null
    }, h('div', { class: 'promo-vp' }, track), nav);
  }

  // 슬라이드 넘기기: 자동 넘김(마우스를 올리거나 포커스가 있으면 멈춤) · 화살표 · 점 · 밀어서 넘기기
  var promoTimers = [];
  var promoIdx = 0;
  function initPromo(root, preview) {
    promoTimers.forEach(clearInterval); promoTimers = [];
    Array.prototype.forEach.call(root.querySelectorAll('.promo'), function (box) {
      var track = box.querySelector('.promo-track');
      var slides = track ? track.children : [];
      var n = slides.length;
      if (!n) return;
      var cur = preview ? Math.min(promoIdx, n - 1) : 0, hold = false;
      var dots = box.querySelectorAll('.promo-dots button');
      function go(i) {
        cur = (i + n) % n;
        if (preview) promoIdx = cur;
        track.style.transform = 'translateX(' + (-100 * cur) + '%)';
        for (var k = 0; k < n; k++) {
          if (k === cur) { slides[k].removeAttribute('aria-hidden'); slides[k].removeAttribute('inert'); }
          else { slides[k].setAttribute('aria-hidden', 'true'); slides[k].setAttribute('inert', ''); }
        }
        Array.prototype.forEach.call(dots, function (b, k) { if (k === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      }
      box.__go = function (dir, abs) { go(abs != null ? abs : cur + dir); };
      go(cur);
      var sec = Number(box.getAttribute('data-auto'));
      var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (sec && !preview && !still) {
        promoTimers.push(setInterval(function () { if (!hold && !document.hidden) go(cur + 1); }, sec * 1000));
        box.addEventListener('mouseenter', function () { hold = true; });
        box.addEventListener('mouseleave', function () { hold = false; });
        box.addEventListener('focusin', function () { hold = true; });
        box.addEventListener('focusout', function () { hold = false; });
      }
      // 터치로 밀어서 넘기기
      var x0 = null, moved = false;
      box.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; moved = false; }, { passive: true });
      box.addEventListener('touchmove', function (e) { if (x0 != null && Math.abs(e.touches[0].clientX - x0) > 10) moved = true; }, { passive: true });
      box.addEventListener('touchend', function (e) {
        if (x0 == null) return;
        var dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1));
      });
      box.addEventListener('click', function (e) { if (moved) { e.preventDefault(); moved = false; } }, true);
    });
  }

  function buildHero(d) {
    var hero = d.hero;
    if (!hero.badge && !hero.title && !(hero.words && hero.words.length) && !hero.paragraphs.length) return null;
    var ctas = [];
    if (hero.primary.label && safeUrl(hero.primary.url)) ctas.push(h('a', Object.assign({ class: 'btn btn-primary', text: hero.primary.label }, linkAttrs(hero.primary.url))));
    if (hero.secondary.label && safeUrl(hero.secondary.url)) ctas.push(h('a', Object.assign({ class: 'btn btn-ghost', text: hero.secondary.label }, linkAttrs(hero.secondary.url))));
    return h('section', { class: 'hero', 'data-edit': 'hero' },
      hero.badge ? h('span', { class: 'pill' }, pillIcon(), hero.badge) : null,
      hero.words && hero.words.length ? h('h1', { class: 'rot-h', 'aria-label': hero.fixed + ' ' + hero.words.join(' / ') },
        h('span', { class: 'rot-fixed', 'aria-hidden': 'true', text: hero.fixed }),
        h('span', { class: 'rot-box', 'aria-hidden': 'true', style: '--n:' + hero.words.length },
          hero.words.map(function (w, i) { return h('span', { class: 'rot-w grad', style: '--i:' + i, text: w }); }))) : null,
      !(hero.words && hero.words.length) && hero.title ? h('h1', null, accent(hero.title)) : null,
      hero.paragraphs.length ? h('div', { class: 'lead' }, hero.paragraphs.filter(Boolean).map(function (p) { return h('p', { text: p }); })) : null,
      ctas.length ? h('div', { class: 'cta' }, ctas) : null,
      buildSearch(d)
    );
  }

  // 검색 칸: 입력에 따라 서비스·바로가기 목록을 걸러 보여주는 동작은 js/home-extras.js 가 맡아요.
  function buildSearch(d) {
    if (!d.search.enabled) return null;
    return h('form', { class: 'search', role: 'search', 'data-edit': 'search', action: '#', onsubmit: null },
      h('span', { class: 'search-ic', 'aria-hidden': 'true', text: '⌕' }),
      h('input', { type: 'search', class: 'search-in', placeholder: d.search.placeholder, 'aria-label': '검색', autocomplete: 'off', 'aria-controls': 'search-res' }),
      h('kbd', { class: 'search-k', 'aria-hidden': 'true', text: '/' }),
      h('div', { class: 'search-res', id: 'search-res', role: 'listbox', hidden: true })
    );
  }

  function buildFeatures(d) {
    var f = d.features, items = f.items.filter(function (x) { return x.title; });
    if (!items.length || f.off) return null;
    return h('section', { class: 'features', 'data-edit': 'features' },
      (f.title || f.subtitle) ? h('div', { class: 'sec-head' }, f.title ? h('h2', { text: f.title }) : null, f.subtitle ? h('p', { text: f.subtitle }) : null) : null,
      h('div', { class: 'feat-grid' }, items.map(function (x, i) {
        return h('div', { class: 'feat' }, h('span', { class: 'feat-ic' + (x.icon ? '' : ' feat-no'), 'aria-hidden': 'true', text: x.icon || String(i + 1).padStart(2, '0') }), h('b', { text: x.title }), x.desc ? h('p', { text: x.desc }) : null);
      }))
    );
  }

  function buildFaq(d) {
    var f = d.faq, items = f.items.filter(function (x) { return x.q && x.a; });
    if (!items.length || f.off) return null;
    return h('section', { class: 'faq', id: 'faq', 'data-edit': 'faq' },
      f.title ? h('div', { class: 'sec-head' }, h('h2', { text: f.title })) : null,
      h('div', { class: 'faq-list' }, items.map(function (x) { return h('details', { class: 'faq-i' }, h('summary', { text: x.q }), h('p', { text: x.a })); }))
    );
  }

  // 상담 창 열기 버튼 자리: 창 안의 동작은 js/home-extras.js 가 맡아요.
  function buildConsult(d) {
    if (!d.consult.enabled) return null;
    return h('div', { class: 'consult', 'data-edit': 'consult' },
      h('button', { type: 'button', class: 'consult-fab', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' },
        themeIcon('M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z'), h('span', { text: d.consult.title }))
    );
  }

  function buildIcon(it, opts) {
    var img = assetUrl(it.image, opts && opts.assetBase);
    if (img) return h('span', { class: 'ico ico-img', 'aria-hidden': 'true' }, h('img', { src: img, alt: '', decoding: 'async' }));
    return h('span', { class: 'ico' + (it.icon ? '' : ' ico-mono'), 'aria-hidden': 'true', text: it.icon || String(it.name || '').trim().charAt(0).toUpperCase() });
  }

  function buildServices(d, items, opts) {
    if (!items.length) return null;
    var s = d.services;
    var grid = h('div', { class: 'grid' });
    items.forEach(function (it, n) {
      var tipId = it.detail ? 'svc-tip-' + n : null;
      var card = h('a', Object.assign({ class: 'svc' + (it.detail ? ' has-tip' : ''), 'data-edit': 'service:' + it.__i, 'data-cat': it.category || null, 'aria-describedby': tipId }, linkAttrs(it.url)),
        buildIcon(it, opts),
        h('span', { class: 'txt' }, h('b', null, it.name, it.badge ? h('em', { class: 'badge', text: it.badge }) : null), it.desc ? h('small', { text: it.desc }) : null),
        h('span', { class: 'go', 'aria-hidden': 'true', text: '›' }),
        // 마우스를 올리거나 키보드로 고르면 보이는 자세한 설명 (관리자 '바로가기 카드'에서 입력)
        it.detail ? h('span', { class: 'svc-tip', role: 'tooltip', id: tipId }, h('b', { text: it.name }), h('span', { text: it.detail })) : null
      );
      card.style.setProperty('--i', n);
      grid.appendChild(card);
    });
    var cats = [];
    items.forEach(function (it) { if (it.category && cats.indexOf(it.category) < 0) cats.push(it.category); });
    var chips = cats.length > 1 ? h('div', { class: 'chips', role: 'group', 'aria-label': '분류' },
      [h('button', { type: 'button', class: 'chip', 'data-cat': '', 'aria-pressed': 'true', text: '전체' })].concat(cats.map(function (c) { return h('button', { type: 'button', class: 'chip', 'data-cat': c, 'aria-pressed': 'false', text: c }); }))) : null;
    return h('section', { class: 'services', id: 'services', 'data-edit': 'services' },
      (s.title || s.subtitle) ? h('div', { class: 'sec-head' }, s.title ? h('h2', { text: s.title }) : null, s.subtitle ? h('p', { text: s.subtitle }) : null) : null,
      chips, grid
    );
  }

  function buildAbout(d) {
    var a = d.about;
    if (!a || !a.items || !a.items.length) return null;
    return h('section', { class: 'about', id: 'about', 'data-edit': 'about' },
      h('div', { class: 'sec-head' }, h('h2', { text: a.title }), a.subtitle ? h('p', { text: a.subtitle }) : null),
      h('div', { class: 'about-grid' }, a.items.map(function (x) {
        return h('article', { class: 'about-card' }, h('span', { class: 'about-ic', 'aria-hidden': 'true', text: x.icon }), h('h3', { text: x.title }), h('p', { text: x.desc }));
      })),
      a.points && a.points.length ? h('div', { class: 'about-pts' }, a.points.map(function (x) { return h('div', { class: 'about-pt' }, h('b', { text: x.title }), h('p', { text: x.desc })); })) : null
    );
  }

  function buildFooter(d) {
    var links = d.footer.links.filter(function (l) { return l.label && safeUrl(l.url); });
    return h('footer', { class: 'foot', 'data-edit': 'footer' },
      links.length ? h('nav', { class: 'foot-links', 'aria-label': '약관 및 정책' }, links.map(function (l) { return h('a', Object.assign({ text: l.label }, linkAttrs(l.url))); })) : null,
      h('p', null, '© ', h('span', { class: 'yr', text: String(new Date().getFullYear()) }), ' ' + (d.footer.text || ''))
    );
  }

  // 코드 페이지: 관리자가 직접 쓴 HTML·CSS·JS 를 "샌드박스 iframe" 안에서만 실행합니다.
  // allow-same-origin 을 주지 않아 이 사이트의 로그인 정보·저장소·쿠키에 접근할 수 없어요.
  function codeDoc(c) {
    var css = String(c.css || '').replace(/<\/style/gi, '<\\/style');
    var js = String(c.js || '').replace(/<\/script/gi, '<\\/script');
    return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_top"><style>' + css + '</style></head><body>' + String(c.html || '') + (js ? '<script>' + js + '<\/script>' : '') + '</body></html>';
  }
  function mountCode(root, d, key, opts) {
    var f = document.createElement('iframe');
    f.className = 'code-frame';
    f.setAttribute('title', d.meta.title || '홈페이지');
    f.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-top-navigation-by-user-activation');
    f.setAttribute('referrerpolicy', 'no-referrer');
    f.srcdoc = codeDoc(d.code);
    root.textContent = '';
    root.appendChild(f);
    root.setAttribute('data-h', key);
    document.body.classList.add('is-code-page');
    syncPage(d);
    if (d.meta.title) document.title = d.meta.title;
    if (!opts.preview) { try { document.dispatchEvent(new Event('pal-home-mounted')); } catch (e) {} }
    return true;
  }

  function mount(root, raw, opts) {
    opts = opts || {};
    var d = normalize(raw);
    var key = hash(d) + (opts.preview ? 'p' : '');
    if (opts.preview) previewMode = true;
    if (!opts.force && root.getAttribute('data-h') === key) { if (!root.__promoInit) { root.__promoInit = true; initPromo(root, !!opts.preview); } syncPage(d); return false; }
    if (d.kind === 'code') return mountCode(root, d, key, opts);
    document.body.classList.remove('is-code-page');

    var items = [];
    d.services.items.forEach(function (it, i) {
      if (it.visible && it.name) { it.__i = i; items.push(it); }
    });

    var frag = document.createDocumentFragment();
    frag.appendChild(h('a', { class: 'skip', href: '#main', text: '본문 바로가기' }));
    frag.appendChild(h('div', { class: 'bg', 'aria-hidden': 'true' }, h('i', { class: 'b1' }), h('i', { class: 'b2' }), h('i', { class: 'b3' })));
    var banner = buildBanner(d, opts);
    if (banner) frag.appendChild(banner);
    frag.appendChild(buildHeader(d, items, opts));
    var promo = buildPromo(d, opts), pos = d.promo.position;
    if (promo && pos === 'top') frag.appendChild(promo);
    frag.appendChild(h('main', { id: 'main' }, buildHero(d), pos === 'middle' ? promo : null, buildServices(d, items, opts), buildAbout(d), pos === 'bottom' ? promo : null, buildFeatures(d), buildFaq(d)));
    frag.appendChild(buildFooter(d));
    var cn = buildConsult(d); if (cn) frag.appendChild(cn); // 미리보기에서도 보여요 (누르면 상담 창 편집 칸으로 이동)

    root.textContent = '';
    root.appendChild(frag);
    root.setAttribute('data-h', key);
    root.__promoInit = true;
    initPromo(root, !!opts.preview);

    syncPage(d);
    if (!opts.preview) { try { document.dispatchEvent(new Event('pal-home-mounted')); } catch (e) {} }
    if (d.meta.title) document.title = d.meta.title;
    var md = document.querySelector('meta[name="description"]');
    if (md && d.meta.description) md.setAttribute('content', d.meta.description);

    if (opts.preview && !root.__palBound) {
      root.__palBound = true;
      root.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a');
        if (a) e.preventDefault();
        var pv = e.target.closest && e.target.closest('.promo-nav, .promo-dots button');
        if (pv) { var bx1 = pv.closest('.promo'); if (bx1 && bx1.__go) { if (pv.hasAttribute('data-i')) bx1.__go(0, Number(pv.getAttribute('data-i'))); else bx1.__go(pv.classList.contains('prev') ? -1 : 1); } return; }
        if (e.target.closest && e.target.closest('.promo-dots')) return;
        var t = e.target.closest && e.target.closest('[data-edit]');
        if (t && typeof opts.onEdit === 'function') opts.onEdit(t.getAttribute('data-edit'));
      });
    }
    return true;
  }

  // 정적으로 미리 그려 둔 화면의 버튼도 동작하도록 클릭은 문서 전체에서 한 번만 받습니다.
  document.addEventListener('click', function (e) {
    if (previewMode || !e.target.closest) return;
    var pn = e.target.closest('.promo-nav, .promo-dots button');
    if (pn) { var bx0 = pn.closest('.promo'); if (bx0 && bx0.__go) { if (pn.hasAttribute('data-i')) bx0.__go(0, Number(pn.getAttribute('data-i'))); else bx0.__go(pn.classList.contains('prev') ? -1 : 1); } return; }
    var tb = e.target.closest('.theme-sw button');
    if (tb) { setTheme(tb.getAttribute('data-mode')); return; }
    var bx = e.target.closest('.banner-x');
    if (bx) {
      var bn = bx.closest('.banner');
      if (bn) {
        try { sessionStorage.setItem(bn.getAttribute('data-bk'), '1'); } catch (err) {}
        bn.remove();
      }
    }
  });

  g.PalHome = {
    normalize: normalize, mount: mount, hash: hash, safeUrl: safeUrl, autoServices: autoServices,
    sync: function (raw) {
      syncPage(normalize(raw));
      var app = document.getElementById('app');
      if (app && !app.__promoInit && !previewMode) { app.__promoInit = true; initPromo(app, false); }
    },
    current: function () { return currentData || normalize(null); },
    codeDoc: codeDoc,
    official: function () { return JSON.parse(JSON.stringify(OFFICIAL)); },
    PROMO_STYLES: PROMO_STYLES,
    // 모바일 홈처럼 다른 화면에서 큰 배너·상담 버튼만 따로 쓸 때
    promo: function (raw, box) {
      var el = buildPromo(normalize(raw), {});
      box.textContent = '';
      if (el) { box.appendChild(el); initPromo(box, false); }
      return !!el;
    },
    consultButton: function (raw) { return buildConsult(normalize(raw)); },
    THEMES: THEMES, resolveTheme: resolveTheme, applyTheme: applyTheme, setTheme: setTheme, setFavicon: setFavicon
  };
})(window);
