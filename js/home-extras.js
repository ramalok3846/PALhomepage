// 홈페이지 확장 동작: 검색 · 서비스 분류 칩 · 상담 창
// (화면 구조는 js/home-render.js 가 그리고, 여기서는 문서 전체에서 한 번만 이벤트를 받아요.)
(function () {
  'use strict';
  var DB = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function cur() { try { return window.PalHome.current(); } catch (e) { return { services: { items: [] }, search: { extra: [] }, faq: { items: [] }, consult: {} }; } }
  var safe = function (u) { return window.PalHome ? window.PalHome.safeUrl(u) : ''; };

  // ================= 검색 =================
  var sel = -1;
  function entries() {
    var d = cur(), out = [];
    d.services.items.forEach(function (it) { if (it.visible !== false && it.name) out.push({ name: it.name, desc: it.desc, url: it.url, icon: it.icon, image: it.image, badge: it.badge, kind: '서비스' }); });
    ((d.search && d.search.extra) || []).forEach(function (x) { if (x.name) out.push({ name: x.name, desc: x.desc, url: x.url, icon: '↗', kind: '바로가기' }); });
    return out;
  }
  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
  function runSearch(box, q) {
    var res = $('.search-res', box);
    if (!res) return;
    q = norm(q);
    res.textContent = ''; sel = -1;
    if (!q) { res.hidden = true; return; }
    var hits = entries().filter(function (x) { return norm(x.name).indexOf(q) > -1 || norm(x.desc).indexOf(q) > -1 || norm(x.kind).indexOf(q) > -1; }).slice(0, 8);
    if (!hits.length) {
      var em = el('div', 'sr-empty', '검색 결과가 없어요.');
      if ($('.consult-fab')) { var b = el('button', null, '상담 창에 물어보기'); b.type = 'button'; b.setAttribute('data-open-consult', '1'); em.appendChild(el('br')); em.appendChild(b); }
      res.appendChild(em); res.hidden = false; return;
    }
    hits.forEach(function (x) {
      var u = safe(x.url);
      var a = el('a', 'sr-i'); a.setAttribute('role', 'option'); a.href = u || '#';
      if (/^https?:\/\//i.test(u) && u.indexOf(location.origin) !== 0) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      var ico = el('span', 'ico'); ico.setAttribute('aria-hidden', 'true');
      if (x.image && safe(x.image)) { ico.className = 'ico ico-img'; var im = el('img'); im.src = safe(x.image); im.alt = ''; ico.appendChild(im); } else ico.textContent = x.icon || '✨';
      var t = el('span'); var nb = el('b', null, x.name); if (x.badge) nb.appendChild(el('em', 'badge', x.badge)); t.appendChild(nb); t.appendChild(el('small', null, (x.desc ? x.desc + ' · ' : '') + x.kind));
      a.appendChild(ico); a.appendChild(t); res.appendChild(a);
    });
    res.hidden = false;
  }
  function moveSel(box, d) {
    var items = Array.prototype.slice.call(box.querySelectorAll('.sr-i'));
    if (!items.length) return;
    sel = (sel + d + items.length) % items.length;
    items.forEach(function (i, n) { i.setAttribute('aria-selected', String(n === sel)); });
    items[sel].scrollIntoView({ block: 'nearest' });
  }
  document.addEventListener('input', function (e) { var box = e.target.closest && e.target.closest('.search'); if (box && e.target.classList.contains('search-in')) runSearch(box, e.target.value); });
  document.addEventListener('keydown', function (e) {
    var box = e.target.closest && e.target.closest('.search');
    if (box) {
      if (e.key === 'ArrowDown') { e.preventDefault(); moveSel(box, 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); moveSel(box, -1); }
      else if (e.key === 'Escape') { var r = $('.search-res', box); if (r) r.hidden = true; e.target.blur(); }
      else if (e.key === 'Enter') { e.preventDefault(); var items = box.querySelectorAll('.sr-i'); var t = items[sel >= 0 ? sel : 0]; if (t) t.click(); }
      return;
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) {
      var inp = $('.search-in'); if (inp) { e.preventDefault(); inp.focus(); }
    }
  });
  document.addEventListener('submit', function (e) { if (e.target.closest && e.target.closest('.search')) e.preventDefault(); });
  document.addEventListener('click', function (e) {
    var open = $('.search-res:not([hidden])');
    if (open && !e.target.closest('.search')) open.hidden = true;
    // 분류 칩
    var chip = e.target.closest && e.target.closest('.chip');
    if (chip) {
      var cat = chip.getAttribute('data-cat') || '';
      Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
      Array.prototype.forEach.call(document.querySelectorAll('.svc'), function (s) { s.hidden = !!cat && s.getAttribute('data-cat') !== cat; });
    }
    var oc = e.target.closest && e.target.closest('[data-open-consult]');
    if (oc) { var res = $('.search-res'); if (res) res.hidden = true; openPanel(true); }
  });

  // ================= 상담 창 =================
  var LS = 'pal_consults_v1', lastSend = 0, panel = null, pollTimer = 0;
  function threads() { try { return JSON.parse(localStorage.getItem(LS) || '[]').filter(function (t) { return t && t.id; }).slice(0, 5); } catch (e) { return []; } }
  function saveThreads(list) { try { localStorage.setItem(LS, JSON.stringify(list.slice(0, 5))); } catch (e) {} }
  function fmt(ts) { return ts ? new Date(ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; }
  function bubble(body, text, me, small) { var m = el('div', 'cs-msg' + (me ? ' me' : ''), text); if (small) m.appendChild(el('small', null, small)); body.appendChild(m); body.scrollTop = body.scrollHeight; return m; }
  var SVG_NS = 'http://www.w3.org/2000/svg';
  function svg(d, cls) {
    var s = document.createElementNS(SVG_NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
    var p = document.createElementNS(SVG_NS, 'path'); p.setAttribute('d', d); s.appendChild(p); return s;
  }
  var I_CLOSE = 'M6 6l12 12M18 6L6 18', I_SEND = 'M5 12l14-7-5 14-2.5-5.5L5 12zM11.5 13.5L19 5', I_CHECK = 'M5 12.5l4.5 4.5L19 7';

  function buildPanel() {
    var d = cur(), c = d.consult || {};
    var p = el('div', 'cs-panel'); p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', c.title || '상담'); p.hidden = true;

    var head = el('div', 'cs-head');
    head.appendChild(el('span', 'cs-av', (d.brand && d.brand.mark) || 'P'));
    var ht = el('div', 'cs-ht'); ht.appendChild(el('b', null, c.title || '상담')); ht.appendChild(el('small', null, c.notice || '남겨 주시면 확인 후 답변드려요'));
    head.appendChild(ht);
    var x = el('button', 'cs-x'); x.type = 'button'; x.setAttribute('aria-label', '상담 창 닫기'); x.appendChild(svg(I_CLOSE)); x.addEventListener('click', function () { openPanel(false); });
    head.appendChild(x);

    var body = el('div', 'cs-body'); body.setAttribute('aria-live', 'polite');
    bubble(body, c.greeting || '궁금한 점을 남겨 주세요. 확인 후 답변드려요.', false);
    var faq = (d.faq && d.faq.items || []).filter(function (f) { return f.q && f.a; }).slice(0, 6);
    if (faq.length) {
      body.appendChild(el('div', 'cs-sub', '자주 묻는 질문'));
      var fb = el('div', 'cs-faq');
      faq.forEach(function (f) { var b = el('button', null, f.q); b.type = 'button'; b.addEventListener('click', function () { bubble(body, f.q, true); bubble(body, f.a, false); }); fb.appendChild(b); });
      body.appendChild(fb);
    }
    threads().slice().reverse().forEach(function (t) { bubble(body, t.text, true, fmt(t.ts)); });

    var form = el('form', 'cs-form'); form.noValidate = true;
    var ta = el('textarea'); ta.maxLength = 1000; ta.placeholder = '문의 내용을 입력하세요'; ta.setAttribute('aria-label', '문의 내용'); ta.rows = 1;
    var send = el('button', 'cs-send'); send.type = 'submit'; send.setAttribute('aria-label', '보내기'); send.appendChild(svg(I_SEND)); send.setAttribute('aria-disabled', 'true');
    var compose = el('div', 'cs-compose'); compose.appendChild(ta); compose.appendChild(send);

    var more = el('button', 'cs-contact', '+ 답변 받을 연락처 남기기 (선택)'); more.type = 'button';
    var fields = el('div', 'cs-contact-fields'); fields.hidden = true;
    var name = el('input'); name.type = 'text'; name.maxLength = 40; name.placeholder = '이름'; name.setAttribute('aria-label', '이름'); name.autocomplete = 'name';
    var mail = el('input'); mail.type = 'email'; mail.maxLength = 100; mail.placeholder = '이메일'; mail.setAttribute('aria-label', '이메일'); mail.autocomplete = 'email';
    fields.appendChild(name); fields.appendChild(mail);
    more.addEventListener('click', function () { fields.hidden = !fields.hidden; more.textContent = fields.hidden ? '+ 답변 받을 연락처 남기기 (선택)' : '− 연락처 접기'; if (!fields.hidden) name.focus(); });

    var hp = el('input', 'cs-hp'); hp.type = 'text'; hp.tabIndex = -1; hp.setAttribute('autocomplete', 'off'); hp.setAttribute('aria-hidden', 'true'); hp.name = 'website';

    var agreeL = el('label', 'cs-agree'); var agree = el('input'); agree.type = 'checkbox'; agree.id = 'cs-agree';
    var box = el('span', 'cs-box'); box.appendChild(svg(I_CHECK));
    var txt = el('span'); txt.appendChild(document.createTextNode('개인정보 수집·이용에 동의해요 '));
    txt.appendChild(el('em', null, '(필수)')); txt.appendChild(document.createTextNode(' '));
    var pl = el('a', null, '보기'); pl.href = '/privacy'; pl.target = '_blank'; pl.rel = 'noopener'; txt.appendChild(pl);
    agreeL.appendChild(agree); agreeL.appendChild(box); agreeL.appendChild(txt);
    var note = el('div', 'cs-note', '이름·이메일·문의 내용은 상담 응대에만 쓰고 처리방침에 따라 보관해요.');
    var err = el('div', 'cs-err'); err.setAttribute('role', 'alert');

    function ready() { return ta.value.trim().length >= 2 && agree.checked; }
    function sync() { send.disabled = false; send.setAttribute('aria-disabled', String(!ready())); if (ready()) err.textContent = ''; ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; }
    ta.addEventListener('input', sync); agree.addEventListener('change', sync);
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (ready()) form.requestSubmit ? form.requestSubmit() : send.click(); else showWhy(); } });
    function showWhy() { err.textContent = ta.value.trim().length < 2 ? '문의 내용을 2자 이상 적어 주세요.' : '개인정보 수집·이용에 동의해 주세요.'; }

    form.appendChild(compose); form.appendChild(more); form.appendChild(fields); form.appendChild(hp); form.appendChild(agreeL); form.appendChild(err); form.appendChild(note);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); err.textContent = '';
      if (hp.value) return; // 자동 입력(스팸) 차단
      var text = ta.value.trim();
      if (!ready()) return showWhy();
      if (mail.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.value.trim())) { fields.hidden = false; more.textContent = '− 연락처 접기'; err.textContent = '이메일 형식이 올바르지 않아요.'; mail.focus(); return; }
      if (Date.now() - lastSend < 30000) { err.textContent = '잠시 후 다시 보내 주세요. (30초에 한 번)'; return; }
      send.disabled = true;
      fetch(DB + '/consults.json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, name: name.value.trim().slice(0, 40), email: mail.value.trim().slice(0, 100), status: 'new', ts: { '.sv': 'timestamp' } }) })
        .then(function (r) {
          if (r.status === 401 || r.status === 403) { var pe = new Error('denied'); pe.denied = true; throw pe; }
          if (!r.ok) throw new Error('http_' + r.status);
          return r.json();
        })
        .then(function (j) {
          lastSend = Date.now();
          var t = { id: j.name, text: text, ts: Date.now() };
          var list = threads(); list.unshift(t); saveThreads(list);
          bubble(body, text, true, fmt(t.ts));
          bubble(body, '접수했어요! 답변이 오면 이 창에 표시돼요. (이 브라우저에서 확인할 수 있어요)', false);
          ta.value = ''; sync(); poll();
        })
        .catch(function (e) { err.textContent = e && e.denied ? '지금은 상담을 받을 수 없어요. 잠시 후 다시 시도하거나 고객지원으로 문의해 주세요.' : '전송하지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.'; sync(); });
    });
    p.appendChild(head); p.appendChild(body); p.appendChild(form);
    p.__body = body; p.__ta = ta;
    return p;
  }

  // 답변 확인(열려 있는 동안 15초마다)
  var shown = {};
  function poll() {
    if (!panel || panel.hidden) return;
    threads().forEach(function (t) {
      if (shown[t.id]) return;
      fetch(DB + '/consults/' + encodeURIComponent(t.id) + '/reply.json', { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (rep) { if (rep && rep.text && !shown[t.id]) { shown[t.id] = 1; bubble(panel.__body, rep.text, false, 'PAL 담당자 · ' + fmt(rep.ts)); } })
        .catch(function () {});
    });
  }
  function openPanel(on) {
    var fab = $('.consult-fab');
    if (!fab) return;
    if (!panel) { panel = buildPanel(); document.body.appendChild(panel); }
    panel.hidden = !on;
    document.body.classList.toggle('cs-open', !!on);
    fab.setAttribute('aria-expanded', String(!!on));
    clearInterval(pollTimer);
    if (on) { poll(); pollTimer = setInterval(poll, 15000); setTimeout(function () { if (panel && panel.__ta && !/Mobi|Android/i.test(navigator.userAgent)) panel.__ta.focus(); }, 60); }
  }
  document.addEventListener('click', function (e) {
    var fab = e.target.closest && e.target.closest('.consult-fab');
    if (fab) openPanel(!panel || panel.hidden);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel && !panel.hidden && !(e.target.closest && e.target.closest('.search'))) openPanel(false); });
  // 홈 화면이 새로 그려지면(게시본 로드) 상담 창 내용도 새 설정으로 다시 만들어요.
  document.addEventListener('pal-home-mounted', function () { if (panel) { var was = !panel.hidden; panel.remove(); panel = null; document.body.classList.remove('cs-open'); if (was) openPanel(true); } });
  window.PalHomeExtras = { search: function (q) { var b = $('.search'); if (b) { $('.search-in', b).value = q; runSearch(b, q); } }, openConsult: function () { openPanel(true); } };
})();
