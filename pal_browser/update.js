/* PALbrowser 업데이트 — 최신 버전(release.json), 앱이 점검하는 항목, 지난 업데이트 내역(changelog.json). 글자는 textContent 로만 넣어요. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var mine = (new URLSearchParams(location.search).get('v') || '').replace(/[^0-9.]/g, '').slice(0, 20);
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function cmp(a, b) { var x = a.split('.').map(Number), y = b.split('.').map(Number); for (var i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; }
  var LV = { major: '대', minor: '중', patch: '소' };
  function checks() {
    var rows = [['파일 무결성', '2분마다', '설치된 파일의 해시와 알 수 없는 파일을 서명된 목록과 비교해요 (런처와 앱이 서로 확인해요)'],
      ['서명된 서버 목록', '10분마다', '새 버전 · 사용 중지된 버전 · 약관 버전 · 되돌리기 방지를 확인해요'],
      ['계정 · 요금제', '5분마다', '로그인 상태와 계정 제한 여부, 요금제를 확인하고 쌓인 이용 기록을 보내요'],
      ['앱 설정', '1분마다', '관리자가 정하거나 올린 앱 아이콘 기본값 · 허용 목록 · 잠금과 공지를 확인해요'],
      ['런처 상태', '15초마다', '런처가 살아 있는지 확인해요. 꺼졌으면 확인된 런처로 앱을 다시 시작해요'],
      ['앱을 열 때', '매번', '위 항목을 모두 한 번 더 확인해요. 확인하지 못하면 열지 않아요']];
    var box = $('updChecks'); box.textContent = '';
    var t = el('table', 'adm'); var h = el('tr'); ['항목', '주기', '내용'].forEach(function (c) { h.appendChild(el('th', null, c)); }); t.appendChild(h);
    rows.forEach(function (r) { var tr = el('tr'); r.forEach(function (c) { tr.appendChild(el('td', null, c)); }); t.appendChild(tr); });
    box.appendChild(t);
    box.appendChild(el('p', 'small', '업데이트는 앱의 설정 › 업데이트 · 점검에서 방식(자동 / 알림만 / 사용 안 함)을 고르고, 자동이면 PC를 3분 넘게 쓰지 않을 때 알아서 적용해요. 서명된 목록과 해시가 맞는 파일만 설치돼요.'));
  }
  function latestCard(rel) {
    var c = $('updCard'); c.textContent = '';
    var head = el('div', 'cl-head'); head.appendChild(el('span', 'cl-ver', 'v' + rel.latest)); head.appendChild(el('span', 'cl-tag', '최신')); head.appendChild(el('span', 'cl-date', rel.published || ''));
    c.appendChild(head);
    if (mine) {
      var d = cmp(rel.latest, mine); var s = el('p', d > 0 ? 'bad' : 'ok', d > 0 ? '지금 쓰는 v' + mine + ' 보다 새 버전이 있어요. 앱의 설정 › 업데이트 · 점검에서 업데이트하세요.' : '지금 쓰는 v' + mine + '이(가) 최신이에요.');
      s.style.fontWeight = '600'; c.appendChild(s);
    }
    var ul = el('ul', 'cl-notes'); (rel.notes || []).forEach(function (n) { ul.appendChild(el('li', null, n)); }); c.appendChild(ul);
    var a = el('a', 'btn primary', '다운로드 페이지로'); a.href = '/pal_browser/download'; a.style.marginTop = '12px'; c.appendChild(a);
  }
  function history(items) {
    var list = $('clList'); list.textContent = '';
    items.forEach(function (it, i) {
      var card = el('article', 'cl-item' + (i === 0 ? ' latest' : '')); var head = el('div', 'cl-head');
      head.appendChild(el('span', 'cl-ver', 'v' + it.version));
      if (LV[it.level]) head.appendChild(el('span', 'cl-tag lv-' + it.level, LV[it.level] + ' 업데이트'));
      if (i === 0) head.appendChild(el('span', 'cl-tag', '최신'));
      if (mine && mine === it.version) head.appendChild(el('span', 'cl-tag mine', '내가 쓰는 버전'));
      head.appendChild(el('span', 'cl-date', it.date)); card.appendChild(head);
      if (it.title) card.appendChild(el('h3', 'cl-title', it.title));
      var ul = el('ul', 'cl-notes'); (it.notes || []).forEach(function (n) { ul.appendChild(el('li', null, n)); }); card.appendChild(ul); list.appendChild(card);
    });
  }
  checks();
  fetch('/pal_browser/release.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(latestCard).catch(function () { $('updCard').textContent = ''; $('updCard').appendChild(el('p', 'small', '최신 버전 정보를 불러오지 못했어요.')); });
  fetch('/pal_browser/changelog.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(history).catch(function () { $('clList').textContent = ''; $('clList').appendChild(el('p', 'small', '업데이트 내역을 불러오지 못했어요.')); });
})();
