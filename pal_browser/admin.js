/* PALbrowser 관리자 화면 — /api/download (POST) 의 admin-* 를 호출해요 (서버가 최고관리자인지 다시 확인). 글자는 textContent 로만 넣어요. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var title = $('title'), text = $('text'), go = $('go'), panel = $('panel'), view = $('view'), tabs = $('tabs');
  var LABEL = { launch: '실행', login: '로그인', logout: '로그아웃', update: '업데이트', repair: '복구', tamper: '파일 변경 감지', unknown_file: '알 수 없는 파일', rollback: '오래된 목록', launcher_missing: '런처 없음', offline_block: '오프라인 차단', logo_change: '아이콘 변경', terms_accept: '약관 동의' };
  var ALERT = { tamper: 1, unknown_file: 1, rollback: 1, launcher_missing: 1 };
  function el(tag, cls, t) { var e = document.createElement(tag); if (cls) e.className = cls; if (t != null) e.textContent = t; return e; }
  function post(url, body) {
    return window.PalSSO.getIdToken().then(function (tok) {
      return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify(body) });
    }).then(function (r) { return r.json().then(function (b) { if (!r.ok) { var e = new Error(b && b.error || 'error'); e.status = r.status; throw e; } return b; }); });
  }
  function api(body) { return post('/api/download', body); }
  function when(ts) { if (!ts) return '-'; var d = new Date(ts); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function table(cols, rows, onRow) {
    var t = el('table', 'adm'); var h = el('tr'); cols.forEach(function (c) { h.appendChild(el('th', null, c)); }); t.appendChild(h);
    rows.forEach(function (r, i) { var tr = el('tr'); if (onRow) { tr.className = 'click'; tr.addEventListener('click', function () { onRow(i); }); } r.forEach(function (c) { var td = el('td'); if (c && c.nodeType) td.appendChild(c); else td.textContent = c == null ? '' : String(c); tr.appendChild(td); }); t.appendChild(tr); });
    return t;
  }
  function chip(type) { return el('span', 'cl-tag' + (ALERT[type] ? ' alert' : ''), LABEL[type] || type); }
  function detailText(d) { return d ? Object.keys(d).filter(function (k) { return k !== 'at'; }).map(function (k) { return k + ': ' + d[k]; }).join(' · ') : ''; }
  function fail() { view.textContent = ''; view.appendChild(el('p', 'small', '불러오지 못했어요.')); }
  function loading() { view.textContent = ''; view.appendChild(el('p', 'small', '불러오는 중…')); }

  function alerts() {
    loading();
    api({ action: 'admin-events', limit: 150 }).then(function (r) {
      view.textContent = '';
      if (!r.events.length) { view.appendChild(el('p', 'small', '무결성 경고가 없어요.')); return; }
      view.appendChild(table(['시각', '계정', '이벤트', '버전', '자세히'], r.events.map(function (e) { return [when(e.ts), e.email || e.uid, chip(e.type), e.version, detailText(e.detail)]; }), function (i) { userDetail(r.events[i].uid); }));
    }).catch(fail);
  }

  function users() {
    loading();
    api({ action: 'admin-users', limit: 150 }).then(function (r) {
      view.textContent = '';
      view.appendChild(el('p', 'small', '계정을 누르면 그 계정의 이용·무결성 내역을 볼 수 있어요.'));
      view.appendChild(table(['계정', '이름', '마지막 이용', '버전', '실행', '경고'], r.users.map(function (u) {
        var warn = (u.n.tamper || 0) + (u.n.unknown_file || 0) + (u.n.rollback || 0) + (u.n.launcher_missing || 0);
        return [u.email || u.uid, u.name, when(u.last), u.version, u.n.launch || 0, warn];
      }), function (i) { userDetail(r.users[i].uid); }));
    }).catch(fail);
  }

  function userDetail(uid) {
    loading();
    api({ action: 'admin-user', uid: uid }).then(function (r) {
      var u = r.user; view.textContent = '';
      var back = el('button', 'btn small', '← 목록'); back.type = 'button'; back.addEventListener('click', users); view.appendChild(back);
      var box = el('div', 'cl-item'); var head = el('div', 'cl-head');
      head.appendChild(el('span', 'cl-ver', u.email || u.uid)); if (u.disabled) head.appendChild(el('span', 'cl-tag alert', '이용 제한 중'));
      box.appendChild(head);
      box.appendChild(el('p', 'small', (u.name ? u.name + ' · ' : '') + '요금제 ' + u.planName + ' · 앱 ' + (u.version || '-') + ' · ' + (u.os || '-')));
      box.appendChild(el('p', 'small', '처음 ' + when(u.first) + ' · 마지막 ' + when(u.last)));
      var cnt = Object.keys(u.n).map(function (k) { return (LABEL[k] || k) + ' ' + u.n[k]; }).join(' · '); box.appendChild(el('p', 'small', cnt || '기록 없음'));
      var act = el('div', 'row-actions'); var msg = el('span', 'small', '');
      var tog = el('button', 'btn' + (u.disabled ? ' primary' : ''), u.disabled ? '이용 제한 해제' : '이 계정 이용 제한'); tog.type = 'button';
      tog.addEventListener('click', function () {
        if (!u.disabled && !window.confirm((u.email || u.uid) + ' 계정의 로그인을 막을까요? 앱과 사이트 모두 이 계정으로 들어갈 수 없게 돼요.')) return;
        tog.disabled = true;
        post('/api/admin-accounts', { action: 'update', uid: u.uid, disabled: !u.disabled }).then(function () { userDetail(uid); }).catch(function (e) { msg.textContent = e.status === 403 ? ' 계정 관리 권한이 없어요.' : ' 바꾸지 못했어요.'; tog.disabled = false; });
      });
      act.appendChild(tog); act.appendChild(msg); box.appendChild(act); view.appendChild(box);
      view.appendChild(el('h3', 'cl-title', '이용·무결성 내역 (최근 ' + r.events.length + '건)'));
      view.appendChild(r.events.length ? table(['시각', '이벤트', '버전', '자세히'], r.events.map(function (e) { return [when(e.ts), chip(e.type), e.version, detailText(e.detail)]; })) : el('p', 'small', '기록이 없어요.'));
    }).catch(fail);
  }

  function logo() {
    loading();
    Promise.all([api({ action: 'admin-config-get' }), fetch('/pal_browser/release.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).catch(function () { return {}; })]).then(function (res) {
      var c = res[0], rel = res[1] || {}; var logos = c.logos.slice();
      (rel.icons || []).forEach(function (x) { if (!logos.some(function (l) { return l.id === x.id; })) logos.push({ id: x.id, name: x.name || x.id, file: x.file }); });
      view.textContent = '';
      var box = el('div', 'cl-item'); box.appendChild(el('h3', 'cl-title', '앱 아이콘 정책'));
      box.appendChild(el('p', 'small', '앱은 열 때마다, 그리고 30분마다 이 정책을 확인해요. 바뀌었으면 바로가기 아이콘을 고친 뒤 앱을 한 번 다시 시작해요.'));
      var state = { def: c.logoDefault || '', allowed: (c.logoAllowed || []).slice(), locked: !!c.logoLocked };
      var grid = el('div', 'logo-row');
      function img(l) { var i = document.createElement('img'); i.src = '/pal_browser/icons/' + (l.file ? l.file : l.id + '.svg'); i.width = 52; i.height = 52; i.alt = ''; return i; }
      function draw() {
        grid.textContent = '';
        logos.forEach(function (l) {
          var card = el('div', 'logo-opt' + (state.def === l.id ? ' on' : '')); card.appendChild(img(l)); card.appendChild(el('span', null, l.name));
          var rb = el('button', 'btn small' + (state.def === l.id ? ' primary' : ''), state.def === l.id ? '기본 아이콘' : '기본으로 지정'); rb.type = 'button';
          rb.addEventListener('click', function () { state.def = l.id; if (state.allowed.length && state.allowed.indexOf(l.id) < 0) state.allowed.push(l.id); draw(); });
          var lab = el('label', 'small'); var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !state.allowed.length || state.allowed.indexOf(l.id) >= 0; cb.disabled = state.locked;
          cb.addEventListener('change', function () {
            var cur = state.allowed.length ? state.allowed.slice() : logos.map(function (x) { return x.id; });
            if (cb.checked) { if (cur.indexOf(l.id) < 0) cur.push(l.id); } else { cur = cur.filter(function (x) { return x !== l.id; }); if (state.def === l.id) state.def = ''; }
            state.allowed = cur.length === logos.length ? [] : cur; draw();
          });
          lab.appendChild(cb); lab.appendChild(document.createTextNode(' 이용자가 고를 수 있음'));
          card.appendChild(rb); card.appendChild(lab); grid.appendChild(card);
        });
      }
      draw(); box.appendChild(grid);
      var lockRow = el('label', 'small'); var lk = document.createElement('input'); lk.type = 'checkbox'; lk.checked = state.locked; lk.addEventListener('change', function () { state.locked = lk.checked; draw(); });
      lockRow.appendChild(lk); lockRow.appendChild(document.createTextNode(' 잠금: 이용자는 바꿀 수 없고 위에서 정한 "기본 아이콘"만 써요')); box.appendChild(lockRow);
      var notice = el('input'); notice.type = 'text'; notice.maxLength = 300; notice.value = c.notice || ''; notice.placeholder = '앱 새 탭에 보여 줄 공지(선택)'; notice.className = 'adm-in'; box.appendChild(notice);
      var save = el('button', 'btn primary', '저장'); save.type = 'button'; var msg = el('span', 'small', '');
      save.addEventListener('click', function () {
        if (state.locked && !state.def) { msg.textContent = ' 잠그려면 "기본 아이콘"을 먼저 지정하세요.'; return; }
        save.disabled = true;
        api({ action: 'admin-config-set', logoDefault: state.def, logoAllowed: state.allowed, logoLocked: state.locked, notice: notice.value }).then(function () { msg.textContent = ' 저장했어요. 앱은 곧(최대 30분) 반영해요.'; }).catch(function () { msg.textContent = ' 저장하지 못했어요.'; }).then(function () { save.disabled = false; });
      });
      box.appendChild(save); box.appendChild(msg); view.appendChild(box);
      view.appendChild(el('p', 'small', '새 아이콘을 만들어 올리려면 PALbrowser 소스의 icons-extra 폴더에 .ico 를 넣고 새 버전을 서명해서 올려요. 올린 아이콘은 이 목록에 자동으로 나타나요.'));
    }).catch(fail);
  }

  function open(t) {
    Array.prototype.forEach.call(tabs.children, function (b) { b.classList.toggle('primary', b.getAttribute('data-t') === t); });
    if (t === 'users') users(); else if (t === 'logo') logo(); else alerts();
  }
  tabs.addEventListener('click', function (e) { var t = e.target.getAttribute && e.target.getAttribute('data-t'); if (t) open(t); });
  go.addEventListener('click', function () { window.PalSSO.login({ redirect: location.href, service: 'pal_browser' }); });

  if (!window.PalSSO) { title.textContent = '로그인 기능을 불러오지 못했어요'; return; }
  window.PalSSO.onChange(function (u) {
    panel.hidden = true; go.hidden = true;
    if (!u) { title.textContent = 'PAL SSO 로그인이 필요해요'; text.textContent = '최고관리자 계정으로 로그인하세요.'; go.hidden = false; return; }
    title.textContent = '권한을 확인하는 중…'; text.textContent = '';
    api({ action: 'admin-config-get' }).then(function () { title.textContent = (u.displayName || u.email) + ' 님'; text.textContent = '최고관리자로 확인됐어요.'; panel.hidden = false; open('alerts'); })
      .catch(function (e) { title.textContent = '볼 수 있는 권한이 없어요'; text.textContent = e.status === 403 ? '최고관리자 계정만 열 수 있어요.' : '잠시 후 다시 시도해 주세요.'; });
  });
})();