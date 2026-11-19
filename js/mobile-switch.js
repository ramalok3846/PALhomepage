/* "모바일 버전 보기" 알약 — 폰/태블릿에서 "PC 버전 보기"를 골라 PC 화면을 보는 중일 때만 아래쪽에 떠서,
 * 한 번 누르면 다시 m 주소(모바일 화면)로 돌아가게 해요. (선택은 쿠키 pal_view 로 7일 기억)
 * PC 에서 평소처럼 볼 때는 나타나지 않아요. */
(function () {
  'use strict';
  var pc = /(?:^|;\s*)pal_view=pc(?:;|$)/.test(document.cookie || '');
  if (!pc || window.top !== window) return;
  var small = false;
  try { small = window.matchMedia('(max-width: 900px), (pointer: coarse)').matches; } catch (e) {}
  if (!small) return;
  var a = document.createElement('a');
  a.href = location.pathname + '?view=m';
  a.textContent = '📱 모바일 버전 보기';
  a.setAttribute('style', 'position:fixed;left:50%;transform:translateX(-50%);bottom:max(14px,env(safe-area-inset-bottom));z-index:2147483000;padding:10px 18px;border-radius:999px;background:#7a5cf0;color:#fff;font:700 13px/1 system-ui,-apple-system,"Noto Sans KR",sans-serif;text-decoration:none;box-shadow:0 8px 24px rgba(88,60,190,.4)');
  (document.body || document.documentElement).appendChild(a);
})();
