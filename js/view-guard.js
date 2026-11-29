/* 모바일/PC 화면 선택 도우미 (m 주소 자동 연결과 짝)
 *  1) ?view=pc|m 은 "이번 한 번만" 보는 선택이에요. 어디에도 저장하지 않고, 이 스크립트가 주소에서 바로 지워서
 *     새로고침하거나 다른 페이지로 가면 다시 기기에 맞는 화면으로 돌아와요.
 *  2) 지금 보는 화면(m 주소=모바일 / 일반 주소=PC)이 기기(OS·화면 크기·터치)와 안 맞는데, 우리 사이트 안에서 버튼으로 온 게 아니라
 *     주소를 직접 바꾸거나 저장된 링크로 들어온 것 같으면 "연결이 맞는지" 확인 창을 띄워요.
 *  3) 기기와 다른 화면을 보는 동안은 아래쪽에 "모바일 버전 보기 / PC 버전 보기" 버튼을 둬요.
 */
(function () {
  'use strict';
  var host = location.hostname;
  var family = /(^|\.)ramalok\.kr$/.test(host) || /^m?palhomepage\.vercel\.app$/.test(host) || /(^|\.)localhost$/.test(host);
  if (!family || window.top !== window) return;
  var onM = /^m\./.test(host) || host === 'mpalhomepage.vercel.app';

  // ---- 1) ?view 지우기 ----
  var q = new URLSearchParams(location.search), v = q.get('view');
  var picked = v === 'pc' || v === 'm' ? v : '';
  if (q.has('view')) {
    q.delete('view');
    try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash); } catch (e) {}
  }

  // ---- 기기 판별: UA·Client Hints + (데스크톱 사이트 모드 대비) 터치 + 작은 화면 ----
  function deviceMobile() {
    var uad = navigator.userAgentData, ua = navigator.userAgent || '';
    if (uad && uad.mobile === true) return true;
    if (/iPhone|iPod|Android.+Mobile|Windows Phone|IEMobile|BlackBerry|Opera Mini|Opera Mobi|webOS/i.test(ua)) return true;
    var touch = (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
    var minSide = Math.min(window.screen.width || 9999, window.screen.height || 9999);
    return touch && minSide <= 600;
  }
  // 로그인·가입·계정 같은 화면은 PC·폰 구분 없이 한 주소(www)에서 쓰는 화면이라(config/site.json mobile.skipPaths) 확인 창을 띄우지 않아요
  if (/^\/(login|signup|reset-password|verify-email|sso-bridge|guardian|console|account|billing)(\/|$)/.test(location.pathname)) return;
  var phone = deviceMobile();
  if (phone === onM) return; // 기기와 화면이 맞아요 → 할 일 없음

  // ---- 우리 사이트 안의 버튼·링크로 왔는지 (주소를 직접 바꾼 게 아닌지) ----
  var fromUs = false;
  try {
    if (document.referrer) { var rh = new URL(document.referrer).hostname; fromUs = /(^|\.)ramalok\.kr$/.test(rh) || /^m?palhomepage\.vercel\.app$/.test(rh) || /(^|\.)localhost$/.test(rh); }
  } catch (e) {}
  var intentional = !!picked && fromUs;
  var OK = 'pal_view_ok', confirmed = false;
  try { confirmed = sessionStorage.getItem(OK) === '1'; } catch (e) {}

  var goTo = location.pathname + '?view=' + (phone ? 'm' : 'pc');
  var css = 'font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif;';

  function pill() {
    var a = document.createElement('a');
    a.href = goTo; a.textContent = phone ? '모바일 버전 보기' : 'PC 버전 보기';
    a.setAttribute('style', css + 'position:fixed;left:50%;transform:translateX(-50%);bottom:max(14px,env(safe-area-inset-bottom));z-index:2147483000;padding:10px 18px;border-radius:999px;background:#0B2A6F;color:#fff;font-weight:600;font-size:13px;line-height:1;text-decoration:none;box-shadow:0 6px 18px rgba(6,17,46,.35)');
    (document.body || document.documentElement).appendChild(a);
  }

  function modal() {
    var shownView = onM ? '모바일 화면(m 주소)' : 'PC 화면';
    var devName = phone ? '휴대폰·태블릿 등 모바일 기기' : 'PC';
    var back = document.createElement('div');
    back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-labelledby', 'pvg-t');
    back.setAttribute('style', css + 'position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;padding:20px;background:rgba(6,17,46,.58)');
    var card = document.createElement('div');
    card.setAttribute('style', 'max-width:420px;width:100%;background:#fff;color:#0E1730;border-radius:14px;padding:24px 22px;box-shadow:0 16px 48px rgba(6,17,46,.3)');
    function el(tag, text, style) { var e = document.createElement(tag); if (text) e.textContent = text; if (style) e.setAttribute('style', style); return e; }
    var t = el('h2', '연결이 맞는지 확인해 주세요', 'margin:0 0 10px;font-size:18px'); t.id = 'pvg-t';
    var p1 = el('p', '지금은 ' + shownView + '이 열려 있는데, 이 기기는 ' + devName + '로 보여요.', 'margin:0 0 8px;font-size:14px;line-height:1.6');
    var p2 = el('p', '주소를 직접 바꾸거나 저장해 둔 링크로 들어오셨다면, 의도한 연결이 맞는지 확인해 주세요. (현재 주소: ' + host + ')', 'margin:0 0 16px;font-size:13px;line-height:1.6;color:#55607A');
    var b1 = el('button', '내 기기에 맞는 화면으로 이동', 'display:block;width:100%;height:46px;border:0;border-radius:10px;background:#0B2A6F;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer;margin-bottom:8px');
    var b2 = el('button', '이 화면 그대로 보기', 'display:block;width:100%;height:42px;border:1px solid #DAE0EA;border-radius:10px;background:#fff;color:#0E1730;font:600 14px system-ui,sans-serif;cursor:pointer');
    b1.type = 'button'; b2.type = 'button';
    function close() { try { sessionStorage.setItem(OK, '1'); } catch (e) {} document.removeEventListener('keydown', onKey); back.remove(); pill(); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    b1.addEventListener('click', function () { location.replace(goTo); });
    b2.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    card.appendChild(t); card.appendChild(p1); card.appendChild(p2); card.appendChild(b1); card.appendChild(b2);
    back.appendChild(card); (document.body || document.documentElement).appendChild(back);
    b1.focus();
  }

  function run() { if (intentional || confirmed) pill(); else modal(); }
  if (document.body) run(); else document.addEventListener('DOMContentLoaded', run);
})();
