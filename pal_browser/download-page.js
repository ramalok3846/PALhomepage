/* PALbrowser 다운로드: PAL SSO 로그인 + 약관 동의 후, /api/download 가 로그인 토큰을 확인하고 임시 링크를 발급해요.
 * 화면의 버튼 상태는 안내용이에요. 실제 차단은 서버(api/download.js · worker/index.js)가 해요. */
(function () {
  'use strict';
  var agree = document.getElementById('agree');
  var gate = document.getElementById('gate');
  var gateText = document.getElementById('gateText');
  var gateLogin = document.getElementById('gateLogin');
  var buttons = Array.prototype.slice.call(document.querySelectorAll('button[data-file]'));
  var user = null;
  var busy = false;

  function render() {
    gate.hidden = !!user;
    buttons.forEach(function (b) {
      b.disabled = busy || (!!user && !agree.checked);
      b.textContent = user ? b.getAttribute('data-label') : '로그인 후 다운로드';
    });
  }

  function login() {
    if (window.PalSSO) window.PalSSO.login({ redirect: location.href, service: 'pal_browser' });
    else location.href = '/login?redirect=' + encodeURIComponent(location.href);
  }

  function say(el, kind, text) {
    el.className = 'status' + (kind ? ' ' + kind : '');
    el.textContent = text;
  }

  var MESSAGES = {
    401: '로그인이 만료됐어요. 다시 로그인한 뒤 눌러 주세요.',
    404: '아직 파일을 준비하고 있어요. 잠시 후 다시 시도해 주세요.',
    500: '서버에서 다운로드 링크를 만들지 못했어요. 계속되면 고객지원으로 알려 주세요.'
  };

  function track(name) { try { if (window.PalAnalytics) window.PalAnalytics.event(name); } catch (e) {} }

  function download(btn) {
    var file = btn.getAttribute('data-file');
    var status = document.getElementById(btn.getAttribute('data-status'));
    busy = true; render();
    say(status, '', '다운로드 링크를 준비하는 중이에요…');
    window.PalSSO.getIdToken()
      .then(function (token) {
        if (!token) throw { status: 401 };
        return fetch('/api/download?file=' + encodeURIComponent(file), { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
      })
      .then(function (res) {
        if (!res.ok) throw { status: res.status };
        return res.json();
      })
      .then(function (data) {
        if (!data || !data.url) throw { status: 500 };
        var a = document.createElement('a');
        a.href = data.url; a.download = file;
        document.body.appendChild(a); a.click(); a.remove();
        track(/\.apk$/.test(file) ? 'palbrowser-download-apk' : 'palbrowser-download-exe');
        say(status, 'ok', '다운로드를 요청했어요. 시작되지 않으면 버튼을 다시 눌러 주세요. (링크는 30초 동안만 유효해요)');
      })
      .catch(function (err) {
        say(status, 'bad', MESSAGES[err && err.status] || '다운로드하지 못했어요. 인터넷 연결과 로그인 상태를 확인해 주세요.');
      })
      .then(function () { busy = false; render(); });
  }

  gateLogin.addEventListener('click', login);
  agree.addEventListener('change', render);
  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      if (!user) { login(); return; }
      if (agree.checked) download(b);
    });
  });

  render();
  if (window.PalSSO) window.PalSSO.onChange(function (u) { user = u; render(); });
  else gateText.textContent = '로그인 기능을 불러오지 못했어요. 새로고침해 주세요.';
})();
