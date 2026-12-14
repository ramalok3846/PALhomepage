/* 공지 전용 페이지 — /integration (통합 안내) · /notice?id=공지주소 (빨드 AI 오픈 등). 설정(settings/integration · settings/notices/{id})을 읽어 그려요.
 * 주소 파라미터:
 *   (주소: /notice 만 열면 공지 목록, /notice?id=공지주소 는 그 공지)
 *   ?tab=overview|schedule|changes|faq|contact   해당 구역으로 바로 이동 (#faq 같은 해시도 같아요)
 *   ?from=lago|pal                               LAGO AI / PAL 에서 넘어온 사람에게 맞는 안내 문구를 위에 표시
 *   ?q=검색어                                    자주 묻는 질문을 검색어로 걸러서 보여줘요
 *   ?faq=3                                       자주 묻는 질문의 3번째 항목을 펼쳐서 보여줘요
 */
(function () {
  'use strict';
  var PI = window.PalIntegration, root = document.getElementById('ig-root'), nav = document.getElementById('ig-nav');
  if (!PI || !root) return;
  var qs = new URLSearchParams(location.search);
  var NID = document.body.getAttribute('data-nid') || qs.get('id') || ''; // 주소에 id 가 없으면(/notice) 공지 목록
  var TABS = [['overview', '진행 현황'], ['schedule', '일정'], ['changes', '안내 사항'], ['faq', '자주 묻는 질문'], ['contact', '문의']];
  var FROM = {
    lago: 'LAGO AI에서 오셨네요. LAGO AI에서 쓰던 구글 계정이나 이메일로 로그인하시면 PAL과 같은 계정으로 이어집니다. 처음 접속하는 서비스에서 약관 동의를 한 번 받습니다.',
    pal: 'PAL에서 오셨네요. 지금 쓰시는 PAL 계정 그대로 LAGO AI에서도 로그인하실 수 있습니다. LAGO AI 약관에도 동의한 것으로 보고 자동으로 로그인됩니다.'
  };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function sec(id, title, lead) {
    var s = el('section', 'ig-sec'); s.id = id; var w = el('div', 'ig-wrap'); w.appendChild(el('h2', null, title)); if (lead) w.appendChild(el('p', 'ig-lead', lead)); s.appendChild(w); return [s, w];
  }
  function go(id, smooth) { var t = document.getElementById(id); if (t) t.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }); }
  var built = false;

  function render(cfg) {
    PI.build.css();
    root.textContent = ''; nav.textContent = '';
    var st = PI.state(cfg);
    document.title = cfg.title + ' — PAL';
    document.body.style.setProperty('--ig-navy', cfg.theme.c1);
    var b2 = document.getElementById('ig-brand2'); if (b2) { b2.textContent = cfg.brand || ''; var xs = document.getElementById('ig-brandx'); if (xs) xs.hidden = !cfg.brand; b2.hidden = !cfg.brand; }

    // 상단 안내
    var hero = el('section', 'ig-hero'), hw = el('div', 'ig-wrap');
    if (cfg.kicker) hw.appendChild(el('p', 'ig-kicker', cfg.kicker));
    hw.appendChild(el('h1', null, cfg.title));
    if (cfg.subtitle) hw.appendChild(el('p', 'ig-sub', cfg.subtitle));
    if (cfg.countdown.enabled && cfg.milestones.length) {
      var when = el('div', 'ig-when'), l = el('div');
      if (st.target) { l.appendChild(el('div', 'ig-d', cfg.cdLabel || '남은 시간')); }
      l.appendChild(PI.build.cdBox(cfg, false)); when.appendChild(l);
      if (st.target) { var r = el('div'); r.appendChild(el('div', 'ig-d', '일정 (한국 시간)')); r.appendChild(el('div', 'ig-dv', PI.kst(st.target.at))); if (st.target.label) r.appendChild(el('div', 'ig-d', st.target.label)); when.appendChild(r); }
      hw.appendChild(when);
    }
    if (NID !== 'integration' && !document.body.getAttribute('data-nid')) { var back = el('a', 'ig-back', '← 공지 목록'); back.href = '/notice'; hw.insertBefore(back, hw.firstChild); }
    hero.appendChild(hw); root.appendChild(hero);
    var from = qs.get('from'); if (NID === 'integration' && FROM[from]) { var fw = el('div', 'ig-wrap'); fw.appendChild(el('p', 'ig-from', FROM[from])); root.appendChild(fw); }

    // 진행 현황 + 안내
    var o = sec('overview', '진행 현황', '어디까지 진행되었는지 안내합니다.');
    if (cfg.progress.length) {
      var ul = el('ul', 'ig-prog');
      cfg.progress.forEach(function (x) { var li = el('li'); li.appendChild(el('span', 'ig-tag' + (x.done ? ' done' : ''), x.done ? '완료' : '예정')); var d = el('div'); d.appendChild(el('b', null, x.label)); if (x.note) d.appendChild(el('small', null, x.note)); li.appendChild(d); ul.appendChild(li); });
      o[1].appendChild(ul);
    }
    var bc = el('div', 'ig-card'); bc.style.marginTop = '14px'; bc.appendChild(PI.build.body(cfg)); o[1].appendChild(bc);
    root.appendChild(o[0]);

    // 일정
    var s = sec('schedule', '일정', '모든 시간은 한국 시간(KST) 기준입니다.');
    if (st.ms.length) {
      var tl = el('ol', 'ig-tl');
      st.ms.forEach(function (m) { var li = el('li', m.at <= st.now ? 'past' : ''); var t = el('div', 'ig-t', PI.kst(m.at) + (m.label ? ' — ' + m.label : '')); t.appendChild(el('span', 'ig-s', m.at <= st.now ? '완료' : '예정')); li.appendChild(t); if (m.note) li.appendChild(el('div', 'ig-n', m.note)); tl.appendChild(li); });
      s[1].appendChild(tl);
    } else s[1].appendChild(el('p', 'ig-lead', '확정된 일정이 정해지면 이곳에 안내합니다.'));
    root.appendChild(s[0]);

    // 달라지는 점
    if (cfg.changes.length) {
      var c = sec('changes', '안내 사항', '꼭 알아 두실 내용을 정리했습니다.');
      var g = el('div', 'ig-chg'); cfg.changes.forEach(function (x) { var cd = el('div', 'ig-card'); cd.appendChild(el('h3', null, x.title)); cd.appendChild(el('p', null, x.desc)); g.appendChild(cd); });
      c[1].appendChild(g); root.appendChild(c[0]);
    }

    // 자주 묻는 질문
    if (cfg.faq.length) {
      var f = sec('faq', '자주 묻는 질문', null), box = el('div', 'ig-faq'), tools = el('div', 'ig-faq-tools');
      var inp = el('input'); inp.type = 'search'; inp.placeholder = '질문 검색'; inp.setAttribute('aria-label', '질문 검색'); inp.value = qs.get('q') || '';
      var all = el('button', null, '모두 펼치기'); all.type = 'button';
      tools.appendChild(inp); tools.appendChild(all); f[1].appendChild(tools); f[1].appendChild(box);
      var items = cfg.faq.map(function (x, i) { var d = el('details'); d.id = 'faq-' + (i + 1); d.appendChild(el('summary', null, x.q)); d.appendChild(el('p', null, x.a)); box.appendChild(d); return { d: d, text: (x.q + ' ' + x.a).toLowerCase() }; });
      var empty = el('p', 'ig-empty', '검색 결과가 없습니다. 아래 문의로 남겨 주세요.'); empty.hidden = true; box.appendChild(empty);
      function filter() { var q = inp.value.trim().toLowerCase(), n = 0; items.forEach(function (it) { var show = !q || it.text.indexOf(q) > -1; it.d.hidden = !show; if (show) { n++; if (q) it.d.open = true; } }); empty.hidden = n > 0; }
      inp.addEventListener('input', filter); filter();
      var open = false; all.addEventListener('click', function () { open = !open; items.forEach(function (it) { if (!it.d.hidden) it.d.open = open; }); all.textContent = open ? '모두 접기' : '모두 펼치기'; });
      var k = parseInt(qs.get('faq'), 10); if (k >= 1 && items[k - 1]) items[k - 1].d.open = true;
      root.appendChild(f[0]);
    }

    // 문의
    var q = sec('contact', '문의', '궁금한 점은 상담 창이나 고객지원으로 남겨 주시면 확인 후 답변드립니다.');
    var cta = el('div', 'ig-cta');
    [['/support', '고객지원 문의', 'pri'], [cfg.link2.url || '/terms', cfg.link2.label || '개정 약관 보기', 'sec'], ['/privacy', '개인정보처리방침', 'sec'], ['/', '홈으로', 'sec']].forEach(function (a) { var x = el('a', 'ig-btn ' + a[2], a[1]); x.href = a[0]; cta.appendChild(x); });
    q[1].appendChild(cta); root.appendChild(q[0]);

    // 목차
    var present = TABS.filter(function (t) { return document.getElementById(t[0]); });
    present.forEach(function (t) { var a = el('a', null, t[1]); a.href = '?' + (NID !== 'integration' ? 'id=' + encodeURIComponent(NID) + '&' : '') + 'tab=' + t[0] + (qs.get('from') ? '&from=' + encodeURIComponent(qs.get('from')) : '') + '#' + t[0]; a.setAttribute('data-t', t[0]); a.addEventListener('click', function (e) { e.preventDefault(); go(t[0], true); history.replaceState(null, '', a.getAttribute('href')); mark(t[0]); }); nav.appendChild(a); });
    function mark(id) { nav.querySelectorAll('a').forEach(function (a) { a.setAttribute('aria-current', a.getAttribute('data-t') === id ? 'true' : 'false'); }); }
    if (window.IntersectionObserver) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) mark(e.target.id); }); }, { rootMargin: '-30% 0px -60% 0px' });
      present.forEach(function (t) { io.observe(document.getElementById(t[0])); });
    }
    if (!built) {
      built = true;
      var tab = qs.get('tab') || (location.hash || '').slice(1);
      if (tab && document.getElementById(tab)) setTimeout(function () { go(tab, false); mark(tab); }, 60);
      var yr = document.querySelector('.yr'); if (yr) yr.textContent = new Date().getFullYear();
    }
  }

  // ---------- 공지 목록 (/notice) ----------
  function renderList(list) {
    PI.build.css();
    root.textContent = ''; nav.textContent = '';
    document.title = '공지 — PAL';
    var b2 = document.getElementById('ig-brand2'); if (b2) b2.hidden = true; var xs = document.getElementById('ig-brandx'); if (xs) xs.hidden = true;
    var now = Date.now();
    var rows = list.filter(function (it) { var f = PI.parseAt(it.cfg.showFrom); return it.cfg.enabled && !(!isNaN(f) && now < f); }).map(function (it) {
      var live = PI.visible(it.cfg, now), st = PI.state(it.cfg, now);
      return { id: it.id, cfg: it.cfg, live: live, next: st.target ? st.target.at : NaN, url: it.id === 'integration' ? '/integration' : '/notice?id=' + encodeURIComponent(it.id) };
    });
    rows.sort(function (a, b) { return (b.live ? 1 : 0) - (a.live ? 1 : 0); });
    var hero = el('section', 'ig-hero'), hw = el('div', 'ig-wrap');
    hw.appendChild(el('p', 'ig-kicker', '공지')); hw.appendChild(el('h1', null, 'PAL 공지')); hw.appendChild(el('p', 'ig-sub', '서비스 일정과 안내 사항을 모아 두었어요. 궁금한 공지를 골라 자세히 확인해 보세요.'));
    hero.appendChild(hw); root.appendChild(hero);
    var sec_ = el('section', 'ig-sec'), w = el('div', 'ig-wrap');
    if (!rows.length) { w.appendChild(el('p', 'ig-lead', '지금 안내할 공지가 없어요.')); }
    else {
      var tools = el('div', 'ig-faq-tools'), inp = el('input'); inp.type = 'search'; inp.placeholder = '공지 검색'; inp.setAttribute('aria-label', '공지 검색'); inp.value = qs.get('q') || '';
      tools.appendChild(inp); w.appendChild(tools);
      var ul = el('ul', 'ig-list');
      var items = rows.map(function (r) {
        var li = el('li'), a = el('a', 'ig-item' + (r.live ? '' : ' ended')); a.href = r.url;
        var top = el('div', 'ig-item-top'); top.appendChild(el('span', 'ig-tag' + (r.live ? '' : ' done'), r.live ? '진행 중' : '종료')); if (r.cfg.kicker) top.appendChild(el('span', 'ig-item-k', r.cfg.kicker));
        a.appendChild(top); a.appendChild(el('h3', null, r.cfg.title));
        if (r.cfg.subtitle) a.appendChild(el('p', null, r.cfg.subtitle));
        if (!isNaN(r.next)) a.appendChild(el('span', 'ig-item-d', '다음 일정 ' + PI.kst(r.next) + ' (한국 시간)'));
        a.appendChild(el('span', 'ig-item-go', '자세히 보기 →'));
        li.appendChild(a); ul.appendChild(li);
        return { li: li, text: (r.cfg.title + ' ' + r.cfg.subtitle + ' ' + r.cfg.kicker + ' ' + r.cfg.name).toLowerCase() };
      });
      w.appendChild(ul);
      var empty = el('p', 'ig-empty', '검색 결과가 없어요.'); empty.hidden = true; w.appendChild(empty);
      function filter() { var q = inp.value.trim().toLowerCase(), n = 0; items.forEach(function (it) { var show = !q || it.text.indexOf(q) > -1; it.li.hidden = !show; if (show) n++; }); empty.hidden = n > 0; }
      inp.addEventListener('input', filter); filter();
    }
    sec_.appendChild(w); root.appendChild(sec_);
    var yr = document.querySelector('.yr'); if (yr) yr.textContent = new Date().getFullYear();
  }
  function missing() {
    root.textContent = ''; nav.textContent = '';
    var h = el('section', 'ig-hero'), w = el('div', 'ig-wrap'); w.appendChild(el('h1', null, '공지를 찾을 수 없어요')); w.appendChild(el('p', 'ig-sub', '주소가 바뀌었거나 종료된 공지일 수 있어요.'));
    var a = el('a', 'ig-btn pri', '공지 목록 보기'); a.href = '/notice'; a.style.marginTop = '16px'; a.style.display = 'inline-flex'; w.appendChild(a); h.appendChild(w); root.appendChild(h);
  }
  if (NID) PI.load(function (cfg) { if (cfg) render(cfg); else missing(); }, NID);
  else PI.loadAll(function (list) { renderList(list); });
})();
