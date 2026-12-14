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
   *  0) 종이 색 = 밝은 쪽 10% 평균  1) 조명 지도: 칸마다 "종이 색" 점만 봐서(색 상자 · 표 · 그림은 건너뛰고 둘레 종이로 메움) 그림자만 찾기
   *  2) 채널마다 종이 색으로 나눠 흰 종이로  3) 레벨 곡선으로 글자 진하게 */
  function enhanceData(d, W, H, mode) {
    if (mode === 'color') return d;
    const hist = new Uint32Array(256); let all = 0;
    for (let i = 0; i < d.length; i += 16) { hist[(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0]++; all++; }
    let tot = 0, cut = 255; for (let v = 255; v >= 0; v--) { tot += hist[v]; if (tot >= all * 0.1) { cut = v; break; } }
    let pr = 0, pg = 0, pb = 0, pn = 0;
    for (let i = 0; i < d.length; i += 16) if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] >= cut) { pr += d[i]; pg += d[i + 1]; pb += d[i + 2]; pn++; }
    pn = pn || 1; pr /= pn; pg /= pn; pb /= pn; const pl = Math.max(1, 0.299 * pr + 0.587 * pg + 0.114 * pb), cr = pr / pl, cg = pg / pl, cb = pb / pl;
    const B = Math.max(8, Math.round(Math.min(W, H) / 40)), gw = Math.ceil(W / B), gh = Math.ceil(H / B);
    let grid = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      let mx = -1, m2 = -1; const x1 = Math.min(W, (gx + 1) * B), y1 = Math.min(H, (gy + 1) * B);
      for (let y = gy * B; y < y1; y += 2) for (let x = gx * B; x < x1; x += 2) {
        const i = (y * W + x) * 4, l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; if (l < 25) continue;
        if (Math.abs(d[i] / l - cr) + Math.abs(d[i + 1] / l - cg) + Math.abs(d[i + 2] / l - cb) > 0.16) continue;
        if (l > mx) { m2 = mx; mx = l; } else if (l > m2) m2 = l;
      }
      grid[gy * gw + gx] = m2 > 0 ? m2 : mx;
    }
    for (let it = 0, left = 1; it < 200 && left; it++) {
      left = 0; const n = grid.slice();
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const k = y * gw + x; if (grid[k] >= 0) continue; let acc = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const v = grid[yy * gw + xx]; if (v >= 0) { acc += v; c++; } } if (c) n[k] = acc / c; else left++; }
      grid = n;
    }
    for (let k = 0; k < grid.length; k++) if (grid[k] < 0) grid[k] = pl;
    const filt = (g0, max) => { const n = new Float32Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let acc = 0, cnt = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const v = g0[yy * gw + xx]; if (max) { if (v > acc) acc = v; } else { acc += v; cnt++; } } n[y * gw + x] = max ? acc : acc / cnt; } return n; };
    grid = filt(grid, true); grid = filt(grid); grid = filt(grid); grid = filt(grid);
    // 레벨 곡선 (나눈 값 0~1 → 0~255)
    const LN = 1024, lut = new Uint8ClampedArray(LN + 1);
    const black = mode === 'bw' ? 0.55 : 0.12, white = mode === 'bw' ? 0.9 : 0.93, gam = mode === 'bw' ? 1.6 : 1.15;
    for (let i = 0; i <= LN; i++) { let v = (i / LN - black) / (white - black); v = v < 0 ? 0 : v > 1 ? 1 : v; lut[i] = Math.round(255 * Math.pow(v, gam)); }
    const gray = mode === 'gray' || mode === 'bw', kr = LN / cr, kg = LN / cg, kb = LN / cb;
    // 조명 지도를 줄마다 미리 풀어 둬요 (빠르게)
    const xs0 = new Int32Array(W), xs1 = new Int32Array(W), xt = new Float32Array(W), row = new Float32Array(gw);
    for (let x = 0; x < W; x++) { const fx = Math.min(gw - 1.001, Math.max(0, x / B - 0.5)); xs0[x] = fx | 0; xs1[x] = Math.min(gw - 1, xs0[x] + 1); xt[x] = fx - xs0[x]; }
    for (let y = 0; y < H; y++) {
      const fy = Math.min(gh - 1.001, Math.max(0, y / B - 0.5)), y0 = fy | 0, y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
      for (let k = 0; k < gw; k++) row[k] = grid[y0 * gw + k] * (1 - ty) + grid[y1 * gw + k] * ty;
      let i = y * W * 4;
      for (let x = 0; x < W; x++, i += 4) {
        let bg = row[xs0[x]] * (1 - xt[x]) + row[xs1[x]] * xt[x]; if (bg < 40) bg = 40; const ib = 1 / bg;
        if (gray) { let v = ((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) * ib * LN) | 0; if (v > LN) v = LN; d[i] = d[i + 1] = d[i + 2] = lut[v]; continue; }
        let r = (d[i] * ib * kr) | 0, gg = (d[i + 1] * ib * kg) | 0, b = (d[i + 2] * ib * kb) | 0;
        d[i] = lut[r > LN ? LN : r]; d[i + 1] = lut[gg > LN ? LN : gg]; d[i + 2] = lut[b > LN ? LN : b];
      }
    }
    return d;
  }
  g.PEBImg = { outSize, homography, warpData, enhanceData };
})(typeof self !== 'undefined' ? self : window);
