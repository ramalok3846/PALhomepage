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
    S.logout().catch(function () {}).then(function () { location.replace(S.hub + '/logout?' + rq.toString()); });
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

  function show(id) { ['#lo-work', '#lo-done', '#lo-err'].forEach(function (s) { $(s).hidden = s !== id; }); }
  var timer = 0;
  function done(already) {
    show('#lo-done');
    $('#lo-title').textContent = already ? '이미 로그아웃돼 있어요' : '로그아웃했어요';
    $('#lo-msg').textContent = already ? '지금은 이 기기에 로그인된 PAL 계정이 없어요.' : 'PAL 계정에서 로그아웃됐어요.';
    if (!svc) return; // 아는 서비스가 아니면 자동으로 이동하지 않아요
    var left = 5, cnt = $('#lo-count'), stay = $('#lo-stay'); cnt.hidden = false; stay.hidden = false;
    function paint() { cnt.textContent = left + '초 뒤에 ' + svc.name + '(으)로 돌아가요.'; }
    paint();
    timer = setInterval(function () { left--; if (left <= 0) { clearInterval(timer); location.href = target.href; } else paint(); }, 1000);
    stay.addEventListener('click', function () { clearInterval(timer); cnt.hidden = true; stay.hidden = true; }, { once: true });
  }
  function run() {
    show('#lo-work');
    S.ready().then(function (P) {
      var had = !!P.currentUser();
      return S.logout().then(function () { try { if (window.PalAnalytics) window.PalAnalytics.event('sso-logout'); } catch (e) {} done(!had); });
    }).catch(function () { show('#lo-err'); });
  }
  $('#lo-retry').addEventListener('click', run);
  run();
})();
