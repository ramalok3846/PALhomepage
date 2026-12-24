/* 기존 주소 → 서비스 서브도메인 이동. 설정은 서버(/api/paldrive siteRedirects)에서 받아요. ?stay=1 이면 이동하지 않아요. */
(function () {
  'use strict';
  var HOST = { 'www.ramalok.kr': 'www', 'ramalok.kr': 'apex', 'm.ramalok.kr': 'm' }[location.hostname];
  if (!HOST) return;
  // 앱 코드가 주소를 정리하기 전에 처음 주소를 기억해 둬요
  var path = location.pathname, query = location.search, hash = location.hash;
  if (new URLSearchParams(query).has('stay')) return;
  var svc = path.indexOf('/paldrive') === 0 ? 'drive' : path.indexOf('/palmail') === 0 ? 'mail' : '';
  if (!svc) return;
  var rest = path.replace(/^\/pal(drive|mail)/, '').replace(/\.html$/, '').replace(/^\/index$/, '/') || '/';
  var page = rest === '/' ? 'home' : rest === '/share' ? 'share' : rest === '/admin' ? 'admin' : '';
  if (!page) return;
  var origin = 'https://' + svc + '.ramalok.kr';
  fetch('/api/paldrive', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"action":"siteRedirects"}' })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      var c = j && j.rules && j.rules[svc];
      if (!c || c.mode === 'off' || !c.from[HOST] || !c.pages[page]) return;
      var to = origin + rest + (c.keepQuery ? query : '') + (c.keepHash && hash.indexOf('pal_sso') < 0 ? hash : '');
      if (c.mode === 'on') return location.replace(to);
      var probe = new Image(); // 새 주소가 실제로 열릴 때만 (DNS·도메인 연결 전에는 그대로)
      probe.onload = function () { location.replace(to); };
      probe.src = origin + '/brand/svc/pal' + svc + '.svg?probe=' + Date.now();
    })
    .catch(function () {});
})();
