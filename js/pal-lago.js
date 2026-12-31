/* lagoai.ramalok.kr 의 LAGO 화면에 끼워 넣어요(middleware.js). LAGO 코드는 다른 저장소라 여기서 바꾸지 않고,
 * 로그인·가입·로그아웃만 PAL 통합 로그인(/pal-login → www.ramalok.kr)으로 돌려요. */
(function () {
  'use strict';
  var KEY = 'pal_lago_bounce';
  function hint() { try { return !!localStorage.getItem('lago_fbhint'); } catch (e) { return false; } }
  // 1분에 3번을 넘기면 되풀이 이동을 멈추고 LAGO 화면을 그대로 둬요
  function bounce() {
    try {
      var list = JSON.parse(sessionStorage.getItem(KEY) || '[]').filter(function (t) { return Date.now() - t < 60000; });
      if (list.length >= 3) return;
      list.push(Date.now()); sessionStorage.setItem(KEY, JSON.stringify(list));
    } catch (e) { return; }
    location.replace('/pal-login');
  }
  function check() { if (/^\/(login|signup)\/?$/.test(location.pathname)) bounce(); }
  ['pushState', 'replaceState'].forEach(function (name) {
    var orig = history[name];
    history[name] = function () { var r = orig.apply(this, arguments); setTimeout(check, 0); return r; };
  });
  window.addEventListener('popstate', check);
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest('[data-act="logout"]');
    if (!el) return;
    e.preventDefault(); e.stopImmediatePropagation();
    location.href = '/pal-login?out=1';
  }, true);
  // 다른 PAL 화면에서 로그아웃했으면(pal_sso=0) 여기서도 로그아웃
  if (/(?:^|;\s*)pal_sso=0/.test(document.cookie) && hint()) location.replace('/pal-login?out=sync');
})();
