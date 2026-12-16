/* PAL플레이스 초안 v0.4 — 해시 라우터 + 화면. PC(www)·모바일(m.) 레이아웃을 호스트로 나눠요. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var S = function () { return PPStore.get(); };
  var app = $('#app'), scrim = $('#scrim'), sheet = $('#sheet');
  var TAGS = ['맛있어요', '친절해요', '깨끗해요', '분위기 좋아요', '가성비 좋아요', '사진이 잘 나와요', '주차 편해요', '재방문 의사 있어요'];
  var VT = ['체크인', '예약', '주문', '결제'];
  var CATE = {}; PPCATS.forEach(function (c) { CATE[c[0]] = c[1]; });
  var FAQ = [['리뷰는 어떻게 쓰나요?', '홈의 ‘리뷰 쓰기’에서 영수증·결제내역·사진·장소검색 중 하나로 시작해요.'], ['방문 인증 표시는 뭔가요?', '인증태그·영수증·결제내역·방문 기록으로 작성한 리뷰에 붙어요. (초안에서는 자동 검증 전 단계예요)'], ['리뷰를 고치거나 지울 수 있나요?', '내 리뷰에서 수정·삭제할 수 있어요.'], ['내 데이터는 어디에 저장되나요?', '초안에서는 이 기기 브라우저에만 저장돼요. 설정에서 내보내기·가져오기를 쓸 수 있어요.'], ['포인트는 어떻게 쌓나요?', '리뷰(+10, 사진 +5, 인증 +10), 인증태그(+50), 체크인(+5)으로 쌓여요.']];

  /* ---------- 화면 종류: 호스트가 정해요(m.* = 모바일, www = PC). 그 밖(파일·개발)은 폭으로, ?layout=m|pc 로 강제 ---------- */
  var host = location.hostname, fam = /(^|\.)ramalok\.kr$|^m?palhomepage\.vercel\.app$|(^|\.)localhost$/.test(host);
  var forced = new URLSearchParams(location.search).get('layout');
  var LAYOUT = forced === 'm' || forced === 'pc' ? forced : (/^m\./.test(host) || host === 'mpalhomepage.vercel.app') ? 'm' : fam ? 'pc' : (innerWidth < 760 ? 'm' : 'pc');
  document.documentElement.dataset.layout = LAYOUT;
  var PC = LAYOUT === 'pc';

  /* ---------- 도우미 ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(n) { return '<svg class="i"><use href="#i-' + n + '"/></svg>'; }
  function place(id) { return S().places.filter(function (p) { return p.id === id; })[0]; }
  function won(n) { return (Number(n) || 0).toLocaleString('ko-KR') + '원'; }
  function dayDiff(iso) { var d = new Date(iso), t = new Date(); return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); }
  function when(iso) { var n = dayDiff(iso), d = new Date(iso); if (n === 0) return '오늘'; if (n < 0 && n > -7) return -n + '일 전'; if (n > 0 && n < 7) return n + '일 후'; return (d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + '.' : '') + (d.getMonth() + 1) + '.' + d.getDate() + ' ' + '일월화수목금토'[d.getDay()]; }
  function stars(n) { var o = ''; for (var i = 1; i <= 5; i++) o += '<i class="' + (i <= Math.round(n) ? 'on' : '') + '">★</i>'; return '<span class="stars" aria-label="별점 ' + (Math.round(n * 10) / 10) + '">' + o + '</span>'; }
  function toast(m) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2000); }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function cover(p, cls) { return '<div class="cv c' + (hash(p.id) % 5) + ' ' + (cls || '') + '"><span>' + esc(p.emoji || CATE[p.cat] || '📍') + '</span></div>'; }
  function hm(t) { var a = t.split(':'); return (+a[0]) * 60 + (+a[1]); }
  function openNow(p) {
    var h = p.hours; if (!h) return null; var n = new Date(), m = n.getHours() * 60 + n.getMinutes();
    if (h.o === '00:00' && h.c === '24:00') return { open: true, text: '24시간 영업' };
    if (h.off && h.off.indexOf(n.getDay()) > -1) return { open: false, text: '오늘 휴무' };
    var o = hm(h.o), c = hm(h.c); var cc = h.c.split(':'), ct = ('0' + (+cc[0] % 24)).slice(-2) + ':' + cc[1]; return m >= o && m < c ? { open: true, text: '영업 중 · ' + ct + ' 마감' } : { open: false, text: '영업 종료 · ' + h.o + ' 오픈' };
  }
  function vis() { var d = S(), mineP = {}; d.visits.concat(d.reviews.filter(function (r) { return !r.author; })).forEach(function (x) { mineP[x.placeId] = 1; }); return d.places.filter(function (p) { return !p.sample || d.showSample || mineP[p.id]; }); }
  function reviewsOf(pid) { var d = S(); return d.reviews.filter(function (r) { return r.placeId === pid && (!r.sample || d.showSample); }); }
  function avg(pid) { var r = reviewsOf(pid); return { n: r.length, v: r.length ? r.reduce(function (a, x) { return a + x.rating; }, 0) / r.length : 0 }; }
  function mine() { return S().reviews.filter(function (r) { return !r.author; }); }
  function pts() { return S().points.reduce(function (a, x) { return a + x.amt; }, 0); }
  function addPts(label, amt) { S().points.push({ id: PPStore.uid('g'), label: label, amt: amt, date: new Date().toISOString() }); }
  function level() {
    var p = pts(), L = [[0, '새싹'], [30, '단골'], [100, '베테랑'], [300, '마스터']], i = 0; while (i < L.length - 1 && p >= L[i + 1][0]) i++;
    var nx = L[i + 1]; return { lv: i + 1, name: L[i][1], next: nx ? nx[0] - p : 0, pct: nx ? Math.round((p - L[i][0]) / (nx[0] - L[i][0]) * 100) : 100, nextName: nx ? nx[1] : '' };
  }
  function likes(r) { return (r.likes || 0) + (S().likedIds.indexOf(r.id) > -1 ? 1 : 0); }
  function allPhotos(pid) { var o = []; reviewsOf(pid).forEach(function (r) { (r.photos || []).forEach(function (s) { o.push(s); }); }); return o; }
  function tagStats(pid) { var m = {}; reviewsOf(pid).forEach(function (r) { (r.tags || []).forEach(function (t) { m[t] = (m[t] || 0) + 1; }); }); return Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (a, b) { return b[1] - a[1]; }); }
  function pushRecent(id) { var d = S(), r = d.recent.filter(function (x) { return x !== id; }); r.unshift(id); d.recent = r.slice(0, 8); PPStore.save(); }



  /* ---------- 앱 설치(PWA · Windows EXE · Android APK) · 오프라인 ---------- */
  var APP_TERMS = '2026-12-15'; // lib/download-core.js 의 APP_TERMS_VERSION 과 같아야 해요
  var UA = navigator.userAgent, IS_APP = /Electron/.test(UA) || !!window.Capacitor;               // 이미 EXE/APK 안에서 열렸으면 설치 안내를 숨겨요
  var STANDALONE = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true || IS_APP;
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', function () { deferred = null; toast('앱으로 설치했어요.'); });
  var FILES = { exe: 'PAL-place-setup.exe', apk: 'PAL-place.apk' };
  function installSheet() {
    var off = !navigator.onLine;
    openSheet('<h3>PAL플레이스 앱으로 설치</h3><p class="note" style="margin:-8px 0 14px">버튼을 누르면 <a href="/app-terms" target="_blank" rel="noopener" style="color:var(--primary-deep)">앱 이용약관</a>과 <a href="/privacy" target="_blank" rel="noopener" style="color:var(--primary-deep)">개인정보처리방침</a>에 동의한 것으로 봐요.</p>' +
      '<ul class="list inst">' +
      '<li class="card"><div class="row"><div><div class="ttl">설치형 웹앱 (PWA)</div><div class="note">브라우저에서 바로 홈 화면·바탕화면에 추가해요. 비행기 모드에서도 열려요.</div></div><button class="btn" data-act="pwa">' + (STANDALONE ? '앱으로 열림' : '설치') + '</button></div></li>' +
      '<li class="card"><div class="row"><div><div class="ttl">Windows 앱 (EXE)</div><div class="note">PC에 설치해요. 새 버전은 알아서 업데이트돼요.</div></div><button class="btn" id="dl-exe" data-act="dl" data-k="exe" disabled>확인 중…</button></div></li>' +
      '<li class="card"><div class="row"><div><div class="ttl">Android 앱 (APK)</div><div class="note">폰·태블릿에 설치해요. 설치할 때 “출처를 알 수 없는 앱” 허용이 필요해요.</div></div><button class="btn" id="dl-apk" data-act="dl" data-k="apk" disabled>확인 중…</button></div></li></ul>' +
      '<p class="note" id="inst-note">' + (off ? '오프라인이라 EXE·APK는 받을 수 없어요.' : '') + '</p>');
    var set = function (k, t, dis) { var b = $('#dl-' + k); if (b) { b.textContent = t; b.disabled = !!dis; } };
    if (off) { set('exe', '받기', true); set('apk', '받기', true); return; }
    fetch('/api/download?status=pal_apps', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      ['exe', 'apk'].forEach(function (k) { var f = j.files && j.files[FILES[k]]; set(k, f && f.ready ? '받기' : '준비 중', !(f && f.ready)); });
    }).catch(function () { set('exe', '준비 중', true); set('apk', '준비 중', true); });
  }
  function download(k) {
    var note = $('#inst-note'); if (note) note.textContent = '';
    fetch('/api/download?file=' + encodeURIComponent(FILES[k]) + '&consent=' + encodeURIComponent(APP_TERMS), { cache: 'no-store' }).then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.url) throw new Error(j.message || '파일을 받을 수 없어요'); return j; }); }).then(function (j) {
      var a = document.createElement('a'); a.href = j.url; a.rel = 'noopener noreferrer'; document.body.appendChild(a); a.click(); a.remove();
      if (note) note.textContent = (k === 'exe' ? 'Windows 앱' : 'Android 앱') + ' 받기를 시작했어요.';
    }).catch(function (er) { if (note) note.textContent = '받지 못했어요: ' + er.message; });
  }
  function installPwa() {
    if (deferred) { deferred.prompt(); deferred.userChoice.then(function (r) { deferred = null; toast(r && r.outcome === 'accepted' ? '설치했어요.' : '설치를 취소했어요.'); }); return; }
    if (STANDALONE) return toast('이미 앱으로 열려 있어요.');
    toast('주소창의 설치(앱 설치) 아이콘이나 브라우저 메뉴의 “앱 설치/홈 화면에 추가”를 눌러 주세요.');
  }
  // 오프라인 표시 (서비스 워커가 화면을 저장해 두면 비행기 모드에서도 열려요)
  var offBar = document.createElement('div'); offBar.id = 'offbar'; offBar.textContent = '오프라인이에요 · 이 기기에 저장된 내용을 보여드려요'; document.body.appendChild(offBar);
  function netState() { document.documentElement.classList.toggle('offline', !navigator.onLine); }
  window.addEventListener('online', function () { netState(); toast('다시 연결됐어요.'); }); window.addEventListener('offline', netState); netState();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /(^|\.)localhost$/.test(location.hostname))) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {});
    navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.type === 'updated') toast('새 버전을 받았어요. 새로고침하면 적용돼요.'); });
  }

  /* ---------- PAL 통합 로그인 (홈페이지의 /js/pal-sso.js 가 있을 때만. 없으면 /login 링크로) ---------- */
  var AUTH = { user: null };
  var LEGAL = [['/terms', '이용약관'], ['/privacy', '개인정보처리방침'], ['/refund', '요금·환불 정책'], ['/support', '고객지원'], ['/billing', '요금제·크레딧']];
  function acctHtml() {
    var u = AUTH.user;
    if (!u) return '<button class="sbtn pri" data-act="login">로그인</button>';
    var nm = u.displayName || (u.email || '').split('@')[0] || '내 계정';
    return '<a class="acct" href="/account" title="내 PAL 계정"><span class="av">' + esc(nm.charAt(0)) + '</span><span class="an">' + esc(nm) + '</span></a><button class="sbtn" data-act="logout">로그아웃</button>';
  }
  function updateAcct() { var l = document.querySelectorAll('[data-acct]'); for (var i = 0; i < l.length; i++) l[i].innerHTML = acctHtml(); }
  if (window.PalSSO && PalSSO.onChange) PalSSO.onChange(function (u) { AUTH.user = u; updateAcct(); });
  function palLogo(st) { return '<picture><source media="(prefers-color-scheme: dark)" srcset="/brand/pal-logo-white.svg"><img class="pal-logo" src="/brand/pal-logo.svg" alt="PAL"' + (st ? ' style="' + st + '"' : '') + '></picture>'; }
  function footer() {
    return '<footer class="pfoot"><div class="pf-brand"><img class="pf-logo" src="assets/logo.svg" alt="PAL플레이스"><div><b>PAL플레이스</b><span>다녀온 곳을 기록하고, 믿을 수 있는 리뷰를 나누는 PAL의 장소 서비스</span></div></div>' +
      '<nav class="pf-links" aria-label="PAL 안내">' + LEGAL.map(function (l) { return '<a class="sbtn" href="' + l[0] + '">' + l[1] + '</a>'; }).join('') + '<a class="sbtn" href="#/about">PAL플레이스 소개</a>' + (IS_APP ? '' : '<button class="sbtn pri" data-act="install">앱 설치</button>') + '</nav>' +
      '<div class="pf-copy">' + palLogo() + '<span>Copyright © 2026 PAL. All Rights Reserved.</span></div></footer>';
  }

  /* ---------- 공통 조각 ---------- */
  function top(title, back) {
    return '<header class="top">' + (back ? '<button class="icon-btn back" data-act="back" aria-label="뒤로">' + ic('back') + '</button>' : '<img src="assets/logo.svg" alt="">') + '<h1>' + esc(title) + '</h1>' + (back || PC ? '' : '<span class="acctw" data-acct>' + acctHtml() + '</span><button class="icon-btn" data-go="#/settings" aria-label="설정">' + ic('gear') + '</button>') + '</header>';
  }
  function empty(t, s, btn) { return '<div class="empty"><strong>' + t + '</strong>' + s + (btn ? '<div style="margin-top:14px">' + btn + '</div>' : '') + '</div>'; }
  function placeRow(p) {
    var a = avg(p.id), o = openNow(p), ts = tagStats(p.id).slice(0, 2);
    return '<li><a class="card prow" href="#/place/' + p.id + '">' + cover(p, 'sm') + '<div class="pi"><div class="ttl">' + esc(p.name) + '</div><div class="sub">' + esc(p.cat) + ' · ' + esc(p.addr) + '</div>' +
      '<div class="sub">' + (a.n ? stars(a.v) + ' <b>' + a.v.toFixed(1) + '</b> · 리뷰 ' + a.n : '리뷰 없음') + (o ? ' · <span class="' + (o.open ? 'ok' : 'off') + '">' + esc(o.text) + '</span>' : '') + '</div>' +
      (ts.length ? '<div>' + ts.map(function (t) { return '<span class="tag">' + esc(t[0]) + '</span>'; }).join('') + '</div>' : '') + '</div></a></li>';
  }
  function mapHtml(vs, tall) {
    var pins = '';
    vs.forEach(function (v) { var p = place(v.placeId); if (!p) return; var h = hash(p.id); pins += '<div class="pin" style="left:' + (10 + h % 80) + '%;top:' + (30 + (h >> 8) % 55) + '%"><b></b>' + esc(p.name) + '</div>'; });
    return '<div class="map' + (tall ? ' tall' : '') + '"><svg viewBox="0 0 400 150" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="var(--accent)" stroke-width="1.2" opacity=".7"><path d="M0 40C80 10 140 70 220 35S340 20 400 45"/><path d="M0 70C90 45 150 100 230 70S340 55 400 80"/><path d="M0 100C70 80 150 130 240 100S350 90 400 112"/></g><path d="M-10 130C90 90 160 150 400 20" stroke="var(--accent-pink)" stroke-width="9" fill="none" opacity=".8"/></svg>' + pins + '<span class="cp">© PAL플레이스 (샘플 지도)</span></div>';
  }
  function visitRow(v) {
    var p = place(v.placeId) || { name: '(삭제된 장소)' }, done = S().reviews.some(function (r) { return r.visitId === v.id; }), fut = dayDiff(v.date) > 0;
    return '<li class="card"><div class="row"><div class="ttl">' + esc(p.name) + (v.verified ? ' <span class="badge">인증</span>' : '') + '</div>' +
      (fut ? '<span class="badge">예정</span>' : done ? '<span class="badge">리뷰 완료</span>' : '<button class="link" data-act="write" data-visit="' + v.id + '">' + ic('edit') + ' 리뷰 쓰기</button>') + '</div>' +
      '<div class="meta"><span>' + when(v.date) + ' · ' + esc(v.type) + '</span><span><b>' + won(v.amount) + '</b> <button class="link" data-act="delvisit" data-id="' + v.id + '" aria-label="기록 삭제">삭제</button></span></div></li>';
  }
  function reviewCard(r, opt) {
    opt = opt || {}; var p = place(r.placeId) || { name: '(삭제된 장소)' }, my = !r.author, lk = S().likedIds.indexOf(r.id) > -1;
    return '<li class="card rv"><div class="row"><div class="who"><span class="av">' + esc((r.author || S().profile.name).charAt(0)) + '</span><div><b>' + esc(r.author || S().profile.name) + '</b>' + (r.sample ? ' <span class="note">샘플</span>' : '') + '<div class="note">' + when(r.date) + '</div></div></div>' + (r.verified ? '<span class="badge">방문 인증</span>' : '') + '</div>' +
      (opt.place ? '<a class="link pl" href="#/place/' + esc(r.placeId) + '">' + ic('pin') + esc(p.name) + '</a>' : '') + '<div>' + stars(r.rating) + '</div>' +
      '<p class="tx">' + esc(r.text) + '</p>' + (r.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') +
      (r.photos && r.photos.length ? '<div class="photos">' + r.photos.map(function (s) { return '<img loading="lazy" alt="" src="' + esc(s) + '">'; }).join('') + '</div>' : '') +
      '<div class="rfoot">' + (my ? '<span class="note">공감 ' + likes(r) + '</span><span><button class="link" data-go="#/write?edit=' + r.id + '">수정</button> <button class="link" data-act="delreview" data-id="' + r.id + '">삭제</button></span>' : '<button class="like' + (lk ? ' on' : '') + '" data-act="like" data-id="' + r.id + '">♥ 도움돼요 ' + likes(r) + '</button>') + '</div></li>';
  }

  /* ---------- 화면 ---------- */
  var views = {};
  views.home = function () {
    var d = S(), f = d.fav, lv = level(), vs = d.visits.slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); }), my = mine();
    var photos = my.reduce(function (a, r) { return a + (r.photos || []).length; }, 0), likesN = my.reduce(function (a, r) { return a + likes(r); }, 0);
    var hot = d.reviews.filter(function (r) { return r.author && (d.showSample || !r.sample); }).sort(function (a, b) { return likes(b) - likes(a); }).slice(0, 3);
    var rec = vis().filter(function (p) { return !d.visits.some(function (v) { return v.placeId === p.id; }); }).sort(function (a, b) { return avg(b.id).v * Math.log(2 + avg(b.id).n) - avg(a.id).v * Math.log(2 + avg(a.id).n); }).slice(0, 4);
    var recent = d.recent.map(place).filter(Boolean).slice(0, 4);
    var main = top(PC ? 'MY플레이스' : 'PAL플레이스') +
      '<section class="profile"><button class="avatar" data-act="avatar" aria-label="프로필 사진 변경">' + (d.profile.avatar ? '<img alt="" src="' + esc(d.profile.avatar) + '">' : esc(d.profile.name.charAt(0))) + '<span class="ed">' + ic('edit') + '</span></button>' +
      '<div class="pn"><div class="nm">' + esc(d.profile.name) + ' <span class="badge">Lv.' + lv.lv + ' ' + lv.name + '</span></div><div class="note">포인트 ' + pts().toLocaleString() + 'P' + (lv.next ? ' · ' + lv.nextName + '까지 ' + lv.next + 'P' : ' · 최고 등급') + '</div><div class="bar"><i style="width:' + lv.pct + '%"></i></div></div><button class="pill-btn" data-act="rename">이름 변경</button></section>' +
      '<nav class="quick">' + [['cal', '예약', '#/visits/예약'], ['order', '주문', '#/visits/주문'], ['edit', '내 리뷰', '#/reviews'], ['star', '저장', '#/saved'], ['coupon', '쿠폰/멤버십', '#/coupons']].map(function (q) { return '<button data-go="' + q[2] + '">' + ic(q[0]) + q[1] + '</button>'; }).join('') + '</nav>' +
      '<a class="promo" href="#/tag"><div><b>인증태그 바로 적립</b><span>매장 인증태그로 방문을 인증하고<br>포인트도 받으세요</span><em>인증태그 참여 ›</em></div><div class="pe">🏷️</div></a>' +
      '<section class="sec stats"><div><b>' + my.length + '</b>리뷰</div><div><b>' + photos + '</b>사진</div><div><b>' + likesN + '</b>받은 공감</div><div><b>' + d.visits.length + '</b>방문</div></section>' +
      '<section class="sec"><h2><a href="#/timeline">내 타임라인 ' + ic('next') + '</a></h2>' + mapHtml(vs.slice(0, 4)) +
      (vs.length ? '<ul class="list" style="margin-top:14px">' + vs.slice(0, 3).map(visitRow).join('') + '</ul><p style="text-align:center;margin:12px 0 0"><button class="btn soft" data-act="visit">+ 방문 기록 추가</button></p>' : empty('아직 방문한 곳이 없습니다.', '기록을 추가해 <b>나만의 지도</b>를 만들어 보세요!', '<button class="btn soft" data-act="visit">체크인 ' + ic('next') + '</button>')) + '</section>' +
      '<section class="sec"><h2>이번 주 HOT 리뷰 <a class="link" href="#/explore">장소 더 보기 ›</a></h2><ul class="list cols">' + hot.map(function (r) { return reviewCard(r, { place: true }); }).join('') + '</ul></section>' +
      (rec.length ? '<section class="sec"><h2>가보지 않은 인기 장소</h2><ul class="list cols">' + rec.map(placeRow).join('') + '</ul></section>' : '');
    var side = '<section class="sec"><h2>장소 즐겨찾기</h2><div class="favs">' + [['home', '집', 'home'], ['school', '학교', 'pin'], ['often', '자주 가는 곳', 'bookmark']].map(function (x) { var p = f[x[0]] && place(f[x[0]]); return '<button class="fav" data-act="setfav" data-k="' + x[0] + '"><b>' + ic(x[2]) + x[1] + '</b><small>' + (p ? esc(p.name) : '등록하기') + '</small></button>'; }).join('') + '</div></section>' +
      '<section class="sec"><h2>최근 본 장소</h2>' + (recent.length ? '<ul class="list">' + recent.map(placeRow).join('') + '</ul>' : '<p class="note">장소를 보면 여기에 쌓여요.</p>') + '</section>' +
      '<section class="sec only-m"><h2>MY플레이스 메뉴</h2><ul class="menu">' + [['#/timeline', '내 타임라인'], ['#/tag', '인증태그 참여'], ['#/help', '리뷰 문의사항'], ['#/about', 'PAL플레이스 소개'], ['#/settings', '설정']].map(function (m) { return '<li><a href="' + m[0] + '">' + m[1] + ic('next') + '</a></li>'; }).join('') + '</ul></section>';
    return '<div class="hg"><div class="hg-main">' + main + '</div><div class="hg-side">' + side + '</div></div><button class="btn fab" data-act="write">' + ic('edit') + ' 리뷰 쓰기</button>';
  };
  views.explore = function (arg, Q) {
    var q = (Q.get('q') || '').trim(), cat = Q.get('cat') || '', sort = Q.get('sort') || 'pop';
    var l = vis().filter(function (p) { return (!cat || p.cat === cat) && (!q || (p.name + p.cat + p.addr + p.desc).indexOf(q) > -1); });
    var key = { pop: function (p) { return -avg(p.id).n; }, rating: function (p) { return -avg(p.id).v; }, name: function (p) { return p.name; } }[sort] || function () { return 0; };
    l.sort(function (a, b) { var x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0; });
    var href = function (o) { var p = new URLSearchParams({ q: q, cat: cat, sort: sort }); Object.keys(o).forEach(function (k) { p.set(k, o[k]); }); ['q', 'cat'].forEach(function (k) { if (!p.get(k)) p.delete(k); }); return '#/explore?' + p.toString(); };
    return top('장소', true) + '<div class="page"><form class="search" data-form="search">' + ic('search') + '<input id="q" name="q" value="' + esc(q) + '" placeholder="장소 이름·종류·주소" autocomplete="off"><button class="btn" style="padding:8px 16px">검색</button></form>' +
      '<div class="cats"><a class="chip' + (!cat ? ' on' : '') + '" data-keep href="' + href({ cat: '' }) + '">전체</a>' + PPCATS.map(function (c) { return '<a class="chip' + (cat === c[0] ? ' on' : '') + '" data-keep href="' + href({ cat: c[0] }) + '">' + c[1] + ' ' + c[0] + '</a>'; }).join('') + '</div>' +
      '<div class="row" style="margin:12px 0"><span class="note">' + l.length + '곳</span><span>' + [['pop', '인기순'], ['rating', '평점순'], ['name', '이름순']].map(function (s) { return '<a class="sortb' + (sort === s[0] ? ' on' : '') + '" data-keep href="' + href({ sort: s[0] }) + '">' + s[1] + '</a>'; }).join('') + '</span></div>' +
      (l.length ? '<ul class="list cols">' + l.map(placeRow).join('') + '</ul>' : empty('검색 결과가 없어요.', '장소를 직접 추가해 보세요.')) + '<button class="btn soft block" style="margin-top:16px" data-act="addplace">+ 장소 직접 추가</button></div>';
  };
  views.place = function (id, Q) {
    var p = place(id); if (!p) return top('장소', true) + empty('장소를 찾을 수 없어요.', '', '<a class="btn" href="#/explore">장소 찾기</a>');
    pushRecent(id);
    var tab = Q.get('tab') || 'home', a = avg(id), o = openNow(p), saved = S().lists.some(function (x) { return x.ids.indexOf(id) > -1; }), rs = reviewsOf(id), tg = tagStats(id), ph = allPhotos(id);
    var tabs = [['home', '홈'], ['menu', '메뉴'], ['review', '리뷰 ' + a.n], ['photo', '사진 ' + ph.length], ['info', '정보']];
    var body = '';
    if (tab === 'home') body = (p.desc ? '<p class="desc">' + esc(p.desc) + '</p>' : '') +
      (tg.length ? '<h3>방문자 리뷰 키워드</h3><div class="kw">' + tg.slice(0, 5).map(function (t) { return '<div><span>' + esc(t[0]) + '</span><i style="width:' + Math.round(t[1] / tg[0][1] * 100) + '%"></i><b>' + t[1] + '</b></div>'; }).join('') + '</div>' : '') +
      (p.menu.length ? '<h3>대표 메뉴</h3><ul class="menu pm">' + p.menu.slice(0, 3).map(function (m) { return '<li><span>' + esc(m[0]) + '</span><b>' + won(m[1]) + '</b></li>'; }).join('') + '</ul>' : '') +
      '<h3>대표 리뷰</h3>' + (rs.length ? '<ul class="list">' + rs.slice().sort(function (x, y) { return likes(y) - likes(x); }).slice(0, 2).map(function (r) { return reviewCard(r); }).join('') + '</ul>' : '<p class="note">첫 리뷰를 남겨 주세요.</p>');
    if (tab === 'menu') body = p.menu.length ? '<ul class="menu pm">' + p.menu.map(function (m) { return '<li><span>' + esc(m[0]) + '</span><b>' + won(m[1]) + '</b></li>'; }).join('') + '</ul>' : '<p class="note">등록된 메뉴가 없어요.</p>';
    if (tab === 'review') {
      var rf = Q.get('f') || '', rsort = Q.get('s') || 'new', l = rs.filter(function (r) { return rf === 'v' ? r.verified : rf === 'p' ? (r.photos || []).length : true; });
      l.sort(function (x, y) { return rsort === 'like' ? likes(y) - likes(x) : rsort === 'hi' ? y.rating - x.rating : rsort === 'lo' ? x.rating - y.rating : new Date(y.date) - new Date(x.date); });
      var hr = function (k, v) { var q = new URLSearchParams(Q); q.set('tab', 'review'); v ? q.set(k, v) : q.delete(k); return '#/place/' + id + '?' + q.toString(); };
      body = '<div class="row" style="margin-bottom:10px"><span>' + [['', '전체'], ['v', '인증만'], ['p', '사진만']].map(function (x) { return '<a class="chip' + (rf === x[0] ? ' on' : '') + '" data-keep href="' + hr('f', x[0]) + '">' + x[1] + '</a>'; }).join(' ') + '</span></div><div class="row" style="margin-bottom:10px">' + [['new', '최신순'], ['like', '공감순'], ['hi', '별점 높은순'], ['lo', '별점 낮은순']].map(function (x) { return '<a class="sortb' + (rsort === x[0] ? ' on' : '') + '" data-keep href="' + hr('s', x[0]) + '">' + x[1] + '</a>'; }).join('') + '</div>' +
        (l.length ? '<ul class="list">' + l.map(function (r) { return reviewCard(r); }).join('') + '</ul>' : '<p class="note">조건에 맞는 리뷰가 없어요.</p>');
    }
    if (tab === 'photo') body = ph.length ? '<div class="pgrid">' + ph.map(function (s) { return '<img loading="lazy" alt="" src="' + esc(s) + '">'; }).join('') + '</div>' : '<p class="note">리뷰에 올라온 사진이 아직 없어요.</p>';
    if (tab === 'info') body = '<ul class="menu info"><li><span>주소</span><b>' + esc(p.addr) + '</b></li><li><span>전화</span><b>' + (p.phone ? '<a href="tel:' + esc(p.phone) + '">' + esc(p.phone) + '</a>' : '-') + '</b></li><li><span>영업시간</span><b>' + (p.hours ? esc(p.hours.o + ' ~ ' + p.hours.c) : '-') + '</b></li><li><span>휴무</span><b>' + (p.hours && p.hours.off.length ? p.hours.off.map(function (d) { return '일월화수목금토'[d]; }).join('·') + '요일' : '연중무휴') + '</b></li></ul><p class="note">샘플 장소의 정보는 실제와 달라요.</p>';
    return top(p.name, true) + '<div class="page pd">' + cover(p, 'hero') + '<h2 class="pt">' + esc(p.name) + '</h2><div class="sub">' + esc(p.cat) + ' · ' + esc(p.addr) + '</div>' +
      '<div class="sub" style="margin:6px 0">' + (a.n ? stars(a.v) + ' <b>' + a.v.toFixed(1) + '</b> <span class="note">(' + a.n + ')</span>' : '<span class="note">아직 리뷰가 없어요</span>') + (o ? ' · <span class="' + (o.open ? 'ok' : 'off') + '">' + esc(o.text) + '</span>' : '') + '</div>' +
      '<div class="acts"><button class="btn" data-act="write" data-place="' + id + '">' + ic('edit') + ' 리뷰 쓰기</button><button class="btn soft" data-act="save" data-id="' + id + '">' + (saved ? '★ 저장됨' : '☆ 저장') + '</button><button class="btn soft" data-act="visit" data-place="' + id + '">체크인</button><button class="btn soft" data-act="share">공유</button><a class="btn soft" target="_blank" rel="noopener" href="https://map.naver.com/p/search/' + encodeURIComponent(p.name) + '">길찾기</a></div>' +
      '<div class="tabs">' + tabs.map(function (t) { return '<a class="' + (tab === t[0] ? 'on' : '') + '" data-keep href="#/place/' + id + '?tab=' + t[0] + '">' + t[1] + '</a>'; }).join('') + '</div>' + body + '</div>';
  };
  views.reviews = function (arg, Q) {
    var f = Q.get('f') || '', l = mine().filter(function (r) { return f === 'p' ? (r.photos || []).length : f === 'v' ? r.verified : true; }).reverse(), my = mine();
    return top('내 리뷰', true) + '<div class="page"><section class="sec stats flat"><div><b>' + my.length + '</b>리뷰</div><div><b>' + my.reduce(function (a, r) { return a + (r.photos || []).length; }, 0) + '</b>사진</div><div><b>' + my.reduce(function (a, r) { return a + likes(r); }, 0) + '</b>받은 공감</div></section>' +
      '<div class="cats">' + [['', '전체'], ['p', '사진 리뷰'], ['v', '인증 리뷰']].map(function (x) { return '<a class="chip' + (f === x[0] ? ' on' : '') + '" data-keep href="#/reviews' + (x[0] ? '?f=' + x[0] : '') + '">' + x[1] + '</a>'; }).join('') + '</div>' +
      (l.length ? '<ul class="list cols" style="margin-top:12px">' + l.map(function (r) { return reviewCard(r, { place: true }); }).join('') + '</ul>' : empty('작성한 리뷰가 없어요.', '다녀온 곳의 리뷰를 써 보세요!', '<button class="btn" data-act="write">리뷰 쓰기</button>')) + '</div>';
  };
  views.saved = function (arg, Q) {
    var d = S(), lid = Q.get('l') || d.lists[0].id, cur = d.lists.filter(function (x) { return x.id === lid; })[0] || d.lists[0], l = cur.ids.map(place).filter(Boolean);
    return top('저장', true) + '<div class="page"><div class="cats">' + d.lists.map(function (x) { return '<a class="chip' + (x.id === cur.id ? ' on' : '') + '" data-keep href="#/saved?l=' + x.id + '">' + esc(x.name) + ' ' + x.ids.length + '</a>'; }).join('') + '<button class="chip" data-act="newlist">+ 새 리스트</button></div>' +
      (cur.id !== 'l1' ? '<p style="text-align:right;margin:6px 0"><button class="link" data-act="dellist" data-id="' + cur.id + '">리스트 삭제</button></p>' : '') +
      (l.length ? '<ul class="list cols" style="margin-top:12px">' + l.map(function (p) { return '<li class="rm">' + placeRow(p).replace(/^<li>|<\/li>$/g, '') + '<button class="x2" data-act="unsave" data-l="' + cur.id + '" data-id="' + p.id + '" aria-label="저장 해제">✕</button></li>'; }).join('') + '</ul>' : empty('저장한 장소가 없어요.', '장소 상세에서 ☆ 저장을 눌러 보세요.', '<a class="btn" href="#/explore">장소 찾기</a>')) + '</div>';
  };
  views.visits = function (type) {
    type = decodeURIComponent(type || '예약'); var l = S().visits.filter(function (v) { return v.type === type; }).sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    return top(type + ' 내역', true) + '<div class="page">' + (l.length ? '<ul class="list cols">' + l.map(visitRow).join('') + '</ul>' : empty(type + ' 내역이 없어요.', '아래 버튼으로 기록을 추가해 보세요.')) + '<button class="btn block" style="margin-top:16px" data-act="visit" data-type="' + esc(type) + '">+ ' + esc(type) + ' 추가</button></div>';
  };
  views.timeline = function (arg, Q) {
    var t = Q.get('t') || '', vs = S().visits.filter(function (v) { return !t || v.type === t; }).sort(function (a, b) { return new Date(b.date) - new Date(a.date); }), g = {};
    vs.forEach(function (v) { var d = new Date(v.date), k = d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월'; (g[k] = g[k] || []).push(v); });
    return top('내 타임라인', true) + '<div class="page">' + mapHtml(vs.slice(0, 8), true) + '<div class="cats" style="margin-top:12px">' + [['', '전체']].concat(VT.map(function (x) { return [x, x]; })).map(function (x) { return '<a class="chip' + (t === x[0] ? ' on' : '') + '" data-keep href="#/timeline' + (x[0] ? '?t=' + x[0] : '') + '">' + x[1] + '</a>'; }).join('') + '</div>' +
      (vs.length ? Object.keys(g).map(function (k) { return '<h3 class="mh">' + k + ' <span class="note">' + g[k].length + '곳</span></h3><ul class="list cols">' + g[k].map(visitRow).join('') + '</ul>'; }).join('') : empty('아직 방문한 곳이 없습니다.', '기록을 추가해 <b>나만의 지도</b>를 만들어 보세요!', '<button class="btn soft" data-act="visit">체크인</button>')) + '</div>';
  };
  views.coupons = function () {
    var d = S(), lv = level();
    return top('쿠폰/멤버십', true) + '<div class="page"><section class="card mem"><div class="row"><div><div class="note">PAL플레이스 멤버십</div><div class="ttl">Lv.' + lv.lv + ' ' + lv.name + '</div></div><div class="ttl">' + pts().toLocaleString() + 'P</div></div><div class="bar"><i style="width:' + lv.pct + '%"></i></div><div class="note" style="margin-top:6px">' + (lv.next ? lv.nextName + '까지 ' + lv.next + 'P 남았어요' : '최고 등급이에요') + '</div></section>' +
      '<section class="card plan"><div class="row"><div><div class="ttl">PAL 요금제 · 크레딧</div><div class="note">PAL 계정 하나로 모든 PAL 서비스에서 같은 요금제와 크레딧을 써요.</div></div></div><div class="pf-links" style="margin-top:12px"><a class="sbtn pri" href="/billing">요금제 보기</a><a class="sbtn" href="/refund">요금·환불 정책</a></div><p class="note" style="margin:10px 0 0">💡 크레딧을 PAL플레이스의 어디에 쓸 수 있게 할지는 아직 정해지는 중이에요. 정해지면 이곳에 알려 드릴게요.</p></section>' +
      '<form class="search" data-form="coupon" style="margin:14px 0">' + ic('coupon') + '<input id="cc" placeholder="쿠폰 코드 입력 (예: PAL-WELCOME)" autocomplete="off"><button class="btn" style="padding:8px 16px">등록</button></form>' +
      (d.coupons.length ? '<ul class="list cols">' + d.coupons.map(function (c) { var ex = dayDiff(c.exp); return '<li class="card cp' + (c.used || ex < 0 ? ' dim' : '') + '"><div class="row"><div><div class="ttl">' + esc(c.name) + '</div><div class="note">' + esc(c.desc) + '</div></div><button class="btn soft" data-act="usecoupon" data-id="' + c.id + '"' + (c.used || ex < 0 ? ' disabled' : '') + '>' + (c.used ? '사용 완료' : ex < 0 ? '기간 만료' : '사용') + '</button></div><div class="meta"><span>~ ' + new Date(c.exp).toISOString().slice(0, 10) + (ex >= 0 ? ' (D-' + ex + ')' : '') + '</span></div></li>'; }).join('') + '</ul>' : empty('쿠폰이 없어요.', '')) +
      '<h3 class="mh">포인트 내역</h3><ul class="menu pm">' + d.points.slice().reverse().slice(0, 12).map(function (g) { return '<li><span>' + esc(g.label) + ' <span class="note">' + when(g.date) + '</span></span><b>+' + g.amt + 'P</b></li>'; }).join('') + '</ul></div>';
  };
  views.tag = function () {
    var d = S();
    return top('인증태그', true) + '<div class="page"><div class="promo static"><div><b>인증태그 바로 적립</b><span>매장에 비치된 인증태그로 방문을 인증하면<br>포인트(+50P)와 방문 기록이 쌓여요.</span></div><div class="pe">🏷️</div></div>' +
      '<form class="search" data-form="tag" style="margin:14px 0">' + ic('receipt') + '<input id="tc" placeholder="인증태그 코드 입력" autocomplete="off"><button class="btn" style="padding:8px 16px">인증</button></form>' +
      '<p class="note">NFC·QR 스캔은 앱 버전에서 지원할 예정이에요. 초안에서는 체험용 코드를 입력해 보세요.</p><h3 class="mh">체험용 코드</h3><ul class="menu pm">' + vis().slice(0, 6).map(function (p) { return '<li><span>' + esc(p.name) + '</span><b>PAL-' + p.id.toUpperCase() + '</b></li>'; }).join('') + '</ul></div>';
  };
  views.help = function () {
    var d = S();
    return top('리뷰 문의사항', true) + '<div class="page"><h3>자주 묻는 질문</h3><div class="faq">' + FAQ.map(function (f) { return '<details><summary>' + esc(f[0]) + '</summary><p>' + esc(f[1]) + '</p></details>'; }).join('') + '</div>' +
      '<h3 class="mh">문의하기</h3><form data-form="inquiry"><div class="field"><label>제목</label><input id="it" maxlength="60" required></div><div class="field"><label>내용</label><textarea id="ib" maxlength="1000" required></textarea></div><button class="btn block">문의 접수</button></form>' +
      '<p class="note">초안에서는 이 기기에만 저장돼요. 서비스 문의는 <a href="/support" style="color:var(--primary-deep)">PAL 고객지원</a>을 이용해 주세요.</p>' +
      (d.inquiries.length ? '<h3 class="mh">내 문의</h3><ul class="list">' + d.inquiries.slice().reverse().map(function (q) { return '<li class="card"><b>' + esc(q.title) + '</b> <span class="badge">접수됨</span><p class="tx">' + esc(q.body) + '</p><div class="note">' + when(q.date) + '</div></li>'; }).join('') + '</ul>' : '') + '</div>';
  };
  views.settings = function () {
    var d = S();
    return top('설정', true) + '<div class="page"><ul class="list">' +
      (IS_APP ? '' : '<li class="card"><div class="row"><div><b>앱으로 설치</b><div class="note">PWA · Windows(EXE) · Android(APK). 비행기 모드에서도 열려요.</div></div><button class="btn" data-act="install">설치</button></div></li>') +
      '<li class="card"><b>PAL 계정</b><p class="note">PAL 통합 로그인 하나로 모든 PAL 서비스를 써요.</p><div class="acctw" data-acct>' + acctHtml() + '</div><div class="pf-links" style="margin-top:10px"><a class="sbtn" href="/account">내 계정</a><a class="sbtn" href="/billing">요금제·크레딧</a></div></li>' +
      '<li class="card"><b>프로필</b><div style="display:flex;gap:8px;margin-top:10px"><button class="btn soft" data-act="rename">이름 변경</button><button class="btn soft" data-act="avatar">사진 변경</button></div></li>' +
      '<li class="card"><div class="row"><div><b>샘플 데이터 보기</b><div class="note">샘플 장소 16곳·리뷰 15개. 끄면 내가 만든 것만 보여요.</div></div><button class="chip' + (d.showSample ? ' on' : '') + '" data-act="sample">' + (d.showSample ? '켜짐' : '꺼짐') + '</button></div></li>' +
      '<li class="card"><b>데이터</b><p class="note">초안에서는 이 기기 브라우저에만 저장돼요.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn soft" data-act="export">내보내기(JSON)</button><button class="btn soft" data-act="import">가져오기</button><button class="btn soft" data-act="reset" style="color:var(--danger)">전체 초기화</button></div></li>' +
      '<li class="card"><b>PAL플레이스 초안 v0.4</b><p class="note">' + (PC ? 'PC 화면' : '모바일 화면') + (STANDALONE ? ' · 앱으로 실행 중' : '') + ' · ' + (navigator.onLine ? '온라인' : '오프라인(저장된 내용)') + '</p></li></ul></div>';
  };

  views.about = function () {
    return top('PAL플레이스 소개', true) + '<div class="page about"><div class="ab-hero"><img src="assets/logo.svg" alt="PAL플레이스 로고"><h2>PAL플레이스</h2><p>다녀온 곳을 기록하고,<br>믿을 수 있는 리뷰를 나누는 <b>PAL의 장소 서비스</b>예요.</p></div>' +
      '<ul class="ab-feat">' + [['🗺️', '내 타임라인', '다녀온 곳이 나만의 지도에 차곡차곡 쌓여요.'], ['✍️', '리뷰 · 사진', '별점·키워드·사진으로 경험을 남기고 공감을 받아요.'], ['🏷️', '방문 인증', '인증태그·영수증·결제내역으로 믿을 수 있는 리뷰를 만들어요.'], ['📅', '예약 · 주문 · 쿠폰', '예약·주문 내역과 쿠폰·포인트를 한곳에서 봐요.']].map(function (f) { return '<li><span>' + f[0] + '</span><div><b>' + f[1] + '</b><div class="note">' + f[2] + '</div></div></li>'; }).join('') + '</ul>' +
      '<div class="card" style="margin-top:16px"><div class="row"><div><div class="note">PAL플레이스는</div><div class="ttl">' + palLogo('height:22px') + ' 통합 계정으로 이용해요</div></div></div><p class="note">로그인 한 번으로 PAL의 다른 서비스와 같은 계정·요금제·크레딧을 써요.</p></div>' +
      '<p class="note">이 서비스는 초안(v0.4)이에요. 샘플 데이터가 포함돼 있고, 계속 발전하고 있어요.</p></div>';
  };
  var draft = null;
  views.write = function (arg, Q) {
    var d = S(), ed = Q.get('edit'), key = Q.toString();
    if (!draft || draft.key !== key) {
      draft = { key: key, placeId: Q.get('place') || '', visitId: Q.get('visit') || '', verified: Q.get('v') === '1', rating: 0, text: '', tags: [], photos: [], editId: '' };
      var r = ed && d.reviews.filter(function (x) { return x.id === ed && !x.author; })[0]; if (r) draft = { key: key, placeId: r.placeId, visitId: r.visitId || '', verified: r.verified, rating: r.rating, text: r.text, tags: r.tags.slice(), photos: r.photos.slice(), editId: r.id };
    }
    if (draft.visitId) { var v = d.visits.filter(function (x) { return x.id === draft.visitId; })[0]; if (v) { draft.placeId = v.placeId; draft.verified = true; } }
    return top(draft.editId ? '리뷰 수정' : '리뷰 쓰기', true) + '<form class="page wf" data-form="review">' +
      '<div class="field"><label>장소</label><select id="rp"><option value="">장소를 선택하세요</option>' + vis().map(function (p) { return '<option value="' + p.id + '"' + (p.id === draft.placeId ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>별점</label><div class="starpick">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-star="' + n + '" class="' + (n <= draft.rating ? 'on' : '') + '" aria-label="' + n + '점">★</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label>어땠나요?</label><div class="chips">' + TAGS.map(function (t) { return '<button type="button" class="chip ' + (draft.tags.indexOf(t) > -1 ? 'on' : '') + '" data-tag="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label for="rt">리뷰</label><textarea id="rt" maxlength="1000" placeholder="다녀온 곳의 경험을 적어 주세요.">' + esc(draft.text) + '</textarea></div>' +
      '<div class="field"><label>사진 (최대 5장)</label><input type="file" id="ph" accept="image/*" multiple><div class="thumbs">' + draft.photos.map(function (s, i) { return '<div><img alt="" src="' + esc(s) + '"><button type="button" data-delphoto="' + i + '" aria-label="사진 삭제">✕</button></div>'; }).join('') + '</div></div>' +
      (draft.verified ? '<p class="note">✔ 방문 인증이 표시돼요 (초안: 자동 검증 전 단계).</p>' : '') + '<button class="btn block">' + (draft.editId ? '수정 완료' : '리뷰 등록') + '</button></form>';
  };

  /* ---------- 레이아웃(셸) ---------- */
  var MENU = [['home', '#/', '홈', 'home'], ['explore', '#/explore', '장소 찾기', 'search'], ['timeline', '#/timeline', '내 타임라인', 'pin'], ['visits/예약', '#/visits/예약', '예약', 'cal'], ['visits/주문', '#/visits/주문', '주문', 'order'], ['reviews', '#/reviews', '내 리뷰', 'edit'], ['saved', '#/saved', '저장', 'star'], ['coupons', '#/coupons', '쿠폰/멤버십', 'coupon'], ['tag', '#/tag', '인증태그', 'receipt'], ['help', '#/help', '리뷰 문의사항', 'user'], ['about', '#/about', 'PAL플레이스 소개', 'pin'], ['settings', '#/settings', '설정', 'gear']];
  function shell(inner, name, arg) {
    var cur = name === 'visits' ? 'visits/' + decodeURIComponent(arg || '') : name === 'place' ? 'explore' : name === 'write' ? 'reviews' : name;
    if (!PC) {
      var tab = { home: 'home', explore: 'explore', place: 'explore', saved: 'saved' }[name] || 'me';
      $('#nav').innerHTML = [['home', '홈', 'home', '#/'], ['explore', '장소', 'search', '#/explore'], ['saved', '저장', 'bookmark', '#/saved'], ['me', '내 리뷰', 'user', '#/reviews']].map(function (t) { return '<button class="' + (t[0] === tab ? 'on' : '') + '" data-go="' + t[3] + '">' + ic(t[2]) + t[1] + '</button>'; }).join('');
      return inner + footer();
    }
    return '<header class="pc-top"><a class="brand" href="#/"><img src="assets/logo.svg" alt="">PAL플레이스</a><a class="bypal" href="/" title="PAL 홈페이지">' + palLogo() + '</a><form class="pc-search" data-form="gsearch">' + ic('search') + '<input id="gq" placeholder="장소, 음식, 지역 검색" autocomplete="off"></form><span class="acctw" data-acct>' + acctHtml() + '</span><button class="btn" data-act="write">' + ic('edit') + ' 리뷰 쓰기</button></header>' +
      '<div class="pc-body"><aside class="pc-side"><div class="mt">MY플레이스</div><ul>' + MENU.map(function (m) { return '<li><a class="' + (cur === m[0] ? 'on' : '') + '" href="' + m[1] + '">' + ic(m[3]) + m[2] + '</a></li>'; }).join('') + '</ul></aside><main class="pc-main">' + inner + footer() + '</main></div>';
  }

  /* ---------- 시트(팝업) ---------- */
  function openSheet(html) { sheet.innerHTML = '<div style="display:flex"><button class="icon-btn x" data-act="close" aria-label="닫기">' + ic('x') + '</button></div>' + html; scrim.classList.add('on'); }
  function closeSheet() { scrim.classList.remove('on'); sheet.innerHTML = ''; sheet._pick = null; }
  function writeSheet() {
    var d = S(), rv = d.visits.slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); }).filter(function (v) { return dayDiff(v.date) <= 0; }).slice(0, 4);
    openSheet('<h3>다녀온 곳의<br>리뷰를 써 보세요!</h3><div class="grid4">' + [['receipt', '영수증', 'receipt', 1], ['card', '결제내역', 'pay', 1], ['photo', '사진/영상', 'photo', 0], ['pin', '장소검색', 'search', 0]].map(function (t) { return '<button class="tile" data-act="wt" data-k="' + t[2] + '">' + (t[3] ? '<span class="badge">인증</span>' : '') + ic(t[0]) + t[1] + '</button>'; }).join('') + '</div>' +
      '<button class="wide" data-act="clip"><span><b style="font-size:19px"><span style="color:var(--primary)">클립</span> 만들기</b><small>경험을 클립으로 생생하게 담아보세요. (준비 중)</small></span>' + ic('clip') + '</button>' +
      '<h3 style="margin-top:28px">최근 방문 내역</h3>' + (rv.length ? '<ul class="list">' + rv.map(visitRow).join('') + '</ul>' : '<p class="note">아직 방문 기록이 없어요.</p>'));
  }
  function pickPlaceSheet(title, cb) {
    var render = function (q) {
      var l = vis().filter(function (p) { return !q || (p.name + p.cat + p.addr).indexOf(q) > -1; });
      $('#pl').innerHTML = l.map(function (p) { return '<li><button class="card" style="width:100%;text-align:left" data-pick="' + p.id + '"><b>' + esc(p.emoji || '📍') + ' ' + esc(p.name) + '</b> <span class="note">' + esc(p.cat) + '</span></button></li>'; }).join('') || '<p class="note">검색 결과가 없어요.</p>';
    };
    openSheet('<h3>' + title + '</h3><div class="search">' + ic('search') + '<input id="pq" placeholder="장소 검색"></div><ul class="list" id="pl" style="margin-top:14px"></ul><button class="btn soft block" style="margin-top:14px" data-act="addplace">+ 장소 직접 추가</button>');
    render(''); $('#pq').addEventListener('input', function (e) { render(e.target.value.trim()); }); sheet._pick = cb;
  }
  function visitSheet(pid, type) {
    var go = function (id) {
      openSheet('<h3>방문 기록 추가</h3><form data-form="visit"><input type="hidden" id="vp" value="' + id + '"><p><b>' + esc(place(id).name) + '</b></p><div class="field"><label>종류</label><select id="vt">' + VT.map(function (t) { return '<option' + (t === type ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>날짜 (예약은 미래 날짜도 가능)</label><input type="date" id="vd" value="' + new Date().toISOString().slice(0, 10) + '"></div><div class="field"><label>금액(원)</label><input type="number" id="va" min="0" value="0"></div><button class="btn block">저장</button></form>');
    };
    if (pid) go(pid); else pickPlaceSheet('어디에 다녀왔나요?', go);
  }
  function listSheet(pid) {
    var d = S();
    openSheet('<h3>저장할 리스트</h3><ul class="list">' + d.lists.map(function (l) { var on = l.ids.indexOf(pid) > -1; return '<li><button class="card" style="width:100%;text-align:left" data-act="togglelist" data-l="' + l.id + '" data-id="' + pid + '"><b>' + (on ? '★' : '☆') + ' ' + esc(l.name) + '</b> <span class="note">' + l.ids.length + '곳</span></button></li>'; }).join('') + '</ul><button class="btn soft block" style="margin-top:14px" data-act="newlist" data-id="' + pid + '">+ 새 리스트</button>');
  }

  /* ---------- 사진 ---------- */
  function shrink(file, max) {
    return new Promise(function (res) {
      var r = new FileReader(); r.onload = function () {
        var im = new Image(); im.onload = function () { var k = Math.min(1, (max || 960) / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .75)); }; im.onerror = function () { res(null); }; im.src = r.result;
      }; r.onerror = function () { res(null); }; r.readAsDataURL(file);
    });
  }
  function pickFile(accept, capture, cb) { var i = document.createElement('input'); i.type = 'file'; i.accept = accept; if (capture) i.setAttribute('capture', 'environment'); i.onchange = function () { cb(i.files[0]); }; i.click(); }

  /* ---------- 라우터 ---------- */
  function parse() { var h = (location.hash || '#/').slice(1), qi = h.indexOf('?'), p = (qi > -1 ? h.slice(0, qi) : h).split('/').filter(Boolean); return { name: p[0] || 'home', arg: p[1], Q: new URLSearchParams(qi > -1 ? h.slice(qi + 1) : '') }; }
  function render(keep) {
    var r = parse(), name = views[r.name] ? r.name : r.name === 'search' ? 'explore' : 'home', y = window.scrollY;
    app.innerHTML = shell(views[name](r.arg, r.Q), name, r.arg); window.scrollTo(0, keep ? y : 0);
    document.title = 'PAL플레이스';
  }
  window.addEventListener('hashchange', function () { render(false); });
  function sync() { if ($('#rt')) draft.text = $('#rt').value; if ($('#rp')) draft.placeId = $('#rp').value; }

  /* ---------- 이벤트 ---------- */
  document.addEventListener('click', function (e) {
    if (e.target === scrim) return closeSheet();
    var el = e.target.closest('[data-go],[data-act],[data-star],[data-tag],[data-delphoto],[data-pick],a[data-keep]'); if (!el) return;
    var D = el.dataset, d = S();
    if (el.matches('a[data-keep]')) { e.preventDefault(); history.replaceState(null, '', el.getAttribute('href')); return render(true); }
    if (D.pick !== undefined) { var cb = sheet._pick; closeSheet(); return cb && cb(D.pick); }
    if (D.go) { closeSheet(); location.hash = D.go; return; }
    if (D.star) { sync(); draft.rating = +D.star; return render(true); }
    if (D.tag) { sync(); var i = draft.tags.indexOf(D.tag); i > -1 ? draft.tags.splice(i, 1) : draft.tags.push(D.tag); return render(true); }
    if (D.delphoto) { sync(); draft.photos.splice(+D.delphoto, 1); return render(true); }
    switch (D.act) {
      case 'back': history.length > 1 ? history.back() : (location.hash = '#/'); break;
      case 'close': closeSheet(); break;
      case 'install': closeSheet(); installSheet(); break;
      case 'pwa': installPwa(); break;
      case 'dl': download(D.k); break;
      case 'login': if (window.PalSSO && PalSSO.login) PalSSO.login({ service: 'palplace', redirect: location.href }); else location.href = '/login?redirect=' + encodeURIComponent(location.href); break;
      case 'logout': if (window.PalSSO && PalSSO.logout) PalSSO.logout({ page: true, service: 'palplace' }); else location.href = '/logout'; break;
      case 'rename': var n = prompt('이름', d.profile.name); if (n && n.trim()) { d.profile.name = n.trim().slice(0, 20); PPStore.save(); render(true); } break;
      case 'avatar': pickFile('image/*', false, function (f) { f && shrink(f, 256).then(function (s) { if (s) { d.profile.avatar = s; PPStore.save(); render(true); } }); }); break;
      case 'write': closeSheet(); draft = null; if (el.classList.contains('fab') || (PC && el.classList.contains('btn') && !D.place && !D.visit && el.closest('.pc-top'))) writeSheet(); else location.hash = '#/write?' + (D.visit ? 'visit=' + D.visit : D.place ? 'place=' + D.place : ''); break;
      case 'wt':
        if (D.k === 'search') pickPlaceSheet('리뷰를 쓸 장소', function (id) { draft = null; location.hash = '#/write?place=' + id; });
        else if (D.k === 'photo') { closeSheet(); draft = null; location.hash = '#/write'; toast('아래에서 사진을 추가해 주세요.'); }
        else if (D.k === 'receipt') pickFile('image/*', true, function (f) { if (!f) return; shrink(f).then(function (s) { if (!s) return; pickPlaceSheet('영수증의 장소는?', function (id) { draft = null; location.hash = '#/write?place=' + id + '&v=1'; setTimeout(function () { if (draft) { draft.photos.push(s); render(true); } }, 80); }); }); });
        else { var vs = d.visits.filter(function (v) { return v.type === '결제'; }); if (!vs.length) toast('결제 내역이 없어요. 방문 기록에서 ‘결제’를 추가해 보세요.'); else openSheet('<h3>결제내역에서 선택</h3><ul class="list">' + vs.reverse().map(visitRow).join('') + '</ul>'); }
        break;
      case 'clip': toast('클립 만들기는 준비 중이에요.'); break;
      case 'visit': closeSheet(); visitSheet(D.place, D.type); break;
      case 'delvisit': if (confirm('이 기록을 지울까요?')) { d.visits = d.visits.filter(function (v) { return v.id !== D.id; }); PPStore.save(); render(true); } break;
      case 'addplace': openSheet('<h3>장소 직접 추가</h3><form data-form="place"><div class="field"><label>이름</label><input id="an" required maxlength="40"></div><div class="field"><label>종류</label><select id="ac">' + PPCATS.map(function (c) { return '<option>' + c[0] + '</option>'; }).join('') + '</select></div><div class="field"><label>주소</label><input id="aa" maxlength="80"></div><button class="btn block">추가</button></form>'); break;
      case 'setfav': pickPlaceSheet('즐겨찾기 장소 선택', function (id) { d.fav[D.k] = id; PPStore.save(); render(true); }); break;
      case 'save': listSheet(D.id); break;
      case 'togglelist': var L = d.lists.filter(function (x) { return x.id === D.l; })[0], k = L.ids.indexOf(D.id); k > -1 ? L.ids.splice(k, 1) : L.ids.push(D.id); PPStore.save(); listSheet(D.id); render(true); break;
      case 'unsave': var L2 = d.lists.filter(function (x) { return x.id === D.l; })[0]; L2.ids = L2.ids.filter(function (x) { return x !== D.id; }); PPStore.save(); render(true); break;
      case 'newlist': var nm = prompt('리스트 이름 (예: 데이트 코스)'); if (nm && nm.trim()) { var nl = { id: PPStore.uid('l'), name: nm.trim().slice(0, 20), ids: D.id ? [D.id] : [] }; d.lists.push(nl); PPStore.save(); if (D.id) { listSheet(D.id); } render(true); } break;
      case 'dellist': if (confirm('이 리스트를 삭제할까요? (장소 자체는 지워지지 않아요)')) { d.lists = d.lists.filter(function (x) { return x.id !== D.id; }); PPStore.save(); history.replaceState(null, '', '#/saved'); render(true); } break;
      case 'like': var li = d.likedIds.indexOf(D.id); li > -1 ? d.likedIds.splice(li, 1) : d.likedIds.push(D.id); PPStore.save(); render(true); break;
      case 'share': var u = location.href.split('?')[0] + location.hash; if (navigator.share) navigator.share({ title: 'PAL플레이스', url: u }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { toast('주소를 복사했어요.'); }); else prompt('주소를 복사하세요', u); break;
      case 'usecoupon': var c = d.coupons.filter(function (x) { return x.id === D.id; })[0]; if (c && confirm('쿠폰을 사용 처리할까요?')) { c.used = true; PPStore.save(); render(true); } break;
      case 'delreview': if (confirm('이 리뷰를 삭제할까요?')) { d.reviews = d.reviews.filter(function (r) { return r.id !== D.id; }); PPStore.save(); render(true); } break;
      case 'sample': d.showSample = !d.showSample; PPStore.save(); render(true); break;
      case 'export': var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([PPStore.exportJson()], { type: 'application/json' })); a.download = 'palplace-backup.json'; a.click(); break;
      case 'import': pickFile('application/json,.json', false, function (f) { if (!f) return; f.text().then(function (t) { try { PPStore.importJson(t); toast('가져왔어요.'); render(false); } catch (er) { toast('가져오기에 실패했어요: ' + er.message); } }); }); break;
      case 'reset': if (confirm('모든 데이터를 지우고 처음 상태로 돌릴까요?')) { PPStore.reset(); location.hash = '#/'; render(false); } break;
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id !== 'ph') return; sync();
    Promise.all(Array.prototype.slice.call(e.target.files, 0, 5 - draft.photos.length).map(function (f) { return shrink(f); })).then(function (r) { r.forEach(function (s) { if (s) draft.photos.push(s); }); render(true); });
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.dataset.form; if (!f) return; e.preventDefault(); var d = S();
    if (f === 'search') { var q = $('#q').value.trim(), p = new URLSearchParams(parse().Q); q ? p.set('q', q) : p.delete('q'); history.replaceState(null, '', '#/explore?' + p.toString()); render(true); }
    if (f === 'gsearch') { var g = $('#gq').value.trim(); location.hash = '#/explore' + (g ? '?q=' + encodeURIComponent(g) : ''); }
    if (f === 'place') { var np = { id: PPStore.uid('p'), name: $('#an').value.trim(), cat: $('#ac').value, addr: $('#aa').value.trim() || '주소 미등록', emoji: CATE[$('#ac').value] || '📍', hours: null, phone: '', desc: '', menu: [] }; if (!np.name) return; d.places.push(np); PPStore.save(); closeSheet(); toast('장소를 추가했어요.'); render(true); }
    if (f === 'visit') { var vt = $('#vt').value, vp = $('#vp').value; d.visits.push({ id: PPStore.uid('v'), placeId: vp, type: vt, date: new Date($('#vd').value || Date.now()).toISOString(), amount: +$('#va').value || 0 }); if (vt === '체크인') addPts('체크인: ' + place(vp).name, 5); PPStore.save(); closeSheet(); toast('방문 기록을 추가했어요.'); render(true); }
    if (f === 'coupon') { var code = $('#cc').value.trim().toUpperCase(); if (!/^PAL-[A-Z0-9]{4,}$/.test(code)) return toast('쿠폰 코드를 확인해 주세요. (예: PAL-WELCOME)'); if (d.coupons.some(function (c) { return c.code === code; })) return toast('이미 등록한 쿠폰이에요.'); d.coupons.push({ id: PPStore.uid('c'), code: code, name: 'PAL 등록 쿠폰 ' + code, desc: '직접 등록한 쿠폰(체험용)', exp: new Date(Date.now() + 30 * 864e5).toISOString(), used: false }); PPStore.save(); toast('쿠폰을 등록했어요.'); render(true); }
    if (f === 'tag') {
      var m = /^PAL-(P\d+)$/.exec($('#tc').value.trim().toUpperCase()), pl = m && place(m[1].toLowerCase()); if (!pl) return toast('인증태그 코드를 확인해 주세요.');
      var today = new Date().toDateString(); if (d.visits.some(function (v) { return v.placeId === pl.id && v.verified && new Date(v.date).toDateString() === today; })) return toast('오늘 이미 인증한 곳이에요.');
      d.visits.push({ id: PPStore.uid('v'), placeId: pl.id, type: '체크인', date: new Date().toISOString(), amount: 0, verified: true }); addPts('인증태그: ' + pl.name, 50); PPStore.save(); toast(pl.name + ' 인증 완료! +50P'); render(true);
    }
    if (f === 'inquiry') { d.inquiries.push({ id: PPStore.uid('q'), title: $('#it').value.trim(), body: $('#ib').value.trim(), date: new Date().toISOString() }); PPStore.save(); toast('문의를 접수했어요.'); render(true); }
    if (f === 'review') {
      sync(); var pid = draft.placeId; if (!pid) return toast('장소를 선택해 주세요.'); if (!draft.rating) return toast('별점을 선택해 주세요.'); if (!draft.text.trim() && !draft.photos.length) return toast('리뷰 내용이나 사진을 넣어 주세요.');
      if (draft.editId) { var r = d.reviews.filter(function (x) { return x.id === draft.editId; })[0]; if (r) { r.placeId = pid; r.rating = draft.rating; r.text = draft.text.trim(); r.tags = draft.tags; r.photos = draft.photos; } toast('리뷰를 수정했어요.'); }
      else { d.reviews.push({ id: PPStore.uid('r'), placeId: pid, visitId: draft.visitId || null, rating: draft.rating, text: draft.text.trim(), tags: draft.tags, photos: draft.photos, verified: draft.verified, likes: 0, date: new Date().toISOString() }); var gain = 10 + (draft.photos.length ? 5 : 0) + (draft.verified ? 10 : 0); addPts('리뷰 작성: ' + place(pid).name, gain); toast('리뷰를 등록했어요. +' + gain + 'P'); }
      PPStore.save(); draft = null; location.hash = '#/reviews';
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
  render(false);
})();
