/* lagoai.ramalok.kr 의 LAGO 화면에 끼워 넣어요(middleware.js). LAGO 코드는 다른 저장소라 여기서 바꾸지 않고,
 * LAGO 의 로그인·가입 화면은 그대로 두되 입력 칸을 "PAL 계정으로 로그인" 버튼(/pal-login)으로 바꿔요. 로그아웃도 PAL 로그아웃으로 보내요. */
(function () {
  'use strict';
  function hint() { try { return !!localStorage.getItem('lago_fbhint'); } catch (e) { return false; } }
  var FORMS = { loginForm: ['LAGO에 오신 걸 환영해요', 'PAL 계정으로 로그인하고 대화를 이어가세요', 'PAL 계정으로 로그인'], joinForm: ['LAGO 시작하기', 'LAGO는 PAL 계정으로 써요. 계정이 없으면 다음 화면에서 가입할 수 있어요', 'PAL 계정으로 시작하기'] };
  function add(parent, tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; n.textContent = text; parent.appendChild(n); return n; }
  // LAGO 는 화면을 그릴 때마다 새로 만들어서, 바뀔 때마다 확인해요
  function swap() {
    Object.keys(FORMS).forEach(function (id) {
      var f = document.getElementById(id);
      if (!f || f.getAttribute('data-pal')) return;
      f.setAttribute('data-pal', '1');
      f.textContent = '';
      add(f, 'h2', '', FORMS[id][0]);
      add(f, 'p', 'muted', FORMS[id][1]);
      add(f, 'a', 'btn pri', FORMS[id][2]).href = '/pal-login';
    });
  }
  new MutationObserver(swap).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest('[data-act="logout"]');
    if (!el) return;
    e.preventDefault(); e.stopImmediatePropagation();
    location.href = '/pal-login?out=1';
  }, true);
  // 다른 PAL 화면에서 로그아웃했으면(pal_sso=0) 여기서도 로그아웃
  if (/(?:^|;\s*)pal_sso=0/.test(document.cookie) && hint()) location.replace('/pal-login?out=sync');
})();
