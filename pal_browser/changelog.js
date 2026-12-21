/* PALbrowser 업데이트 내역 — changelog.json(최신이 위)을 읽어 그려요. 글자는 textContent 로만 넣어요. */
(function () {
  'use strict';
  var list = document.getElementById('clList');
  var mine = (new URLSearchParams(location.search).get('v') || '').replace(/[^0-9.]/g, '').slice(0, 20);
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  fetch('/pal_browser/changelog.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).then(function (items) {
    list.textContent = '';
    items.forEach(function (it, i) {
      var card = el('article', 'cl-item' + (i === 0 ? ' latest' : ''));
      var head = el('div', 'cl-head');
      head.appendChild(el('span', 'cl-ver', 'v' + it.version));
      var lv = { major: '대', minor: '중', patch: '소' }[it.level]; if (lv) head.appendChild(el('span', 'cl-tag lv-' + it.level, lv + ' 업데이트'));
      if (i === 0) head.appendChild(el('span', 'cl-tag', '최신'));
      if (mine && mine === it.version) head.appendChild(el('span', 'cl-tag mine', '내가 쓰는 버전'));
      head.appendChild(el('span', 'cl-date', it.date));
      card.appendChild(head);
      if (it.title) card.appendChild(el('h3', 'cl-title', it.title));
      var ul = el('ul', 'cl-notes');
      (it.notes || []).forEach(function (n) { ul.appendChild(el('li', null, n)); });
      card.appendChild(ul);
      list.appendChild(card);
    });
    if (mine) {
      var latest = items[0] && items[0].version;
      var box = document.getElementById('clMine'), text = document.getElementById('clMineText');
      text.textContent = mine === latest ? '지금 쓰는 v' + mine + '이 최신 버전이에요.' : '지금 쓰는 버전은 v' + mine + ', 최신은 v' + latest + '이에요. 앱의 설정 › 보안·업데이트에서 업데이트할 수 있어요.';
      box.hidden = false;
    }
  }).catch(function () { list.textContent = ''; list.appendChild(el('p', 'small', '업데이트 내역을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.')); });
})();