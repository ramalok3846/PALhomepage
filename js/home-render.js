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

  // RTDB는 빈 배열/빈 값을 저장하지 않으므로, 읽을 때마다 항상 같은 모양으로 맞춰줍니다.
  function normalize(raw) {
    var r = obj(raw);
    var meta = obj(r.meta), brand = obj(r.brand), banner = obj(r.banner), hero = obj(r.hero);
    var services = obj(r.services), footer = obj(r.footer);
    var pri = obj(hero.primary), sec = obj(hero.secondary);
    return {
      v: 1,
      meta: { title: str(meta.title), description: str(meta.description) },
      brand: { name: str(brand.name, 'PAL'), mark: str(brand.mark, 'P') },
      banner: {
        enabled: banner.enabled !== false && (banner.title != null || banner.text != null || banner.enabled === true),
        icon: str(banner.icon), title: str(banner.title), text: str(banner.text),
        linkLabel: str(banner.linkLabel), linkUrl: str(banner.linkUrl)
      },
      hero: {
        badge: str(hero.badge), title: str(hero.title),
        paragraphs: arr(hero.paragraphs).map(function (p) { return str(p); }),
        primary: { label: str(pri.label), url: str(pri.url) },
        secondary: { label: str(sec.label), url: str(sec.url) }
      },
      services: {
        title: str(services.title), subtitle: str(services.subtitle),
        items: arr(services.items).map(function (it, i) {
          it = obj(it);
          return {
            id: str(it.id, 's' + i), icon: str(it.icon), image: str(it.image),
            name: str(it.name), desc: str(it.desc), url: str(it.url), visible: it.visible !== false
          };
        })
      },
      footer: { text: str(footer.text) }
    };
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
    var el = h('div', { class: 'banner', role: 'region', 'aria-label': '공지', 'data-edit': 'banner' },
      h('div', { class: 'banner-in' },
        b.icon ? h('span', { class: 'banner-ic', 'aria-hidden': 'true', text: b.icon }) : null,
        textBox, link
      )
    );
    if (!opts.preview) {
      var x = h('button', { class: 'banner-x', type: 'button', 'aria-label': '공지 닫기', text: '×' });
      x.addEventListener('click', function () {
        el.remove();
        try { sessionStorage.setItem(key, '1'); } catch (e) {}
      });
      el.appendChild(x);
    }
    return el;
  }

  function buildHeader(d, visibleItems) {
    return h('header', { class: 'top' },
      h('div', { class: 'top-in' },
        h('a', { class: 'brand', href: '/', 'data-edit': 'brand', 'aria-label': d.brand.name + ' 홈' },
          h('span', { class: 'mark', 'aria-hidden': 'true', text: d.brand.mark }),
          h('span', { class: 'brand-name', text: d.brand.name })
        ),
        visibleItems.length ? h('nav', { 'aria-label': '주요 메뉴' }, h('a', { class: 'nav-link', href: '#services', text: d.services.title || '서비스' })) : null
      )
    );
  }

  function buildHero(d) {
    var hero = d.hero;
    if (!hero.badge && !hero.title && !hero.paragraphs.length) return null;
    var ctas = [];
    if (hero.primary.label && safeUrl(hero.primary.url)) ctas.push(h('a', Object.assign({ class: 'btn btn-primary', text: hero.primary.label }, linkAttrs(hero.primary.url))));
    if (hero.secondary.label && safeUrl(hero.secondary.url)) ctas.push(h('a', Object.assign({ class: 'btn btn-ghost', text: hero.secondary.label }, linkAttrs(hero.secondary.url))));
    return h('section', { class: 'hero', 'data-edit': 'hero' },
      hero.badge ? h('span', { class: 'pill' }, h('i', { class: 'dot', 'aria-hidden': 'true' }), hero.badge) : null,
      hero.title ? h('h1', null, accent(hero.title)) : null,
      hero.paragraphs.length ? h('div', { class: 'lead' }, hero.paragraphs.filter(Boolean).map(function (p) { return h('p', { text: p }); })) : null,
      ctas.length ? h('div', { class: 'cta' }, ctas) : null
    );
  }

  function buildIcon(it) {
    var img = safeUrl(it.image);
    if (img) return h('span', { class: 'ico ico-img', 'aria-hidden': 'true' }, h('img', { src: img, alt: '', decoding: 'async' }));
    return h('span', { class: 'ico', 'aria-hidden': 'true', text: it.icon || '✨' });
  }

  function buildServices(d, items) {
    if (!items.length) return null;
    var s = d.services;
    var grid = h('div', { class: 'grid' });
    items.forEach(function (it, n) {
      var card = h('a', Object.assign({ class: 'svc', 'data-edit': 'service:' + it.__i }, linkAttrs(it.url)),
        buildIcon(it),
        h('span', { class: 'txt' }, h('b', { text: it.name }), it.desc ? h('small', { text: it.desc }) : null),
        h('span', { class: 'go', 'aria-hidden': 'true', text: '›' })
      );
      card.style.setProperty('--i', n);
      grid.appendChild(card);
    });
    return h('section', { class: 'services', id: 'services', 'data-edit': 'services' },
      (s.title || s.subtitle) ? h('div', { class: 'sec-head' }, s.title ? h('h2', { text: s.title }) : null, s.subtitle ? h('p', { text: s.subtitle }) : null) : null,
      grid
    );
  }

  function buildFooter(d) {
    return h('footer', { class: 'foot', 'data-edit': 'footer' },
      h('p', null, '© ', h('span', { class: 'yr', text: String(new Date().getFullYear()) }), ' ' + (d.footer.text || ''))
    );
  }

  function mount(root, raw, opts) {
    opts = opts || {};
    var d = normalize(raw);
    var key = hash(d) + (opts.preview ? 'p' : '');
    if (!opts.force && root.getAttribute('data-h') === key) return false;

    var items = [];
    d.services.items.forEach(function (it, i) {
      if (it.visible && it.name) { it.__i = i; items.push(it); }
    });

    var frag = document.createDocumentFragment();
    frag.appendChild(h('a', { class: 'skip', href: '#main', text: '본문 바로가기' }));
    frag.appendChild(h('div', { class: 'bg', 'aria-hidden': 'true' }, h('i', { class: 'b1' }), h('i', { class: 'b2' }), h('i', { class: 'b3' })));
    var banner = buildBanner(d, opts);
    if (banner) frag.appendChild(banner);
    frag.appendChild(buildHeader(d, items));
    frag.appendChild(h('main', { id: 'main' }, buildHero(d), buildServices(d, items)));
    frag.appendChild(buildFooter(d));

    root.textContent = '';
    root.appendChild(frag);
    root.setAttribute('data-h', key);

    if (d.meta.title) document.title = d.meta.title;
    var md = document.querySelector('meta[name="description"]');
    if (md && d.meta.description) md.setAttribute('content', d.meta.description);

    if (opts.preview && !root.__palBound) {
      root.__palBound = true;
      root.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a');
        if (a) e.preventDefault();
        var t = e.target.closest && e.target.closest('[data-edit]');
        if (t && typeof opts.onEdit === 'function') opts.onEdit(t.getAttribute('data-edit'));
      });
    }
    return true;
  }

  g.PalHome = { normalize: normalize, mount: mount, hash: hash, safeUrl: safeUrl };
})(window);
