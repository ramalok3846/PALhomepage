/* 모바일/PC 화면 선택 도우미 (m 주소 자동 연결과 짝) — "연결 확인 엔진"
 *
 *  서버(middleware.js · worker)는 폰이면 m 주소로, PC면 일반 주소로 보내요. 이 스크립트는 그 서버와 "같은 규칙"으로 판단해서
 *  서버가 이미 정리해 준 정상적인 경우에는 아무것도 띄우지 않고, 서버가 못 걸러 낸 진짜 이상한 경우에만 확인 창을 띄워요.
 *
 *  판정(decide)은 아래 순서로 해요. 먼저 맞는 항목이 결정이에요:
 *   1) 우리 사이트 주소가 아니거나 다른 창 안(iframe)이면 → 아무것도 안 함
 *   2) 로그인·가입·계정·요금제·콘솔처럼 "한 주소(www)만 쓰는 화면"(config/site.json mobile.skipPaths)이면 → 아무것도 안 함
 *   3) 기기와 화면이 맞으면 → 아무것도 안 함. 기기 판별은 서버와 같아요: Client Hints(mobile) 또는 같은 UA 규칙. (화면 크기·터치로 짐작하지 않아요 → PC 사이트 보기·터치 노트북에서 잘못 뜨지 않아요)
 *   4) ?view=pc|m 으로 지금 이 화면을 "일부러" 고른 경우(우리 버튼·링크가 붙여 준 값, 주소에 직접 적은 값 모두) → 아래쪽 "모바일/PC 버전 보기" 버튼만
 *   5) 이 탭에서 이미 "이 화면 그대로 보기"를 눌렀으면 → 버튼만
 *   6) 그 밖에는(서버가 보내 주지 않았는데 기기와 안 맞는 화면) → 확인 창
 *
 *  화면을 옮길 때는 주소의 경로·쿼리(?…)·# 를 그대로 가져가요. 서버가 호스트(m↔www)를 바꿔 주고 쿼리는 유지하며, # 는 브라우저가 유지해요.
 *  ?view= 는 "이번 한 번만 보는 선택"이라 어디에도 저장하지 않고 주소에서 바로 지워요. (새로고침하면 다시 기기에 맞는 화면)
 */
(function (root) {
  'use strict';
  // RULES:BEGIN
  var RULES = {"ua":"iPhone|iPod|Android.+Mobile|Windows Phone|IEMobile|BlackBerry|Opera Mini|Opera Mobi|webOS","skip":["/family","/login","/login-g","/logout","/devtools-blocked","/signup","/reset-password","/verify-email","/sso-bridge","/guardian","/guardian-mail","/console","/account","/billing"]};
  // RULES:END
  var UA_RE = new RegExp(RULES.ua, 'i');

  function isFamilyHost(host) { return /(^|\.)ramalok\.kr$/.test(host) || /^m?palhomepage\.vercel\.app$/.test(host) || /(^|\.)localhost$/.test(host); }
  function isMobileHost(host) { return /^m\./.test(host) || host === 'mpalhomepage.vercel.app'; }
  function isSkipPath(p) { p = String(p || '/'); for (var i = 0; i < RULES.skip.length; i++) if (p === RULES.skip[i] || p.indexOf(RULES.skip[i] + '/') === 0) return true; return false; }
  function isPhone(ua, uaMobile) { return uaMobile === true || UA_RE.test(String(ua || '')); }

  /** 순수 판정: i = { host, path, ua, uaMobile, picked('pc'|'m'|''), confirmed, top } → { action:'none'|'pill'|'modal', reason, phone, onM } */
  function decide(i) {
    var host = String(i.host || '').toLowerCase(), onM = isMobileHost(host), phone = isPhone(i.ua, i.uaMobile);
    var r = function (action, reason) { return { action: action, reason: reason, phone: phone, onM: onM }; };
    if (!isFamilyHost(host) || i.top === false) return r('none', 'foreign');
    if (isSkipPath(i.path)) return r('none', 'skip-path');
    if (phone === onM) return r('none', 'match');
    if (i.picked && i.picked === (onM ? 'm' : 'pc')) return r('pill', 'explicit-view');
    if (i.confirmed) return r('pill', 'confirmed');
    return r('modal', 'unexpected');
  }
  /** 옮겨 갈 주소: 경로·쿼리·# 를 그대로 두고 ?view= 만 바꿔요 */
  function goToUrl(loc, wantView) {
    var q = new URLSearchParams(loc.search || ''); q.set('view', wantView);
    return (loc.pathname || '/') + '?' + q.toString() + (loc.hash || '');
  }

  if (root.__PAL_VG_TEST) { root.PalViewGuard = { decide: decide, goToUrl: goToUrl, RULES: RULES, isSkipPath: isSkipPath }; return; }
  var host = location.hostname;
  if (!isFamilyHost(host) || root.top !== root) return;

  // ---- ?view 지우기 ----
  var q = new URLSearchParams(location.search), v = q.get('view');
  var picked = v === 'pc' || v === 'm' ? v : '';
  if (q.has('view')) {
    q.delete('view');
    try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash); } catch (e) {}
  }
  var OK = 'pal_view_ok', confirmed = false;
  try { confirmed = sessionStorage.getItem(OK) === '1'; } catch (e) {}
  var uad = navigator.userAgentData;
  var d = decide({ host: host, path: location.pathname, ua: navigator.userAgent, uaMobile: uad && uad.mobile === true ? true : undefined, picked: picked, confirmed: confirmed, top: true });
  if (d.action === 'none') return;
  var phone = d.phone, onM = d.onM;
  var goTo = goToUrl({ pathname: location.pathname, search: location.search, hash: location.hash }, phone ? 'm' : 'pc'); // 쿼리·# 는 그대로, ?view= 는 위에서 지운 뒤 다시 붙여요
  var css = 'font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif;';

  function pill() {
    var a = document.createElement('a');
    a.href = goTo; a.textContent = phone ? '모바일 버전 보기' : 'PC 버전 보기';
    a.setAttribute('style', css + 'position:fixed;left:50%;transform:translateX(-50%);bottom:' + (document.querySelector('nav.tab,.mb-tab') ? 'calc(76px + env(safe-area-inset-bottom))' : 'max(14px,env(safe-area-inset-bottom))') + ';z-index:2147483000;padding:10px 18px;border-radius:999px;background:#7B6CDA;color:#fff;font-weight:600;font-size:13px;line-height:1;text-decoration:none;box-shadow:0 6px 18px rgba(6,17,46,.35)');
    (document.body || document.documentElement).appendChild(a);
  }

  function modal() {
    var shownView = onM ? '모바일 화면(m 주소)' : 'PC 화면';
    var devName = phone ? '휴대폰 등 모바일 기기' : 'PC';
    var back = document.createElement('div');
    back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-labelledby', 'pvg-t');
    back.setAttribute('style', css + 'position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;padding:20px;background:rgba(6,17,46,.58)');
    var card = document.createElement('div');
    card.setAttribute('style', 'max-width:420px;width:100%;background:#fff;color:#0E1730;border-radius:14px;padding:24px 22px;box-shadow:0 16px 48px rgba(6,17,46,.3)');
    function el(tag, text, style) { var e = document.createElement(tag); if (text) e.textContent = text; if (style) e.setAttribute('style', style); return e; }
    var t = el('h2', '연결이 맞는지 확인해 주세요', 'margin:0 0 10px;font-size:18px'); t.id = 'pvg-t';
    var p1 = el('p', '지금은 ' + shownView + '이 열려 있는데, 이 기기는 ' + devName + '로 확인돼요.', 'margin:0 0 8px;font-size:14px;line-height:1.6');
    var p2 = el('p', '주소를 직접 바꾸거나 저장해 둔 링크로 들어오셨다면, 의도한 연결이 맞는지 확인해 주세요. 이동해도 지금 보던 페이지와 주소의 정보는 그대로 이어져요. (현재 주소: ' + host + location.pathname + ')', 'margin:0 0 16px;font-size:13px;line-height:1.6;color:#55607A');
    var b1 = el('button', '내 기기에 맞는 화면으로 이동', 'display:block;width:100%;height:46px;border:0;border-radius:10px;background:#7B6CDA;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer;margin-bottom:8px');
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

  function run() { if (d.action === 'pill') pill(); else modal(); }
  if (document.body) run(); else document.addEventListener('DOMContentLoaded', run);
})(typeof window !== 'undefined' ? window : this);
