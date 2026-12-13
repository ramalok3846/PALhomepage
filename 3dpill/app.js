/* 스마트 약통 3D — three.js(r160) 전역 빌드 사용. 단위: 1 = 10mm (약통 24 × 17 × 6.5) */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* 앱(안드로이드·윈도우)에 들어 있는 화면이면 ?app= 이 붙어요. 이때는 파일이 앱 안에 있어서 서비스 워커·내려받기가 필요 없어요. */
  var APP = (function () {
    var m = /[?&]app=(\w+)/.exec(location.search), v = '';
    try { if (m) sessionStorage.setItem('3dpill.app', m[1]); v = sessionStorage.getItem('3dpill.app') || ''; } catch (e) { v = m ? m[1] : ''; }
    return v;
  })();
  var APP_NAME = { android: '안드로이드 앱', windows: '윈도우 앱' }[APP] || '앱';
  if (APP) { var dlBox = document.getElementById('dl'); if (dlBox) dlBox.hidden = true; }

  /* ---------- 설정 (이 브라우저에 저장) ---------- */
  var DEFAULT_TEXTS = [
    '아침 약 시간입니다. 왼쪽 첫 번째 칸을 열어 주세요.',
    '점심 약 시간입니다. 가운데 두 번째 칸을 열어 주세요.',
    '저녁 약 시간입니다. 오른쪽 세 번째 칸을 열어 주세요.'
  ];
  var DEFAULTS = { engine: 'auto', rate: 1, pitch: 1, voiceName: '', volume: 35, beep: true, beepFreq: 784, beepGap: 320,
    blink: true, blinkMs: 450, ledColor: '#21cbff', openDeg: 83, stepDeg: 30, texts: DEFAULT_TEXTS.slice() };
  var cfg = (function () {
    var c = JSON.parse(JSON.stringify(DEFAULTS));
    try { var o = JSON.parse(localStorage.getItem('3dpill.cfg') || '{}'); Object.keys(o).forEach(function (k) { if (k in c) c[k] = o[k]; }); } catch (e) { }
    if (!Array.isArray(c.texts) || c.texts.length !== 3) c.texts = DEFAULT_TEXTS.slice();
    var OLD = ["아침 약 시간입니다. 왼쪽 일번 칸을 열어 주세요.", "점심 약 시간입니다. 가운데 이번 칸을 열어 주세요.", "저녁 약 시간입니다. 오른쪽 삼번 칸을 열어 주세요."];
    c.texts = c.texts.map(function (t, i) { return t === OLD[i] ? DEFAULT_TEXTS[i] : t; });   // 예전 기본 문구(일번·이번·삼번)는 새 문구로
    return c;
  })();
  function saveCfg() { try { localStorage.setItem('3dpill.cfg', JSON.stringify(cfg)); } catch (e) { } }
  function ledHex() { return parseInt(String(cfg.ledColor).replace('#', ''), 16) || 0x1ec8ff; }

  var COLORS = [0xe8820c, 0x2354d8, 0x8a3fe0];
  var NAMES = ['아침', '점심', '저녁'];
  var SPEECH = cfg.texts;   // 설정에서 바뀌면 다시 연결
  var COND_DESC = {
    A: function (n) { return 'A 조건 · ' + n + ' 칸: 음성만 제공'; },
    B: function (n) { return 'B 조건 · ' + n + ' 칸: 음성 + LED'; },
    C: function (n) { return 'C 조건 · ' + n + ' 칸: 음성 + LED + 돌출 표식'; }
  };
  var touched = false;
  var state = { target: 0, cond: 'C', open: [false, false, false], alarm: false };

  /* ---------- three 기본 (Aside 원본 재구성 소스의 치수·카메라·조명 그대로, 단위 mm) ---------- */
  var cv = $('#cv'), renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  } catch (e) { $('#nogl').style.display = 'flex'; cv.style.display = 'none'; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(38, 16 / 9, 1, 1800);
  // 그림자 없음. 조명은 원본과 같은 값
  scene.add(new THREE.HemisphereLight(0xffffff, 0x858b96, 2));
  var sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(-150, 350, 180);
  scene.add(sun);

  var pivot = new THREE.Group();   // 사용자 회전이 걸리는 그룹 (회전 중심 = 약통 가운데)
  scene.add(pivot);
  var model = new THREE.Group(); model.position.y = -33; pivot.add(model);

  /* ---------- 재료 · 도형 도우미 ---------- */
  function mat(c, extra) { var o = { color: c, roughness: 0.8 }; if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; }); return new THREE.MeshStandardMaterial(o); }
  var M = { white: mat('#ffffff'), grey: mat('#a9b0bb'), shell: mat('#f3f5f7'), ink: mat('#102a43'), blue: mat('#1d4ed8'), gold: mat('#f59e0b'), purple: mat('#8b5cf6') };

  /* 위에서 본 둥근 사각형을 두께 h 로 뽑은 판 (모따기 없음). 원점 = 중심 */
  function round(w, h, d, r) {
    var s = new THREE.Shape(), x = -w / 2, z = -d / 2;
    s.moveTo(x + r, z); s.lineTo(x + w - r, z); s.quadraticCurveTo(x + w, z, x + w, z + r);
    s.lineTo(x + w, z + d - r); s.quadraticCurveTo(x + w, z + d, x + w - r, z + d);
    s.lineTo(x + r, z + d); s.quadraticCurveTo(x, z + d, x, z + d - r);
    s.lineTo(x, z + r); s.quadraticCurveTo(x, z, x + r, z);
    var g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 });
    g.rotateX(Math.PI / 2); g.translate(0, h / 2, 0); return g;
  }
  function box(w, h, d, x, y, z, m, parent, r) {
    var o = new THREE.Mesh(r ? round(w, h, d, r) : new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z); (parent || model).add(o); return o;
  }

  /* 글씨판: 번호와 시간 글자 */
  function label(text, i, parent) {
    var c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
    var g = c.getContext('2d'); g.fillStyle = i === 1 ? '#ffffff' : '#102a43'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var fam = 'PalPill,"LG Smart UI",Pretendard,"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g.font = '600 330px ' + fam; g.fillText(String(i + 1), 512, 240);
    g.font = '600 270px ' + fam; g.fillText(text, 512, 600);
    var tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    var m = new THREE.Mesh(new THREE.PlaneGeometry(59, 57), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.renderOrder = 2; m.rotation.x = -Math.PI / 2; m.position.set(0, 2.9, 34); parent.add(m);
    // 글자가 다시 그려질 수 있게 폰트가 늦게 올 때를 대비
    if (document.fonts && document.fonts.load) document.fonts.load('600 100px PalPill', '아침점심저녁123').then(function () { g.clearRect(0, 0, 1024, 1024); g.font = '600 330px ' + fam; g.fillText(String(i + 1), 512, 240); g.font = '600 270px ' + fam; g.fillText(text, 512, 600); tex.needsUpdate = true; });
  }

  /* ---------- 약통 본체 ---------- */
  box(240, 15, 170, 0, 8, 0, M.shell, model, 14);                       // 아랫단
  box(240, 48, 5, 0, 37, -82, M.shell, model, 2); box(240, 48, 5, 0, 37, 82, M.shell, model, 2);
  box(5, 48, 160, -117.5, 37, 0, M.shell, model, 2); box(5, 48, 160, 117.5, 37, 0, M.shell, model, 2);
  box(230, 7, 14, 0, 61, -74, M.shell, model, 5); box(230, 7, 41, 0, 61, 60.5, M.shell, model, 5);   // 윗단 테두리(뒤·앞) — 설계도: 뚜껑은 뒤쪽, 앞쪽에 여유

  var lids = [], ribs = [], leds = [], halos = [];
  for (var i = 0; i < 3; i++) {
    var x = (i - 1) * 76, isBlue = i === 1;
    // 칸 (바닥 + 벽)
    box(68, 4, 102, x, 23, -11, M.shell, model, 6);
    box(3, 35, 102, x - 33, 42, -11, M.shell); box(3, 35, 102, x + 33, 42, -11, M.shell);
    box(68, 35, 3, x, 42, -62, M.shell); box(68, 35, 3, x, 42, 39, M.shell);
    // 뚜껑 (뒤쪽 경첩)
    var p = new THREE.Group(); p.position.set(x, 65, -62); model.add(p);
    box(69, 5, 102, 0, 0, 49, isBlue ? M.blue : M.shell, p, 7);
    if (!isBlue) box(61, 1, 6, 0, 3, 4, i === 0 ? M.gold : M.purple, p, 3);   // 색 띠
    label(NAMES[i], i, p);
    var rib = new THREE.Group(); p.add(rib);                                    // 돌출 줄 (C 조건)
    for (var j = 0; j <= i; j++) box(4.4, 3.5, 22, (j - i / 2) * 10.5, 4, 63, isBlue ? M.white : M.grey, rib, 2.2);   // 설계도: 밝은 뚜껑은 회색, 파란 뚜껑은 흰색
    ribs.push(rib);
    box(52, 7, 13, 0, 5, 87, isBlue ? M.blue : M.shell, p, 5);                // 손잡이 턱
    box(46, 2, 7.6, 0, 8.6, 87, M.ink, p, 3.8);                                     // 손잡이 남색 막대
    lids.push({ p: p, cur: 0, from: 0, to: 0, t0: 0 });
    // LED 막대 : 뚜껑 바로 뒤(위쪽)
    leds.push(box(21, 2, 4, x, 65, -74.7, new THREE.MeshBasicMaterial({ color: 0x9aa1ad }), model, 2));
    var halo = box(27, 3, 9, x, 65, -74.7, new THREE.MeshBasicMaterial({ color: 0x21cbff, transparent: true, opacity: 0.3, depthWrite: false }), model); halo.visible = false; halos.push(halo);
  }
  for (var q = 0; q < 6; q++) box(1.5, 1, 11, 93 + q * 3.3, 65, -73, M.ink, model, 0.7);   // 오른쪽 뒤 홈 6줄
  box(21, 2, 5, -98, 65, 61, M.ink, model, 2.5);                                           // 앞 왼쪽 남색 막대

  /* ---------- 바닥 패드 4개 (34 × 27 × 5 mm) ---------- */
  [-92, 92].forEach(function (px) { [-58, 58].forEach(function (pz) {
    box(34, 5, 27, px, -2, pz, M.ink, model, 8);
    for (var g = -2; g <= 2; g++) box(25, 0.65, 1.2, px, -4.8, pz + g * 4, M.shell, model, 0.5);
  }); });

  /* ---------- 카메라 · 회전 ---------- */
  var VIEW = { reset: { az: 0.53, el: 0.72 }, top: { az: 0, el: 1.45 }, bottom: { az: 0.3, el: 1.18 } };
  var az = VIEW.reset.az, el = VIEW.reset.el, dist = 540, tAz = az, tEl = el, tDist = dist;
  var Q0 = new THREE.Quaternion(), QBOT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  var tq = new THREE.Quaternion(), animating = false;
  var DMIN = 240, DMAX = 760;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function camAxis(col) { camera.updateMatrixWorld(); return new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, col).normalize(); }
  function rotAxis(axis, ang) { pivot.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, ang)).normalize(); }
  function goView(v, q) { tq.copy(q); tAz = v.az; tEl = v.el; tDist = 540; animating = true; }
  function stepFrom(axis, ang) { var base = animating ? tq : pivot.quaternion; tq.copy(new THREE.Quaternion().setFromAxisAngle(axis, ang).multiply(base).normalize()); animating = true; }

  var drag = null, pts = {}, pinch0 = 0;
  cv.addEventListener('pointerdown', function (e) {
    cv.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    animating = false; cv.focus({ preventScroll: true });
    if (Object.keys(pts).length === 2) { pinch0 = dist2(); drag = null; } else drag = { x: e.clientX, y: e.clientY };
  });
  cv.addEventListener('pointermove', function (e) {
    if (!pts[e.pointerId]) return;
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (Object.keys(pts).length === 2) { var d = dist2(); if (pinch0) { dist = tDist = clamp(dist * pinch0 / d, DMIN, DMAX); } pinch0 = d; return; }
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    rotAxis(camAxis(1), dx * 0.009); rotAxis(camAxis(0), dy * 0.009);   // 카메라 기준 상하·좌우 (원본과 같은 방식)
  });
  function up(e) { delete pts[e.pointerId]; drag = null; pinch0 = 0; }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  function dist2() { var a = Object.keys(pts).map(function (k) { return pts[k]; }); return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; }
  cv.addEventListener('wheel', function (e) { e.preventDefault(); dist = tDist = clamp(dist + e.deltaY * 0.3, DMIN, DMAX); }, { passive: false });
  cv.addEventListener('keydown', function (e) {
    var k = { ArrowLeft: [1, -0.12], ArrowRight: [1, 0.12], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
    if (k) { e.preventDefault(); animating = false; rotAxis(camAxis(k[0]), k[1]); }
    else if (e.key === '+' || e.key === '=') dist = tDist = clamp(dist - 40, DMIN, DMAX);
    else if (e.key === '-') dist = tDist = clamp(dist + 40, DMIN, DMAX);
  });

  /* ---------- 버튼 ---------- */
  function refreshLidButtons() {
    $$('[data-lid]').forEach(function (b) { var i = +b.dataset.lid; b.textContent = (i + 1) + ' ' + NAMES[i] + (state.open[i] ? ' 닫기' : ' 열기'); });
  }
  $$('[data-lid]').forEach(function (b) {
    b.addEventListener('click', function () {
      var i = +b.dataset.lid, L = lids[i]; state.open[i] = !state.open[i];
      L.from = L.cur; L.to = state.open[i] ? cfg.openDeg * Math.PI / 180 : 0; L.t0 = performance.now(); refreshLidButtons();
    });
  });
  $('#reset').addEventListener('click', function () { goView(VIEW.reset, Q0); });
  $$('[data-view]').forEach(function (b) { b.addEventListener('click', function () { if (b.dataset.view === 'bottom') goView(VIEW.bottom, QBOT); else goView(VIEW.top, Q0); }); });
  $$('[data-step]').forEach(function (b) { b.addEventListener('click', function () { var a = cfg.stepDeg * Math.PI / 180; stepFrom(b.dataset.step === 'y' ? new THREE.Vector3(0, 1, 0) : camAxis(0), a); }); });

  function group(sel, attr, cb) {
    $$(sel + ' button').forEach(function (b) {
      b.addEventListener('click', function () {
        $$(sel + ' button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        cb(b.dataset[attr]);
      });
    });
  }
  group('#targetRow', 't', function (v) { touched = true; state.target = +v; stopAlarm(); updateText(); });
  group('#condRow', 'c', function (v) { touched = true; state.cond = v; updateText(); });
  function updateText() { $('#quote').textContent = '“' + SPEECH[state.target] + '”'; $('#condDesc').textContent = touched ? COND_DESC[state.cond](NAMES[state.target]) : 'C: 음성 + 아침 칸 LED + 돌출 표식'; }
  updateText(); refreshLidButtons();

  /* ---------- 소리 : 알림음 + 음성 (음성 팩 → 브라우저 음성) ---------- */
  var actx = null, beepTimers = [], audioEl = null, token = 0;
  var volume = function () { return cfg.volume / 100; };
  var MALE = /injoon|인준|hyunsu|현수|bongjin|봉진|gookmin|국민|(^|[^e])male|남성/i;
  var PACK = {}, packReady = false;

  function koVoices() { return ('speechSynthesis' in window ? speechSynthesis.getVoices() : []).filter(function (v) { return /^ko/i.test(v.lang.replace('_', '-')); }); }
  // 여성 한국어 음성을 우선 (KORAIL-LCD 와 같은 기준) — 없으면 Google 등 기본 한국어 음성
  function pickVoice() {
    var vs = koVoices(); if (!vs.length) return null;
    if (cfg.voiceName) { var f = vs.filter(function (v) { return v.name === cfg.voiceName; })[0]; if (f) return f; }
    var score = function (v) { return (MALE.test(v.name) ? -100 : 0) + (/sunhi|선히|heami|헤미|yuna|유나|female|여성/i.test(v.name) ? 20 : 0) + (/natural/i.test(v.name) ? 8 : 0) + (/online/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1); };
    return vs.sort(function (a, b) { return score(b) - score(a); })[0];
  }
  // 목소리 한 곳에서 고르기: 자동 / 여성 음성 팩 / 이 기기의 한국어 음성들 (Google 등)
  function fillVoiceList() {
    var sel = $('#voicePick'); if (!sel) return;
    var cur = cfg.engine === 'auto' ? 'auto' : cfg.engine === 'pack' ? 'pack' : 'v:' + cfg.voiceName;
    sel.innerHTML = '';
    function add(v, t, g) { var o = document.createElement('option'); o.value = v; o.textContent = t; (g || sel).appendChild(o); }
    add('auto', '자동 (음성 팩 → 이 기기의 여성 한국어 음성)');
    add('pack', '여성 음성 팩 (SunHi) · 앱에 저장, 오프라인 가능');
    var vs = koVoices(), g = document.createElement('optgroup'); g.label = '이 기기·브라우저 음성 (Google 등)';
    vs.forEach(function (v) { add('v:' + v.name, v.name + (v.localService ? '' : ' · 온라인'), g); });
    if (!vs.length) add('v:', '한국어 브라우저 음성을 찾지 못했어요 (기본 음성 사용)', g);
    sel.appendChild(g);
    sel.value = cur; if (sel.value !== cur) sel.value = 'auto';
  }
  function voiceLabel() {
    var key = 'ko-KR-F|' + SPEECH[state.target], usePack = cfg.engine !== 'browser' && PACK[key];
    if (usePack) return '한국어 음성: 여성 음성 팩 (SunHi) · ' + (cachedAll ? '이 기기에 저장됨, 오프라인 재생 가능' : '온라인에서 재생');
    var v = pickVoice();
    if (!('speechSynthesis' in window)) return '이 브라우저는 음성 합성을 지원하지 않아요. 알림음만 나와요.';
    return v ? '한국어 음성: ' + v.name + (cfg.engine === 'pack' ? ' (이 문구는 음성 팩에 없어 브라우저 음성으로 읽어요)' : '') : '한국어 음성을 찾지 못해 브라우저 기본 음성을 써요.';
  }
  function refreshVoiceInfo() { $('#voiceInfo').textContent = voiceLabel(); var d = $('#packState'); if (d) d.textContent = packReady ? (cachedAll ? '음성 팩: 이 기기에 저장됨 (오프라인 가능)' : '음성 팩: 온라인 재생 · 저장 대기') : '음성 팩: 불러오는 중…'; }
  if ('speechSynthesis' in window) speechSynthesis.addEventListener('voiceschanged', function () { fillVoiceList(); refreshVoiceInfo(); });

  /* ---------- 오프라인 · 설치: 앱 화면·글꼴·음성 팩을 내려받아 두기 (PWA) ---------- */
  var SHELL_CACHE = '3dpill-v6', CACHE = '3dpill-voice-v1', cachedAll = false, deferredInstall = null, swNote = '';
  var APP_FILES = ['./', 'index.html', 'app.js', 'three.min.js', 'manifest.webmanifest', 'voice/manifest.json', 'fonts/LGSmartUI-SemiBold.subset.woff2', 'terms.html'];
  function abs(u) { return new URL(u, location.href).href; }
  function packFiles() { return Object.keys(PACK).map(function (k) { return 'voice/' + PACK[k].replace(/^voice\//, ''); }); }
  function inCache(name, u) {
    if (APP) return fetch(abs(u)).then(function (r) { return r.ok ? r : null; }).catch(function () { return null; });   // 앱: 안에 들어 있는 파일
    return caches.open(name).then(function (c) { return c.match(abs(u)); }).catch(function () { return null; });
  }
  function kb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB'; }
  var DL_BUSY = false;
  function wantVoice() { try { return localStorage.getItem('3dpill.voicepack') !== '0'; } catch (e) { return true; } }

  /* 현황 조사 (저장된 것만 확인) */
  function inspect() {
    var out = { online: navigator.onLine !== false, cacheApi: APP ? true : 'caches' in window, sw: APP ? true : 'serviceWorker' in navigator, controlled: APP ? true : !!(navigator.serviceWorker && navigator.serviceWorker.controller), app: [], voice: [], font: null, standalone: !!APP || (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true };
    if (!out.cacheApi) return Promise.resolve(out);
    var jobs = APP_FILES.map(function (u) { return inCache(SHELL_CACHE, u).then(function (r) { return r ? r.clone().blob().then(function (b) { return { u: u, ok: true, size: b.size }; }) : { u: u, ok: false, size: 0 }; }); });
    var vj = packFiles().map(function (u) { return inCache(CACHE, u).then(function (r) { return r ? r.clone().blob().then(function (b) { return { u: u, ok: true, size: b.size, blob: b }; }) : { u: u, ok: false, size: 0 }; }); });
    return Promise.all([Promise.all(jobs), Promise.all(vj)]).then(function (r) {
      out.font = r[0].filter(function (x) { return /\.woff2$/.test(x.u); })[0];
      out.app = r[0].filter(function (x) { return !/\.woff2$/.test(x.u); }); out.voice = r[1];
      cachedAll = out.voice.length > 0 && out.voice.every(function (x) { return x.ok; });
      return out;
    });
  }
  function est() { return navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().then(function (e) { return e; }).catch(function () { return null; }) : Promise.resolve(null); }

  function row(label, state, text) { return '<div class="r"><span class="b ' + state + '">' + { ok: '정상', warn: '확인', bad: '문제', off: '대기' }[state] + '</span><b>' + label + '</b><span class="t">' + text + '</span></div>'; }
  function renderOff() {
    var box = $('#offList'); if (!box) return Promise.resolve();
    return Promise.all([inspect(), est()]).then(function (v) {
      var o = v[0], e = v[1], h = '';
      h += row('네트워크', o.online ? 'ok' : 'warn', o.online ? '온라인' : '오프라인 (저장된 파일로 동작)');
      h += row('서비스 워커', !o.sw ? 'bad' : o.controlled ? 'ok' : 'warn', !o.sw ? '이 브라우저는 지원하지 않아요' : o.controlled ? (APP ? APP_NAME + '에 파일이 모두 들어 있어요' : '실행 중 · 앱을 이 기기에 저장해요') : (swNote || '등록 중 · 새로고침하면 적용돼요'));
      var aok = o.app.filter(function (x) { return x.ok; }).length;
      h += row('앱 화면 파일', !o.cacheApi ? 'bad' : aok === o.app.length ? 'ok' : 'warn', o.cacheApi ? aok + ' / ' + o.app.length + '개 저장됨' : '저장소 사용 불가');
      h += row('글꼴 (LG Smart UI)', o.font && o.font.ok ? 'ok' : 'warn', o.font && o.font.ok ? '저장됨 · ' + kb(o.font.size) : '저장 대기 (없으면 기본 글꼴)');
      var vok = o.voice.filter(function (x) { return x.ok; }), vs = vok.reduce(function (a, x) { return a + x.size; }, 0);
      h += row('여성 음성 팩 (SunHi)', !o.voice.length ? 'off' : vok.length === o.voice.length ? 'ok' : 'warn', o.voice.length ? vok.length + ' / ' + o.voice.length + '개 저장됨' + (vs ? ' · ' + kb(vs) : '') : '목록 불러오는 중');
      h += row('저장 공간', 'ok', e ? kb(e.usage || 0) + ' 사용 / 한도 ' + kb(e.quota || 0) : '확인 불가');
      h += row('앱 설치', o.standalone ? 'ok' : 'warn', o.standalone ? (APP ? APP_NAME + '으로 실행 중' : '설치된 앱으로 실행 중') : deferredInstall ? '설치 가능 — "앱 설치" 버튼' : (isIOS() ? '공유 → 홈 화면에 추가' : '브라우저 메뉴의 설치 / 앱 추가 사용'));
      box.innerHTML = h; refreshVoiceInfo();
    });
  }
  function isIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function toast(t) { var d = $('#toast'); if (!d) return; d.textContent = t; d.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { d.hidden = true; }, 4200); }

  function putFile(name, u, force) {
    return caches.open(name).then(function (c) {
      return (force ? Promise.resolve(null) : c.match(abs(u))).then(function (hit) {
        if (hit) return true;
        return fetch(abs(u), { cache: 'reload' }).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return c.put(abs(u), r); }).then(function () { return true; });
      });
    });
  }
  function downloadAll(force) {
    if (APP) { toast(APP_NAME + '에 앱 화면·글꼴·음성 팩이 모두 들어 있어서 내려받을 필요가 없어요.'); return renderOff(); }
    if (!('caches' in window)) { toast('이 브라우저는 저장 기능을 지원하지 않아요.'); return Promise.resolve(); }
    if (DL_BUSY) return Promise.resolve(); DL_BUSY = true;
    var list = APP_FILES.map(function (u) { return [SHELL_CACHE, u]; }).concat(wantVoice() || force ? packFiles().map(function (u) { return [CACHE, u]; }) : []), done = 0, fails = [];
    var bar = $('#offBar'); if (bar) bar.style.width = '0%';
    var chain = Promise.resolve();
    list.forEach(function (it) {
      chain = chain.then(function () { return putFile(it[0], it[1], force).catch(function (e) { fails.push(it[1]); }); }).then(function () { done++; if (bar) bar.style.width = Math.round(done / list.length * 100) + '%'; });
    });
    chain = chain.then(function () { return caches.open(CACHE).then(function (c) { var keep = packFiles().concat(['voice/manifest.json']).map(abs); return c.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return keep.indexOf(k.url) < 0; }).map(function (k) { return c.delete(k); })); }); }); }).catch(function () { });
    return chain.then(function () { DL_BUSY = false; return renderOff(); }).then(function () {
      toast(fails.length ? '일부 파일을 내려받지 못했어요: ' + fails.length + '개 (오프라인 점검에서 확인)' : '오프라인 준비 완료 — 앱 화면·글꼴·음성 팩이 이 기기에 저장됐어요.');
      setTimeout(function () { if (bar) bar.style.width = '0%'; }, 1200);
      return fails;
    });
  }
  function loadPack() {
    return fetch('voice/manifest.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).catch(function () { return caches.match(abs('voice/manifest.json')).then(function (r) { return r ? r.json() : {}; }).catch(function () { return {}; }); })
      .then(function (m) { PACK = m || {}; packReady = true; return inspect(); }).then(function () { refreshVoiceInfo(); return renderOff(); }).then(function () { if (!cachedAll && navigator.onLine !== false) return downloadAll(false); });
  }
  if ('serviceWorker' in navigator && !APP) {
    navigator.serviceWorker.register('sw.js').then(function (r) { navigator.serviceWorker.ready.then(function () { renderOff(); }); }).catch(function (e) { swNote = '등록 실패: ' + (e && e.message || e); renderOff(); });
    navigator.serviceWorker.addEventListener('controllerchange', function () { renderOff(); });
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; renderOff(); });
  window.addEventListener('appinstalled', function () { deferredInstall = null; toast('앱이 설치됐어요.'); renderOff(); });
  window.addEventListener('online', renderOff); window.addEventListener('offline', renderOff);
  loadPack();

  /* 설치 파일(.exe / .apk) 크기·SHA-256 표시 */
  fetch('download/info.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (j) {
    [['exe', '#exeInfo'], ['apk', '#apkInfo']].forEach(function (k) {
      var f = j.files && j.files[k[0]], el = $(k[1]); if (!f || !el) return;
      el.innerHTML = 'v' + j.version + ' · ' + kb(f.size) + '<br><small>SHA-256 ' + f.sha256.slice(0, 16) + '…</small>';
      var a = el.parentNode.querySelector('a'); if (a) a.title = 'SHA-256: ' + f.sha256;
    });
    var n = $('#dlBuilt'); if (n && j.built) n.textContent = '만든 날: ' + j.built;
  }).catch(function () { });

  /* 오프라인 점검 (팝업) */
  function openDlg() { var d = $('#chkDlg'); if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute('open', ''); }
  function closeDlg() { var d = $('#chkDlg'); if (d.close) d.close(); else d.removeAttribute('open'); }
  function audioOk(blob) {
    return new Promise(function (res) {
      var a = new Audio(), u = URL.createObjectURL(blob), t = setTimeout(function () { res(false); }, 5000);
      a.preload = 'metadata'; a.onloadedmetadata = function () { clearTimeout(t); URL.revokeObjectURL(u); res(a.duration > 0.5); }; a.onerror = function () { clearTimeout(t); res(false); }; a.src = u;
    });
  }
  function runCheck() {
    $('#chkBody').innerHTML = '<p>점검 중…</p>'; $('#chkSum').textContent = ''; openDlg();
    var items = [], fixable = false;
    function add(st, name, detail) { items.push({ st: st, name: name, detail: detail }); if (st !== 'ok' && /앱 화면|글꼴|음성 팩/.test(name)) fixable = true; }   // 내려받기로 고쳐지는 항목만
    return inspect().then(function (o) {
      add(o.sw ? (o.controlled ? 'ok' : 'warn') : 'bad', APP ? '앱 파일' : '서비스 워커', APP ? APP_NAME + '에 화면·글꼴·음성 팩이 모두 들어 있어요. 인터넷 없이 열려요.' : !o.sw ? '이 브라우저는 서비스 워커를 지원하지 않아요. 앱 저장·오프라인 열기가 안 돼요(온라인에서는 정상).' : o.controlled ? '이 페이지를 제어 중이에요. 오프라인에서도 앱이 열려요.' : '아직 이 페이지를 제어하지 않아요. 한 번 새로고침한 뒤 다시 점검해 주세요.');
      add(!o.cacheApi ? 'bad' : o.app.every(function (x) { return x.ok; }) ? 'ok' : 'warn', '앱 화면 파일', !o.cacheApi ? '저장소(Cache)를 쓸 수 없어요. 시크릿·사생활 보호 모드일 수 있어요.' : o.app.every(function (x) { return x.ok; }) ? o.app.length + '개 모두 저장됨' : '없는 파일: ' + o.app.filter(function (x) { return !x.ok; }).map(function (x) { return x.u; }).join(', '));
      add(o.font && o.font.ok ? 'ok' : 'warn', '글꼴 파일', o.font && o.font.ok ? 'LG Smart UI 저장됨 (' + kb(o.font.size) + ')' + (document.fonts && document.fonts.check('600 16px PalPill') ? ' · 화면에 적용 중' : ' · 아직 적용 전') : '저장되지 않았어요. 오프라인에서는 기본 글꼴로 보여요.');
      var miss = o.voice.filter(function (x) { return !x.ok; });
      var decode = o.voice.filter(function (x) { return x.ok; }).map(function (x) { return audioOk(x.blob); });
      return Promise.all(decode).then(function (rs) {
        var bad = rs.filter(function (r) { return !r; }).length;
        add(!o.voice.length ? 'bad' : miss.length ? 'warn' : bad ? 'bad' : 'ok', '여성 음성 팩 (SunHi)', !o.voice.length ? '음성 목록을 불러오지 못했어요.' : miss.length ? miss.length + '개 파일이 아직 저장되지 않았어요.' : bad ? '저장은 됐지만 ' + bad + '개를 재생할 수 없어요. 다시 내려받아 주세요.' : o.voice.length + '개 저장됨 · 재생 가능 확인 (' + kb(o.voice.reduce(function (a, x) { return a + x.size; }, 0)) + ')');
        add('AudioContext' in window || 'webkitAudioContext' in window ? 'ok' : 'warn', '알림음', ('AudioContext' in window || 'webkitAudioContext' in window) ? '재생 가능' : '이 브라우저는 알림음을 지원하지 않아요. 음성만 나와요.');
        var kv = koVoices().length;
        add('speechSynthesis' in window ? (kv ? 'ok' : 'warn') : 'warn', '브라우저 음성 (예비)', 'speechSynthesis' in window ? (kv ? '한국어 음성 ' + kv + '개 — 음성 팩이 없을 때 대신 읽어요.' : '한국어 음성을 찾지 못했어요. 음성 팩이 저장돼 있으면 문제없어요.') : '지원하지 않아요. 음성 팩이 저장돼 있어야 해요.');
        return (navigator.storage && navigator.storage.persist ? navigator.storage.persist().catch(function () { return false; }) : Promise.resolve(null)).then(function (p) {
          add(p === null ? 'warn' : p ? 'ok' : 'warn', '저장 보호', p === null ? '지원하지 않아요.' : p ? '브라우저가 이 저장본을 지우지 않도록 보호해요.' : '보호되지 않아요. 저장 공간이 부족하면 브라우저가 지울 수 있어요. (앱으로 설치하면 보호돼요)');
          add(o.online ? 'ok' : 'warn', '네트워크', o.online ? '온라인. 점검은 저장된 파일만 확인했어요. 실제 확인은 비행기 모드로 새로고침해 보세요.' : '지금 오프라인이에요. 이 화면이 보이면 저장본으로 동작하는 거예요.');
          var hard = items.filter(function (i) { return i.st === 'bad'; }).length, soft = items.filter(function (i) { return i.st === 'warn'; }).length;
          $('#chkSum').textContent = hard ? '문제 ' + hard + '건 — 아래 안내를 확인하세요.' : soft ? '사용 가능 · 확인 ' + soft + '건' : '오프라인 사용 가능 — 모두 정상이에요.';
          $('#chkSum').className = hard ? 'bad' : soft ? 'warn' : 'ok';
          $('#chkBody').innerHTML = items.map(function (i) { return row(i.name, i.st, i.detail); }).join('');
          $('#chkFix').hidden = !fixable;
        });
      });
    });
  }
  $('#btnCheck').addEventListener('click', runCheck);
  $('#chkClose').addEventListener('click', closeDlg);
  $('#chkFix').addEventListener('click', function () { $('#chkBody').innerHTML = '<p>다시 내려받는 중…</p>'; downloadAll(true).then(runCheck); });
  $('#btnDl').addEventListener('click', function () { downloadAll(true); });
  /* PWA 설치 마법사: 약관 → 설치 옵션 → 설치 (다운로드 버튼은 약관 확인 없이 바로 받아져요. 이 마법사는 웹앱 설치 전용이에요) */
  var wizStep = 1;
  function consented() { try { return localStorage.getItem('3dpill.consent') === '1.1.0'; } catch (e) { return false; } }
  function wizShow(n) {
    wizStep = n;
    $$('[data-wiz]').forEach(function (d) { d.hidden = +d.dataset.wiz !== n; });
    $$('#wizSteps i').forEach(function (i, k) { i.className = k + 1 === n ? 'on' : ''; });
    $('#wizBack').hidden = n !== 2; $('#wizNext').hidden = n === 3;
    $('#wizNext').textContent = n === 2 ? '설치' : '다음';
    $('#wizNext').disabled = n === 1 && !$('#wizAgree').checked;
    $('#wizCancel').textContent = n === 3 ? '닫기' : '취소';
  }
  function wizOpen() {
    var d = $('#wizDlg'); $('#wizTerms').src = 'terms.html'; $('#wizAgree').checked = consented();
    wizShow(consented() ? 2 : 1);
    if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute('open', '');
  }
  function wizClose() { var d = $('#wizDlg'); if (d.close) d.close(); else d.removeAttribute('open'); }
  function nativeInstall() {
    if (deferredInstall) { deferredInstall.prompt(); deferredInstall.userChoice.then(function () { deferredInstall = null; renderOff(); }); return 'prompt'; }
    return isIOS() ? 'ios' : (window.matchMedia && matchMedia('(display-mode: standalone)').matches) ? 'already' : 'menu';
  }
  $('#wizAgree').addEventListener('change', function () { if (wizStep === 1) $('#wizNext').disabled = !this.checked; });
  $('#wizBack').addEventListener('click', function () { wizShow(1); });
  $('#wizCancel').addEventListener('click', wizClose);
  $('#wizNext').addEventListener('click', function () {
    if (wizStep === 1) { try { localStorage.setItem('3dpill.consent', '1.1.0'); } catch (e) { } wizShow(2); return; }
    try { localStorage.setItem('3dpill.voicepack', $('#wizVoice').checked ? '1' : '0'); } catch (e) { }
    var open = $('#wizStartup').checked; wizShow(3); $('#wizMsg').textContent = '앱 화면·글꼴' + ($('#wizVoice').checked ? '·음성 팩' : '') + '을 이 기기에 저장하는 중…';
    var bar = $('#wizBar'); bar.style.width = '30%';
    downloadAll(false).then(function (fails) {
      bar.style.width = '100%';
      if (fails && fails.length) { $('#wizMsg').textContent = '일부 파일을 저장하지 못했어요. 설정 탭의 "오프라인 점검"에서 확인해 주세요.'; return; }
      var r = open ? nativeInstall() : 'skip';
      $('#wizMsg').textContent = '저장 완료. ' + ({ prompt: '브라우저의 설치 창에서 "설치"를 눌러 마무리해 주세요.', ios: '아이폰·아이패드: Safari 하단 공유 버튼 → "홈 화면에 추가"를 눌러 마무리해 주세요.', already: '이미 앱으로 실행 중이에요.', menu: '브라우저 메뉴(⋮ 또는 주소창 오른쪽)에서 "앱 설치" 또는 "홈 화면에 추가"를 눌러 마무리해 주세요.', skip: '인터넷 없이도 열려요.' })[r];
    });
  });
  $$('[data-install]').forEach(function (btn) { btn.addEventListener('click', wizOpen); });

  function beep(count, done) {
    var AC = window.AudioContext || window.webkitAudioContext; if (!cfg.beep || !AC) { done(); return; }
    actx = actx || new AC(); if (actx.state === 'suspended') actx.resume();
    var t0 = actx.currentTime + 0.02, gap = cfg.beepGap / 1000;
    for (var n = 0; n < count; n++) {
      var o = actx.createOscillator(), g = actx.createGain(), t = t0 + n * gap;
      o.type = 'sine'; o.frequency.value = cfg.beepFreq + state.target * 110;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(Math.max(volume(), 0.0001) * 0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.26);
    }
    beepTimers.push(setTimeout(done, count * cfg.beepGap + 150));
  }
  var DONE_MSG = '알림 재생 완료. 다시 들으려면 알림 버튼을 누르세요.';
  function setStatus(t) { $('#status').textContent = t; }
  function stopAlarm(msg) {
    token++; state.alarm = false; setStatus(typeof msg === 'string' ? msg : '');
    beepTimers.forEach(clearTimeout); beepTimers = [];
    if (audioEl) { audioEl.pause(); audioEl = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }
  function speakBrowser(text, tok) {
    if (!('speechSynthesis' in window)) { stopAlarm(DONE_MSG); return; }
    var u = new SpeechSynthesisUtterance(text), v = pickVoice();
    u.lang = 'ko-KR'; if (v) u.voice = v; u.volume = volume(); u.rate = cfg.rate; u.pitch = cfg.pitch;
    var ka = null;
    if (v && /google/i.test(v.name)) ka = setInterval(function () { if (speechSynthesis.speaking) { speechSynthesis.pause(); speechSynthesis.resume(); } }, 9000);   // Google 음성 15초 끊김 우회
    u.onend = u.onerror = function () { clearInterval(ka); if (tok === token) stopAlarm(DONE_MSG); };
    speechSynthesis.speak(u);
  }
  function speak(text, tok) {
    var f = cfg.engine !== 'browser' && PACK['ko-KR-F|' + text];
    if (!f) { speakBrowser(text, tok); return; }
    var el = new Audio(f); audioEl = el; el.volume = volume(); el.playbackRate = cfg.rate;
    el.onended = function () { if (tok === token) stopAlarm(DONE_MSG); };
    el.onerror = function () { if (tok === token) speakBrowser(text, tok); };   // 파일이 없으면 브라우저 음성으로
    el.play().catch(function () { if (tok === token) speakBrowser(text, tok); });
  }
  function startAlarm() {
    stopAlarm(); state.alarm = true; var tok = token; setStatus('알림음 재생 중...'); refreshVoiceInfo();
    beep(state.target + 1, function () { if (state.alarm && tok === token) speak(SPEECH[state.target], tok); });
  }
  $('#play').addEventListener('click', startAlarm);
  $('#stop').addEventListener('click', function () { stopAlarm('소리를 멈췄습니다.'); });

  /* ---------- 설정 탭 ---------- */
  $$('[data-tab]').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('[data-tab]').forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
      $$('[data-panel]').forEach(function (p) { p.hidden = p.dataset.panel !== b.dataset.tab; });
      if (b.dataset.tab === 'play') resize();
    });
  });
  function syncForm() {
    $$('[data-cfg]').forEach(function (el) { if (!(el.dataset.cfg in cfg)) return; var v = cfg[el.dataset.cfg]; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; var o = el.parentNode.querySelector('output'); if (o) o.textContent = el.value; });
    $$('[data-text]').forEach(function (el) { el.value = cfg.texts[+el.dataset.text]; });
    $('#vol').value = cfg.volume; $('#volv').textContent = cfg.volume + '%';
    fillVoiceList();
  }
  $('#voicePick').addEventListener('change', function (e) {
    var v = e.target.value;
    if (v === 'auto' || v === 'pack') { cfg.engine = v; } else { cfg.engine = 'browser'; cfg.voiceName = v.slice(2); }
    saveCfg(); refreshVoiceInfo();
  });
  $$('[data-cfg]').forEach(function (el) {
    el.addEventListener('input', function () {
      var k = el.dataset.cfg, v = el.type === 'checkbox' ? el.checked : (el.type === 'range' || el.type === 'number') ? +el.value : el.value;
      cfg[k] = v; var o = el.parentNode.querySelector('output'); if (o) o.textContent = el.value; saveCfg(); refreshVoiceInfo();
    });
  });
  $$('[data-text]').forEach(function (el) {
    el.addEventListener('input', function () { cfg.texts[+el.dataset.text] = el.value.trim() || DEFAULT_TEXTS[+el.dataset.text]; saveCfg(); updateText(); refreshVoiceInfo(); });
  });
  $('#vol').addEventListener('input', function (e) { cfg.volume = +e.target.value; $('#volv').textContent = e.target.value + '%'; saveCfg(); });
  $('#cfgReset').addEventListener('click', function () { stopAlarm(); cfg = JSON.parse(JSON.stringify(DEFAULTS)); SPEECH = cfg.texts; saveCfg(); syncForm(); updateText(); refreshVoiceInfo(); });
  $('#cfgTest').addEventListener('click', function () { $('[data-tab="play"]').click(); startAlarm(); });
  syncForm(); refreshVoiceInfo();

  /* ---------- 렌더 루프 ---------- */
  function resize() {
    var r = cv.parentNode.getBoundingClientRect(); if (!r.width) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  var last = performance.now();
  function smooth(k) { return k * k * (3 - 2 * k); }
  function frame(now) {
    var dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (animating) {
      var f = 1 - Math.pow(0.0004, dt);
      pivot.quaternion.slerp(tq, f); az += (tAz - az) * f; el += (tEl - el) * f; dist += (tDist - dist) * f;
      if (pivot.quaternion.angleTo(tq) < 0.002 && Math.abs(tAz - az) < 0.002 && Math.abs(tEl - el) < 0.002) { pivot.quaternion.copy(tq); az = tAz; el = tEl; dist = tDist; animating = false; }
    }
    var d = dist * (camera.aspect < 1.2 ? 1.5 : 1);
    camera.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d); camera.lookAt(0, 0, 0);

    var ledOn = state.cond !== 'A', tacOn = state.cond === 'C', lc = ledHex();
    for (var i = 0; i < 3; i++) {
      var L = lids[i], k = Math.min(1, (now - L.t0) / 450);
      L.cur = L.from + (L.to - L.from) * smooth(k);            // 450ms 부드럽게 열림 (원본과 같음)
      L.p.rotation.x = -L.cur;
      // 시청각(B·C): 대상 칸은 켜져 있고, 뚜껑이 열린 칸은 하늘색으로 깜빡여요
      var on = ledOn && (i === state.target || state.open[i]);
      if (on && state.open[i] && cfg.blink) on = Math.floor(now / cfg.blinkMs) % 2 === 0;
      leds[i].material.color.setHex(on ? lc : 0x9aa1ad);
      halos[i].material.color.setHex(lc); halos[i].visible = on;
      ribs[i].visible = tacOn;
    }
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
