/* PAL플레이스 초안 — 해시 라우터 + 화면 렌더링 (빌드 없이 동작) */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var db = function () { return PPStore.get(); };
  var app = $('#app'), nav = $('#nav'), scrim = $('#scrim'), sheet = $('#sheet');
  var TAGS = ['맛있어요', '친절해요', '깨끗해요', '분위기 좋아요', '가성비 좋아요', '사진이 잘 나와요', '주차 편해요', '재방문 의사 있어요'];
  var VTYPES = ['체크인', '예약', '주문', '결제'];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(n, c) { return '<svg class="i ' + (c || '') + '"><use href="#i-' + n + '"/></svg>'; }
  function place(id) { return db().places.filter(function (p) { return p.id === id; })[0]; }
  function won(n) { return (Number(n) || 0).toLocaleString('ko-KR') + '원'; }
  function when(iso) {
    var d = new Date(iso), t = new Date(), days = Math.floor((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (days <= 0) return '오늘';
    if (days < 7) return days + '일 전';
    return (d.getMonth() + 1) + '.' + d.getDate() + ' ' + '일월화수목금토'[d.getDay()];
  }
  function stars(n) { var o = ''; for (var i = 1; i <= 5; i++) o += '<i class="' + (i <= Math.round(n) ? 'on' : '') + '">★</i>'; return '<span class="stars" aria-label="별점 ' + n + '">' + o + '</span>'; }
  function avg(pid) { var r = db().reviews.filter(function (x) { return x.placeId === pid; }); return { n: r.length, v: r.length ? r.reduce(function (a, x) { return a + x.rating; }, 0) / r.length : 0 }; }
  function toast(m) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 1800); }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }

  /* ---------- 공통 조각 ---------- */
  function top(title, back) {
    return '<header class="top">' + (back ? '<button class="icon-btn back" data-act="back" aria-label="뒤로">' + ic('back') + '</button>' : '<img src="assets/logo.svg" alt="">') +
      '<h1>' + esc(title) + '</h1>' + (back ? '' : '<button class="icon-btn" data-go="#/settings" aria-label="설정">' + ic('gear') + '</button>') + '</header>';
  }
  function placeRow(p) {
    var a = avg(p.id);
    return '<li><button class="card" style="width:100%;text-align:left" data-go="#/place/' + p.id + '"><div class="row"><div><div class="ttl">' + esc(p.emoji || '📍') + ' ' + esc(p.name) + '</div>' +
      '<div style="color:var(--text-muted);font-size:14px">' + esc(p.cat) + ' · ' + esc(p.addr) + '</div></div><div style="text-align:right">' + (a.n ? stars(a.v) + '<div class="note">리뷰 ' + a.n + '</div>' : '<span class="note">리뷰 없음</span>') + '</div></div></button></li>';
  }
  function emptyBox(t, s, btn) { return '<div class="empty"><strong>' + t + '</strong>' + s + (btn ? '<div style="margin-top:14px">' + btn + '</div>' : '') + '</div>'; }

  function mapHtml() {
    var vs = db().visits.slice(-4), pins = '';
    vs.forEach(function (v) { var p = place(v.placeId); if (!p) return; var h = hash(p.id); pins += '<div class="pin" style="left:' + (15 + h % 70) + '%;top:' + (35 + (h >> 8) % 45) + '%"><b></b>' + esc(p.name) + '</div>'; });
    return '<div class="map"><svg viewBox="0 0 400 150" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="var(--accent)" stroke-width="1.2" opacity=".7">' +
      '<path d="M0 40C80 10 140 70 220 35S340 20 400 45"/><path d="M0 70C90 45 150 100 230 70S340 55 400 80"/><path d="M0 100C70 80 150 130 240 100S350 90 400 112"/></g>' +
      '<path d="M-10 130C90 90 160 150 400 20" stroke="var(--accent-pink)" stroke-width="9" fill="none" opacity=".8"/></svg>' + pins + '</div>';
  }

  /* ---------- 화면 ---------- */
  var views = {};
  views.home = function () {
    var d = db(), f = d.fav;
    var recent = d.visits.slice(-3).reverse();
    return top('PAL플레이스') +
      '<section class="profile"><div class="avatar">' + (d.profile.avatar ? '<img alt="" src="' + esc(d.profile.avatar) + '">' : esc(d.profile.name.charAt(0))) + '</div><div class="nm">' + esc(d.profile.name) + '</div><button class="pill-btn" data-act="rename">이름 변경</button></section>' +
      '<nav class="quick">' + [['cal', '예약', '#/visits/예약'], ['order', '주문', '#/visits/주문'], ['edit', '내 리뷰', '#/reviews'], ['star', '저장', '#/saved'], ['coupon', '쿠폰/멤버십', '#/coupons']].map(function (q) { return '<button data-go="' + q[2] + '">' + ic(q[0]) + q[1] + '</button>'; }).join('') + '</nav>' +
      '<section class="sec"><h2>내 타임라인 ' + ic('next') + '</h2>' + mapHtml() +
      (d.visits.length ? '<ul class="list" style="margin-top:14px">' + recent.map(visitRow).join('') + '</ul>' : emptyBox('아직 방문한 곳이 없습니다.', '기록을 추가해 <b>나만의 지도</b>를 만들어 보세요!', '<button class="btn soft" data-act="visit">체크인 ' + ic('next', '') + '</button>')) + '</section>' +
      '<section class="sec"><h2>장소 즐겨찾기</h2><div class="favs">' +
      [['home', '집', 'home'], ['school', '학교', 'pin'], ['often', '자주 가는 곳', 'bookmark']].map(function (x) { var p = f[x[0]] && place(f[x[0]]); return '<button class="fav" data-act="setfav" data-k="' + x[0] + '"><b>' + ic(x[2]) + x[1] + '</b><small>' + (p ? esc(p.name) : '등록하기') + '</small></button>'; }).join('') + '</div></section>' +
      '<section class="sec"><h2>최근 방문 내역</h2>' + (d.visits.length ? '<ul class="list">' + d.visits.slice().reverse().slice(0, 5).map(visitRow).join('') + '</ul>' : '<p class="note">방문 기록이 생기면 여기에 보여요.</p>') + '</section>' +
      '<button class="btn fab" data-act="write">' + ic('edit') + ' 리뷰 쓰기</button>';
  };
  function visitRow(v) {
    var p = place(v.placeId) || { name: '(삭제된 장소)' }, done = db().reviews.some(function (r) { return r.visitId === v.id; });
    return '<li class="card"><div class="row"><div class="ttl">' + esc(p.name) + '</div>' + (done ? '<span class="badge">리뷰 완료</span>' : '<button class="link" data-act="write" data-visit="' + v.id + '">' + ic('edit') + ' 리뷰 쓰기</button>') + '</div>' +
      '<div class="meta"><span>' + when(v.date) + ' · ' + esc(v.type) + '</span><b style="color:var(--text)">' + won(v.amount) + '</b></div></li>';
  }
  views.visits = function (type) {
    type = decodeURIComponent(type || ''); var l = db().visits.filter(function (v) { return v.type === type; }).reverse();
    return top(type + ' 내역', true) + '<div class="page">' + (l.length ? '<ul class="list">' + l.map(visitRow).join('') + '</ul>' : emptyBox(type + ' 내역이 없어요.', '방문 기록을 추가해 보세요.', '<button class="btn" data-act="visit" data-type="' + esc(type) + '">기록 추가</button>')) + '</div>';
  };
  function reviewCard(r, showPlace) {
    var p = place(r.placeId) || { name: '(삭제된 장소)' };
    return '<li class="card"><div class="row"><div class="ttl">' + (showPlace ? '<a class="link" style="font-size:17px;color:var(--text)" href="#/place/' + esc(r.placeId) + '">' + esc(p.name) + '</a>' : '') + '</div>' + (r.verified ? '<span class="badge">방문 인증</span>' : '') + '</div>' +
      '<div style="margin:4px 0">' + stars(r.rating) + ' <span class="note">' + when(r.date) + '</span></div>' +
      '<p style="margin:6px 0;white-space:pre-wrap">' + esc(r.text) + '</p>' + (r.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') +
      (r.photos && r.photos.length ? '<div class="photos">' + r.photos.map(function (s) { return '<img loading="lazy" alt="" src="' + esc(s) + '">'; }).join('') + '</div>' : '') +
      '<div style="text-align:right;margin-top:8px"><button class="link" data-act="delreview" data-id="' + r.id + '">삭제</button></div></li>';
  }
  views.reviews = function () {
    var l = db().reviews.slice().reverse();
    return top('내 리뷰', true) + '<div class="page">' + (l.length ? '<ul class="list">' + l.map(function (r) { return reviewCard(r, true); }).join('') + '</ul>' : emptyBox('작성한 리뷰가 없어요.', '다녀온 곳의 리뷰를 써 보세요!', '<button class="btn" data-act="write">리뷰 쓰기</button>')) + '</div>';
  };
  views.saved = function () {
    var l = db().saved.map(place).filter(Boolean);
    return top('저장한 장소', true) + '<div class="page">' + (l.length ? '<ul class="list">' + l.map(placeRow).join('') + '</ul>' : emptyBox('저장한 장소가 없어요.', '장소 상세에서 ★ 저장을 눌러 보세요.', '<button class="btn" data-go="#/search">장소 찾기</button>')) + '</div>';
  };
  views.coupons = function () { return top('쿠폰/멤버십', true) + '<div class="page">' + emptyBox('쿠폰·멤버십은 준비 중이에요.', '제휴 장소가 생기면 여기서 모아 볼 수 있어요.') + '</div>'; };
  views.search = function () {
    return top('장소 검색', true) + '<div class="page"><form class="search" data-form="search">' + ic('search') + '<input id="q" placeholder="장소 이름·종류·주소" autocomplete="off"><button class="btn" style="padding:8px 16px">검색</button></form>' +
      '<ul class="list" id="results" style="margin-top:16px">' + db().places.map(placeRow).join('') + '</ul>' +
      '<button class="btn soft block" style="margin-top:16px" data-act="addplace">+ 장소 직접 추가</button></div>';
  };
  views.place = function (id) {
    var p = place(id); if (!p) return top('장소', true) + emptyBox('장소를 찾을 수 없어요.', '');
    var a = avg(id), rs = db().reviews.filter(function (r) { return r.placeId === id; }).reverse(), sv = db().saved.indexOf(id) > -1;
    return top(p.name, true) + '<div class="page"><div style="font-size:42px">' + esc(p.emoji || '📍') + '</div><h2 style="margin:4px 0">' + esc(p.name) + '</h2>' +
      '<div style="color:var(--text-muted)">' + esc(p.cat) + ' · ' + esc(p.addr) + '</div><div style="margin:8px 0">' + (a.n ? stars(a.v) + ' ' + a.v.toFixed(1) + ' <span class="note">(' + a.n + ')</span>' : '<span class="note">아직 리뷰가 없어요</span>') + '</div>' +
      '<div style="display:flex;gap:8px;margin:14px 0"><button class="btn" data-act="write" data-place="' + id + '" style="flex:1">' + ic('edit') + ' 리뷰 쓰기</button><button class="btn soft" data-act="save" data-id="' + id + '">' + (sv ? '★ 저장됨' : '☆ 저장') + '</button><button class="btn soft" data-act="visit" data-place="' + id + '">체크인</button></div>' +
      '<h3 style="margin:20px 0 10px">리뷰 ' + a.n + '</h3>' + (rs.length ? '<ul class="list">' + rs.map(function (r) { return reviewCard(r, false); }).join('') + '</ul>' : '<p class="note">첫 리뷰를 남겨 주세요.</p>') + '</div>';
  };
  var draft = null;
  views.write = function (q) {
    var o = new URLSearchParams(q || ''), d = db();
    if (!draft || draft.key !== (q || '')) draft = { key: q || '', placeId: o.get('place') || '', visitId: o.get('visit') || '', verified: o.get('v') === '1', rating: 0, text: '', tags: [], photos: [] };
    if (draft.visitId) { var v = d.visits.filter(function (x) { return x.id === draft.visitId; })[0]; if (v) { draft.placeId = v.placeId; draft.verified = true; } }
    return top('리뷰 쓰기', true) + '<form class="page" data-form="review">' +
      '<div class="field"><label>장소</label><select id="rp">' + '<option value="">장소를 선택하세요</option>' + d.places.map(function (p) { return '<option value="' + p.id + '"' + (p.id === draft.placeId ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>별점</label><div class="starpick" id="sp">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-star="' + n + '" class="' + (n <= draft.rating ? 'on' : '') + '" aria-label="' + n + '점">★</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label>어땠나요?</label><div class="chips">' + TAGS.map(function (t) { return '<button type="button" class="chip ' + (draft.tags.indexOf(t) > -1 ? 'on' : '') + '" data-tag="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label for="rt">리뷰</label><textarea id="rt" maxlength="1000" placeholder="다녀온 곳의 경험을 적어 주세요.">' + esc(draft.text) + '</textarea></div>' +
      '<div class="field"><label>사진 (최대 5장)</label><input type="file" id="ph" accept="image/*" multiple><div class="thumbs">' + draft.photos.map(function (s, i) { return '<div><img alt="" src="' + esc(s) + '"><button type="button" data-delphoto="' + i + '" aria-label="사진 삭제">✕</button></div>'; }).join('') + '</div></div>' +
      (draft.verified ? '<p class="note">✔ 방문 인증이 표시돼요 (초안: 영수증·결제 인증은 아직 자동 검증이 아니에요).</p>' : '') +
      '<button class="btn block">리뷰 등록</button></form>';
  };
  views.settings = function () {
    return top('설정', true) + '<div class="page"><ul class="list">' +
      '<li class="card"><b>데이터</b><p class="note">초안에서는 이 기기 브라우저에만 저장돼요.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn soft" data-act="export">내보내기(JSON)</button><button class="btn soft" data-act="reset" style="color:var(--danger)">전체 초기화</button></div></li>' +
      '<li class="card"><b>PAL플레이스 초안 v0.1</b><p class="note">웹 초안이에요. 오프라인(PWA)·앱 버전은 이후 단계에서 추가돼요.</p></li></ul></div>';
  };

  /* ---------- 시트(팝업) ---------- */
  function openSheet(html) { sheet.innerHTML = '<div style="display:flex"><button class="icon-btn x" data-act="close" aria-label="닫기">' + ic('x') + '</button></div>' + html; scrim.classList.add('on'); }
  function closeSheet() { scrim.classList.remove('on'); sheet.innerHTML = ''; }
  function writeSheet() {
    openSheet('<h3>다녀온 곳의<br>리뷰를 써 보세요!</h3><div class="grid4">' +
      [['receipt', '영수증', 'receipt', 1], ['card', '결제내역', 'pay', 1], ['photo', '사진/영상', 'photo', 0], ['pin', '장소검색', 'search', 0]].map(function (t) { return '<button class="tile" data-act="wt" data-k="' + t[2] + '">' + (t[3] ? '<span class="badge">인증</span>' : '') + ic(t[0]) + t[1] + '</button>'; }).join('') + '</div>' +
      '<button class="wide" data-act="clip"><span><b style="font-size:19px"><span style="color:var(--primary)">클립</span> 만들기</b><small>경험을 클립으로 생생하게 담아보세요. (준비 중)</small></span>' + ic('clip') + '</button>' +
      '<h3 style="margin-top:28px">최근 방문 내역</h3>' + (db().visits.length ? '<ul class="list">' + db().visits.slice().reverse().slice(0, 4).map(visitRow).join('') + '</ul>' : '<p class="note">아직 방문 기록이 없어요.</p>'));
  }
  function pickPlaceSheet(title, cb) {
    var render = function (q) {
      var l = db().places.filter(function (p) { return !q || (p.name + p.cat + p.addr).indexOf(q) > -1; });
      $('#pl').innerHTML = l.map(function (p) { return '<li><button class="card" style="width:100%;text-align:left" data-pick="' + p.id + '"><b>' + esc(p.emoji || '📍') + ' ' + esc(p.name) + '</b> <span class="note">' + esc(p.cat) + '</span></button></li>'; }).join('') || '<p class="note">검색 결과가 없어요.</p>';
    };
    openSheet('<h3>' + title + '</h3><div class="search">' + ic('search') + '<input id="pq" placeholder="장소 검색"></div><ul class="list" id="pl" style="margin-top:14px"></ul><button class="btn soft block" style="margin-top:14px" data-act="addplace">+ 장소 직접 추가</button>');
    render(''); $('#pq').addEventListener('input', function (e) { render(e.target.value.trim()); });
    sheet._pick = cb;
  }
  function visitSheet(pid, type) {
    var go = function (id) {
      openSheet('<h3>방문 기록 추가</h3><form data-form="visit"><input type="hidden" id="vp" value="' + id + '"><p><b>' + esc(place(id).name) + '</b></p><div class="field"><label>종류</label><select id="vt">' + VTYPES.map(function (t) { return '<option' + (t === type ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>날짜</label><input type="date" id="vd" value="' + new Date().toISOString().slice(0, 10) + '"></div><div class="field"><label>금액(원)</label><input type="number" id="va" min="0" value="0"></div><button class="btn block">저장</button></form>');
    };
    if (pid) go(pid); else pickPlaceSheet('어디에 다녀왔나요?', go);
  }
  function addPlaceSheet() {
    openSheet('<h3>장소 직접 추가</h3><form data-form="place"><div class="field"><label>이름</label><input id="an" required maxlength="40"></div><div class="field"><label>종류</label><input id="ac" placeholder="카페, 음식점…" maxlength="20"></div><div class="field"><label>주소</label><input id="aa" maxlength="80"></div><button class="btn block">추가</button></form>');
  }

  /* ---------- 사진 축소 ---------- */
  function shrink(file) {
    return new Promise(function (res) {
      var r = new FileReader(); r.onload = function () {
        var im = new Image(); im.onload = function () {
          var k = Math.min(1, 960 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .75));
        }; im.onerror = function () { res(null); }; im.src = r.result;
      }; r.onerror = function () { res(null); }; r.readAsDataURL(file);
    });
  }
  function pickFile(accept, capture, cb) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = accept; if (capture) i.setAttribute('capture', 'environment');
    i.onchange = function () { if (i.files[0]) shrink(i.files[0]).then(function (s) { if (s) cb(s); }); }; i.click();
  }

  /* ---------- 라우터 ---------- */
  function route() {
    var h = (location.hash || '#/').slice(1), qi = h.indexOf('?'), q = qi > -1 ? h.slice(qi + 1) : '', path = (qi > -1 ? h.slice(0, qi) : h).split('/').filter(Boolean), name = path[0] || 'home';
    var v = views[name] || views.home; app.innerHTML = v(name === 'write' ? q : path[1]); window.scrollTo(0, 0);
    var tab = { home: 'home', search: 'search', place: 'search', saved: 'saved', reviews: 'me', settings: 'me', visits: 'me', coupons: 'me', write: 'me' }[name] || 'home';
    nav.innerHTML = [['home', '홈', 'home', '#/'], ['search', '검색', 'search', '#/search'], ['saved', '저장', 'bookmark', '#/saved'], ['me', '내 리뷰', 'user', '#/reviews']].map(function (t) { return '<button class="' + (t[0] === tab ? 'on' : '') + '" data-go="' + t[3] + '">' + ic(t[2]) + t[1] + '</button>'; }).join('');
  }
  window.addEventListener('hashchange', route);

  /* ---------- 이벤트 ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-go],[data-act],[data-star],[data-tag],[data-delphoto],[data-pick]'); if (e.target === scrim) return closeSheet(); if (!el) return;
    var D = el.dataset, d = db();
    if (D.pick !== undefined) { var cb = sheet._pick; closeSheet(); return cb && cb(D.pick); }
    if (D.go) { closeSheet(); location.hash = D.go; return; }
    if (D.star) { draft.rating = +D.star; draft.text = $('#rt').value; return route(); }
    if (D.tag) { draft.text = $('#rt').value; var i = draft.tags.indexOf(D.tag); i > -1 ? draft.tags.splice(i, 1) : draft.tags.push(D.tag); draft.placeId = $('#rp').value; return route(); }
    if (D.delphoto) { draft.text = $('#rt').value; draft.placeId = $('#rp').value; draft.photos.splice(+D.delphoto, 1); return route(); }
    switch (D.act) {
      case 'back': history.length > 1 ? history.back() : (location.hash = '#/'); break;
      case 'close': closeSheet(); break;
      case 'rename': var n = prompt('이름', d.profile.name); if (n && n.trim()) { d.profile.name = n.trim().slice(0, 20); PPStore.save(); route(); } break;
      case 'write':
        closeSheet(); draft = null;
        if (el.classList.contains('fab')) writeSheet();
        else location.hash = '#/write?' + (D.visit ? 'visit=' + D.visit : D.place ? 'place=' + D.place : '');
        break;
      case 'wt':
        if (D.k === 'search') { pickPlaceSheet('리뷰를 쓸 장소', function (id) { draft = null; location.hash = '#/write?place=' + id; }); }
        else if (D.k === 'photo') { closeSheet(); draft = null; location.hash = '#/write'; toast('아래에서 사진을 추가해 주세요.'); }
        else if (D.k === 'receipt') { pickFile('image/*', true, function (s) { pickPlaceSheet('영수증의 장소는?', function (id) { draft = null; location.hash = '#/write?place=' + id + '&v=1'; setTimeout(function () { draft.photos.push(s); route(); }, 50); }); }); }
        else { var vs = d.visits.filter(function (v) { return v.type === '결제'; }); if (!vs.length) { toast('결제 내역이 없어요. 방문 기록에서 ‘결제’를 추가해 보세요.'); } else { closeSheet(); $('#sheet').innerHTML = ''; openSheet('<h3>결제내역에서 선택</h3><ul class="list">' + vs.reverse().map(visitRow).join('') + '</ul>'); } }
        break;
      case 'clip': toast('클립 만들기는 준비 중이에요.'); break;
      case 'visit': closeSheet(); visitSheet(D.place, D.type); break;
      case 'addplace': addPlaceSheet(); break;
      case 'setfav': pickPlaceSheet('즐겨찾기 장소 선택', function (id) { d.fav[D.k] = id; PPStore.save(); route(); }); break;
      case 'save': var j = d.saved.indexOf(D.id); j > -1 ? d.saved.splice(j, 1) : d.saved.push(D.id); PPStore.save(); route(); break;
      case 'delreview': if (confirm('이 리뷰를 삭제할까요?')) { d.reviews = d.reviews.filter(function (r) { return r.id !== D.id; }); PPStore.save(); route(); } break;
      case 'export': var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([PPStore.exportJson()], { type: 'application/json' })); a.download = 'palplace-backup.json'; a.click(); break;
      case 'reset': if (confirm('모든 데이터를 지울까요?')) { PPStore.reset(); location.hash = '#/'; route(); } break;
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id !== 'ph') return;
    draft.text = $('#rt').value; draft.placeId = $('#rp').value;
    var fs = Array.prototype.slice.call(e.target.files, 0, 5 - draft.photos.length);
    Promise.all(fs.map(shrink)).then(function (r) { r.forEach(function (s) { if (s) draft.photos.push(s); }); route(); });
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.dataset.form; if (!f) return; e.preventDefault(); var d = db();
    if (f === 'search') { var q = $('#q').value.trim(); $('#results').innerHTML = d.places.filter(function (p) { return !q || (p.name + p.cat + p.addr).indexOf(q) > -1; }).map(placeRow).join('') || '<p class="note">검색 결과가 없어요. 아래에서 직접 추가해 보세요.</p>'; }
    if (f === 'place') { var p = { id: PPStore.uid('p'), name: $('#an').value.trim(), cat: $('#ac').value.trim() || '기타', addr: $('#aa').value.trim(), emoji: '📍' }; if (!p.name) return; d.places.push(p); PPStore.save(); closeSheet(); toast('장소를 추가했어요.'); route(); }
    if (f === 'visit') { d.visits.push({ id: PPStore.uid('v'), placeId: $('#vp').value, type: $('#vt').value, date: new Date($('#vd').value || Date.now()).toISOString(), amount: +$('#va').value || 0 }); PPStore.save(); closeSheet(); toast('방문 기록을 추가했어요.'); route(); }
    if (f === 'review') {
      var pid = $('#rp').value; if (!pid) return toast('장소를 선택해 주세요.'); if (!draft.rating) return toast('별점을 선택해 주세요.'); if (!$('#rt').value.trim() && !draft.photos.length) return toast('리뷰 내용이나 사진을 넣어 주세요.');
      d.reviews.push({ id: PPStore.uid('r'), placeId: pid, visitId: draft.visitId || null, rating: draft.rating, text: $('#rt').value.trim(), tags: draft.tags, photos: draft.photos, verified: draft.verified, date: new Date().toISOString() });
      PPStore.save(); draft = null; toast('리뷰를 등록했어요.'); location.hash = '#/reviews';
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
  route();
})();
