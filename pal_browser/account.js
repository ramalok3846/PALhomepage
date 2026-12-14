/* PALbrowser 페이지 상단의 PAL SSO 로그인 상태 (js/pal-sso.js 사용) */
(function () {
  'use strict';
  var box = document.getElementById('account');
  if (!box || !window.PalSSO) return;
  var name = box.querySelector('[data-account-name]');
  var login = box.querySelector('[data-account-login]');
  var logout = box.querySelector('[data-account-logout]');

  function show(user) {
    name.textContent = user ? (user.displayName || user.email) + ' 님' : '';
    name.hidden = !user;
    login.hidden = !!user;
    logout.hidden = !user;
  }
  login.addEventListener('click', function () { window.PalSSO.login({ redirect: location.href, service: 'pal_browser' }); });
  logout.addEventListener('click', function () { window.PalSSO.logout({ page: true, service: 'pal_browser' }); });
  show(null);
  window.PalSSO.onChange(show);
})();
