/* PAL Edu Book — 스캔 그림 계산 (펴기 · 보정) — 화면(window)과 뒤 작업(Web Worker)이 같이 써요.
 *  화면을 멈추지 않게 찍은 뒤 계산은 scan-worker.js 에서 하고, 워커를 못 쓰는 브라우저만 화면에서 해요. */
(function (g) {
  'use strict';
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function outSize(q, max) {
    const ow = Math.max(dist(q[0], q[1]), dist(q[3], q[2])), oh = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
    const k = Math.min(1, (max || 1800) / Math.max(ow, oh)); return [Math.max(8, Math.round(ow * k)), Math.max(8, Math.round(oh * k))];
  }
  // 8개 미지수 연립방정식 (가우스 소거) — 결과 (u,v) → 원본 (x,y)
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
  /** 네 모서리 q 를 반듯한 사각형으로 펴요. 가장자리 1% 는 잘라 책상 · 그림자 띠를 없애요. → {data, w, h} */
  function warpData(sd, sw, sh, q, max) {
    const [ow0, oh0] = outSize(q, max), mx = Math.round(ow0 * 0.01), my = Math.round(oh0 * 0.01), ow = ow0 - mx * 2, oh = oh0 - my * 2;
    const h = homography([{ x: 0, y: 0 }, { x: ow0, y: 0 }, { x: ow0, y: oh0 }, { x: 0, y: oh0 }], q);
    const od = new Uint8ClampedArray(ow * oh * 4), SW = sw * 4;
    for (let v = 0; v < oh; v++) {
      const V = v + my; let o = v * ow * 4;
      for (let u = 0; u < ow; u++, o += 4) {
        const U = u + mx, z = h[6] * U + h[7] * V + 1, x = (h[0] * U + h[1] * V + h[2]) / z, y = (h[3] * U + h[4] * V + h[5]) / z;
        let x0 = x | 0, y0 = y | 0; if (x0 < 0) x0 = 0; else if (x0 > sw - 2) x0 = sw - 2; if (y0 < 0) y0 = 0; else if (y0 > sh - 2) y0 = sh - 2;
        let fx = x - x0, fy = y - y0; fx = fx < 0 ? 0 : fx > 1 ? 1 : fx; fy = fy < 0 ? 0 : fy > 1 ? 1 : fy;
        const i00 = y0 * SW + x0 * 4, i01 = i00 + SW, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, e = fx * fy;
        od[o] = sd[i00] * a + sd[i00 + 4] * b + sd[i01] * c + sd[i01 + 4] * e;
        od[o + 1] = sd[i00 + 1] * a + sd[i00 + 5] * b + sd[i01 + 1] * c + sd[i01 + 5] * e;
        od[o + 2] = sd[i00 + 2] * a + sd[i00 + 6] * b + sd[i01 + 2] * c + sd[i01 + 6] * e;
        od[o + 3] = 255;
      }
    }
    return { data: od, w: ow, h: oh };
  }

  /** 깔끔하게 · 회색 · 흑백 (data 를 그대로 고쳐요)
   *  0) 종이 색 = 밝은 쪽 10% 평균
   *  1) 그림자 지도: 작은 칸(짧은 변의 1/80)마다 "종이 색" 점의 밝은 쪽 90% 위치 — 노이즈에 안 흔들리고 손 · 휴대폰 · 책 가운데 그림자까지 따라가요
   *  2) 색 상자 · 제목 띠 · 그림 칸은 종이 칸으로 맞춘 매끈한 조명 곡면(2차식) × 둘레 비율로 채워요
   *  3) 종이 색으로 나눠 흰 종이로, 밝기 곡선은 글자(무채색)는 진하게 · 색 있는 곳은 원래대로 — 색상 · 채도는 그대로 둬요 */
  function enhanceData(d, W, H, mode) {
    if (mode === 'color') return d;
    const hist = new Uint32Array(256); let all = 0;
    for (let i = 0; i < d.length; i += 16) { hist[(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0]++; all++; }
    let tot = 0, cut = 255; for (let v = 255; v >= 0; v--) { tot += hist[v]; if (tot >= all * 0.1) { cut = v; break; } }
    let pr = 0, pg = 0, pb = 0, pn = 0;
    for (let i = 0; i < d.length; i += 16) if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] >= cut) { pr += d[i]; pg += d[i + 1]; pb += d[i + 2]; pn++; }
    pn = pn || 1; pr /= pn; pg /= pn; pb /= pn; const pl = Math.max(1, 0.299 * pr + 0.587 * pg + 0.114 * pb), cr = pr / pl, cg = pg / pl, cb = pb / pl;
    const B = Math.max(8, Math.round(Math.min(W, H) / 80)), gw = Math.ceil(W / B), gh = Math.ceil(H / B);
    // 1) 칸마다 종이 색 점만 보고 밝기를 재요 (종이 점이 적은 칸 = 색 상자 · 그림 → 비워 둬요)
    let grid = new Float32Array(gw * gh); const ch = new Uint32Array(256), PCT = 0.9, LMIN = Math.max(25, pl * 0.35), REJ = 0.7;
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      let np = 0, ns = 0; const x1 = Math.min(W, (gx + 1) * B), y1 = Math.min(H, (gy + 1) * B); ch.fill(0);
      for (let y = gy * B; y < y1; y += 2) for (let x = gx * B; x < x1; x += 2) {
        ns++; const i = (y * W + x) * 4, l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; if (l < LMIN) continue;
        if (Math.abs(d[i] / l - cr) + Math.abs(d[i + 1] / l - cg) + Math.abs(d[i + 2] / l - cb) > 0.1) continue;
        np++; ch[l | 0]++;
      }
      // 종이 점 중 밝은 쪽 PCT 위치 (잡티 · 노이즈에 흔들리지 않게 맨 위 대신 분위수)
      let v = -1; if (np >= Math.max(3, ns * 0.4)) { let t = 0; const need = np * (1 - PCT); for (let k = 255; k >= 0; k--) { t += ch[k]; if (t >= need) { v = k + 0.5; break; } } }
      grid[gy * gw + gx] = v;
    }
    // 글자가 빽빽한 칸 · 색 상자 안 글자만 잡힌 칸은 둘레보다 훨씬 어두워요 → 비워 두고 메워요
    { const g0 = grid.slice(); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const k = y * gw + x, v = g0[k]; if (v < 0) continue; let m = 0, nv = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const t = g0[yy * gw + xx]; if (t >= 0 && (dx || dy)) nv++; if (t > m) m = t; } if (v < m * REJ || nv < 4) grid[k] = -1; } }
    // 2) 종이 칸으로 매끈한 조명 곡면(2차식)을 맞춰요 → 빈 칸은 "곡면 × 둘레 비율"로 채워요 (큰 색 상자 · 제목 띠 안쪽도 자연스럽게)
    const fit = (() => {
      const M = new Float64Array(36), v = new Float64Array(6); let n = 0;
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const t = grid[y * gw + x]; if (t < 0) continue; const X = x / gw - 0.5, Y = y / gh - 0.5, f = [1, X, Y, X * X, X * Y, Y * Y]; for (let i = 0; i < 6; i++) { v[i] += f[i] * t; for (let j = 0; j < 6; j++) M[i * 6 + j] += f[i] * f[j]; } n++; }
      if (n < 8) return null;
      for (let i = 0; i < 6; i++) M[i * 6 + i] += 1e-6 * n;
      for (let c = 0; c < 6; c++) { let p = c; for (let r = c + 1; r < 6; r++) if (Math.abs(M[r * 6 + c]) > Math.abs(M[p * 6 + c])) p = r; for (let k = 0; k < 6; k++) { const t = M[c * 6 + k]; M[c * 6 + k] = M[p * 6 + k]; M[p * 6 + k] = t; } const t = v[c]; v[c] = v[p]; v[p] = t; for (let r = 0; r < 6; r++) { if (r === c) continue; const f = M[r * 6 + c] / M[c * 6 + c]; for (let k = c; k < 6; k++) M[r * 6 + k] -= f * M[c * 6 + k]; v[r] -= f * v[c]; } }
      const w = v.map((t, i) => t / M[i * 6 + i]); return (x, y) => { const X = x / gw - 0.5, Y = y / gh - 0.5; return Math.max(30, w[0] + w[1] * X + w[2] * Y + w[3] * X * X + w[4] * X * Y + w[5] * Y * Y); };
    })();
    const base = new Float32Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) base[y * gw + x] = fit ? fit(x, y) : pl;
    let ratio = new Float32Array(gw * gh); for (let k = 0; k < grid.length; k++) ratio[k] = grid[k] < 0 ? -1 : grid[k] / base[k];
    for (let it = 0, left = 1; it < 300 && left; it++) {
      left = 0; const n = ratio.slice();
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const k = y * gw + x; if (ratio[k] >= 0) continue; let acc = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const v = ratio[yy * gw + xx]; if (v >= 0) { acc += v; c++; } } if (c) n[k] = acc / c; else left++; }
      ratio = n;
    }
    for (let k = 0; k < grid.length; k++) grid[k] = (ratio[k] < 0 ? 1 : ratio[k]) * base[k];
    const filt = (g0, max) => { const n = new Float32Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let acc = 0, cnt = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const v = g0[yy * gw + xx]; if (max) { if (v > acc) acc = v; } else { acc += v; cnt++; } } n[y * gw + x] = max ? acc : acc / cnt; } return n; };
    grid = filt(grid);
    // 3) 레벨 곡선은 밝기에만 — 색(채도 · 색상)은 원래대로 둬요. 흰 종이 근처의 옅은 색 얼룩은 지워요
    // 글자(무채색)는 진하게, 색 있는 곳은 원래 밝기 그대로 — 두 곡선을 채도로 섞어요
    const CW = 0.15, LN = 1024, mkLut = (black, white, gam) => { const t = new Float32Array(LN + 1); for (let i = 0; i <= LN; i++) { let v = (i / LN - black) / (white - black); v = v < 0 ? 0 : v > 1 ? 1 : v; t[i] = Math.pow(v, gam); } return t; };
    const lut = mode === 'bw' ? mkLut(0.55, 0.9, 1.6) : mkLut(0.12, 0.93, 1.15), lutC = mkLut(0.05, 0.92, 1.0);
    const gray = mode === 'gray' || mode === 'bw', kr = 1 / cr, kg = 1 / cg, kb = 1 / cb;
    const xs0 = new Int32Array(W), xs1 = new Int32Array(W), xt = new Float32Array(W), row = new Float32Array(gw);
    for (let x = 0; x < W; x++) { const fx = Math.min(gw - 1.001, Math.max(0, x / B - 0.5)); xs0[x] = fx | 0; xs1[x] = Math.min(gw - 1, xs0[x] + 1); xt[x] = fx - xs0[x]; }
    for (let y = 0; y < H; y++) {
      const fy = Math.min(gh - 1.001, Math.max(0, y / B - 0.5)), y0 = fy | 0, y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
      for (let k = 0; k < gw; k++) row[k] = grid[y0 * gw + k] * (1 - ty) + grid[y1 * gw + k] * ty;
      let i = y * W * 4;
      for (let x = 0; x < W; x++, i += 4) {
        let bg = row[xs0[x]] * (1 - xt[x]) + row[xs1[x]] * xt[x]; if (bg < 40) bg = 40; const ib = 1 / bg;
        const r = d[i] * ib * kr, gg = d[i + 1] * ib * kg, b = d[i + 2] * ib * kb, Y = 0.299 * r + 0.587 * gg + 0.114 * b;
        let yi = (Y * LN) | 0; if (yi > LN) yi = LN; else if (yi < 0) yi = 0; const cmax = Math.max(r, gg, b), cmin = Math.min(r, gg, b), ch = cmax - cmin, wc = gray ? 0 : Math.min(1, ch / CW), Y2 = lut[yi] * (1 - wc) + lutC[yi] * wc;
        if (gray) { d[i] = d[i + 1] = d[i + 2] = Y2 * 255; continue; }
        // 채도: 원래 색과 밝기의 차이를 그대로 (조금 살려서), 흰 바탕 근처 옅은 얼룩은 0 으로
        let sat = 1.0; if (Y > 0.85 && ch < 0.03) sat *= Math.max(0, (ch - 0.01) / (0.03 - 0.01));
        const s = Y > 0.004 ? Y2 / Y : 0;
        let R = Y2 + (r * s - Y2) * sat, G = Y2 + (gg * s - Y2) * sat, Bl = Y2 + (b * s - Y2) * sat;
        const mxc = Math.max(R, G, Bl); if (mxc > 1) { R /= mxc; G /= mxc; Bl /= mxc; } // 넘치면 색은 그대로, 밝기만 낮춰요
        d[i] = R * 255; d[i + 1] = G * 255; d[i + 2] = Bl * 255;
      }
    }
    return d;
  }
  g.PEBImg = { outSize, homography, warpData, enhanceData };
})(typeof self !== 'undefined' ? self : window);
