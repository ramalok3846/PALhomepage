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

  // 어떤 그림(jpg·png·ico·webp·gif·bmp·svg)이든 256×256 PNG 로: 비율을 지켜 가운데에 맞추고, 원하면 모서리를 둥글게
  function toIconPng(file, round) {
    return new Promise(function (resolve, reject) {
      if (file.size > 10 * 1024 * 1024) return reject(new Error('too_big'));
      var fr = new FileReader(); fr.onerror = function () { reject(new Error('read')); };
      fr.onload = function () {
        var url = String(fr.result);
        if (/\.svg$/i.test(file.name)) url = url.replace(/^data:[^;,]*/, 'data:image/svg+xml'); else if (/\.ico$/i.test(file.name)) url = url.replace(/^data:[^;,]*/, 'data:image/x-icon');
        var img = new Image(); img.onerror = function () { reject(new Error('decode')); };
        img.onload = function () {
          var w = img.naturalWidth || 256, h = img.naturalHeight || 256, k = Math.min(256 / w, 256 / h);
          var cv = document.createElement('canvas'); cv.width = cv.height = 256; var g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
          if (round) { var r = 56; g.beginPath(); g.moveTo(r, 0); g.arcTo(256, 0, 256, 256, r); g.arcTo(256, 256, 0, 256, r); g.arcTo(0, 256, 0, 0, r); g.arcTo(0, 0, 256, 0, r); g.closePath(); g.clip(); }
          g.drawImage(img, (256 - w * k) / 2, (256 - h * k) / 2, w * k, h * k);
          resolve(cv.toDataURL('image/png').split(',')[1]);
        };
        img.src = url;
      };
      fr.readAsDataURL(file);
    });
  }

  function uploadBox(done) {
    var box = el('div', 'cl-item'); box.appendChild(el('h3', 'cl-title', '새 아이콘 올리기'));
    box.appendChild(el('p', 'small', '그림 파일(JPG · PNG · ICO · WEBP · GIF · BMP · SVG)을 고르거나 끌어다 놓으면 바로 올라가요. 정사각형이 아니면 비율을 지켜 가운데에 맞춰요.'));
    var drop = el('label', 'drop', '여기를 눌러 고르거나 파일을 끌어다 놓기'); var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,.ico'; inp.hidden = true; drop.appendChild(inp); box.appendChild(drop);
    function check(text, on) { var l = el('label', 'small opt'); var c = document.createElement('input'); c.type = 'checkbox'; c.checked = on; l.appendChild(c); l.appendChild(document.createTextNode(' ' + text)); box.appendChild(l); return c; }
    var apply = check('올리자마자 모든 사용자에게 적용 (기본 아이콘으로 지정하고 잠금)', true), round = check('모서리 둥글게', true);
    var msg = el('p', 'small', ''); box.appendChild(msg);
    function send(file) {
      if (!file) return; msg.textContent = '올리는 중…'; drop.classList.add('busy');
      var name = file.name.replace(/\.[^.]+$/, '').slice(0, 30);
      toIconPng(file, round.checked).then(function (png) { return api({ action: 'admin-icon-upload', name: name, png: png, apply: apply.checked }); })
        .then(function () { done(apply.checked ? '올리고 적용했어요. 켜져 있는 앱에는 1분 안에 반영돼요.' : '목록에 추가했어요. 아래에서 기본 아이콘으로 지정할 수 있어요.'); })
        .catch(function (e) { drop.classList.remove('busy'); msg.textContent = e.message === 'decode' ? '이 파일은 그림으로 읽을 수 없어요.' : e.message === 'too_big' ? '10MB 이하의 파일만 올릴 수 있어요.' : e.message === 'too_many_icons' ? '아이콘이 30개예요. 안 쓰는 것을 지워 주세요.' : '올리지 못했어요.'; });
    }
    inp.addEventListener('change', function () { send(inp.files[0]); inp.value = ''; });
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('over'); send(e.dataTransfer.files[0]); });
    return { box: box, msg: msg };
  }

  function logo(notice0) {
    loading();
    Promise.all([api({ action: 'admin-config-get' }), fetch('/pal_browser/release.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).catch(function () { return {}; })]).then(function (res) {
      var c = res[0], rel = res[1] || {}; var logos = c.logos.slice();
      (rel.icons || []).forEach(function (x) { if (!logos.some(function (l) { return l.id === x.id; })) logos.push({ id: x.id, name: x.name || x.id, file: x.file }); });
      (c.icons || []).forEach(function (x) { logos.push({ id: x.id, name: x.name, custom: true }); });
      view.textContent = '';
      var up = uploadBox(function (text) { logo(text); }); view.appendChild(up.box); if (typeof notice0 === 'string') up.msg.textContent = notice0;
      var box = el('div', 'cl-item'); box.appendChild(el('h3', 'cl-title', '앱 아이콘 정책'));
      box.appendChild(el('p', 'small', '앱은 열 때마다, 그리고 1분마다(Android는 앱을 닫아 둬도 15분마다) 이 정책을 확인해요. 고정 아이콘이 바뀌면 Windows 는 바로가기를 고친 뒤 앱을 한 번 다시 시작하고, 자동 변경은 앱을 닫지 않고 바꿔요.'));
      var state = { def: c.logoDefault || '', allowed: (c.logoAllowed || []).slice(), locked: !!c.logoLocked, mode: c.logoMode || 'fixed' };
      var grid = el('div', 'logo-row');
      var pics = {};
      function img(l) {
        var i = document.createElement('img'); i.width = 52; i.height = 52; i.alt = '';
        if (!l.custom) i.src = '/pal_browser/icons/' + (l.file ? l.file : l.id + '.svg');
        else { pics[l.id] = pics[l.id] || api({ action: 'icon', id: l.id }).then(function (r) { return 'data:image/png;base64,' + r.png; }); pics[l.id].then(function (u) { i.src = u; }).catch(function () {}); }
        return i;
      }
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
          card.appendChild(rb); card.appendChild(lab);
          if (l.custom) {
            var del = el('button', 'btn small', '삭제'); del.type = 'button';
            del.addEventListener('click', function () {
              if (!window.confirm('"' + l.name + '" 아이콘을 지울까요? 쓰고 있던 앱은 기본 아이콘으로 돌아가요.')) return;
              del.disabled = true; api({ action: 'admin-icon-delete', id: l.id }).then(function () { logo('삭제했어요.'); }).catch(function () { del.disabled = false; });
            });
            card.appendChild(del);
          }
          grid.appendChild(card);
        });
      }
      draw(); box.appendChild(grid);
      var lockRow = el('label', 'small'); var lk = document.createElement('input'); lk.type = 'checkbox'; lk.checked = state.locked; lk.addEventListener('change', function () { state.locked = lk.checked; draw(); });
      lockRow.appendChild(lk); lockRow.appendChild(document.createTextNode(' 잠금: 이용자는 바꿀 수 없고 위에서 정한 "기본 아이콘"만 써요')); box.appendChild(lockRow);
      var MODES = [['fixed', '사용 안 함 (고정: 위의 기본 아이콘)'], ['hour', '시간별 — 1시간마다 다음 아이콘'], ['day', '일별 — 매일 다음 아이콘'], ['weekday', '요일별 — 월~일에 맞춰 아이콘 순서대로'], ['week', '주별 — 매주 월요일에 다음 아이콘'], ['month', '월별 — 매월 1일에 다음 아이콘']];
      var modeRow = el('div', 'small'); modeRow.appendChild(document.createTextNode('자동 변경: '));
      var ms = document.createElement('select'); MODES.forEach(function (m) { var o = document.createElement('option'); o.value = m[0]; o.textContent = m[1]; if (m[0] === state.mode) o.selected = true; ms.appendChild(o); });
      ms.addEventListener('change', function () { state.mode = ms.value; hint.textContent = state.mode === 'fixed' ? '' : '순환하는 아이콘은 위에서 "이용자가 고를 수 있음"에 체크된 것(모두 체크면 전부)이에요. 이용자도 설정에서 직접 자동 변경을 켤 수 있고, 잠금을 켜면 이 방식만 적용돼요.'; });
      modeRow.appendChild(ms); var hint = el('p', 'small', state.mode === 'fixed' ? '' : '순환하는 아이콘은 위에서 "이용자가 고를 수 있음"에 체크된 것(모두 체크면 전부)이에요.'); box.appendChild(modeRow); box.appendChild(hint);
      var notice = el('input'); notice.type = 'text'; notice.maxLength = 300; notice.value = c.notice || ''; notice.placeholder = '앱 새 탭에 보여 줄 공지(선택)'; notice.className = 'adm-in'; box.appendChild(notice);
      var save = el('button', 'btn primary', '저장'); save.type = 'button'; var msg = el('span', 'small', '');
      save.addEventListener('click', function () {
        if (state.mode !== 'fixed' && state.def && state.allowed.indexOf(state.def) < 0 && /^xmas-/.test(state.def) && !window.confirm('자동 변경이 켜져 있으면 "기본 아이콘"은 쓰이지 않아요. 크리스마스 아이콘으로 고정하려면 자동 변경을 "사용 안 함"으로 바꿔 주세요.\n\n이대로 저장할까요?')) return;
        if (state.locked && state.mode === 'fixed' && !state.def) { msg.textContent = ' 잠그려면 "기본 아이콘"을 먼저 지정하세요.'; return; }
        save.disabled = true;
        api({ action: 'admin-config-set', logoDefault: state.def, logoAllowed: state.allowed, logoLocked: state.locked, logoMode: state.mode, notice: notice.value }).then(function () { msg.textContent = ' 저장했어요. 켜져 있는 앱은 1분 안에 반영해요.'; }).catch(function () { msg.textContent = ' 저장하지 못했어요.'; }).then(function () { save.disabled = false; });
      });
      box.appendChild(save); box.appendChild(msg); view.appendChild(box);
      view.appendChild(el('p', 'small', '올린 아이콘은 Windows 의 바로가기 · 작업 표시줄 · 창 아이콘에 반영돼요. Android 는 홈 화면의 앱 아이콘 자체는 바꿀 수 없어서, 이용자가 앱 설정에서 만든 "PALbrowser 바로가기"와 알림에 반영돼요.'));
    }).catch(fail);
  }


  function cmp(a, b) { var x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (var i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; }
  function update() {
    loading();
    Promise.all([fetch('/pal_browser/release.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }), api({ action: 'admin-users', limit: 200 })]).then(function (res) {
      var rel = res[0], users = res[1].users; view.textContent = '';
      var box = el('div', 'cl-item latest'); var head = el('div', 'cl-head');
      head.appendChild(el('span', 'cl-ver', '서버 최신 v' + rel.latest)); head.appendChild(el('span', 'cl-tag', '약관 ' + (rel.terms || '-'))); head.appendChild(el('span', 'cl-date', rel.published || ''));
      box.appendChild(head); box.appendChild(el('p', 'small', 'Android v' + ((rel.android || {}).version || '-') + ' (코드 ' + ((rel.android || {}).code || '-') + ') · 앱 아이콘 기본(서명된 목록) ' + (rel.logo || 'pal') + ' · 사용 중지된 버전 ' + ((rel.revoked || []).join(', ') || '없음')));
      var ul = el('ul', 'cl-notes'); (rel.notes || []).forEach(function (n) { ul.appendChild(el('li', null, n)); }); box.appendChild(ul);
      function hash(label, p) { if (p) box.appendChild(el('p', 'small', label + ' · ' + p.name + ' · SHA-256 ' + (p.sha256 || '').slice(0, 16) + '…')); }
      hash('설치 파일', rel.installer); hash('업데이트 패키지', rel.package); if (rel.android) hash('APK', rel.android.apk);
      view.appendChild(box);
      var counts = {}; users.forEach(function (u) { var v = u.version || '(기록 없음)'; counts[v] = (counts[v] || 0) + 1; });
      var rows = Object.keys(counts).sort(function (a, b) { return a[0] === '(' ? 1 : b[0] === '(' ? -1 : cmp(b, a); }).map(function (v) { var old = v[0] !== '(' && cmp(rel.latest, v) > 0; var s = el('span', old ? 'cl-tag alert' : 'cl-tag', old ? '업데이트 필요' : (v === rel.latest ? '최신' : '')); return ['v' + v, counts[v] + '명', s]; });
      view.appendChild(el('h3', 'cl-title', '이용자 앱 버전 분포 (최근 이용 ' + users.length + '명)'));
      view.appendChild(rows.length ? table(['버전', '이용자', '상태'], rows) : el('p', 'small', '아직 기록이 없어요.'));
      var outdated = users.filter(function (u) { return u.version && cmp(rel.latest, u.version) > 0; });
      if (outdated.length) { view.appendChild(el('h3', 'cl-title', '최신이 아닌 이용자')); view.appendChild(table(['계정', '버전', '마지막 이용'], outdated.map(function (u) { return [u.email || u.uid, 'v' + u.version, when(u.last)]; }), function (i) { userDetail(outdated[i].uid); })); }
      var how = el('div', 'cl-item'); how.appendChild(el('h3', 'cl-title', '앱이 점검하는 주기 (실행 중에도 계속)'));
      how.appendChild(el('p', 'small', '파일 무결성 2분 · 서명된 서버 목록(새 버전·약관) 10분 · 계정·요금제·이용 기록 전송 5분 · 앱 설정(아이콘 정책·공지) 1분 · 런처 상태 15초. 자동 업데이트는 이용자 PC를 3분 넘게 쓰지 않을 때 적용돼요.'));
      how.appendChild(el('p', 'small', '새 버전 올리는 방법: PALbrowser 소스에서 build-release.ps1 → pal_browser/release.json·release.sig 교체 → 비공개 GitHub Release 에 파일 3개 → Actions palbrowser-release 실행. 자세한 단계는 docs/PALBROWSER.md 에 있어요.'));
      var a = el('a', 'btn', '공개 업데이트 페이지 보기'); a.href = '/pal_browser/update'; a.target = '_blank'; how.appendChild(a); view.appendChild(how);
    }).catch(fail);
  }

  function open(t) {
    Array.prototype.forEach.call(tabs.children, function (b) { b.classList.toggle('primary', b.getAttribute('data-t') === t); });
    if (t === 'users') users(); else if (t === 'logo') logo(); else if (t === 'update') update(); else alerts();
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