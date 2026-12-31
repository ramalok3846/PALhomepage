/* lagoai.ramalok.kr 의 LAGO 화면에 끼워 넣어요(middleware.js). LAGO 코드는 다른 저장소라 여기서 바꾸지 않고,
 * LAGO 의 로그인·가입 화면은 그대로 두되 입력 칸을 "PAL 계정으로 로그인" 버튼(/pal-login)으로 바꿔요. 로그아웃도 PAL 로그아웃으로 보내요. */
(function () {
  'use strict';
  function hint() { try { return !!localStorage.getItem('lago_fbhint'); } catch (e) { return false; } }
  var FORMS = { loginForm: ['LAGO에 오신 걸 환영해요', 'PAL 계정으로 로그인하고 대화를 이어가세요', 'PAL 계정으로 로그인'], joinForm: ['LAGO 시작하기', 'LAGO는 PAL 계정으로 써요. 계정이 없으면 다음 화면에서 가입할 수 있어요', 'PAL 계정으로 시작하기'] };
  function add(parent, tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; n.textContent = text; parent.appendChild(n); return n; }
  // LAGO 는 화면을 그릴 때마다 새로 만들어서, 바뀔 때마다 확인해요
  function swap() {
    Object.keys(FORMS).forEach(function (id) {
      var f = document.getElementById(id);
      if (!f || f.getAttribute('data-pal')) return;
      f.setAttribute('data-pal', '1');
      f.textContent = '';
      add(f, 'h2', '', FORMS[id][0]);
      add(f, 'p', 'muted', FORMS[id][1]);
      add(f, 'a', 'btn pri', FORMS[id][2]).href = '/pal-login';
    });
  }
  // ---- PAL 공통 색 · "PAL / LAGO" 표기 (PAL 이 항상 앞) ----
  var css = document.createElement('style');
  css.textContent = '.brand{background:linear-gradient(155deg,#071640 0%,#0B1F55 42%,#2F3189 70%,var(--pal,#7B6CDA) 100%)!important}' +
    '.pal-co{display:inline-flex;align-items:center;gap:.35em;vertical-align:middle;margin-right:.35em}.pal-co img{display:block;width:auto}.pal-co i{font-style:normal;font-weight:300;opacity:.55}.pal-wm{display:inline-flex;align-items:center}' +
    '.pal-pop{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;padding:20px;background:rgba(10,14,40,.55)}.pal-pop>div{width:100%;max-width:420px;max-height:86vh;overflow:auto;background:#fff;color:#1b1b2f;border-radius:18px;border-top:5px solid var(--pal,#7B6CDA);padding:24px}' +
    '.pal-pop h2{margin:0 0 10px;font-size:20px}.pal-pop p{margin:0 0 16px;font-size:14px;line-height:1.7;white-space:pre-line}.pal-pop .row{display:flex;gap:8px;flex-wrap:wrap}.pal-pop button,.pal-pop a{font:inherit;font-size:14px;font-weight:700;border-radius:999px;padding:10px 18px;border:1px solid #d9d9e8;background:#fff;color:#1b1b2f;text-decoration:none;cursor:pointer}.pal-pop a{background:var(--pal,#7B6CDA);border-color:var(--pal,#7B6CDA);color:#fff}';
  (document.head || document.documentElement).appendChild(css);
  function brand() {
    var marks = document.querySelectorAll('svg.wm:not([data-pal])');
    Array.prototype.forEach.call(marks, function (svg) {
      svg.setAttribute('data-pal', '1');
      var h = Number(svg.getAttribute('height')) || 18;
      var wrap = document.createElement('span'); wrap.className = 'pal-wm';
      var co = document.createElement('span'); co.className = 'pal-co';
      var img = document.createElement('img'); img.alt = 'PAL'; img.src = svg.closest('.brand') ? '/brand/pal-logo-white.svg' : '/brand/pal-logo.svg'; img.style.height = Math.round(h * 1.25) + 'px';
      co.appendChild(img); add(co, 'i', '', '/').style.fontSize = h + 'px';
      svg.parentNode.insertBefore(wrap, svg); wrap.appendChild(co); wrap.appendChild(svg);
    });
    Array.prototype.forEach.call(document.querySelectorAll('small'), function (s) {
      if (s.childElementCount === 0 && /©\s*(\d{4}\s*)?LAGO/.test(s.textContent)) s.textContent = s.textContent.replace(/LAGO/, 'PAL / LAGO');
    });
    if (document.title.indexOf('LAGO') >= 0 && document.title.indexOf('PAL') < 0) document.title = document.title.replace('LAGO', 'PAL / LAGO');
  }

  // ---- 통합 안내 팝업: 관리자 > 서비스 관리 > LAGO AI (settings/lago) ----
  var POPUP = { enabled: true, version: 1, frequency: 'daily', title: 'PAL·LAGO 통합 안내', body: 'PAL과 LAGO AI가 하나의 계정으로 통합됐어요.\nPAL 계정으로 로그인하면 두 서비스에서 이어져요.\n2026년 12월 31일부터 개정 약관이 적용돼요.', button: '자세히 보기', url: 'https://www.ramalok.kr/integration' };
  function popup(cfg) {
    var c = Object.assign({}, POPUP, cfg || {});
    if (c.enabled === false) return;
    var key = 'pal_lago_pop', mark = c.version + ':' + (c.frequency === 'daily' ? new Date().toDateString() : '');
    try { if (c.frequency !== 'always' && localStorage.getItem(key) === mark) return; } catch (e) {}
    var back = document.createElement('div'); back.className = 'pal-pop';
    var box = add(back, 'div', '', ''); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    add(box, 'h2', '', String(c.title || ''));
    add(box, 'p', '', String(c.body || ''));
    var row = add(box, 'div', 'row', '');
    function close() { try { localStorage.setItem(key, mark); } catch (e) {} back.remove(); }
    if (c.button && /^(https:\/\/|\/(?!\/))/.test(c.url || '')) { var a = add(row, 'a', '', c.button); a.href = c.url; a.addEventListener('click', close); }
    add(row, 'button', '', '확인').addEventListener('click', close);
    document.body.appendChild(back);
  }
  function loadPopup() {
    fetch('https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/lago/popup.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; }).then(popup, function () { popup(null); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadPopup); else loadPopup();
  new MutationObserver(function () { swap(); brand(); }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest('[data-act="logout"]');
    if (!el) return;
    e.preventDefault(); e.stopImmediatePropagation();
    location.href = '/pal-login?out=1';
  }, true);
  // 다른 PAL 화면에서 로그아웃했으면(pal_sso=0) 여기서도 로그아웃
  if (/(?:^|;\s*)pal_sso=0/.test(document.cookie) && hint()) location.replace('/pal-login?out=sync');
})();
