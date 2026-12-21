/* PALbrowser 기기 연결 — 앱(설치 프로그램)이 보여 준 코드를 로그인한 사람이 승인해요. 글자는 textContent 로만 넣어요. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var title = $('title'), text = $('text'), go = $('go'), approve = $('approve'), cancel = $('cancel'), codeBox = $('codeBox'), manual = $('manual'), openApp = $('openApp');
  // 연결이 끝나면 앱으로 돌아가요: palbrowser:// 링크를 열면 브라우저가 "PALbrowser를 열까요?" 를 물어봐요 (Windows 는 설치·실행할 때 등록, Android 는 앱의 링크 설정).
  function backToApp() { openApp.hidden = false; setTimeout(function () { try { location.href = 'palbrowser://signed-in'; } catch (e) {} }, 700); }
  var code = (new URLSearchParams(location.search).get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  var fmt = function (c) { return c.slice(0, 4) + '-' + c.slice(4); };

  if (!window.PalSSO) { title.textContent = '로그인 기능을 불러오지 못했어요'; text.textContent = '새로 고침한 뒤 다시 시도해 주세요.'; return; }
  go.addEventListener('click', function () { window.PalSSO.login({ redirect: location.href, service: 'pal_browser' }); });
  cancel.addEventListener('click', function () { title.textContent = '연결하지 않았어요'; text.textContent = '이 창을 닫아도 돼요.'; approve.hidden = cancel.hidden = codeBox.hidden = true; });
  manual.addEventListener('submit', function (e) {
    e.preventDefault();
    var c = $('codeInput').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 8) return;
    location.search = '?code=' + c;
  });

  function show(user) {
    go.hidden = approve.hidden = cancel.hidden = codeBox.hidden = manual.hidden = openApp.hidden = true;
    if (!user) { title.textContent = 'PAL SSO 로그인이 필요해요'; text.textContent = '로그인하면 이 기기(앱)를 내 PAL 계정에 연결할 수 있어요.'; go.hidden = false; return; }
    var who = user.displayName || user.email || '';
    if (code.length !== 8) { title.textContent = who + ' 님, 연결 코드를 입력해 주세요'; text.textContent = ''; manual.hidden = false; return; }
    title.textContent = who + ' 님, 이 기기를 연결할까요?'; text.textContent = 'PALbrowser 앱이 이 PAL 계정으로 로그인돼요.';
    $('codeShow').textContent = fmt(code); codeBox.hidden = false; approve.hidden = cancel.hidden = false;
  }

  approve.addEventListener('click', function () {
    approve.disabled = true;
    window.PalSSO.getIdToken().then(function (t) {
      return fetch('/api/pal-browser', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: JSON.stringify({ action: 'link-approve', code: code }) });
    }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, b: b }; }); }).then(function (r) {
      if (r.ok) { title.textContent = '연결했어요'; text.textContent = 'PALbrowser로 돌아가는 중이에요. "열기" 확인 창이 뜨면 허용해 주세요. 안 뜨면 아래 [PALbrowser 열기]를 눌러 주세요.'; approve.hidden = cancel.hidden = codeBox.hidden = true; backToApp(); return; }
      var m = { code_not_found: '코드가 없거나 시간이 지났어요. 앱에서 새 코드를 만들어 주세요.', already_approved: '이미 연결된 코드예요.', guardian_consent_required: '법정대리인 동의가 끝나야 쓸 수 있어요.', user_disabled: '사용할 수 없는 계정이에요.' };
      title.textContent = '연결하지 못했어요'; text.textContent = m[r.b && r.b.error] || '잠시 후 다시 시도해 주세요.'; approve.disabled = false; approve.hidden = cancel.hidden = true;
    }).catch(function () { title.textContent = '연결하지 못했어요'; text.textContent = '인터넷 연결을 확인한 뒤 다시 시도해 주세요.'; approve.disabled = false; });
  });

  show(null);
  window.PalSSO.onChange(show);
})();