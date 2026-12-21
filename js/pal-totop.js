/* 맨 위로 가는 버튼 — 화면 오른쪽 아래에 둥근 SVG 버튼. 조금 내려가면 나타나고, 누르면 부드럽게 맨 위로 가요.
 * 쓰는 법: <script src="/js/pal-totop.js" defer></script> 한 줄. 색은 PAL 공통 변수(--pal-brand)를 따라가요.
 * 끄기: window.PAL_NO_TOTOP = true. 움직임 줄이기 설정이면 바로 이동해요. */
(function () {
  'use strict';
  if (window.PAL_NO_TOTOP || window.__palToTop || window.top !== window) return; window.__palToTop = true;
  var css = '.pal-totop{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom));z-index:900;width:48px;height:48px;border:0;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:#fff;background:var(--pal-brand,#7B6CDA);box-shadow:0 10px 24px -10px rgba(108,91,208,.75),0 0 0 1px rgba(255,255,255,.35) inset;opacity:0;transform:translateY(12px) scale(.92);pointer-events:none;transition:opacity .2s,transform .2s,background .15s}'
    + '.pal-totop.is-on{opacity:1;transform:none;pointer-events:auto}'
    + '.pal-totop:hover{background:var(--pal-brand-hover,#6A5AC8)}'
    + '.pal-totop:focus-visible{outline:none;box-shadow:0 0 0 3px rgba(123,108,218,.4),0 10px 24px -10px rgba(108,91,208,.75)}'
    + '.pal-totop svg{width:22px;height:22px;display:block}'
    + '@media print{.pal-totop{display:none}}@media(prefers-reduced-motion:reduce){.pal-totop{transition:none}}';
  function mount() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var b = document.createElement('button'); b.type = 'button'; b.className = 'pal-totop'; b.setAttribute('aria-label', '맨 위로'); b.title = '맨 위로';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>';
    b.addEventListener('click', function () {
      var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    });
    document.body.appendChild(b);
    var ticking = false;
    function upd() { ticking = false; b.classList.toggle('is-on', (window.pageYOffset || document.documentElement.scrollTop) > 400); }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
