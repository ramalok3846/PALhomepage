/* 로그인·가입 도우미 — 입력을 덜 실수하게 도와줘요. (로그인 · 가입 · 계정 찾기 화면에서 불러요)
 *  · 이메일 오타 알림: gmial.com → gmail.com 처럼 흔한 오타를 눌러서 고쳐요
 *  · 비밀번호 칸: Caps Lock 이 켜져 있으면 알려 줘요
 *  · 가입: 비밀번호 강도 표시, 비밀번호 확인 일치 표시
 *  · 로그인: "이 기기에서 이메일·아이디 기억하기" (이메일·아이디만 이 브라우저에 저장, 비밀번호는 저장하지 않아요) */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var TYPO = { 'gmial.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gmai.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmail.co': 'gmail.com', 'naver.con': 'naver.com', 'nave.com': 'naver.com', 'naver.co': 'naver.com', 'daum.nt': 'daum.net', 'daum.com': 'daum.net', 'hanmial.net': 'hanmail.net', 'hanmail.com': 'hanmail.net', 'hotmai.com': 'hotmail.com', 'hotmial.com': 'hotmail.com', 'outlok.com': 'outlook.com', 'icloud.co': 'icloud.com' };
  function note(input, cls) {
    var n = input.parentNode.querySelector('.aa-note.' + cls);
    if (!n) { n = document.createElement('div'); n.className = 'aa-note ' + cls; n.setAttribute('aria-live', 'polite'); input.parentNode.appendChild(n); }
    return n;
  }
  function typoHint(input) {
    var n = note(input, 'typo');
    function check() {
      var v = input.value.trim(), at = v.lastIndexOf('@'), dom = at > 0 ? v.slice(at + 1).toLowerCase() : '';
      if (dom && TYPO[dom]) {
        var fix = v.slice(0, at + 1) + TYPO[dom];
        n.textContent = ''; n.hidden = false;
        n.appendChild(document.createTextNode('혹시 '));
        var b = document.createElement('button'); b.type = 'button'; b.textContent = fix; b.addEventListener('click', function () { input.value = fix; input.dispatchEvent(new Event('input', { bubbles: true })); n.hidden = true; input.focus(); });
        n.appendChild(b); n.appendChild(document.createTextNode(' 이(가) 맞나요?'));
      } else n.hidden = true;
    }
    input.addEventListener('blur', check); input.addEventListener('input', function () { if (!n.hidden) check(); });
  }
  function capsHint(input) {
    var n = note(input.closest('.pw-wrap') || input, 'caps'); n.hidden = true; n.textContent = 'Caps Lock 이 켜져 있어요.';
    function on(e) { try { n.hidden = !e.getModifierState('CapsLock'); } catch (x) {} }
    input.addEventListener('keydown', on); input.addEventListener('keyup', on); input.addEventListener('blur', function () { n.hidden = true; });
  }
  function strength(pw) {
    var s = 0; if (pw.length >= 6) s++; if (pw.length >= 10) s++; if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++; if (/\d/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw)) s++;
    return Math.min(4, Math.max(pw ? 1 : 0, s - (pw.length < 6 ? 1 : 0)));
  }
  function meter(input) {
    var wrap = document.createElement('div'); wrap.className = 'aa-meter'; wrap.hidden = true;
    wrap.innerHTML = '<div class="bar"><i></i></div><small></small>'; input.parentNode.appendChild(wrap);
    var LBL = ['', '약해요', '보통이에요', '좋아요', '아주 좋아요'];
    input.addEventListener('input', function () { var sc = strength(input.value); wrap.hidden = !input.value; wrap.setAttribute('data-s', sc); wrap.querySelector('i').style.width = (sc * 25) + '%'; wrap.querySelector('small').textContent = '비밀번호 강도: ' + (input.value.length < 6 ? '6자 이상으로 해 주세요' : LBL[sc]); });
  }
  function same(a, b) {
    var n = note(b, 'same');
    function chk() { if (!b.value) { n.hidden = true; return; } n.hidden = false; var ok = a.value === b.value; n.textContent = ok ? '비밀번호가 같아요.' : '비밀번호가 서로 달라요.'; n.setAttribute('data-ok', ok ? '1' : '0'); }
    a.addEventListener('input', chk); b.addEventListener('input', chk);
  }
  function remember(email, submit) {
    var KEY = 'pal_last_email', saved = ''; try { saved = localStorage.getItem(KEY) || ''; } catch (e) {}
    var lab = document.createElement('label'); lab.className = 'aa-remember';
    var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!saved;
    lab.appendChild(cb); lab.appendChild(document.createTextNode(' 이 기기에서 이메일·아이디 기억하기'));
    email.closest('.au-fld').after(lab);
    if (saved && !email.value) { email.value = saved; document.dispatchEvent(new Event('pal-login-filled')); }
    if (submit) submit.addEventListener('click', function () { try { if (cb.checked && /^[^\s@]+(@[^\s@]+)?$/.test(email.value.trim())) localStorage.setItem(KEY, email.value.trim()); else localStorage.removeItem(KEY); } catch (e) {} }, true);
    cb.addEventListener('change', function () { if (!cb.checked) { try { localStorage.removeItem(KEY); } catch (e) {} } });
  }
  function init() {
    ['#lg-email', '#su-email', '#l-email', '#r-email', '#f-email', '#j-email'].forEach(function (s) { var i = $(s); if (i) typoHint(i); });
    ['#lg-pw', '#su-pw', '#su-pw2', '#l-pw'].forEach(function (s) { var i = $(s); if (i) capsHint(i); });
    if ($('#su-pw')) { meter($('#su-pw')); if ($('#su-pw2')) same($('#su-pw'), $('#su-pw2')); }
    if ($('#lg-email') && $('#lg-submit')) remember($('#lg-email'), $('#lg-submit'));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
