/* /test(연말 정리) 페이지에서 "글만 든 칸"을 순서대로 찾는 공용 함수 — 화면(yearend-cfg.js)과 관리자(admin-site.js)가 같은 규칙을 써요.
 * 반환: [{ i: 번호, el, text, sec: 구역 이름 }]  (줄바꿈 <br> 은 \n 으로 다뤄요)
 * 글을 바꿀 때는 번호와 "원래 글(o)"이 모두 맞아야 적용해서, 페이지가 나중에 바뀌어도 엉뚱한 칸이 바뀌지 않아요. */
(function (g) {
  'use strict';
  var SKIP = 'script,style,svg,table,.tx-sr,.tx-hero-title,.tx-digit,#tx-tip,.tx-bars,[data-count],time,.tx-stack-no';
  function textOf(el) {
    var out = '';
    for (var n = el.firstChild; n; n = n.nextSibling) out += n.nodeType === 3 ? n.nodeValue : (n.nodeName === 'BR' ? '\n' : '');
    return out.replace(/[ \t\r\f]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
  }
  function leaves(root) {
    var list = [], i = 0;
    var all = root.querySelectorAll('main *, footer.tx-foot *');
    for (var k = 0; k < all.length; k++) {
      var el = all[k];
      if (el.matches(SKIP) || el.closest(SKIP)) continue;
      var ok = true;
      for (var c = el.firstElementChild; c; c = c.nextElementSibling) if (c.nodeName !== 'BR') { ok = false; break; }
      if (!ok) continue;
      var t = textOf(el);
      if (t.length < 2) continue;
      var sec = el.closest('section,footer'), id = sec ? (sec.id || (sec.className || '').split(' ')[0]) : '';
      list.push({ i: i++, el: el, text: t, sec: id });
    }
    return list;
  }
  function setText(el, text) {
    el.textContent = '';
    String(text).split('\n').forEach(function (line, n) { if (n) el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode(line)); });
  }
  g.PalYearendLeaves = { leaves: leaves, setText: setText };
})(window);
