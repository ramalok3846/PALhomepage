/* PAL 광고 — Google AdSense 광고를 페이지에 넣어요.
 *
 * 1) AdSense 승인 후 아래 CLIENT 에 게시자 ID(ca-pub-…)를, SLOTS 에 광고 단위 ID(숫자)를 적어요.
 *    그리고 저장소 맨 위 ads.txt 의 주석을 풀어 같은 pub- 번호를 넣어요.
 * 2) 페이지에 넣는 법 (둘 중 하나)
 *    - 자리 직접 두기:  <div data-pal-ad="home-bottom"></div>
 *    - 스크립트가 끼워 넣기: <script src="/js/pal-ads.js" data-place="home-bottom@footer.foot" defer></script>
 *      ("이름@CSS선택자" → 그 요소 바로 앞에 광고 자리를 만들어요. 화면이 다시 그려져도 다시 넣어요. 쉼표로 여러 개)
 * 3) 끄기: 페이지에서 window.PAL_NO_ADS = true 를 먼저 지정. 관리자 화면·콘솔에는 나오지 않아요.
 *
 * CLIENT 가 비어 있으면: 운영 주소에서는 아무것도 안 보이고, 미리보기·로컬(또는 주소에 ?ads=preview)에서는 자리 표시만 보여요.
 * 운영 주소가 아닌 곳(미리보기)에서는 data-adtest="on" 으로 요청해 무효 노출·클릭이 쌓이지 않게 해요.
 */
(function () {
  'use strict';
  if (window.__palAds) return;
  window.__palAds = true;

  var CLIENT = ''; // 예: 'ca-pub-1234567890123456'
  var SLOTS = {    // 자리 이름 → AdSense 광고 단위 ID (비워 두면 그 자리는 '자동 광고'에 맡겨요)
    'home-bottom': '',
    'mobile-bottom': ''
  };
  var PROD_HOSTS = ['ramalok.kr', 'www.ramalok.kr', 'm.ramalok.kr'];

  var path = location.pathname;
  if (window.PAL_NO_ADS || window.PAL_ADMIN || /^\/(admin|console|pal-console)(\/|$)/.test(path) || /^admin\./.test(location.hostname)) return;

  var isProd = PROD_HOSTS.indexOf(location.hostname) > -1;
  var preview = /[?&]ads=preview\b/.test(location.search) || (!isProd && !CLIENT);
  if (!CLIENT && !preview) return; // 아직 AdSense 연결 전: 운영 화면엔 아무것도 안 그려요

  var me = document.currentScript;
  var places = ((me && me.getAttribute('data-place')) || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);

  function loadLib() {
    if (!CLIENT || document.querySelector('script[data-pal-adsense]')) return;
    var s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(CLIENT);
    s.setAttribute('data-pal-adsense', '');
    document.head.appendChild(s);
  }

  function fill(box) {
    if (box.getAttribute('data-pal-ad-done')) return;
    box.setAttribute('data-pal-ad-done', '1');
    var name = box.getAttribute('data-pal-ad');
    box.classList.add('pal-ad');
    box.setAttribute('role', 'complementary');
    box.setAttribute('aria-label', '광고');
    var label = document.createElement('span');
    label.className = 'pal-ad-label';
    label.textContent = '광고';
    box.appendChild(label);

    var slot = SLOTS[name];
    if (!CLIENT || !slot) {
      if (preview) {
        var ph = document.createElement('div');
        ph.className = 'pal-ad-ph';
        ph.textContent = '광고 영역 · ' + name + (CLIENT ? ' (광고 단위 ID 없음)' : ' (AdSense 연결 전)');
        box.appendChild(ph);
      } else {
        box.hidden = true; // 단위 ID가 없으면 자리는 숨기고 자동 광고에 맡겨요
      }
      return;
    }
    var ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.setAttribute('data-ad-client', CLIENT);
    ins.setAttribute('data-ad-slot', slot);
    ins.setAttribute('data-ad-format', 'auto');
    ins.setAttribute('data-full-width-responsive', 'true');
    if (!isProd) ins.setAttribute('data-adtest', 'on');
    box.appendChild(ins);
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
  }

  function placeAll() {
    places.forEach(function (p) {
      var at = p.indexOf('@');
      if (at < 1) return;
      var name = p.slice(0, at), sel = p.slice(at + 1);
      if (document.querySelector('[data-pal-ad="' + name + '"]')) return;
      var ref = document.querySelector(sel);
      if (!ref || !ref.parentNode) return;
      var box = document.createElement('div');
      box.setAttribute('data-pal-ad', name);
      ref.parentNode.insertBefore(box, ref);
    });
    var boxes = document.querySelectorAll('[data-pal-ad]');
    for (var i = 0; i < boxes.length; i++) fill(boxes[i]);
  }

  var queued = false;
  function schedule() { if (queued) return; queued = true; setTimeout(function () { queued = false; placeAll(); }, 120); }

  function start() {
    loadLib();
    placeAll();
    // 홈처럼 관리자 게시 내용으로 화면을 다시 그리는 페이지에서 광고 자리가 지워지면 다시 넣어요
    if (places.length && window.MutationObserver) new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.PalAds = { refresh: placeAll, enabled: !!CLIENT };
})();
