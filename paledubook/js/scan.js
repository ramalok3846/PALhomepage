/* PAL Edu Book — 책 스캔 (카메라 촬영 · 모서리 자동 찾기 · 반듯하게 펴기 · 깔끔하게 보정)
 *  - 모서리 찾기: OpenCV.js(오픈소스, Apache-2.0, /paledubook/vendor/opencv) 윤곽선 검출. 못 불러오면 손으로 모서리를 맞춰요.
 *  - 펴기: 네 모서리 → 직사각형 원근 변환(호모그래피)  - 보정: 그림자·누런 종이를 하얗게(배경 조명 나누기) + 글자 진하게
 *  PEB.scan.open({ title, single, onSave(canvas, info) → Promise }) 로 스캐너 화면을 띄워요. */
(function (g) {
  'use strict';
  const PEB = g.PEB = g.PEB || {};
  const OUT_MAX = 1800; // 저장할 페이지 긴 변(px)
  const LIVE_MS = 300; // 실시간 모서리 찾기 간격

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

  /* ---------- 모서리 찾기 (OpenCV) ----------
   *  후보 사각형을 여러 길로 모아(윤곽선 · 직선(Hough) 네 개 조합) "변이 실제 경계선 위에 얼마나 놓였나"로 점수를 매겨요.
   *  밝은 책상 · 손가락 · 책장 뭉치 · 안쪽 표/상자에 덜 속아요. 사진 밖으로 나간 변은 사진 테두리로 대신해요.
   *  → { q: 네 모서리, score: 0~1 } 또는 null */
  function detectFull(cv, canvas) {
    if (!cv) return null;
    const W = canvas.width, H = canvas.height, k = Math.min(1, 560 / Math.max(W, H));
    const small = k < 1 ? fit(canvas, 560) : canvas; const w = small.width, h = small.height;
    const mats = []; const M = (m) => { mats.push(m); return m; };
    const cands = [];
    let sup = null, rgb = null, HL = [], VL = [];
    try {
      const src = M(cv.imread(small)), gray = M(new cv.Mat()); rgb = src.data.slice();
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY); cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
      const kern = M(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5))), k3 = M(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)));
      const pushQuad = (quad) => { if (quad && quad.length === 4) cands.push(order(quad)); };
      const tryMask = (bin) => {
        const cs = M(new cv.MatVector()), hi = M(new cv.Mat());
        cv.findContours(bin, cs, hi, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
        for (let i = 0; i < cs.size(); i++) {
          const c = cs.get(i); if (cv.contourArea(c) < w * h * 0.1) { c.delete(); continue; }
          const hull = new cv.Mat(); cv.convexHull(c, hull, false, true);
          const peri = cv.arcLength(hull, true); let quad = null;
          for (let e = 0.02; e <= 0.1 && !quad; e += 0.01) { const ap = new cv.Mat(); cv.approxPolyDP(hull, ap, e * peri, true); if (ap.rows === 4) { quad = []; for (let j = 0; j < 4; j++) quad.push({ x: ap.data32S[j * 2], y: ap.data32S[j * 2 + 1] }); } ap.delete(); }
          if (!quad) { const r = cv.minAreaRect(hull); quad = cv.RotatedRect.points(r).map((p) => ({ x: p.x, y: p.y })); }
          pushQuad(quad); hull.delete(); c.delete();
        }
      };
      // 경계선 지도 두 가지 (보통 · 옅은 대비)
      // 글자 · 표 선(밝은 종이 위 가는 어두운 것)은 회색 닫기로 지운 그림에서 종이 경계선만 찾아요
      const plain = M(new cv.Mat()), kb = M(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(11, 11))); cv.morphologyEx(gray, plain, cv.MORPH_CLOSE, kb);
      const e1 = M(new cv.Mat()), e2 = M(new cv.Mat());
      cv.Canny(gray, e1, 40, 140); cv.Canny(plain, e2, 10, 30);
      // 점수용: 옅은 경계선까지, 2px 두껍게
      const es = M(new cv.Mat()); cv.dilate(e2, es, k3); cv.dilate(es, es, k3); sup = es.data.slice();
      const c1 = M(new cv.Mat()); cv.morphologyEx(e1, c1, cv.MORPH_CLOSE, kern); cv.dilate(c1, c1, kern); tryMask(c1);
      const c2 = M(new cv.Mat()); cv.morphologyEx(e2, c2, cv.MORPH_CLOSE, kern); cv.dilate(c2, c2, kern); tryMask(c2);
      const th = M(new cv.Mat()); cv.threshold(gray, th, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU); cv.morphologyEx(th, th, cv.MORPH_OPEN, kern); tryMask(th);
      // 직선 네 개 조합
      const ls = M(new cv.Mat()), mn = Math.min(w, h);
      cv.HoughLinesP(e2, ls, 1, Math.PI / 180, 40, mn * 0.12, mn * 0.04);
      const hz = [], vt = [];
      for (let i = 0; i < ls.rows; i++) {
        const [x1, y1, x2, y2] = [ls.data32S[i * 4], ls.data32S[i * 4 + 1], ls.data32S[i * 4 + 2], ls.data32S[i * 4 + 3]], dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
        if (Math.abs(dy) < Math.abs(dx) * 0.6) { const sl = dy / dx, c = y1 + sl * (w / 2 - x1); hz.push({ sl, c, len }); }
        else if (Math.abs(dx) < Math.abs(dy) * 0.6) { const sl = dx / dy, c = x1 + sl * (h / 2 - y1); vt.push({ sl, c, len }); }
      }
      const merge = (arr, span) => { arr.sort((a, b) => b.len - a.len); const out = []; for (const l of arr) { const m = out.find((o) => Math.abs(o.c - l.c) < span * 0.02 && Math.abs(o.sl - l.sl) < 0.06); if (m) m.len += l.len; else out.push({ ...l }); } return out.sort((a, b) => b.len - a.len).slice(0, 9); };
      HL = merge(hz, h); VL = merge(vt, w);
      const H2 = merge(hz, h).concat([{ sl: 0, c: 1, b: 1 }, { sl: 0, c: h - 2, b: 1 }]), V2 = merge(vt, w).concat([{ sl: 0, c: 1, b: 1 }, { sl: 0, c: w - 2, b: 1 }]);
      // 가로선 y = c + sl(x - w/2), 세로선 x = c + sl(y - h/2) 의 만나는 점
      const meet = (a, v) => { const y = (a.c + a.sl * (v.c - v.sl * h / 2 - w / 2)) / (1 - a.sl * v.sl); return { x: v.c + v.sl * (y - h / 2), y }; };
      for (let i = 0; i < H2.length; i++) for (let j = 0; j < H2.length; j++) { const t = H2[i], b = H2[j]; if (b.c - t.c < h * 0.25) continue;
        for (let p = 0; p < V2.length; p++) for (let q = 0; q < V2.length; q++) { const l = V2[p], r = V2[q]; if (r.c - l.c < w * 0.2) continue; if ((t.b ? 1 : 0) + (b.b ? 1 : 0) + (l.b ? 1 : 0) + (r.b ? 1 : 0) > 2) continue;
          const quad = [meet(t, l), meet(t, r), meet(b, r), meet(b, l)];
          if (quad.some((p) => p.x < -w * 0.03 || p.y < -h * 0.03 || p.x > w * 1.03 || p.y > h * 1.03)) continue;
          cands.push(quad); } }
    } catch (e) { console.warn('모서리 찾기 실패', e); }
    mats.forEach((m) => { try { m.delete(); } catch (e) {} });
    if (!sup || !cands.length) return null;
    // 점수: 네 변이 경계선 위에 놓인 비율 (사진 테두리 위 변은 0.6 으로 쳐요)
    const onB = (a, b) => (a.x < 3 && b.x < 3) || (a.y < 3 && b.y < 3) || (a.x > w - 4 && b.x > w - 4) || (a.y > h - 4 && b.y > h - 4);
    // 사진 끝에 붙은 변: 그 변 바로 안쪽이 정말 종이(쪽 안쪽 종이 색)인지 봐요 — 책상 · 배경이면 낮은 점수
    const px = (x, y) => { x = Math.max(0, Math.min(w - 1, Math.round(x))); y = Math.max(0, Math.min(h - 1, Math.round(y))); const i = (y * w + x) * 4; return [rgb[i], rgb[i + 1], rgb[i + 2]]; };
    let paper = null;
    // 그 변과 나란한 진짜 경계선이 쪽 안쪽에 있으면(종이가 거기서 끝나요) 사진 끝 변은 가짜예요
    const lineSup = (pts) => { let hit = 0; for (const [x0, y0] of pts) { const x = Math.round(x0), y = Math.round(y0); if (x >= 0 && y >= 0 && x < w && y < h && sup[y * w + x]) hit++; } return hit / Math.max(1, pts.length); };
    const innerEdge = (a, b, Q) => {
      const xs = Q.map((p) => p.x), ys = Q.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const horiz = Math.abs(b.x - a.x) > Math.abs(b.y - a.y), atStart = horiz ? a.y < h / 2 : a.x < w / 2;
      for (const l of horiz ? HL : VL) {
        if (horiz) { if (Math.abs(l.sl) > 0.15) continue; const yc = l.c; if (atStart ? !(yc > y0 + 4 && yc < y0 + (y1 - y0) * 0.35) : !(yc < y1 - 4 && yc > y1 - (y1 - y0) * 0.35)) continue; const pts = []; for (let t = 0.1; t <= 0.9; t += 0.02) { const x = x0 + (x1 - x0) * t; pts.push([x, l.c + l.sl * (x - w / 2)]); } if (lineSup(pts) >= 0.35) return true; }
        else { if (Math.abs(l.sl) > 0.15) continue; const xc = l.c; if (atStart ? !(xc > x0 + 4 && xc < x0 + (x1 - x0) * 0.35) : !(xc < x1 - 4 && xc > x1 - (x1 - x0) * 0.35)) continue; const pts = []; for (let t = 0.1; t <= 0.9; t += 0.02) { const y = y0 + (y1 - y0) * t; pts.push([l.c + l.sl * (y - h / 2), y]); } if (lineSup(pts) >= 0.35) return true; }
      }
      return false;
    };
    const border = (a, b, Q) => { if (innerEdge(a, b, Q)) return 0.1; const cx = (Q[0].x + Q[1].x + Q[2].x + Q[3].x) / 4, cy = (Q[0].y + Q[1].y + Q[2].y + Q[3].y) / 4; let ok = 0, n = 0;
      for (let t = 0.05; t <= 0.95; t += 0.03) { const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, L = Math.hypot(cx - x, cy - y) || 1, c = px(x + (cx - x) / L * 8, y + (cy - y) / L * 8); n++; const S = c[0] + c[1] + c[2] + 1, P = paper[0] + paper[1] + paper[2] + 1, r = S / P; if (r > 0.65 && r < 1.2 && Math.abs(c[0] / S - paper[0] / P) + Math.abs(c[2] / S - paper[2] / P) < 0.05) ok++; }
      return 0.6 * ok / n; };
    const side = (a, b, Q) => { if (onB(a, b)) return border(a, b, Q); let hit = 0, n = 0; for (let t = 0.04; t <= 0.96; t += 0.015) { const x = Math.round(a.x + (b.x - a.x) * t), y = Math.round(a.y + (b.y - a.y) * t); n++; if (x >= 0 && y >= 0 && x < w && y < h && sup[y * w + x]) hit++; } return hit / n; };
    const convex = (Q) => { let sg = 0; for (let i = 0; i < 4; i++) { const a = Q[i], b = Q[(i + 1) % 4], c = Q[(i + 2) % 4], z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x); if (!z) return false; if (!sg) sg = Math.sign(z); else if (Math.sign(z) !== sg) return false; } return true; };
    const angOk = (Q) => { for (let i = 0; i < 4; i++) { const a = Q[(i + 3) % 4], b = Q[i], c = Q[(i + 1) % 4]; const v1 = { x: a.x - b.x, y: a.y - b.y }, v2 = { x: c.x - b.x, y: c.y - b.y }; const cs = (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y) || 1); if (Math.abs(cs) > 0.5) return false; } return true; };
    let best = null;
    for (const Q0 of cands) {
      const Q = Q0.map((p) => ({ x: Math.min(w, Math.max(0, p.x)), y: Math.min(h, Math.max(0, p.y)) }));
      const A = polyArea(Q) / (w * h); if (A < 0.12 || A > 0.995 || !convex(Q) || !angOk(Q)) continue;
      { // 쪽 안쪽 종이 색 = 안쪽 격자 점들의 밝은 쪽 1/3 의 가운데값
        const pts = []; for (let u = 0.15; u <= 0.85; u += 0.07) for (let v = 0.15; v <= 0.85; v += 0.07) { const x = (Q[0].x * (1 - u) + Q[1].x * u) * (1 - v) + (Q[3].x * (1 - u) + Q[2].x * u) * v, y = (Q[0].y * (1 - u) + Q[1].y * u) * (1 - v) + (Q[3].y * (1 - u) + Q[2].y * u) * v; pts.push(px(x, y)); }
        pts.sort((a, b) => b[0] + b[1] + b[2] - (a[0] + a[1] + a[2])); paper = pts[Math.floor(pts.length / 6)]; }
      const ss = [0, 1, 2, 3].map((i) => side(Q[i], Q[(i + 1) % 4], Q)), mean = (ss[0] + ss[1] + ss[2] + ss[3]) / 4, min = Math.min(...ss);
      const nb = [0, 1, 2, 3].filter((i) => onB(Q[i], Q[(i + 1) % 4])).length; // 사진 끝에 붙은 변은 두 개까지
      if (mean < 0.55 || min < 0.3 || nb > 2) continue;
      const sc = A * (0.6 + 0.4 * mean);
      if (!best || sc > best.sc) best = { sc, Q, mean };
    }
    if (!best) return null;
    return { q: order(best.Q.map((p) => ({ x: Math.min(W, Math.max(0, p.x / k)), y: Math.min(H, Math.max(0, p.y / k)) }))), score: best.mean };
  }
  function detect(cv, canvas) { const r = detectFull(cv, canvas); return r ? r.q : null; }

  /* ---------- 반듯하게 펴기 (원근 변환) ---------- */
  /* ---------- 펴기 · 보정 (계산은 scan-core.js — 화면용 작은 미리보기에만 여기서 써요) ---------- */
  const IMG = () => g.PEBImg;
  function warp(src, q) { const sd = src.getContext('2d').getImageData(0, 0, src.width, src.height); const w = IMG().warpData(sd.data, sd.width, sd.height, q, OUT_MAX); const c = mk(w.w, w.h); c.getContext('2d').putImageData(new ImageData(w.data, w.w, w.h), 0, 0); return c; }
  const MODES = { clean: '깔끔하게', color: '원본 색', gray: '회색', bw: '흑백 (글자 또렷)' };
  function enhance(src, mode) { const c = mk(src.width, src.height), x = c.getContext('2d'); x.drawImage(src, 0, 0); if (mode === 'color') return c; const im = x.getImageData(0, 0, c.width, c.height); IMG().enhanceData(im.data, c.width, c.height, mode); x.putImageData(im, 0, 0); return c; }

  /* ---------- 찍은 쪽 처리: 뒤 작업(Web Worker)에서 펴기 · 보정 · JPEG — 화면은 바로 다음 쪽을 찍어요 ---------- */
  let worker = null, wid = 0; const waits = new Map();
  function getWorker() {
    if (worker !== null) return worker;
    try {
      if (!g.Worker || !g.OffscreenCanvas || !g.createImageBitmap || !OffscreenCanvas.prototype.convertToBlob) throw new Error('no');
      worker = new Worker('/paledubook/js/scan-worker.js?v=20261215b');
      worker.onmessage = (e) => { const w = waits.get(e.data.id); if (!w) return; waits.delete(e.data.id); if (e.data.error) w.rej(new Error(e.data.error)); else w.res(e.data.pages); };
      worker.onerror = (e) => { console.warn('스캔 워커 오류 — 화면에서 계산해요', e); worker = false; waits.forEach((w) => w.rej(new Error('worker'))); waits.clear(); };
    } catch (e) { worker = false; }
    return worker;
  }
  const toBlob = (c, q) => new Promise((res) => c.toBlob(res, 'image/jpeg', q));
  async function processMain(src, q, mode, split) {
    const c0 = src instanceof HTMLCanvasElement ? src : (() => { const c = mk(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); return c; })();
    const sd = c0.getContext('2d').getImageData(0, 0, c0.width, c0.height);
    const outs = IMG().pagesData(sd.data, sd.width, sd.height, q, OUT_MAX, mode, split === true ? 'two' : split || 'auto');
    return Promise.all(outs.map(async (o) => { const p = mk(o.w, o.h); p.getContext('2d').putImageData(new ImageData(o.data, o.w, o.h), 0, 0); return { blob: await toBlob(p, 0.84), thumb: await toBlob(fit(p, 180), 0.62), w: p.width, h: p.height, canvas: p, bend: o.bend || 0 }; }));
  }
  /** src: 캔버스 또는 ImageBitmap, q: 네 모서리 → [{blob, thumb, w, h}] */
  async function process(src, q, mode, split) {
    const w = getWorker();
    if (w) {
      try {
        const bmp = src instanceof HTMLCanvasElement ? await createImageBitmap(src) : src;
        const id = ++wid;
        return await new Promise((res, rej) => { waits.set(id, { res, rej }); w.postMessage({ id, bmp, q, mode, split, max: OUT_MAX, quality: 0.84 }, [bmp]); });
      } catch (e) { console.warn('워커 처리 실패, 화면에서 계산', e); worker = false; }
    }
    return processMain(src, q, mode, split);
  }
  async function toCanvas(page) { if (page.canvas) return page.canvas; const bmp = await createImageBitmap(page.blob); const c = mk(bmp.width, bmp.height); c.getContext('2d').drawImage(bmp, 0, 0); return c; }
  function splitHalves(cv) { const w = Math.floor(cv.width / 2); const a = mk(w, cv.height), b = mk(cv.width - w, cv.height); a.getContext('2d').drawImage(cv, 0, 0); b.getContext('2d').drawImage(cv, -w, 0); return [a, b]; }
  const loadImg = (file) => new Promise((res, rej) => { const u = URL.createObjectURL(file); const im = new Image(); im.onload = () => { res(im); setTimeout(() => URL.revokeObjectURL(u), 1000); }; im.onerror = () => rej(new Error('사진을 열지 못했어요: ' + file.name)); im.src = u; });

  /* ---------- 스캐너 화면 ---------- */
  function open(opts) {
    opts = opts || {};
    const { el, toast } = PEB;
    let stream = null, cv = null, live = null, liveTimer = 0, closed = false, saved = 0, busy = false;
    let auto = !opts.single && localStorage.getItem('peb:auto') === '1', stable = 0, lastQ = null, armed = true, sawMove = false, refSig = null, prevSig = null;
    // 바로 저장: 모서리를 찾았으면 손보기 화면 없이 곧장 저장 (기본 켜짐) — 저장(올리기)은 뒤에서 차례로
    let quick = !opts.single && localStorage.getItem('peb:quick') !== '0';
    let grabbing = 0, pending = 0, running = 0; const jobs = []; let idle = null; // 올리기: 3쪽씩 동시에
    let aiOn = !!(opts.ai && opts.ai.on);
    let mode = localStorage.getItem('peb:mode') || 'clean';
    // 쪽 나누기: 자동(펼친 두 쪽이면 골을 찾아 나눠요) · 한 쪽 · 펼친 두 쪽
    let split = opts.single ? 'one' : (localStorage.getItem('peb:split') || 'auto');
    const SPLITS = { auto: '쪽: 자동', one: '한 쪽', two: '펼친 두 쪽' }, splitChips = [];
    const splitChip = () => { const b = el('button', { class: 'sc-chip', type: 'button', hidden: !!opts.single, title: '자동: 펼친 두 쪽을 찍으면 가운데 골을 찾아 두 쪽으로 나눠요', onclick: () => { split = split === 'auto' ? 'one' : split === 'one' ? 'two' : 'auto'; localStorage.setItem('peb:split', split); splitChips.forEach((c) => { c.textContent = SPLITS[split]; c.classList.toggle('on', split === 'two'); }); b.onSplit && b.onSplit(); } }, SPLITS[split]); b.classList.toggle('on', split === 'two'); splitChips.push(b); return b; };
    const video = el('video', { class: 'sc-video', playsinline: true, muted: true, autoplay: true });
    const over = el('canvas', { class: 'sc-over' });
    const status = el('div', { class: 'sc-status' }, '카메라를 켜는 중…');
    const count = el('span', { class: 'sc-count' }, '');
    const thumbs = el('div', { class: 'sc-thumbs' });
    const fileIn = el('input', { type: 'file', accept: 'image/*', multiple: !opts.single, hidden: true, onchange: (e) => { const fs = Array.from(e.target.files || []); e.target.value = ''; queueFiles(fs); } });
    const camIn = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: (e) => { const fs = Array.from(e.target.files || []); e.target.value = ''; queueFiles(fs); } });
    const aiBtn = el('button', { class: 'sc-chip' + (aiOn ? ' on' : ''), type: 'button', hidden: !opts.ai, title: '저장되는 대로 AI가 뒤에서 정리해요 (AI 사용 횟수가 쪽마다 1회 들어요)', onclick: () => { aiOn = !aiOn; aiBtn.classList.toggle('on', aiOn); opts.ai && opts.ai.onToggle && opts.ai.onToggle(aiOn); } }, '찍으면서 AI 정리');
    const quickBtn = el('button', { class: 'sc-chip' + (quick ? ' on' : ''), type: 'button', hidden: !!opts.single, title: '모서리를 찾으면 손보지 않고 바로 저장', onclick: () => { quick = !quick; localStorage.setItem('peb:quick', quick ? '1' : '0'); quickBtn.classList.toggle('on', quick); } }, '바로 저장');
    const autoBtn = el('button', { class: 'sc-chip' + (auto ? ' on' : ''), type: 'button', hidden: !!opts.single, onclick: () => { auto = !auto; localStorage.setItem('peb:auto', auto ? '1' : '0'); autoBtn.classList.toggle('on', auto); stable = 0; armed = true; setTip(''); } }, '자동 촬영');
    const shutter = el('button', { class: 'sc-shutter', type: 'button', 'aria-label': '찍기', onclick: () => capture() });
    const tip = el('div', { class: 'sc-tip', hidden: true });
    const camView = el('div', { class: 'sc-cam' }, video, over, status, tip);
    const setTip = (t) => { tip.hidden = !t; if (t) tip.textContent = t; };
    const camBar = el('div', { class: 'sc-bar' },
      el('button', { class: 'sc-chip', type: 'button', onclick: () => fileIn.click() }, '사진 고르기'), shutter,
      el('div', { class: 'sc-right' }, splitChip(), aiBtn, quickBtn, autoBtn, count));
    const stage = el('div', { class: 'sc-stage' });
    const sessTag = el('span', { class: 'sc-sess' }); const drawSess = () => { sessTag.textContent = opts.session ? '세션 · ' + opts.session.name : ''; sessTag.hidden = !opts.session; }; drawSess();
    const root = el('div', { class: 'sc-root', role: 'dialog', 'aria-modal': 'true', 'aria-label': '책 스캔' },
      el('div', { class: 'sc-top' }, el('b', {}, opts.title || '책 스캔'), sessTag, opts.onNewSession ? el('button', { class: 'sc-chip', type: 'button', title: '다음 페이지부터 새 세션(Day · Passage)으로', onclick: async () => { const s2 = await opts.onNewSession(); if (s2) { opts.session = s2; drawSess(); toast(`이제부터 "${s2.name}" 세션으로 저장해요`, 'ok'); } } }, '+ 새 세션') : null, el('span', { class: 'grow' }), el('button', { class: 'sc-chip done', type: 'button', onclick: () => close() }, opts.single ? '닫기' : '완료')),
      stage, thumbs, fileIn, camIn);
    document.body.appendChild(root); document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);

    async function close() {
      clearInterval(liveTimer); liveTimer = 0;
      for (let i = 0; grabbing && i < 100; i++) await new Promise((r) => setTimeout(r, 30)); // 찍는 중인 사진은 카메라를 끄기 전에 마저 찍어요
      if (pending) { // 올리는 중인 쪽이 있으면 끝날 때까지 기다려요
        PEB.mount(stage, el('div', { class: 'sc-ewrap', style: 'justify-content:center' }, el('div', { class: 'spinner', style: 'border-color:#444;border-top-color:#fff' }), el('div', {}, `저장 마무리하는 중… (${pending}쪽 남음)`)));
        stopCam(); await new Promise((r) => { idle = r; if (!pending) r(); });
      }
      if (closed) return;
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
        liveTimer = setInterval(liveDetect, LIVE_MS);
      } catch (e) {
        status.innerHTML = ''; status.append(el('div', {}, '카메라를 쓸 수 없어요 (권한을 허용했는지 확인해 주세요).'), el('div', { class: 'row', style: 'justify-content:center;margin-top:10px' }, el('button', { class: 'sc-chip', onclick: () => camIn.click() }, '카메라 앱으로 찍기'), el('button', { class: 'sc-chip', onclick: () => fileIn.click() }, '사진 고르기')));
        cv = await loadCv();
      }
    }
    // 화면 요약(32×24 밝기) — 쪽이 바뀌었는지 비교해요
    function sig(c) {
      const t = sig.c || (sig.c = mk(32, 24)), x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 32, 24);
      const d = x.getImageData(0, 0, 32, 24).data, o = new Uint8Array(768); for (let i = 0; i < 768; i++) o[i] = (d[i * 4] + d[i * 4 + 1] * 2 + d[i * 4 + 2]) >> 2; return o;
    }
    const sdiff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
    function liveDetect() {
      if (!video.videoWidth || busy || !cv) return;
      const small = fit(video, 400); const q = detect(cv, small);
      over.width = small.width; over.height = small.height; const x = over.getContext('2d'); x.clearRect(0, 0, over.width, over.height);
      live = q ? q.map((p) => ({ x: p.x / small.width, y: p.y / small.height })) : null;
      if (q) { x.fillStyle = 'rgba(47,95,158,.18)'; x.strokeStyle = '#4C8DFF'; x.lineWidth = 3; x.beginPath(); q.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.closePath(); x.fill(); x.stroke(); }
      // 자동 촬영: 찍은 뒤에는 쪽이 바뀔 때(손·책장이 움직였다가 다시 멈출 때)까지 기다려요 — 같은 쪽을 또 찍지 않아요
      const sg = sig(small), still = prevSig ? sdiff(sg, prevSig) < 5 : false; prevSig = sg;
      if (auto) {
        if (!armed && refSig) {
          const d = sdiff(sg, refSig);
          if (d > 14 || !live) sawMove = true;
          if (sawMove && live && still && d > 3) armed = true;
          setTip(armed ? '' : (sawMove ? '멈추면 바로 찍어요' : `${saved + pending}쪽 찍었어요 · 다음 쪽을 펼쳐 주세요`));
        }
        if (armed && live) {
          const moved = lastQ ? Math.max(...live.map((p, i) => Math.hypot(p.x - lastQ[i].x, p.y - lastQ[i].y))) : 1;
          stable = moved < 0.015 && still ? stable + 1 : 0;
          if (stable >= 2) { stable = 0; armed = false; sawMove = false; refSig = sg; capture(); }
        } else stable = 0;
      } else { stable = 0; setTip(''); }
      lastQ = live;
    }
    // 찍기: 카메라가 영상보다 큰 사진을 찍을 수 있으면 사진(takePhoto, 글자가 훨씬 또렷), 아니면 영상 프레임 — 긴 변 3400px 비트맵으로
    let photo = undefined; // undefined: 아직 모름 · null: 못 써요 · { ic, set }
    async function photoCap() {
      if (photo !== undefined) return photo; photo = null;
      try {
        if (!g.ImageCapture || !stream) return photo;
        const tr = stream.getVideoTracks()[0], ic = new g.ImageCapture(tr), caps = await ic.getPhotoCapabilities(), st = tr.getSettings ? tr.getSettings() : {};
        const mx = (caps.imageWidth && caps.imageWidth.max) || 0;
        if (mx > Math.max(st.width || 0, st.height || 0) * 1.3) { const set = {}; if (caps.fillLightMode && caps.fillLightMode.includes('off')) set.fillLightMode = 'off'; photo = { ic, set }; }
      } catch (e) { photo = null; }
      return photo;
    }
    const MAXP = 3400;
    async function grabBitmap() {
      let bmp = null;
      const pc = await photoCap();
      if (pc) {
        try {
          const blob = await Promise.race([pc.ic.takePhoto(pc.set), new Promise((_, rej) => setTimeout(() => rej(new Error('느려요')), 4000))]);
          bmp = await createImageBitmap(blob);
        } catch (e) { console.warn('사진 모드 실패 — 영상 프레임으로', e); if (grabbing <= 1 || String(e).indexOf('느려요') >= 0) photo = null; bmp = null; }
      }
      try { if (!bmp && g.ImageCapture && stream) bmp = await new g.ImageCapture(stream.getVideoTracks()[0]).grabFrame(); } catch (e) {}
      if (!bmp) { try { bmp = await createImageBitmap(video); } catch (e) { return fit(video, MAXP); } }
      const k = Math.min(1, MAXP / Math.max(bmp.width, bmp.height));
      if (k < 1) { try { const r = await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * k), resizeHeight: Math.round(bmp.height * k), resizeQuality: 'high' }); bmp.close && bmp.close(); bmp = r; } catch (e) { const c = fit(bmp, MAXP); bmp.close && bmp.close(); return c; } }
      return bmp;
    }
    const asCanvas = (b) => { if (b instanceof HTMLCanvasElement) return b; const c = mk(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); b.close && b.close(); return c; };
    async function capture() {
      if (busy || !video.videoWidth) return;
      root.classList.add('flash'); setTimeout(() => root.classList.remove('flash'), 150);
      if (auto) { armed = false; sawMove = false; refSig = prevSig; }
      const q1 = live; // 누른 순간의 모서리 (화면 미리보기에서 찾은 것)
      if (auto || quick) { // 바로 저장: 화면을 막지 않아요 — 연달아 눌러도 다 찍혀요
        grabbing++; pending++; drawCount();
        let bmp = null;
        try { bmp = await grabBitmap(); } catch (e) { pending--; drawCount(); grabbing--; toast('찍지 못했어요: ' + (e.message || e), 'err'); return; }
        // 찍은 큰 그림에서 모서리를 다시 찾아요 (더 정확) → 못 찾으면 미리보기 모서리 → 그것도 없으면 표지처럼 손보기 화면
        let r = null; try { r = cv ? detectFull(cv, bmp) : null; } catch (e) { r = null; }
        const q = r ? r.q : q1 ? q1.map((p) => ({ x: p.x * bmp.width, y: p.y * bmp.height })) : null;
        pending--; grabbing--;
        if (q) { finish(bmp, q); return; }
        drawCount();
        if (busy) { finish(bmp, inset(bmp.width, bmp.height, 0)); return; } // 이미 손보는 중이면 화면 전체로
        busy = true; clearInterval(liveTimer); liveTimer = 0;
        toast('모서리를 못 찾았어요. 점을 맞춰 저장해 주세요.', 'warn');
        edit(asCanvas(bmp), null, () => { busy = false; startLive(); });
        return;
      }
      busy = true; clearInterval(liveTimer); liveTimer = 0;
      const src = asCanvas(await grabBitmap()); const q = detect(cv, src);
      edit(src, q, () => { busy = false; startLive(); });
    }
    function startLive() { if (closed) return; PEB.mount(stage, camView, camBar); if (!stream) return startCam(); if (!liveTimer) liveTimer = setInterval(liveDetect, LIVE_MS); }

    // 고른 사진들 차례로 손보기
    async function queueFiles(files) {
      if (!files.length) return;
      busy = true; clearInterval(liveTimer); liveTimer = 0;
      if (!cv) { status.hidden = false; status.textContent = '자동 모서리 찾기를 불러오는 중…'; cv = await loadCv(); status.hidden = true; }
      for (let i = 0; i < files.length && !closed; i++) {
        let src; try { src = fit(await loadImg(files[i]), MAXP); } catch (e) { toast(e.message, 'err'); continue; }
        await new Promise((res) => edit(src, detect(cv, src), res, `${i + 1} / ${files.length}`));
        if (opts.single) break;
      }
      busy = false; if (!closed) startLive();
    }

    // 처리(워커) → 올리기(3쪽씩 동시에). 손보기 화면에서 저장해도 바로 돌아가요.
    function finish(src, q, next) {
      const info = { mode, session: opts.session ? opts.session.id : '' }, sp = split;
      pending++; drawCount();
      const done = process(src, q, mode, sp).then((pages) => {
        pending += pages.length - 1; drawCount();
        pages.forEach((p) => { addThumb(p.thumb); jobs.push(() => opts.onSave(p, Object.assign({ ai: aiOn }, info))); });
        pump();
      }, (e) => { pending--; drawCount(); console.error(e); toast('처리하지 못했어요: ' + (e.message || e), 'err'); });
      if (opts.single) { done.then(() => new Promise((r) => { idle = r; if (!pending) r(); })).then(() => close()); return; }
      next && next();
    }
    function pump() {
      while (running < 3 && jobs.length) {
        const job = jobs.shift(); running++;
        job().then(() => { saved++; }, (e) => { console.error(e); toast('저장하지 못한 쪽이 있어요: ' + (e.message || e), 'err'); })
          .then(() => { running--; pending--; drawCount(); pump(); if (!pending && idle) { const f = idle; idle = null; f(); } });
      }
    }
    function drawCount() { count.textContent = saved + pending ? (saved + pending) + '쪽' + (pending ? ` · 저장 중 ${pending}` : ' 저장') : ''; }
    function addThumb(blob) { const u = URL.createObjectURL(blob); const t = el('img', { class: 'sc-th', src: u, alt: '' }); t.onload = () => setTimeout(() => URL.revokeObjectURL(u), 1000); thumbs.appendChild(t); thumbs.scrollLeft = thumbs.scrollWidth; }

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
        const r = stage.getBoundingClientRect(), sw = r.width || innerWidth; const maxW = Math.max(200, sw > 640 ? sw * 0.58 : sw - 24), maxH = Math.max(200, (r.height || innerHeight) - 120);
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
      // 미리보기: 저장할 때와 같은 계산(나누기 · 보정 · 손가락 지우기 · 휜 줄 펴기)을 작은 그림으로
      function preview() {
        try {
          const sm = fit(src, 900), sc = sm.width / src.width, sd = sm.getContext('2d').getImageData(0, 0, sm.width, sm.height);
          const outs = IMG().pagesData(sd.data, sm.width, sm.height, q.map((p) => ({ x: p.x * sc, y: p.y * sc })), 900, mode, split);
          const gap = outs.length > 1 ? 10 : 0, H = Math.max(...outs.map((o) => o.h)), W = outs.reduce((a, o) => a + o.w, 0) + gap * (outs.length - 1);
          prev.width = W; prev.height = H; const x = prev.getContext('2d'); x.clearRect(0, 0, W, H); let ox = 0;
          outs.forEach((o) => { x.putImageData(new ImageData(o.data, o.w, o.h), ox, 0); ox += o.w + gap; });
        } catch (e) { console.warn(e); }
      }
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
      const splitBtn = splitChip(); splitBtn.onSplit = () => preview();
      const rotBtn = (d, t) => el('button', { class: 'sc-chip', type: 'button', onclick: () => { const w = src.width, h = src.height; src = rotate(src, d); rot += d; q = order(q.map((p) => (d === 1 ? { x: h - p.y, y: p.x } : { x: p.y, y: w - p.x }))); layout(); } }, t);
      const bar = el('div', { class: 'sc-bar sc-ebar' },
        el('div', { class: 'row' }, rotBtn(-1, '↺ 왼쪽'), rotBtn(1, '↻ 오른쪽'), el('button', { class: 'sc-chip', type: 'button', onclick: () => { q = inset(src.width, src.height, 0); draw(); } }, '전체'), el('button', { class: 'sc-chip', type: 'button', onclick: () => { const d = detect(cv, src); if (d) { q = d; draw(); } else toast('모서리를 찾지 못했어요. 손으로 맞춰 주세요.', 'warn'); } }, '자동 찾기'), splitBtn),
        modeSel,
        el('div', { class: 'row' },
          el('button', { class: 'sc-chip', type: 'button', onclick: () => { next && next(); } }, opts.single ? '취소' : '다시 찍기'),
          el('button', { class: 'sc-chip primary', type: 'button', onclick: async (e) => { e.currentTarget.disabled = true; e.currentTarget.textContent = '저장하는 중…'; await new Promise((r) => setTimeout(r, 30)); finish(src, q, next); } }, '저장')));
      const prevBtn = el('button', { class: 'sc-chip sc-prevbtn', type: 'button', onclick: () => { const on = ewrap.classList.toggle('show-prev'); prevBtn.classList.toggle('on', on); prevBtn.textContent = on ? '모서리 맞추기' : '결과 보기'; if (on) preview(); } }, '결과 보기');
      bar.firstChild.appendChild(prevBtn);
      const ewrap = el('div', { class: 'sc-ewrap' }, el('div', { class: 'sc-hint' }, (label ? label + ' · ' : '') + (auto0 ? '모서리를 찾았어요. 필요하면 점을 끌어 맞춰 주세요.' : '책 페이지 네 모서리에 점을 맞춰 주세요.')), el('div', { class: 'sc-epanes' }, box, el('div', { class: 'sc-pwrap' }, el('div', { class: 'faint' }, '미리보기 (저장될 모습)'), prev)));
      PEB.mount(stage, ewrap, bar);
      requestAnimationFrame(layout);
    }

    if (opts.files && opts.files.length) { PEB.mount(stage, camView, camBar); status.hidden = true; queueFiles(opts.files); }
    else startCam();
    return { close };
  }

  PEB.scan = { open, loadCv, detect, detectFull, warp, enhance, rotate, fit, splitHalves, order, MODES, process, toCanvas };
})(window);
