/* PAL Edu Book — 책 스캔 (카메라 촬영 · 모서리 자동 찾기 · 반듯하게 펴기 · 깔끔하게 보정)
 *  - 모서리 찾기: OpenCV.js(오픈소스, Apache-2.0, /paledubook/vendor/opencv) 윤곽선 검출. 못 불러오면 손으로 모서리를 맞춰요.
 *  - 펴기: 네 모서리 → 직사각형 원근 변환(호모그래피)  - 보정: 그림자·누런 종이를 하얗게(배경 조명 나누기) + 글자 진하게
 *  PEB.scan.open({ title, single, onSave(canvas, info) → Promise }) 로 스캐너 화면을 띄워요. */
(function (g) {
  'use strict';
  const PEB = g.PEB = g.PEB || {};
  const OUT_MAX = 1800; // 저장할 페이지 긴 변(px)

  /* ---------- OpenCV.js 불러오기 (스캐너를 열 때 한 번만) ---------- */
  let cvP = null;
  // Emscripten 모듈은 then 이 있어서 Promise 로 넘기면 자기 자신을 끝없이 기다려요 → then 을 떼어 내요
  const disarm = (c) => { if (c && typeof c.then === 'function') { try { delete c.then; } catch (e) {} if (typeof c.then === 'function') try { c.then = undefined; } catch (e) {} } };
  function loadCv() {
    if (cvP) return cvP;
    cvP = new Promise((res) => {
      if (g.cv && g.cv.Mat) { disarm(g.cv); return res(g.cv); }
      const s = document.createElement('script'); s.src = '/paledubook/vendor/opencv/opencv.js'; s.async = true;
      const t = setTimeout(() => res(null), 45000);
      s.onload = () => {
        const c = g.cv; if (!c) { clearTimeout(t); return res(null); }
        const ready = () => { if (g.cv && g.cv.Mat) { clearTimeout(t); disarm(g.cv); res(g.cv); return true; } return false; };
        if (ready()) return;
        // Emscripten 모듈: 준비되면 onRuntimeInitialized
        const prev = c.onRuntimeInitialized; c.onRuntimeInitialized = () => { if (prev) try { prev(); } catch (e) {} ready(); };
        const iv = setInterval(() => { if (ready()) clearInterval(iv); }, 200); setTimeout(() => clearInterval(iv), 45000);
      };
      s.onerror = () => { clearTimeout(t); res(null); };
      document.head.appendChild(s);
    });
    return cvP;
  }

  /* ---------- 캔버스 도구 ---------- */
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  function fit(src, max) { const sw = src.videoWidth || src.naturalWidth || src.width, sh = src.videoHeight || src.naturalHeight || src.height; const k = Math.min(1, max / Math.max(sw, sh)); const c = mk(sw * k, sh * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c; }
  function rotate(cv, quarter) { quarter = ((quarter % 4) + 4) % 4; if (!quarter) return cv; const c = quarter % 2 ? mk(cv.height, cv.width) : mk(cv.width, cv.height); const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate((quarter * Math.PI) / 2); x.drawImage(cv, -cv.width / 2, -cv.height / 2); return c; }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // 네 점을 왼위 · 오른위 · 오른아래 · 왼아래 순서로
  function order(pts) {
    const s = pts.slice().sort((a, b) => a.x + a.y - (b.x + b.y)); const tl = s[0], br = s[3];
    const rest = [s[1], s[2]].sort((a, b) => a.y - a.x - (b.y - b.x)); return [tl, rest[0], br, rest[1]];
  }
  const inset = (w, h, k) => [{ x: w * k, y: h * k }, { x: w * (1 - k), y: h * k }, { x: w * (1 - k), y: h * (1 - k) }, { x: w * k, y: h * (1 - k) }];
  const polyArea = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;

  /* ---------- 모서리 찾기 (OpenCV) ---------- */
  function detect(cv, canvas) {
    if (!cv) return null;
    const W = canvas.width, H = canvas.height, k = Math.min(1, 560 / Math.max(W, H));
    const small = k < 1 ? fit(canvas, 560) : canvas; const w = small.width, h = small.height;
    const mats = []; const M = (m) => { mats.push(m); return m; };
    let best = null;
    try {
      const src = M(cv.imread(small)), gray = M(new cv.Mat());
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY); cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
      const kern = M(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5)));
      const tryMask = (bin) => {
        const cs = M(new cv.MatVector()), hi = M(new cv.Mat());
        cv.findContours(bin, cs, hi, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
        for (let i = 0; i < cs.size(); i++) {
          const c = cs.get(i); const area = cv.contourArea(c);
          if (area < w * h * 0.12) { c.delete(); continue; }
          const hull = new cv.Mat(); cv.convexHull(c, hull, false, true);
          const peri = cv.arcLength(hull, true); let quad = null;
          for (let e = 0.02; e <= 0.1 && !quad; e += 0.01) { const ap = new cv.Mat(); cv.approxPolyDP(hull, ap, e * peri, true); if (ap.rows === 4) { quad = []; for (let j = 0; j < 4; j++) quad.push({ x: ap.data32S[j * 2], y: ap.data32S[j * 2 + 1] }); } ap.delete(); }
          if (!quad) { const r = cv.minAreaRect(hull); quad = cv.RotatedRect.points(r).map((p) => ({ x: p.x, y: p.y })); }
          const a = polyArea(quad);
          if (a > w * h * 0.12 && a < w * h * 0.995 && (!best || a > best.a)) best = { a, quad };
          hull.delete(); c.delete();
        }
      };
      const edges = M(new cv.Mat()); cv.Canny(gray, edges, 40, 140); cv.morphologyEx(edges, edges, cv.MORPH_CLOSE, kern); cv.dilate(edges, edges, kern);
      tryMask(edges);
      if (!best) { const th = M(new cv.Mat()); cv.threshold(gray, th, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU); cv.morphologyEx(th, th, cv.MORPH_OPEN, kern); tryMask(th); }
    } catch (e) { console.warn('모서리 찾기 실패', e); best = null; }
    mats.forEach((m) => { try { m.delete(); } catch (e) {} });
    if (!best) return null;
    return order(best.quad.map((p) => ({ x: Math.min(W, Math.max(0, p.x / k)), y: Math.min(H, Math.max(0, p.y / k)) })));
  }

  /* ---------- 반듯하게 펴기 (원근 변환) ---------- */
  function outSize(q) {
    let ow = Math.max(dist(q[0], q[1]), dist(q[3], q[2])), oh = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
    const k = Math.min(1, OUT_MAX / Math.max(ow, oh)); return [Math.max(8, Math.round(ow * k)), Math.max(8, Math.round(oh * k))];
  }
  // 8개 미지수 연립방정식 (가우스 소거) — 결과 화면 (u,v) → 원본 (x,y)
  function homography(from, to) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) { const { x, y } = from[i], X = to[i].x, Y = to[i].y; A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]); b.push(X); A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]); b.push(Y); }
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
      for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
    }
    return b.map((v, i) => v / A[i][i]);
  }
  // 가장자리 1% 를 잘라 책상 · 그림자 띠를 없애요
  function trim(c) { const mx = Math.round(c.width * 0.01), my = Math.round(c.height * 0.01); if (mx < 2 || my < 2) return c; const o = mk(c.width - mx * 2, c.height - my * 2); o.getContext('2d').drawImage(c, -mx, -my); return o; }
  function warp(src, q, cv) { return trim(warp0(src, q, cv)); }
  function warp0(src, q, cv) {
    const [ow, oh] = outSize(q);
    if (cv) {
      try {
        const s = cv.imread(src), d = new cv.Mat();
        const a = cv.matFromArray(4, 1, cv.CV_32FC2, q.flatMap((p) => [p.x, p.y])), b = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, ow, 0, ow, oh, 0, oh]);
        const T = cv.getPerspectiveTransform(a, b); cv.warpPerspective(s, d, T, new cv.Size(ow, oh), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
        const out = mk(ow, oh); cv.imshow(out, d); [s, d, a, b, T].forEach((m) => m.delete()); return out;
      } catch (e) { console.warn('OpenCV 변환 실패, 직접 계산', e); }
    }
    const h = homography([{ x: 0, y: 0 }, { x: ow, y: 0 }, { x: ow, y: oh }, { x: 0, y: oh }], q);
    const sw = src.width, sh = src.height, sd = src.getContext('2d').getImageData(0, 0, sw, sh).data;
    const out = mk(ow, oh), ctx = out.getContext('2d'), img = ctx.createImageData(ow, oh), od = img.data;
    for (let v = 0; v < oh; v++) for (let u = 0; u < ow; u++) {
      const z = h[6] * u + h[7] * v + 1, x = (h[0] * u + h[1] * v + h[2]) / z, y = (h[3] * u + h[4] * v + h[5]) / z;
      const x0 = Math.max(0, Math.min(sw - 2, Math.floor(x))), y0 = Math.max(0, Math.min(sh - 2, Math.floor(y))), fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, o = (v * ow + u) * 4;
      for (let c = 0; c < 3; c++) od[o + c] = (sd[i00 + c] * (1 - fx) + sd[i10 + c] * fx) * (1 - fy) + (sd[i01 + c] * (1 - fx) + sd[i11 + c] * fx) * fy;
      od[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0); return out;
  }

  /* ---------- 깔끔하게 (그림자 · 누런 종이 → 흰 종이, 글자 진하게) ---------- */
  const MODES = { clean: '깔끔하게', color: '원본 색', gray: '회색', bw: '흑백 (글자 또렷)' };
  function enhance(src, mode) {
    const out = mk(src.width, src.height), ctx = out.getContext('2d'); ctx.drawImage(src, 0, 0);
    if (mode === 'color') return out;
    const W = out.width, H = out.height, img = ctx.getImageData(0, 0, W, H), d = img.data;
    // 1) 배경 밝기 지도: 칸마다 밝은 쪽(상위 값) → 이웃 최댓값 → 흐리게 → 원래 크기로
    const B = Math.max(8, Math.round(Math.min(W, H) / 48)), gw = Math.ceil(W / B), gh = Math.ceil(H / B);
    // 칸마다 두 번째로 밝은 점의 밝기 · R · G · B (종이 색) → 채널마다 지도를 만들어 누런 종이도 하얗게
    let grids = [0, 1, 2, 3].map(() => new Float32Array(gw * gh));
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      let mx = -1, m2 = -1, i1 = -1, i2 = -1; const x1 = Math.min(W, (gx + 1) * B), y1 = Math.min(H, (gy + 1) * B);
      for (let y = gy * B; y < y1; y += 2) for (let x = gx * B; x < x1; x += 2) { const i = (y * W + x) * 4, l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; if (l > mx) { m2 = mx; i2 = i1; mx = l; i1 = i; } else if (l > m2) { m2 = l; i2 = i; } }
      const i = i2 >= 0 ? i2 : i1, c = gy * gw + gx; if (i < 0) continue;
      grids[0][c] = i2 >= 0 ? m2 : mx; grids[1][c] = d[i]; grids[2][c] = d[i + 1]; grids[3][c] = d[i + 2];
    }
    const pass = (grid, fn) => { const n = new Float32Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let acc = 0, cnt = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const v = grid[yy * gw + xx]; if (fn === 'max') acc = Math.max(acc, v); else { acc += v; cnt++; } } n[y * gw + x] = fn === 'max' ? acc : acc / cnt; } return n; };
    grids = grids.map((gr) => { gr = pass(gr, 'max'); for (let k = 0; k < 3; k++) gr = pass(gr, 'avg'); return gr; });
    const bgAt = (grid, x, y) => { const fx = Math.min(gw - 1.001, Math.max(0, x / B - 0.5)), fy = Math.min(gh - 1.001, Math.max(0, y / B - 0.5)); const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1); return (grid[y0 * gw + x0] * (1 - tx) + grid[y0 * gw + x1] * tx) * (1 - ty) + (grid[y1 * gw + x0] * (1 - tx) + grid[y1 * gw + x1] * tx) * ty; };
    // 2) 나누기 + 레벨 조정
    const lut = new Uint8ClampedArray(256 * 4); // 0~1023 → 0~255 (곡선)
    const black = mode === 'bw' ? 0.55 : 0.18, white = mode === 'bw' ? 0.9 : 0.94, gam = mode === 'bw' ? 1.6 : 1.25;
    for (let i = 0; i < lut.length; i++) { let v = (i / (lut.length - 1) - black) / (white - black); v = Math.max(0, Math.min(1, v)); lut[i] = Math.round(255 * Math.pow(v, gam)); }
    const L = lut.length - 1;
    const gray = mode === 'gray' || mode === 'bw';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (gray) { const l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / Math.max(40, bgAt(grids[0], x, y)); const v = lut[Math.min(L, Math.round(l * L))]; d[i] = d[i + 1] = d[i + 2] = v; continue; }
      let r = d[i] / Math.max(40, bgAt(grids[1], x, y)), gg = d[i + 1] / Math.max(40, bgAt(grids[2], x, y)), b = d[i + 2] / Math.max(40, bgAt(grids[3], x, y));
      const m = (r + gg + b) / 3; r = m + (r - m) * 1.2; gg = m + (gg - m) * 1.2; b = m + (b - m) * 1.2; // 형광펜 · 색 글씨는 살려요
      d[i] = lut[Math.max(0, Math.min(L, Math.round(r * L)))]; d[i + 1] = lut[Math.max(0, Math.min(L, Math.round(gg * L)))]; d[i + 2] = lut[Math.max(0, Math.min(L, Math.round(b * L)))];
    }
    ctx.putImageData(img, 0, 0); return out;
  }
  function splitHalves(cv) { const w = Math.floor(cv.width / 2); const a = mk(w, cv.height), b = mk(cv.width - w, cv.height); a.getContext('2d').drawImage(cv, 0, 0); b.getContext('2d').drawImage(cv, -w, 0); return [a, b]; }
  const loadImg = (file) => new Promise((res, rej) => { const u = URL.createObjectURL(file); const im = new Image(); im.onload = () => { res(im); setTimeout(() => URL.revokeObjectURL(u), 1000); }; im.onerror = () => rej(new Error('사진을 열지 못했어요: ' + file.name)); im.src = u; });

  /* ---------- 스캐너 화면 ---------- */
  function open(opts) {
    opts = opts || {};
    const { el, toast } = PEB;
    let stream = null, cv = null, live = null, liveTimer = 0, closed = false, saved = 0, busy = false;
    let auto = !opts.single && localStorage.getItem('peb:auto') === '1', stable = 0, lastQ = null;
    let mode = localStorage.getItem('peb:mode') || 'clean', split = false;
    const video = el('video', { class: 'sc-video', playsinline: true, muted: true, autoplay: true });
    const over = el('canvas', { class: 'sc-over' });
    const status = el('div', { class: 'sc-status' }, '카메라를 켜는 중…');
    const count = el('span', { class: 'sc-count' }, '');
    const thumbs = el('div', { class: 'sc-thumbs' });
    const fileIn = el('input', { type: 'file', accept: 'image/*', multiple: !opts.single, hidden: true, onchange: (e) => { const fs = Array.from(e.target.files || []); e.target.value = ''; queueFiles(fs); } });
    const camIn = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: (e) => { const fs = Array.from(e.target.files || []); e.target.value = ''; queueFiles(fs); } });
    const autoBtn = el('button', { class: 'sc-chip' + (auto ? ' on' : ''), type: 'button', hidden: !!opts.single, onclick: () => { auto = !auto; localStorage.setItem('peb:auto', auto ? '1' : '0'); autoBtn.classList.toggle('on', auto); stable = 0; } }, '자동 촬영');
    const shutter = el('button', { class: 'sc-shutter', type: 'button', 'aria-label': '찍기', onclick: () => capture() });
    const camView = el('div', { class: 'sc-cam' }, video, over, status);
    const camBar = el('div', { class: 'sc-bar' },
      el('button', { class: 'sc-chip', type: 'button', onclick: () => fileIn.click() }, '사진 고르기'), shutter,
      el('div', { class: 'sc-right' }, autoBtn, count));
    const stage = el('div', { class: 'sc-stage' });
    const root = el('div', { class: 'sc-root', role: 'dialog', 'aria-modal': 'true', 'aria-label': '책 스캔' },
      el('div', { class: 'sc-top' }, el('b', {}, opts.title || '책 스캔'), el('span', { class: 'grow' }), el('button', { class: 'sc-chip done', type: 'button', onclick: () => close() }, opts.single ? '닫기' : '완료')),
      stage, thumbs, fileIn, camIn);
    document.body.appendChild(root); document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);

    function close() {
      closed = true; stopCam(); document.removeEventListener('keydown', onKey); root.remove(); document.body.style.overflow = '';
      if (opts.onClose) opts.onClose(saved);
    }
    function stopCam() { clearInterval(liveTimer); liveTimer = 0; if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; }
    async function startCam() {
      PEB.mount(stage, camView, camBar); status.textContent = '카메라를 켜는 중…'; status.hidden = false;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { status.innerHTML = ''; status.append('이 브라우저에서는 화면 안 카메라를 쓸 수 없어요. ', el('button', { class: 'sc-chip', onclick: () => camIn.click() }, '카메라 앱으로 찍기')); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
        if (closed) return stopCam();
        video.srcObject = stream; await video.play().catch(() => {});
        status.hidden = true; status.textContent = '';
        cv = await loadCv();
        if (closed) return;
        if (!cv) toast('자동 모서리 찾기를 불러오지 못했어요. 찍은 뒤 모서리를 손으로 맞춰 주세요.', 'warn');
        liveTimer = setInterval(liveDetect, 450);
      } catch (e) {
        status.innerHTML = ''; status.append(el('div', {}, '카메라를 쓸 수 없어요 (권한을 허용했는지 확인해 주세요).'), el('div', { class: 'row', style: 'justify-content:center;margin-top:10px' }, el('button', { class: 'sc-chip', onclick: () => camIn.click() }, '카메라 앱으로 찍기'), el('button', { class: 'sc-chip', onclick: () => fileIn.click() }, '사진 고르기')));
        cv = await loadCv();
      }
    }
    function liveDetect() {
      if (!video.videoWidth || busy || !cv) return;
      const small = fit(video, 480); const q = detect(cv, small);
      over.width = small.width; over.height = small.height; const x = over.getContext('2d'); x.clearRect(0, 0, over.width, over.height);
      live = q ? q.map((p) => ({ x: p.x / small.width, y: p.y / small.height })) : null;
      if (q) { x.fillStyle = 'rgba(47,95,158,.18)'; x.strokeStyle = '#4C8DFF'; x.lineWidth = 3; x.beginPath(); q.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.closePath(); x.fill(); x.stroke(); }
      if (auto && live) {
        const moved = lastQ ? Math.max(...live.map((p, i) => Math.hypot(p.x - lastQ[i].x, p.y - lastQ[i].y))) : 1;
        stable = moved < 0.015 ? stable + 1 : 0;
        if (stable >= 3) { stable = 0; capture(); }
      } else stable = 0;
      lastQ = live;
    }
    async function grabFrame() {
      // 가능하면 사진 모드(더 높은 해상도)로, 아니면 영상 프레임
      try { if (g.ImageCapture && stream) { const bmp = await new g.ImageCapture(stream.getVideoTracks()[0]).grabFrame(); const c = mk(bmp.width, bmp.height); c.getContext('2d').drawImage(bmp, 0, 0); return c; } } catch (e) {}
      return fit(video, 4000);
    }
    async function capture() {
      if (busy || !video.videoWidth) return; busy = true;
      root.classList.add('flash'); setTimeout(() => root.classList.remove('flash'), 180);
      const src = fit(await grabFrame(), 2600);
      const q = live ? live.map((p) => ({ x: p.x * src.width, y: p.y * src.height })) : detect(cv, src);
      clearInterval(liveTimer); liveTimer = 0;
      if (auto && q) return finish(src, q, () => { busy = false; startLive(); });
      edit(src, q, () => { busy = false; startLive(); });
    }
    function startLive() { if (closed) return; PEB.mount(stage, camView, camBar); if (!stream) return startCam(); if (!liveTimer) liveTimer = setInterval(liveDetect, 450); }

    // 고른 사진들 차례로 손보기
    async function queueFiles(files) {
      if (!files.length) return;
      busy = true; clearInterval(liveTimer); liveTimer = 0;
      if (!cv) { status.hidden = false; status.textContent = '자동 모서리 찾기를 불러오는 중…'; cv = await loadCv(); status.hidden = true; }
      for (let i = 0; i < files.length && !closed; i++) {
        let src; try { src = fit(await loadImg(files[i]), 2600); } catch (e) { toast(e.message, 'err'); continue; }
        await new Promise((res) => edit(src, detect(cv, src), res, `${i + 1} / ${files.length}`));
        if (opts.single) break;
      }
      busy = false; if (!closed) startLive();
    }

    async function finish(src, q, next) {
      try {
        let out = warp(src, q, cv); out = enhance(out, mode);
        const pages = split ? splitHalves(out) : [out];
        for (const p of pages) { await opts.onSave(p, { mode }); saved++; addThumb(p); }
        count.textContent = saved ? saved + '쪽 저장' : '';
        if (opts.single) { close(); return; }
        toast(pages.length > 1 ? '두 쪽으로 나눠 저장했어요' : '저장했어요', 'ok');
      } catch (e) { console.error(e); toast('저장하지 못했어요: ' + (e.message || e), 'err'); }
      next && next();
    }
    function addThumb(c) { const t = fit(c, 120); t.className = 'sc-th'; thumbs.appendChild(t); thumbs.scrollLeft = thumbs.scrollWidth; }

    /* 모서리 맞추기 + 미리보기 */
    function edit(src0, q0, next, label) {
      let src = src0, q = q0 ? q0.map((p) => ({ x: p.x, y: p.y })) : inset(src.width, src.height, 0.06), rot = 0;
      const auto0 = !!q0;
      const cvs = el('canvas', { class: 'sc-img' }), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'sc-svg');
      const loupe = el('canvas', { class: 'sc-loupe', width: 140, height: 140, hidden: true });
      const box = el('div', { class: 'sc-edit' }, cvs, svg, loupe);
      const prev = el('canvas', { class: 'sc-prev' });
      let k = 1, prevT = 0;
      function layout() {
        const r = stage.getBoundingClientRect(); const maxW = Math.max(200, (r.width || innerWidth) - 24), maxH = Math.max(200, (r.height || innerHeight) - 120);
        k = Math.min(maxW / src.width, maxH / src.height, 1);
        cvs.width = Math.round(src.width * k); cvs.height = Math.round(src.height * k); cvs.getContext('2d').drawImage(src, 0, 0, cvs.width, cvs.height);
        box.style.width = cvs.width + 'px'; box.style.height = cvs.height + 'px'; svg.setAttribute('viewBox', `0 0 ${cvs.width} ${cvs.height}`); svg.setAttribute('width', cvs.width); svg.setAttribute('height', cvs.height);
        draw();
      }
      function draw() {
        const P = q.map((p) => [p.x * k, p.y * k]);
        svg.innerHTML = `<polygon points="${P.map((p) => p.join(',')).join(' ')}" class="sc-poly"/>` + P.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="13" class="sc-h" data-i="${i}"/>`).join('') + P.map((p, i) => { const n = P[(i + 1) % 4]; return `<circle cx="${(p[0] + n[0]) / 2}" cy="${(p[1] + n[1]) / 2}" r="8" class="sc-h mid" data-e="${i}"/>`; }).join('');
        clearTimeout(prevT); prevT = setTimeout(preview, 120);
      }
      function preview() { try { let o = warp(fit(src, 900), q.map((p) => { const s = Math.min(1, 900 / Math.max(src.width, src.height)); return { x: p.x * s, y: p.y * s }; }), cv); o = enhance(o, mode); prev.width = o.width; prev.height = o.height; prev.getContext('2d').drawImage(o, 0, 0); prev.classList.toggle('split', split); } catch (e) { console.warn(e); } }
      let drag = null;
      const pos = (e) => { const r = svg.getBoundingClientRect(); return { x: Math.max(0, Math.min(src.width, (e.clientX - r.left) / k)), y: Math.max(0, Math.min(src.height, (e.clientY - r.top) / k)) }; };
      svg.addEventListener('pointerdown', (e) => {
        const t = e.target; if (!t.classList || !t.classList.contains('sc-h')) {
          // 가장 가까운 모서리를 잡아요
          const p = pos(e); let bi = 0; q.forEach((c, i) => { if (dist(c, p) < dist(q[bi], p)) bi = i; }); if (dist(q[bi], p) * k > 60) return; drag = { i: bi };
        } else drag = t.dataset.i !== undefined ? { i: Number(t.dataset.i) } : { e: Number(t.dataset.e), s: pos(e), q: q.map((p) => ({ ...p })) };
        svg.setPointerCapture(e.pointerId); e.preventDefault(); move(e);
      });
      const move = (e) => {
        if (!drag) return; const p = pos(e);
        if (drag.i !== undefined) q[drag.i] = p; else { const a = drag.e, b = (drag.e + 1) % 4, dx = p.x - drag.s.x, dy = p.y - drag.s.y; q[a] = { x: drag.q[a].x + dx, y: drag.q[a].y + dy }; q[b] = { x: drag.q[b].x + dx, y: drag.q[b].y + dy }; }
        draw();
        // 돋보기
        const L = loupe.getContext('2d'), R = 140 / (k * 2.5); loupe.hidden = false; L.fillStyle = '#000'; L.fillRect(0, 0, 140, 140);
        L.drawImage(src, p.x - R / 2, p.y - R / 2, R, R, 0, 0, 140, 140); L.strokeStyle = '#4C8DFF'; L.lineWidth = 2; L.beginPath(); L.moveTo(70, 56); L.lineTo(70, 84); L.moveTo(56, 70); L.lineTo(84, 70); L.stroke();
        loupe.style.left = (p.x * k < cvs.width / 2 ? cvs.width - 150 : 10) + 'px';
      };
      svg.addEventListener('pointermove', move);
      const up = () => { drag = null; loupe.hidden = true; };
      svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
      const modeSel = el('div', { class: 'sc-modes' }, Object.entries(MODES).map(([m, t]) => el('button', { class: 'sc-chip' + (m === mode ? ' on' : ''), type: 'button', onclick: (e) => { mode = m; localStorage.setItem('peb:mode', m); modeSel.querySelectorAll('.sc-chip').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); preview(); } }, t)));
      const splitBtn = el('button', { class: 'sc-chip' + (split ? ' on' : ''), type: 'button', hidden: !!opts.single, title: '펼친 두 쪽을 한 번에 찍었을 때', onclick: () => { split = !split; splitBtn.classList.toggle('on', split); preview(); } }, '두 쪽 나누기');
      const rotBtn = (d, t) => el('button', { class: 'sc-chip', type: 'button', onclick: () => { const w = src.width, h = src.height; src = rotate(src, d); rot += d; q = order(q.map((p) => (d === 1 ? { x: h - p.y, y: p.x } : { x: p.y, y: w - p.x }))); layout(); } }, t);
      const bar = el('div', { class: 'sc-bar sc-ebar' },
        el('div', { class: 'row' }, rotBtn(-1, '↺ 왼쪽'), rotBtn(1, '↻ 오른쪽'), el('button', { class: 'sc-chip', type: 'button', onclick: () => { q = inset(src.width, src.height, 0); draw(); } }, '전체'), el('button', { class: 'sc-chip', type: 'button', onclick: () => { const d = detect(cv, src); if (d) { q = d; draw(); } else toast('모서리를 찾지 못했어요. 손으로 맞춰 주세요.', 'warn'); } }, '자동 찾기'), splitBtn),
        modeSel,
        el('div', { class: 'row' },
          el('button', { class: 'sc-chip', type: 'button', onclick: () => { next && next(); } }, opts.single ? '취소' : '다시 찍기'),
          el('button', { class: 'sc-chip primary', type: 'button', onclick: async (e) => { e.currentTarget.disabled = true; e.currentTarget.textContent = '저장하는 중…'; await new Promise((r) => setTimeout(r, 30)); finish(src, q, next); } }, '저장')));
      PEB.mount(stage, el('div', { class: 'sc-ewrap' }, el('div', { class: 'sc-hint' }, (label ? label + ' · ' : '') + (auto0 ? '모서리를 찾았어요. 필요하면 점을 끌어 맞춰 주세요.' : '책 페이지 네 모서리에 점을 맞춰 주세요.')), el('div', { class: 'sc-epanes' }, box, el('div', { class: 'sc-pwrap' }, el('div', { class: 'faint' }, '미리보기'), prev))), bar);
      requestAnimationFrame(layout);
    }

    if (opts.files && opts.files.length) { PEB.mount(stage, camView, camBar); status.hidden = true; queueFiles(opts.files); }
    else startCam();
    return { close };
  }

  PEB.scan = { open, loadCv, detect, warp, enhance, rotate, fit, splitHalves, order, MODES };
})(window);
