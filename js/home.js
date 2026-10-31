// 메인 홈페이지 로더
// 1) 이 브라우저에 저장된 최근 게시본으로 바로 그리고 (깜빡임 최소화)
// 2) Firebase RTDB의 settings/home(관리자가 게시한 내용)을 읽어 최신으로 갱신합니다.
// 게시본이 없거나 읽기에 실패하면 index.html에 들어 있는 기본 화면을 그대로 둡니다.
(function () {
  'use strict';
  var URL_HOME = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/home.json';
  var KEY = 'pal_home_cache_v1';
  var root = document.getElementById('app');
  if (!root || !window.PalHome) return;

  function stampYear() {
    var y = String(new Date().getFullYear());
    Array.prototype.forEach.call(document.querySelectorAll('.yr'), function (el) { el.textContent = y; });
  }
  stampYear();

  function usable(d) {
    if (!d || typeof d !== 'object') return false;
    var n = window.PalHome.normalize(d);
    return !!(n.hero.title || n.services.items.length);
  }

  var shown = false;
  try {
    var cached = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (cached && usable(cached.data)) { window.PalHome.mount(root, cached.data); shown = true; }
  } catch (e) {}
  // 기본 화면 그대로일 때도 테마 버튼 상태·파비콘·닫은 공지를 맞춰 둡니다.
  if (!shown) window.PalHome.sync(null);

  var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : 0;

  fetch(URL_HOME, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!usable(data)) return;
      window.PalHome.mount(root, data);
      stampYear();
      try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), data: data })); } catch (e) {}
    })
    .catch(function () {})
    .then(function () { clearTimeout(timer); });
})();
