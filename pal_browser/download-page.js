/* PALbrowser 다운로드 페이지
 *  흐름: ① PAL SSO 로그인 → ② 약관 동의(원형 체크 → 약관 창 → 끝까지 스크롤해야 "동의" 활성) → ③ 내 기기에 맞는 파일 다운로드(임시 링크)
 *  · 로그인 전·동의 전에는 모든 다운로드 버튼이 꺼져 있어요. (실제 차단은 서버 /api/download 가 해요: 로그인 토큰 + 동의 기록 확인)
 *  · 동의 기록: users/{uid}/downloadConsent/pal_browser = { v: 약관버전, at: 시각 }  (서버가 이 기록과 버전을 확인해요)
 *  · 링크는 서버가 정한 시간(기본 60초)만 유효해요. 자동 다운로드가 안 되면 "여기를 클릭하세요", 시간이 지나면 "링크 갱신"을 보여 줘요.
 */
(function () {
  'use strict';
  var CONSENT_V = '2026-12-22';
  var DB = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var icon = function (n) { return window.PalbIcon ? window.PalbIcon(n) : ''; };

  var agree = $('#agree'), agreeBox = $('#agreeBox'), agreeDesc = $('#agreeDesc');
  var gate = $('#gate'), gateTitle = $('#gateTitle'), gateText = $('#gateText'), gateLogin = $('#gateLogin'), gateSignup = $('#gateSignup');
  var cards = Array.prototype.slice.call(document.querySelectorAll('.dl'));
  var state = { user: null, consented: false, checking: false, ready: {}, ttl: 60, busy: {} };

  function track(n) { try { if (window.PalAnalytics) window.PalAnalytics.event(n); } catch (e) {} }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // ---------- 기기 추천 (js/view-guard.js 와 같은 UA 규칙을 써요) ----------
  var ua = navigator.userAgent || '';
  var rec = /Android/i.test(ua) ? 'apk' : (/Windows NT/i.test(ua) && !/Windows Phone/i.test(ua) ? 'exe' : '');
  function paintRecommend() {
    cards.forEach(function (c) {
      var on = c.getAttribute('data-card') === rec;
      c.classList.toggle('rec', on);
      $('.badge', c).hidden = !on;
      c.style.order = on ? '-1' : '0';
    });
    var note = $('#recNote'), text = $('#recText');
    if (rec) { note.hidden = false; text.textContent = rec === 'apk' ? '이 기기는 Android로 확인돼서 Android 앱(apk)을 추천해요. 다른 기기에 설치할 파일도 받을 수 있어요.' : '이 기기는 Windows로 확인돼서 Windows 설치 파일(exe)을 추천해요. 다른 기기에 설치할 파일도 받을 수 있어요.'; }
    else { note.hidden = false; text.textContent = '이 기기에서는 설치할 수 없어요. PALbrowser는 Windows와 Android만 지원해요. 해당 기기에서 이 페이지를 열어 주세요.'; }
  }

  // ---------- 단계 표시 · 버튼 상태 ----------
  function render() {
    var u = state.user, c = state.consented;
    var steps = document.querySelectorAll('#flow .f');
    var cur = !u ? 1 : (!c ? 2 : 3);
    Array.prototype.forEach.call(steps, function (s) {
      var n = Number(s.getAttribute('data-step'));
      s.classList.toggle('done', n < cur); s.classList.toggle('now', n === cur);
      var nn = $('.n', s); nn.innerHTML = n < cur ? icon('check') : String(n);
    });
    gate.hidden = !!u;
    agree.disabled = !u;
    agreeBox.classList.toggle('off', !u);
    agree.checked = !!(u && c);
    agreeDesc.textContent = !u ? '로그인한 뒤에 약관에 동의할 수 있어요.' : (c ? '동의했어요. 약관은 아래 링크에서 다시 볼 수 있어요.' : '체크하면 약관이 열려요. 끝까지 읽어야 동의할 수 있어요.');
    cards.forEach(function (card) {
      var btn = $('button[data-file]', card), file = btn.getAttribute('data-file'), key = card.getAttribute('data-card');
      var ready = state.ready[file];
      var label = !u ? '로그인 후 다운로드할 수 있어요' : (!c ? '약관 동의 후 다운로드할 수 있어요' : (ready === false ? '파일을 준비하고 있어요' : file + ' 다운로드'));
      $('span', btn).textContent = label;
      btn.disabled = !u || !c || ready === false || !!state.busy[key];
      var av = $('[data-avail]', card);
      if (ready === true) { av.className = 'avail ready'; av.innerHTML = icon('check') + '<span>다운로드 가능</span>'; }
      else if (ready === false) { av.className = 'avail wait'; av.innerHTML = icon('clock') + '<span>파일 준비 중</span>'; }
      else { av.className = 'avail'; av.textContent = ''; }
    });
  }

  function login() {
    if (window.PalSSO) window.PalSSO.login({ redirect: location.href, service: 'pal_browser' });
    else location.href = '/login?redirect=' + encodeURIComponent(location.href);
  }

  // ---------- 동의 기록 읽기·쓰기 (로그인 토큰으로 본인 경로만) ----------
  function consentUrl(uid, token) { return DB + 'users/' + encodeURIComponent(uid) + '/downloadConsent/pal_browser.json?auth=' + encodeURIComponent(token); }
  function loadConsent() {
    var u = state.user; if (!u) return Promise.resolve();
    return window.PalSSO.getIdToken().then(function (t) { return t ? fetch(consentUrl(u.uid, t), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }) : null; })
      .then(function (rec) { state.consented = !!(rec && rec.v === CONSENT_V); })
      .catch(function () { state.consented = false; })
      .then(render);
  }
  function saveConsent() {
    var u = state.user;
    return window.PalSSO.getIdToken().then(function (t) {
      if (!t) throw new Error('로그인이 만료됐어요. 다시 로그인해 주세요.');
      return fetch(consentUrl(u.uid, t), { method: 'PUT', body: JSON.stringify({ v: CONSENT_V, at: Date.now() }) });
    }).then(function (r) { if (!r.ok) throw new Error('동의를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.'); });
  }
  function revokeConsent() {
    var u = state.user;
    return window.PalSSO.getIdToken().then(function (t) { return t ? fetch(consentUrl(u.uid, t), { method: 'DELETE' }) : null; }).catch(function () {});
  }

  // ---------- 약관 창 ----------
  var DOCS = [
    { id: 'pal_browser', name: 'PALbrowser 이용약관', url: '/pal_browser/terms', sel: 'article.legal' },
    { id: 'terms', name: 'PAL 통합 이용약관', url: '/terms', sel: '.lg-card', live: 'terms' },
    { id: 'privacy', name: '개인정보처리방침', url: '/privacy', sel: '.lg-card', live: 'privacy' }
  ];
  function clean(root) {
    Array.prototype.forEach.call(root.querySelectorAll('script,style,iframe,object,embed,link,form,.note,nav'), function (n) { n.remove(); });
    Array.prototype.forEach.call(root.querySelectorAll('*'), function (n) {
      Array.prototype.slice.call(n.attributes).forEach(function (a) { if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name); });
      if (n.tagName === 'A') { n.target = '_blank'; n.rel = 'noopener'; }
    });
  }
  function loadDoc(d, box) {
    var done = function () { box.setAttribute('data-loaded', '1'); };
    var fallback = function () {
      box.textContent = '';
      var h = el('h1', null, d.name); var p = el('p', null, '내용을 불러오지 못했어요. 아래 링크에서 확인한 뒤 다시 시도해 주세요. ');
      var a = el('a', null, d.name + ' 열기'); a.href = d.url; a.target = '_blank'; a.rel = 'noopener'; p.appendChild(a);
      box.appendChild(h); box.appendChild(p); box.setAttribute('data-failed', '1'); done();
    };
    var live = d.live && window.PalLegal ? fetch(DB + 'legal/' + d.live + '.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : Promise.resolve(null);
    return live.then(function (doc) {
      if (doc && doc.enabled !== false && typeof doc.body === 'string' && doc.body.trim() && typeof doc.title === 'string') { window.PalLegal.renderInto(box, doc); clean(box); done(); return; }
      return fetch(d.url, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (html) {
        var src = new DOMParser().parseFromString(html, 'text/html').querySelector(d.sel);
        if (!src) throw 0;
        box.textContent = ''; box.appendChild(document.importNode(src, true)); clean(box); done();
      });
    }).catch(fallback);
  }

  var modal = null;
  function openModal() {
    if (modal) return;
    var opener = document.activeElement;
    var ov = el('div', 'ov'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'tmT');
    var dlg = el('div', 'dlg');
    var head = el('header'); var h2 = el('h2', null, '약관 확인 및 동의'); h2.id = 'tmT';
    var sub = el('p'); sub.innerHTML = icon('info'); sub.appendChild(document.createTextNode('아래 약관을 맨 끝까지 스크롤하면 동의 버튼이 켜져요.'));
    head.appendChild(h2); head.appendChild(sub);
    var jump = el('div', 'jump');
    var prog = el('div', 'prog'); var bar = el('i'); prog.appendChild(bar);
    var scroll = el('div', 'scroll'); scroll.tabIndex = 0; scroll.setAttribute('aria-label', '약관 내용 (끝까지 스크롤)');
    var boxes = DOCS.map(function (d) {
      var box = el('div', 'doc'); box.id = 'tm-' + d.id; box.appendChild(el('p', null, d.name + ' 불러오는 중…'));
      scroll.appendChild(box);
      var b = el('button', null, d.name); b.type = 'button'; b.addEventListener('click', function () { scroll.scrollTo({ top: box.offsetTop - scroll.offsetTop, behavior: 'smooth' }); });
      jump.appendChild(b); return box;
    });
    var end = el('div', 'end', '— 약관의 끝이에요 —'); end.hidden = true; scroll.appendChild(end);
    var foot = el('footer'); var hint = el('span', 'hint'); hint.innerHTML = icon('doc');
    var hintText = document.createTextNode('끝까지 스크롤해 주세요'); hint.appendChild(hintText);
    var cancel = el('button', 'btn', '취소'); cancel.type = 'button';
    var ok = el('button', 'btn primary', '동의'); ok.type = 'button'; ok.disabled = true;
    foot.appendChild(hint); foot.appendChild(cancel); foot.appendChild(ok);
    dlg.appendChild(head); dlg.appendChild(jump); dlg.appendChild(prog); dlg.appendChild(scroll); dlg.appendChild(foot);
    ov.appendChild(dlg); document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    modal = ov;

    var atEnd = false, loaded = false;
    function check() {
      var max = scroll.scrollHeight - scroll.clientHeight;
      var pct = max <= 0 ? 100 : Math.min(100, Math.round(scroll.scrollTop / max * 100));
      bar.style.width = pct + '%';
      loaded = boxes.every(function (b) { return b.getAttribute('data-loaded'); });
      atEnd = loaded && (max <= 4 || scroll.scrollTop >= max - 6);
      ok.disabled = !atEnd; end.hidden = !atEnd;
      hint.className = 'hint' + (atEnd ? ' ok' : '');
      hintText.nodeValue = !loaded ? '약관을 불러오는 중이에요…' : (atEnd ? '끝까지 확인했어요. 동의할 수 있어요.' : '끝까지 스크롤해 주세요 (' + pct + '%)');
    }
    scroll.addEventListener('scroll', check);
    window.addEventListener('resize', check);
    DOCS.forEach(function (d, i) { loadDoc(d, boxes[i]).then(check); });
    check();

    function close(restore) {
      window.removeEventListener('resize', check); document.removeEventListener('keydown', onKey);
      ov.remove(); document.body.style.overflow = ''; modal = null;
      if (restore && opener && opener.focus) try { opener.focus(); } catch (e) {}
    }
    function onKey(e) {
      if (e.key === 'Escape') close(true);
      else if (e.key === 'Tab') { var f = Array.prototype.filter.call(dlg.querySelectorAll('button,[tabindex="0"],a[href]'), function (x) { return !x.disabled; }); if (!f.length) return; var first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
    }
    document.addEventListener('keydown', onKey);
    cancel.addEventListener('click', function () { close(true); });
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(true); });
    ok.addEventListener('click', function () {
      if (!atEnd) return;
      ok.disabled = true; cancel.disabled = true; hint.className = 'hint'; hintText.nodeValue = '동의를 저장하는 중이에요…';
      saveConsent().then(function () { state.consented = true; track('palbrowser-consent'); close(true); render(); })
        .catch(function (err) { cancel.disabled = false; ok.disabled = false; hint.className = 'hint'; hintText.nodeValue = (err && err.message) || '동의를 저장하지 못했어요.'; });
    });
    scroll.focus();
  }

  agree.addEventListener('click', function (e) {
    if (!state.user) { e.preventDefault(); login(); return; }
    if (agree.checked) { e.preventDefault(); openModal(); }          // 방금 켜졌다 → 되돌리고 약관 창부터
    else { state.consented = false; revokeConsent().then(render); render(); } // 껐다 → 동의 철회
  });
  agreeBox.addEventListener('click', function (e) { if (!state.user && e.target !== agree) login(); });

  // ---------- 다운로드 (임시 링크) ----------
  var ERR = {
    401: '로그인이 만료됐어요. 다시 로그인한 뒤 눌러 주세요.',
    403: '약관 동의가 필요해요. 동의한 뒤 다시 눌러 주세요.',
    404: '아직 파일을 준비하고 있어요. 잠시 후 다시 시도해 주세요.',
    500: '서버에서 다운로드 링크를 만들지 못했어요. 계속되면 고객지원으로 알려 주세요.'
  };
  var timers = {};
  function clearTimer(key) { if (timers[key]) { clearInterval(timers[key]); timers[key] = null; } }
  function fmt(s) { return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  function startDownload(card) {
    var key = card.getAttribute('data-card'), btn = $('button[data-file]', card), file = btn.getAttribute('data-file'), box = $('.dlbox', card);
    if (state.busy[key]) return;
    state.busy[key] = true; clearTimer(key); render();
    box.hidden = false; box.className = 'dlbox'; box.textContent = '다운로드 링크를 준비하는 중이에요…';
    window.PalSSO.getIdToken()
      .then(function (token) {
        if (!token) throw { status: 401 };
        return fetch('/api/download?file=' + encodeURIComponent(file), { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
      })
      .then(function (res) { return res.json().catch(function () { return {}; }).then(function (j) { if (!res.ok || !j.url) throw { status: res.status || 500, code: j && j.error, msg: j && j.message }; return j; }); })
      .then(function (data) {
        var total = Math.max(5, Number(data.ttl) || state.ttl), t0 = Date.now();
        var a = document.createElement('a'); a.href = data.url; a.download = file; a.rel = 'noopener';
        document.body.appendChild(a); a.click(); a.remove();               // 자동 시작
        track(/\.apk$/i.test(file) ? 'palbrowser-download-apk' : 'palbrowser-download-exe');
        box.textContent = '';
        var line = el('div', 'line'); line.innerHTML = icon('download');
        var msg = el('span', null, '다운로드를 시작했어요. 시작되지 않으면 '); var man = el('a', null, '여기를 클릭하세요'); man.href = data.url; man.setAttribute('download', file); man.rel = 'noopener'; msg.appendChild(man); msg.appendChild(document.createTextNode('.'));
        var cd = el('span', 'cd'); line.appendChild(msg); line.appendChild(cd);
        var bar = el('div', 'bar'), fill = el('i'); bar.appendChild(fill);
        box.appendChild(line); box.appendChild(bar);
        var tick = function () {
          var left = Math.max(0, total - Math.floor((Date.now() - t0) / 1000));
          cd.textContent = '링크 유효 ' + fmt(left); fill.style.transform = 'scaleX(' + (left / total) + ')';
          if (left <= 0) { clearTimer(key); expire(); }
        };
        var expire = function () {
          box.className = 'dlbox expired'; box.textContent = '';
          var l = el('div', 'line'); l.innerHTML = icon('clock'); l.appendChild(el('span', null, '링크 유효시간이 지났어요. 새 링크를 받아 주세요.'));
          var act = el('div', 'actions'); var rb = el('button', 'btn primary small'); rb.type = 'button'; rb.innerHTML = icon('refresh'); rb.appendChild(document.createTextNode('링크 갱신'));
          rb.addEventListener('click', function () { startDownload(card); });
          act.appendChild(rb); box.appendChild(l); box.appendChild(act);
        };
        tick(); timers[key] = setInterval(tick, 1000);
      })
      .catch(function (err) {
        box.className = 'dlbox'; box.textContent = '';
        var s = (err && err.status) || 0, text = (err && err.code === 'consent_required') ? ERR[403] : (ERR[s] || '다운로드하지 못했어요. 인터넷 연결과 로그인 상태를 확인해 주세요.');
        var l = el('div', 'status bad', text); box.appendChild(l);
        if (s === 403 || (err && err.code === 'consent_required')) { state.consented = false; render(); }
        if (s === 404) { state.ready[file] = false; render(); }
      })
      .then(function () { state.busy[key] = false; render(); });
  }
  cards.forEach(function (card) {
    $('button[data-file]', card).addEventListener('click', function () {
      if (!state.user) { login(); return; }
      if (!state.consented) { openModal(); return; }
      startDownload(card);
    });
  });
  gateLogin.addEventListener('click', login);

  // ---------- 파일 준비 상태 ----------
  function loadStatus() {
    fetch('/api/download?status=pal_browser', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.files) return;
      if (j.ttlSec) state.ttl = j.ttlSec;
      Object.keys(j.files).forEach(function (f) { state.ready[f] = !!j.files[f].ready; });
      render();
    }).catch(function () {});
  }

  paintRecommend(); render(); loadStatus();
  if (window.PalSSO) window.PalSSO.onChange(function (u) {
    var was = state.user && state.user.uid; state.user = u;
    if (!u) { state.consented = false; render(); return; }
    if (was !== u.uid) { render(); loadConsent(); }
  });
  else { gateTitle.textContent = '로그인 기능을 불러오지 못했어요'; gateText.textContent = '새로고침해 주세요.'; }
})();
