/* 스마트 약통 3D — three.js(r160) 전역 빌드 사용. 단위: 1 = 10mm (약통 24 × 17 × 6.5) */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- 설정 (이 브라우저에 저장) ---------- */
  var DEFAULT_TEXTS = [
    '아침 약 시간입니다. 왼쪽 일번 칸을 열어 주세요.',
    '점심 약 시간입니다. 가운데 이번 칸을 열어 주세요.',
    '저녁 약 시간입니다. 오른쪽 삼번 칸을 열어 주세요.'
  ];
  var DEFAULTS = { engine: 'auto', rate: 1, pitch: 1, voiceName: '', volume: 35, beep: true, beepFreq: 784, beepGap: 320,
    blink: true, blinkMs: 450, ledColor: '#1ec8ff', openDeg: 112, stepDeg: 30, texts: DEFAULT_TEXTS.slice() };
  var cfg = (function () {
    var c = JSON.parse(JSON.stringify(DEFAULTS));
    try { var o = JSON.parse(localStorage.getItem('3dpill.cfg') || '{}'); Object.keys(o).forEach(function (k) { if (k in c) c[k] = o[k]; }); } catch (e) { }
    if (!Array.isArray(c.texts) || c.texts.length !== 3) c.texts = DEFAULT_TEXTS.slice();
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
  var state = { target: 0, cond: 'C', open: [false, false, false], openAng: [0, 0, 0], alarm: false };

  /* ---------- three 기본 ---------- */
  var cv = $('#cv'), renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  } catch (e) { $('#nogl').style.display = 'flex'; cv.style.display = 'none'; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 300);
  var camDist = 60, camTarget = 60;
  // 그림자 없는 밝고 고른 조명 (글씨가 가려지지 않도록)
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe4e7ee, 2.1));
  var sun = new THREE.DirectionalLight(0xffffff, 0.9);
  sun.position.set(-14, 30, 20);
  scene.add(sun);

  var pivot = new THREE.Group();   // 사용자 회전이 걸리는 그룹
  scene.add(pivot);

  /* ---------- 재료 · 도형 도우미 ---------- */
  function mat(c, r, m) { return new THREE.MeshStandardMaterial({ color: c, roughness: r == null ? 0.55 : r, metalness: m || 0 }); }
  var M = {
    white: mat(0xf3f4f6, 0.5), shell: mat(0xe9ebef, 0.55), inner: mat(0xf4f5f7, 0.8), wall: mat(0xa9adb3, 0.85),
    navy: mat(0x1d2a44, 0.5), pad: mat(0x1f3350, 0.9), blue: mat(0x2e5be6, 0.4)
  };

  /* 둥근 모서리 상자: 가로 w, 세로(z) d, 높이 h, 모서리 r, 모따기 b. 원점 = 바닥 중앙 */
  function rbox(w, d, h, r, b) {
    b = Math.min(b == null ? 0.1 : b, h / 2 - 0.01, r - 0.005);
    var iw = w - 2 * b, id = d - 2 * b, ir = Math.max(r - b, 0.01), s = new THREE.Shape();
    var x = -iw / 2, y = -id / 2;
    s.moveTo(x + ir, y); s.lineTo(x + iw - ir, y); s.quadraticCurveTo(x + iw, y, x + iw, y + ir);
    s.lineTo(x + iw, y + id - ir); s.quadraticCurveTo(x + iw, y + id, x + iw - ir, y + id);
    s.lineTo(x + ir, y + id); s.quadraticCurveTo(x, y + id, x, y + id - ir);
    s.lineTo(x, y + ir); s.quadraticCurveTo(x, y, x + ir, y);
    var g = new THREE.ExtrudeGeometry(s, { depth: Math.max(h - 2 * b, 0.01), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 8 });
    g.rotateX(-Math.PI / 2);
    g.computeBoundingBox();
    g.translate(0, -g.boundingBox.min.y, 0);
    return g;
  }
  function mesh(g, m) { return new THREE.Mesh(g, m); }

  /* 글자판 텍스처 */
  function labelTex(num, name, color) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 512;
    var g = c.getContext('2d'); g.clearRect(0, 0, 256, 512);
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 150px Pretendard,"Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.fillText(num, 128, 150);
    g.font = '800 96px Pretendard,"Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.fillText(name, 128, 300);
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  }

  /* ---------- 약통 본체 ---------- */
  var W = 24, D = 17, SLAB = 2.6, WALL_H = 1.7, TOP = SLAB + WALL_H;
  var body = new THREE.Group(); pivot.add(body);
  body.position.y = -TOP / 2 - 0.3;

  var slab = mesh(rbox(W, D, SLAB, 1.6, 0.18), M.shell); body.add(slab);

  var CW = 7.3, GAP = 0.45, lids = [];
  for (var i = 0; i < 3; i++) {
    var cx = (i - 1) * (CW + GAP);
    // 칸 안쪽(오목) : 벽 4개 + 바닥
    var cell = new THREE.Group(); cell.position.set(cx, SLAB, 0); body.add(cell);
    var iw = CW - 0.2, id = D - 2.2, t = 0.28;
    [[0, -id / 2, iw, t], [0, id / 2, iw, t], [-iw / 2, 0, t, id], [iw / 2, 0, t, id]].forEach(function (p) {
      var wl = mesh(new THREE.BoxGeometry(p[2], WALL_H, p[3]), M.wall); wl.position.set(p[0], WALL_H / 2, p[1]); cell.add(wl);
    });
    var fl = mesh(new THREE.BoxGeometry(iw - t, 0.2, id - t), M.inner); fl.position.y = 0.1; cell.add(fl);
    // 뚜껑 : 뒤쪽 경첩(z=-D/2+0.6)을 축으로 회전
    var hinge = new THREE.Group(); hinge.position.set(cx, TOP + 0.02, -D / 2 + 1.9); body.add(hinge);
    var lw = CW - 0.1, ld = D - 3.2, lh = 0.9;
    var isBlue = i === 1;
    var lid = new THREE.Group(); lid.position.z = ld / 2; hinge.add(lid);
    var shell = mesh(rbox(lw, ld, lh, 1.0, 0.16), isBlue ? M.blue : M.white); lid.add(shell);
    // 글자
    var tex = labelTex(String(i + 1), NAMES[i], isBlue ? '#ffffff' : '#1d2a44');
    var lab = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 7.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    lab.renderOrder = 2; lab.rotation.x = -Math.PI / 2; lab.position.set(0, lh + 0.012, -1.2); lid.add(lab);
    // 뒤쪽 색 띠
    var band = mesh(new THREE.BoxGeometry(lw * 0.6, 0.1, 0.42), new THREE.MeshStandardMaterial({ color: COLORS[i], roughness: 0.4 }), false);
    band.position.set(0, lh + 0.04, -ld / 2 + 1.1); if (i !== 1) lid.add(band);
    // 손잡이 홈
    var grip = mesh(new THREE.BoxGeometry(lw * 0.55, 0.14, 0.55), isBlue ? mat(0x0f1d52, 0.6) : M.navy, false);
    var step = mesh(rbox(lw * 0.72, 1.3, 0.3, 0.3, 0.06), isBlue ? M.blue : M.white);
    step.position.set(0, lh, ld / 2 - 0.95); lid.add(step);
    grip.position.set(0, lh + 0.36, ld / 2 - 0.95); lid.add(grip);
    // 돌출 표식 : 칸 번호만큼의 짧은 세로 줄 (C 조건에서만, 세 칸 모두)
    var tactile = new THREE.Group(); tactile.visible = false; lid.add(tactile);
    for (var n = 0; n <= i; n++) {
      var bar = mesh(new THREE.BoxGeometry(0.22, 0.22, 1.7), new THREE.MeshStandardMaterial({ color: isBlue ? 0xffffff : 0xc3c8d0, roughness: 0.5 }), false);
      bar.position.set((n - i / 2) * 0.62, lh + 0.1, 2.2); tactile.add(bar);
    }
    // LED : 각 칸 앞쪽 테두리에 붙인 작대기 모양 (뚜껑이 열려도 보임)
    var led = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.22, 0.36), new THREE.MeshBasicMaterial({ color: 0xb9bec6 }));
    led.position.set(cx, TOP + 0.11, D / 2 - 0.6); body.add(led);
    var halo = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 0.75), new THREE.MeshBasicMaterial({ color: 0x1ec8ff, transparent: true, opacity: 0.3, depthWrite: false }));
    halo.position.copy(led.position); halo.visible = false; body.add(halo);
    lids.push({ hinge: hinge, led: led, halo: halo, tactile: tactile });
  }
  // 본체 윗면 : 앞 왼쪽 남색 막대, 뒤 오른쪽 스피커 홈 6줄
  var fb = mesh(new THREE.BoxGeometry(1.1, 0.1, 0.32), M.navy, false); fb.position.set(-W / 2 + 1.3, TOP + 0.05, D / 2 - 0.6); body.add(fb);
  for (var q = 0; q < 6; q++) {
    var sl = mesh(new THREE.BoxGeometry(0.1, 0.1, 0.95), M.navy, false);
    sl.position.set(W / 2 - 3.2 + q * 0.42, TOP + 0.05, -D / 2 + 0.75); body.add(sl);
  }
  // 앞면 가는 홈선 (칸 사이)
  [-1, 1].forEach(function (s) {
    var gr = mesh(new THREE.BoxGeometry(0.06, 0.04, D - 2), mat(0xb7bcc6, 0.9), false);
    gr.position.set(s * (CW + GAP) / 2, SLAB + 0.03, 0); body.add(gr);
  });

  /* ---------- 바닥 패드 4개 (34 × 27 × 5 mm → 3.4 × 0.5 × 2.7) ---------- */
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {
    var pad = mesh(rbox(3.4, 2.7, 0.5, 0.7, 0.12), M.pad);
    pad.rotation.x = Math.PI; // 아래로 향함
    pad.position.set(p[0] * (W / 2 - 3.2), 0.0, p[1] * (D / 2 - 2.8));
    body.add(pad);
    // 접촉면 홈 5줄
    for (var g = -2; g <= 2; g++) {
      var gv = mesh(new THREE.BoxGeometry(2.4, 0.04, 0.07), mat(0xffffff, 0.6), false);
      gv.position.set(p[0] * (W / 2 - 3.2), -0.51, p[1] * (D / 2 - 2.8) + g * 0.42); body.add(gv);
    }
  });

  /* ---------- 회전 (무제한 · 쿼터니언) ---------- */
  var HOME = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, -0.55, 0, 'YXZ'));
  pivot.quaternion.copy(HOME);
  var tq = pivot.quaternion.clone(), animating = false;
  var AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
  function rotWorld(axis, ang) { pivot.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, ang)).normalize(); }
  function goTo(q) { tq.copy(q); animating = true; }
  function stepFrom(axis, ang) {
    var base = animating ? tq : pivot.quaternion;
    goTo(new THREE.Quaternion().setFromAxisAngle(axis, ang).multiply(base).normalize());
  }

  var drag = null, pts = {}, pinch0 = 0;
  cv.addEventListener('pointerdown', function (e) {
    cv.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    animating = false; cv.focus({ preventScroll: true });
    var ids = Object.keys(pts);
    if (ids.length === 2) { pinch0 = dist2(); drag = null; } else drag = { x: e.clientX, y: e.clientY };
  });
  cv.addEventListener('pointermove', function (e) {
    if (!pts[e.pointerId]) return;
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pts);
    if (ids.length === 2) { var d = dist2(); if (pinch0) camTarget = clamp(camTarget * pinch0 / d, 24, 110); pinch0 = d; return; }
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    rotWorld(AY, dx * 0.009); rotWorld(AX, dy * 0.009);
  });
  function up(e) { delete pts[e.pointerId]; drag = null; pinch0 = 0; }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  function dist2() { var a = Object.keys(pts).map(function (k) { return pts[k]; }); return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; }
  cv.addEventListener('wheel', function (e) { e.preventDefault(); camTarget = clamp(camTarget * Math.exp(e.deltaY * 0.0012), 24, 110); }, { passive: false });
  cv.addEventListener('keydown', function (e) {
    var k = { ArrowLeft: [AY, -0.12], ArrowRight: [AY, 0.12], ArrowUp: [AX, -0.12], ArrowDown: [AX, 0.12] }[e.key];
    if (k) { e.preventDefault(); animating = false; rotWorld(k[0], k[1]); }
    else if (e.key === '+' || e.key === '=') camTarget = clamp(camTarget * 0.9, 24, 110);
    else if (e.key === '-') camTarget = clamp(camTarget * 1.1, 24, 110);
  });
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- 버튼 ---------- */
  function refreshLidButtons() {
    $$('[data-lid]').forEach(function (b) { var i = +b.dataset.lid; b.textContent = (i + 1) + ' ' + NAMES[i] + (state.open[i] ? ' 닫기' : ' 열기'); });
  }
  $$('[data-lid]').forEach(function (b) { b.addEventListener('click', function () { var i = +b.dataset.lid; state.open[i] = !state.open[i]; refreshLidButtons(); }); });
  $('#reset').addEventListener('click', function () { goTo(HOME); camTarget = 60; });
  $$('[data-view]').forEach(function (b) {
    b.addEventListener('click', function () {
      goTo(new THREE.Quaternion().setFromEuler(b.dataset.view === 'bottom' ? new THREE.Euler(-1.35, 0.35, 0, 'YXZ') : new THREE.Euler(1.45, 0, 0, 'YXZ')));
    });
  });
  $$('[data-step]').forEach(function (b) { b.addEventListener('click', function () { stepFrom(b.dataset.step === 'y' ? AY : AX, cfg.stepDeg * Math.PI / 180); }); });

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
  function fillVoiceList() {
    var sel = $('#voiceName'); if (!sel) return;
    var cur = cfg.voiceName; sel.innerHTML = '<option value="">자동 (여성 한국어 음성 우선)</option>';
    koVoices().forEach(function (v) { var o = document.createElement('option'); o.value = v.name; o.textContent = v.name; if (v.name === cur) o.selected = true; sel.appendChild(o); });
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

  /* 음성 팩을 열 때 자동으로 내려받아 두기 (PWA처럼, 이후 오프라인 재생) */
  var CACHE = '3dpill-voice-v1', cachedAll = false;
  function packFiles() { return Object.keys(PACK).map(function (k) { return 'voice/' + PACK[k].replace(/^voice\//, ''); }); }
  function downloadPack(force) {
    if (!('caches' in window)) return Promise.resolve();
    return caches.open(CACHE).then(function (c) {
      return Promise.all(packFiles().concat(['voice/manifest.json']).map(function (u) {
        return (force ? Promise.resolve(null) : c.match(u)).then(function (hit) {
          if (hit) return true;
          return fetch(u, { cache: 'reload' }).then(function (r) { if (!r.ok) throw 0; return c.put(u, r); }).then(function () { return true; });
        });
      }));
    }).then(function () { cachedAll = true; refreshVoiceInfo(); }).catch(function () { cachedAll = false; refreshVoiceInfo(); });
  }
  function checkCached() {
    if (!('caches' in window)) return Promise.resolve();
    return caches.open(CACHE).then(function (c) { return Promise.all(packFiles().map(function (u) { return c.match(u); })); }).then(function (r) { cachedAll = r.length > 0 && r.every(Boolean); });
  }
  function loadPack() {
    return fetch('voice/manifest.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).catch(function () { return {}; }).then(function (m) { PACK = m || {}; packReady = true; return checkCached(); }).then(function () { refreshVoiceInfo(); return downloadPack(false); });
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { });
  loadPack();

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
    $$('[data-cfg]').forEach(function (el) { var v = cfg[el.dataset.cfg]; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; var o = el.parentNode.querySelector('output'); if (o) o.textContent = el.value; });
    $$('[data-text]').forEach(function (el) { el.value = cfg.texts[+el.dataset.text]; });
    $('#vol').value = cfg.volume; $('#volv').textContent = cfg.volume + '%';
    fillVoiceList();
  }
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
  $('#packRedo').addEventListener('click', function () { $('#packState').textContent = '음성 팩: 다시 내려받는 중…'; downloadPack(true); });
  $('#cfgTest').addEventListener('click', function () { $('[data-tab="play"]').click(); startAlarm(); });
  syncForm(); refreshVoiceInfo();

  /* ---------- 렌더 루프 ---------- */
  function resize() {
    var r = cv.parentNode.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  var last = performance.now();
  function frame(now) {
    var dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (animating) {
      pivot.quaternion.slerp(tq, 1 - Math.pow(0.0004, dt));
      if (pivot.quaternion.angleTo(tq) < 0.002) { pivot.quaternion.copy(tq); animating = false; }
    }
    camDist += (camTarget - camDist) * (1 - Math.pow(0.002, dt));
    camera.position.set(0, 0, camDist * (camera.aspect < 1.2 ? 1.5 : 1)); camera.lookAt(0, 0, 0);

    var ledOn = state.cond !== 'A', tacOn = state.cond === 'C';
    for (var i = 0; i < 3; i++) {
      var L = lids[i], tgt = state.openAng[i] += ((state.open[i] ? cfg.openDeg * Math.PI / 180 : 0) - state.openAng[i]) * (1 - Math.pow(0.0008, dt));
      L.hinge.rotation.x = -tgt;
      // 시청각(B·C): 대상 칸은 켜져 있고, 뚜껑이 열린 칸은 하늘색으로 깜빡여요
      var on = ledOn && (i === state.target || state.open[i]);
      if (on && state.open[i] && cfg.blink) on = Math.floor(now / cfg.blinkMs) % 2 === 0;
      L.led.material.color.setHex(on ? ledHex() : 0xb9bec6);
      L.halo.material.color.setHex(ledHex()); L.halo.visible = on;
      L.tactile.visible = tacOn;
    }
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
