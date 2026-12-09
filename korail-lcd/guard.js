/* 온라인판 전용 차단: 개발자 도구 단축키·오른쪽 클릭은 안내 없이 막고, 도구가 열리거나 조작된 주소로 들어오면 차단 화면으로 보냅니다.
   브라우저에서 도는 코드라 완전한 보안은 아니며, 일반적인 접근을 막는 장치입니다. */
(function () {
  'use strict';
  const blockedPage = /\/blocked(\.html)?$/.test(location.pathname);
  const go = why => { if (!blockedPage) location.replace(new URL('blocked.html#' + why, location.href.split(/[?#]/)[0]).href); };
  // 조작된 공유 주소
  if (!blockedPage && window.KShare && /(index\.html|\/)$/.test(location.pathname) && KShare.read().state === 'bad') go('entry');
  // 단축키·오른쪽 클릭: 조용히 무시
  addEventListener('keydown', e => {
    const c = e.code, mod = e.ctrlKey || e.metaKey;
    const hit = e.key === 'F12'
      || (mod && e.shiftKey && ['KeyI', 'KeyJ', 'KeyC', 'KeyK', 'KeyE', 'KeyM'].includes(c))
      || (e.metaKey && e.altKey && ['KeyI', 'KeyJ', 'KeyC', 'KeyU'].includes(c))
      || (mod && !e.shiftKey && !e.altKey && ['KeyU', 'KeyS'].includes(c));
    if (hit) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  addEventListener('contextmenu', e => e.preventDefault(), true);
  // 개발자 도구(또는 디버거를 붙이는 확장 프로그램)가 열려 있으면 debugger 에서 멈추므로 시간이 벌어짐
  function open_() { const t = performance.now(); debugger; return performance.now() - t > 150; }
  const check = () => { if (open_()) go('debug'); };
  if (blockedPage) setInterval(() => { debugger; }, 120);
  else { check(); setInterval(check, 800); }
})();
