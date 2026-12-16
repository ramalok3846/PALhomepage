/* PAL 새 로고 전체 적용 — 정해진 시각(한국 시간 2026-12-16 17:00)이 되면 모든 PAL 페이지가 한꺼번에 새 로고로 바뀌어요.
 *  · 파비콘(탭 아이콘): /favicon.svg 로 바뀌고, 예전 png 는 대체 아이콘으로 남아요.
 *  · 화면의 "P" 로고 칸(.mark · .ax-mark · PALbrowser 로고)이 새 마크로 바뀌어요. (관리자가 직접 올린 로고 이미지가 있으면 그대로 둬요)
 *  · 페이지를 열어 둔 채로 그 시각이 지나도 새로 고침 없이 바뀌어요.
 *  미리보기: 주소 뒤에 ?brand=new (새 로고) / ?brand=old (예전 로고) — 이 탭에서만 기억해요.
 *  적용 시각을 바꾸려면 아래 AT 를 고쳐요. (이 파일은 js/pal-analytics.js 가 모든 페이지에 불러와요)
 */
(function () {
  'use strict';
  if (window.__palBrand) return; window.__palBrand = true;
  var AT = Date.UTC(2026, 11, 16, 8, 0, 0); // 2026-12-16 17:00 KST
  var root = document.documentElement, on = false;

  function pick() {
    var q = ''; try { q = new URLSearchParams(location.search).get('brand') || ''; } catch (e) {}
    try { if (q === 'new' || q === 'old') sessionStorage.setItem('pal_brand', q); } catch (e) {}
    var v = ''; try { v = sessionStorage.getItem('pal_brand') || ''; } catch (e) {}
    if (v === 'old') return false;
    if (v === 'new') return true;
    return Date.now() >= AT;
  }

  function isMark(el) {
    if (el.classList.contains('mark-img') || el.closest('.gate-logo-warn') || el.classList.contains('pal-newmark')) return false;
    var t = (el.textContent || '').trim();
    if (el.classList.contains('ax-mark') || /(^|\s)mark(\s|$)/.test(el.className)) {
      if (t === 'P') return true;
      // PALbrowser 처럼 글자 없이 아이콘(svg)만 든 로고 칸
      if (!t && el.children.length === 1 && el.firstElementChild.tagName.toLowerCase() === 'svg' && el.parentElement && /(^|\s)brand(\s|$)/.test(el.parentElement.className)) return true;
    }
    return false;
  }
  function scan(scope) {
    var list = (scope || document).querySelectorAll('.ax-mark, .mark');
    for (var i = 0; i < list.length; i++) if (isMark(list[i])) list[i].classList.add('pal-newmark');
  }
  function favicon() {
    var head = document.head; if (!head || document.getElementById('pal-new-icon')) return;
    if (head.querySelector('link[rel~="icon"][data-own-icon]')) return; // 서비스가 자기 아이콘을 파비콘으로 쓰는 페이지(예: PAL플레이스)는 그대로 둬요
    var olds = head.querySelectorAll('link[rel~="icon"]');
    for (var i = 0; i < olds.length; i++) { olds[i].rel = 'alternate icon'; }
    var l = document.createElement('link'); l.id = 'pal-new-icon'; l.rel = 'icon'; l.type = 'image/svg+xml'; l.href = '/favicon.svg';
    head.insertBefore(l, head.firstChild);
  }
  function css() {
    if (document.getElementById('pal-brand-css')) return;
    var l = document.createElement('link'); l.id = 'pal-brand-css'; l.rel = 'stylesheet'; l.href = '/css/pal-brand.css?v=20261216a'; (document.head || root).appendChild(l);
  }
  function apply() {
    if (on) return; on = true;
    root.setAttribute('data-brand', 'new'); css();
    function go() { favicon(); scan(); var mo = typeof MutationObserver === 'function' ? new MutationObserver(function () { scan(); }) : null; if (mo && document.body) { mo.observe(document.body, { childList: true, subtree: true }); setTimeout(function () { mo.disconnect(); }, 60000); } }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  }
  if (pick()) apply();
  else { var left = AT - Date.now(); if (left > 0 && left < 2147483000) setTimeout(function () { apply(); }, left + 50); }
})();
