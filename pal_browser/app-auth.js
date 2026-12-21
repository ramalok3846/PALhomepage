/* PALbrowser 앱의 "PAL 로그인 연결" 창 전용 — 로그인하면 로그인 갱신 정보를 앱에 넘겨요.
 *  · 앱(WebView2)이 이 주소에서 온 메시지만 받아요. 일반 브라우저에서는 아무 일도 하지 않아요.
 *  · 앱은 받은 값을 Windows 계정으로 암호화해 보관하고, 업데이트·복구 파일을 받을 때만 짧은 로그인 토큰으로 바꿔 써요. */
(function () {
  'use strict';
  var host = window.chrome && window.chrome.webview;
  var title = document.getElementById('title'), text = document.getElementById('text'), go = document.getElementById('go');

  if (!host) {
    title.textContent = 'PALbrowser 앱에서 열어 주세요';
    text.textContent = '이 페이지는 PALbrowser 설정 › 보안·업데이트의 "PAL 로그인 연결"에서만 쓸 수 있어요.';
    return;
  }

  function send() {
    var user = window.palAuth && window.palAuth.currentUser && window.palAuth.currentUser();
    if (!user || !user.refreshToken) return false;
    host.postMessage({ type: 'pal-auth', refreshToken: user.refreshToken, email: user.email || '' });
    title.textContent = '연결했어요';
    text.textContent = '이 창은 곧 닫혀요. 이제 PALbrowser가 업데이트·복구 파일을 자동으로 받을 수 있어요.';
    go.hidden = true;
    return true;
  }

  go.addEventListener('click', function () { window.PalSSO.login({ redirect: location.href, service: 'pal_browser' }); });

  if (!window.PalSSO) { title.textContent = '로그인 기능을 불러오지 못했어요'; text.textContent = '창을 닫고 다시 시도해 주세요.'; return; }
  window.PalSSO.onChange(function (u) {
    if (u) {
      if (!send()) { title.textContent = '로그인 정보를 읽지 못했어요'; text.textContent = '창을 닫고 다시 시도해 주세요.'; }
    } else {
      title.textContent = 'PAL SSO 로그인이 필요해요';
      text.textContent = '로그인하면 업데이트·복구 파일을 받을 수 있는 정보를 앱에 보관해요.';
      go.hidden = false;
    }
  });
})();
