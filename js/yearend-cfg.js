/* /test(연말 정리) 페이지 관리 설정 — 관리자 '사이트 관리 > 연말 정리 페이지' 가 settings/yearend 에 저장해요.
 *   { on: true|false, hide: { 섹션id: true }, manifesto: '요약 문단 글', redirect: '꺼졌을 때 이동할 주소(기본 /)' }
 * 처음 그릴 때는 저장해 둔 값을 쓰고, 뒤에서 최신 값을 받아 와 달라졌으면 한 번만 새로고침해요. 받아 오지 못하면 그대로 보여요. */
(function () {
  'use strict';
  var KEY = 'pal_yearend_cfg';
  function load() { try { var c = JSON.parse(localStorage.getItem(KEY) || '{}'); return c && typeof c === 'object' ? c : {}; } catch (e) { return {}; } }
  function safe(u) { return /^\/(?!\/)/.test(u || '') ? u : '/'; }
  var c = load();
  if (c.on === false && !/[?&]preview=1/.test(location.search)) { location.replace(safe(c.redirect)); return; }
  if (c.hide && typeof c.hide === 'object') {
    Object.keys(c.hide).forEach(function (id) { if (c.hide[id] && /^[\w-]+$/.test(id)) { var el = document.getElementById(id); if (el) el.hidden = true, el.style.display = 'none'; } });
  }
  if (typeof c.manifesto === 'string' && c.manifesto.trim()) { var m = document.getElementById('tx-manifesto'); if (m) m.textContent = c.manifesto.trim().slice(0, 300); }
  if (!window.fetch) return;
  fetch('https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/yearend.json', { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      var next = d && typeof d === 'object' ? d : {};
      var a = JSON.stringify(load()), b = JSON.stringify(next);
      if (a === b) return;
      try { localStorage.setItem(KEY, b); } catch (e) {}
      try { if (!sessionStorage.getItem('pal_ye_rl')) { sessionStorage.setItem('pal_ye_rl', '1'); location.reload(); } } catch (e) {}
    }).catch(function () {});
})();
