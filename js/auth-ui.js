/* 로그인·가입·재설정 화면 공통 작은 도우미: 비밀번호 보기/숨기기 눈 버튼
 * 화면 로직은 건드리지 않고, 비밀번호 칸에 눈 버튼만 덧붙여요. (스크립트가 없어도 화면은 그대로 동작)
 */
(function () {
  'use strict';
  function wrap(inp) {
    if (inp.dataset.eye || !inp.parentNode) return;
    inp.dataset.eye = '1';
    var w = document.createElement('span'); w.className = 'pw-wrap';
    inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    var b = document.createElement('button'); b.type = 'button'; b.className = 'pw-eye'; b.setAttribute('aria-label', '비밀번호 보기'); b.setAttribute('aria-pressed', 'false'); b.tabIndex = 0;
    b.addEventListener('click', function () {
      var show = inp.type === 'password';
      inp.type = show ? 'text' : 'password'; b.classList.toggle('on', show);
      b.setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 보기'); b.setAttribute('aria-pressed', show ? 'true' : 'false');
    });
    w.appendChild(b);
  }
  function init() { Array.prototype.forEach.call(document.querySelectorAll('.ax-card input[type=password]'), wrap); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
