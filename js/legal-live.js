/* 약관·정책 공개 페이지 로더 — 관리자가 "약관·정책"에서 게시한 내용(legal/{id})이 있으면 그 내용으로 바꿔 보여줘요.
 * 없거나 읽지 못하면 페이지에 들어 있는 기본 내용을 그대로 둬요.
 * 사용: <script src="/js/legal-render.js"></script><script src="/js/legal-live.js" data-doc="terms"></script>
 */
(function () {
  'use strict';
  var s = document.currentScript, id = s && s.getAttribute('data-doc');
  var card = document.querySelector('.lg-card');
  if (!id || !card || !window.PalLegal) return;
  var URL_DOC = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/legal/' + encodeURIComponent(id) + '.json';
  var KEY = 'pal_legal_' + id;
  // 페이지에 들어 있는 기본 내용의 최종 수정일. 게시본의 수정일이 이보다 옛날이면 기본 내용(더 새 개정)을 그대로 보여줘요.
  var pageUpdated = '';
  Array.prototype.forEach.call(card.querySelectorAll('.lg-meta span'), function (x) { var m = /수정일\s*(\d{4}-\d{2}-\d{2})/.exec(x.textContent); if (m) pageUpdated = m[1]; });
  function stale(d) { return !!(pageUpdated && /^\d{4}-\d{2}-\d{2}$/.test(d.updated || '') && d.updated < pageUpdated); }
  function ok(d) { return d && typeof d === 'object' && d.enabled !== false && typeof d.body === 'string' && d.body.trim() && typeof d.title === 'string' && !stale(d); }
  function apply(d) {
    try { window.PalLegal.renderInto(card, d); document.title = d.title + ' — PAL'; } catch (e) { console.warn('약관 표시 실패', e); }
    if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
  }
  try { var c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (ok(c)) apply(c); } catch (e) {}
  var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : 0;
  fetch(URL_DOC, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (ok(d)) { apply(d); try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
      else if (d && stale(d)) { try { localStorage.removeItem(KEY); } catch (e) {} }
      else if (d === null) { var had = null; try { had = localStorage.getItem(KEY); localStorage.removeItem(KEY); } catch (e) {} if (had) location.reload(); } // 관리자가 기본 내용으로 되돌렸으면 기본 화면으로
    })
    .catch(function () {})
    .then(function () { clearTimeout(timer); });
})();
