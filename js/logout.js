// PAL 통합 로그아웃 화면: 모든 서비스의 로그아웃 버튼이 여기로 와서 로그아웃하고, 안내한 뒤 원래 화면으로 돌아가요.
//   /logout?redirect=<돌아갈 주소>&service=<서비스 id>   (돌아갈 주소는 같은 사이트 또는 *.ramalok.kr 만 허용)
// 허브(www)가 아닌 주소(m.·admin.)에서 열리면 그 주소에서 먼저 로그아웃하고 허브로 넘겨요. 다른 주소는 로그아웃 표시(쿠키)를 보고 곧 따라 로그아웃해요.
(function () {
  'use strict';
  var S = window.PalSSO; if (!S) return;
  var $ = function (s) { return document.querySelector(s); };

  // 허브가 아니면: 이 주소에서 로그아웃하고 허브의 /logout 으로 (요청 정보는 그대로)
  if (S.hub !== location.origin) {
    var rq = new URLSearchParams(location.search);
    if (!rq.has('redirect')) rq.set('redirect', location.origin + '/');
    location.replace(S.hub + '/logout?' + rq.toString()); // 로그아웃 확인과 처리는 허브에서 해요 (다른 주소는 로그아웃 표시를 보고 따라 로그아웃)
    return;
  }

  // 주소창에는 /logout 까지만: ?뒤 정보는 읽어서 메모리에 두고 지워요 (새로고침하면 이 탭에 10분만 보관한 값을 써요)
  var KEY = 'pal_logout_ctx';
  var q = (function () {
    var raw = location.search;
    if (raw.length > 1) { try { sessionStorage.setItem(KEY, JSON.stringify({ s: raw, t: Date.now() })); } catch (e) {} try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) {} }
    else {
      var nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
      if (nav.type === 'reload' || nav.type === 'back_forward') { try { var c = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (c && Date.now() - c.t < 600000) raw = c.s; } catch (e) {} }
      else { try { sessionStorage.removeItem(KEY); } catch (e) {} }
    }
    return new URLSearchParams(raw);
  })();
  var target = S.safeTarget(q.get('redirect') || '/') || new URL('/', location.origin);
  var SV = window.PalServices, svc = SV ? SV.identify(q.get('service'), target, null, location.origin) : null; // 아는 서비스 주소일 때만 이름을 보여 주고 자동으로 돌아가요

  // 어느 서비스에서 왔는지 안내
  var to = $('#lo-to');
  if (q.get('redirect') || q.get('service')) {
    to.hidden = false; to.className = 'ax-to' + (svc ? '' : ' warn'); to.textContent = '';
    var k = document.createElement('small'); k.className = 'ax-to-k'; k.textContent = svc ? '로그아웃한 서비스' : '로그아웃을 요청한 곳';
    var n = document.createElement('strong'); n.className = 'ax-to-n'; n.textContent = svc ? svc.name : target.host.replace(/^www\./, '');
    var a = document.createElement('span'); a.className = 'ax-to-a'; a.textContent = SV ? SV.shown(target) : target.host + target.pathname;
    to.append(k, n, a);
  }
  var back = $('#lo-back'); back.href = target.href; back.textContent = svc ? svc.name + '(으)로 돌아가기' : '원래 화면으로 돌아가기';
  $('#lo-login').href = '/login?redirect=' + encodeURIComponent(target.href) + (q.get('service') ? '&service=' + encodeURIComponent(q.get('service')) : '');

  // 팝업·새 탭으로 열렸으면 결과를 연 창에 알리고 닫아요 (연 창을 못 찾으면 원래 화면으로 이동)
  var mode = q.get('mode'), popup = (mode === 'popup' || mode === 'tab');
  var origin0 = (function () { var u = popup ? S.safeTarget(q.get('origin') || '') : null; return u ? u.origin : null; })();
  function tell(ok) {
    if (!popup || !window.opener || !origin0) return false;
    try { window.opener.postMessage({ type: 'pal-sso-logout', ok: ok }, origin0); } catch (e) { return false; }
    return true;
  }
  function closeSoon(msgEl, text) {
    setTimeout(function () { try { window.close(); } catch (e) {} setTimeout(function () { if (!window.closed && msgEl) msgEl.textContent = text; }, 900); }, 500);
  }
  // 로그인 화면으로 (다른 계정 로그인: 계정을 다시 고르게 해요). 팝업이면 같은 창에서 이어서 로그인해요.
  function loginHref(other) {
    var p = new URLSearchParams(); p.set('redirect', target.href);
    if (q.get('service')) p.set('service', q.get('service'));
    if (popup) { p.set('mode', mode); if (q.get('origin')) p.set('origin', q.get('origin')); }
    if (other) p.set('prompt', 'login');
    return '/login?' + p.toString();
  }
  $('#lo-login').href = loginHref(false);
  ['#lo-other', '#lo-other2'].forEach(function (id) { $(id).href = loginHref(true); });

  function show(id) { ['#lo-work', '#lo-ask', '#lo-done', '#lo-err'].forEach(function (s) { $(s).hidden = s !== id; }); }
  var timer = 0;
  function done(already) {
    show('#lo-done');
    $('#lo-title').textContent = already ? '이미 로그아웃돼 있어요' : '로그아웃했어요';
    $('#lo-msg').textContent = already ? '지금은 이 기기에 로그인된 PAL 계정이 없어요.' : 'PAL 계정에서 로그아웃됐어요.';
    if (popup && tell(true)) { $('#lo-back').hidden = true; closeSoon($('#lo-msg'), '로그아웃했어요. 창이 닫히지 않으면 이 창을 직접 닫아 주세요.'); return; }
    if (!svc) return; // 아는 서비스가 아니면 자동으로 이동하지 않아요
    var left = 5, cnt = $('#lo-count'), stay = $('#lo-stay'); cnt.hidden = false; stay.hidden = false;
    function paint() { cnt.textContent = left + '초 뒤에 ' + svc.name + '(으)로 돌아가요.'; }
    paint();
    timer = setInterval(function () { left--; if (left <= 0) { clearInterval(timer); location.href = target.href; } else paint(); }, 1000);
    stay.addEventListener('click', function () { clearInterval(timer); cnt.hidden = true; stay.hidden = true; }, { once: true });
  }
  function doLogout() {
    show('#lo-work');
    S.logout().then(function () { try { if (window.PalAnalytics) window.PalAnalytics.event('sso-logout'); } catch (e) {} done(false); }).catch(function () { show('#lo-err'); });
  }
  // 처음에는 로그인돼 있는지 보고, 있으면 "로그아웃할까요?" 확인을 먼저 받아요
  function start() {
    show('#lo-work');
    S.settled().then(function (P) { // 저장된 로그인이 복원될 때까지 기다린 뒤에 판단해요 (복원 전에 '이미 로그아웃'이라 하면 로그인이 남아요)
      var u = P.currentUser();
      if (!u) return done(true);
      $('#lo-who').textContent = u.email || u.displayName || '현재';
      show('#lo-ask');
    }).catch(function () { show('#lo-err'); });
  }
  $('#lo-yes').addEventListener('click', doLogout);
  $('#lo-no').addEventListener('click', function () {
    if (popup && tell(false)) { closeSoon($('#lo-who'), ''); $('#lo-ask').querySelector('.au-sub').textContent = '로그아웃하지 않았어요. 이 창은 닫혀요.'; return; }
    location.href = target.href;
  });
  $('#lo-retry').addEventListener('click', doLogout);
  start();
})();
