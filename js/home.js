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
    if (n.kind === 'code') return !!(n.code.html || n.code.js);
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

  // ---------- 숨김(점검) 상태: 관리자가 "홈페이지 숨기기"를 켜면 방문자에게는 점검 화면만 보여요 ----------
  var URL_STATE = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/homeState.json';
  var SKEY = 'pal_home_state_v1';
  function paintHidden(st) {
    var old = document.getElementById('site-hidden');
    if (!st || st.hidden !== true) { if (old) old.remove(); document.body.classList.remove('is-site-hidden'); return; }
    document.body.classList.add('is-site-hidden');
    if (old) return;
    var box = document.createElement('div'); box.id = 'site-hidden'; box.className = 'site-hidden'; box.setAttribute('role', 'status');
    var ic = document.createElement('div'); ic.className = 'sh-ic'; ic.setAttribute('aria-hidden', 'true'); ic.innerHTML = '<svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3.5 17.5a1.5 1.5 0 0 0 2.1 2.1l5.8-5.8a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.1-.6-.6-2.1z"/></svg>';
    var t = document.createElement('h1'); t.textContent = '잠시 점검 중이에요';
    var m = document.createElement('p'); m.textContent = (st.message && String(st.message).slice(0, 200)) || '더 나은 모습으로 곧 돌아올게요. 잠시 후 다시 방문해 주세요.';
    box.appendChild(ic); box.appendChild(t); box.appendChild(m);
    document.body.appendChild(box);
  }
  try { var cs = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (cs && cs.hidden === true) paintHidden(cs); } catch (e) {}
  fetch(URL_STATE, { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (st) {
      try { localStorage.setItem(SKEY, JSON.stringify(st && st.hidden === true ? st : { hidden: false })); } catch (e) {}
      paintHidden(st);
    })
    .catch(function () {});
})();
