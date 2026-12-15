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

  /* ---------- 펼친 두 쪽: 가운데 골(제본선) 찾기 ----------
   *  펴 놓은(반듯한) 그림에서 가운데 30~70% 사이 가장 어두운 세로 띠. 위 · 아래 반쪽을 따로 찾아 기울기까지 맞춰요.
   *  → { xt, xb, depth } (0~1 비율) 또는 null */
  function gutterOf(d, W, H, force) {
    const prof = (y0, y1) => { const p = new Float32Array(W); for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let y = y0; y < y1; y += 2) { const i = (y * W + x) * 4; s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++; } p[x] = s / Math.max(1, n); } const r = Math.max(1, Math.round(W / 120)), q = new Float32Array(W); for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const t = x + k; if (t >= 0 && t < W) { s += p[t]; n++; } } q[x] = s / n; } return q; };
    const minIn = (p, a, b) => { let m = a; for (let x = a; x <= b; x++) if (p[x] < p[m]) m = x; return m; };
    const all = prof(Math.round(H * 0.08), Math.round(H * 0.92)), a = Math.round(W * 0.3), b = Math.round(W * 0.7), m = minIn(all, a, b);
    const ref = Array.from(all.slice(Math.round(W * 0.15), Math.round(W * 0.85))).sort((x, y) => x - y)[Math.round(W * 0.35)] || 1;
    const depth = (ref - all[m]) / Math.max(1, ref);
    if (!force && depth < 0.07) return null;
    const r = Math.round(W * 0.04), top = prof(Math.round(H * 0.05), Math.round(H * 0.45)), bot = prof(Math.round(H * 0.55), Math.round(H * 0.95));
    const xt = minIn(top, Math.max(a, m - r), Math.min(b, m + r)), xb = minIn(bot, Math.max(a, m - r), Math.min(b, m + r));
    return { xt: (xt + 0.5) / W, xb: (xb + 0.5) / W, depth };
  }
  /** 펼친 책 네 모서리 q 와 골 g → [왼쪽 쪽 네 모서리, 오른쪽 쪽 네 모서리] (원본 그림 좌표) */
  function splitQuad(q, g) {
    const [ow, oh] = outSize(q, 1000), h = homography([{ x: 0, y: 0 }, { x: ow, y: 0 }, { x: ow, y: oh }, { x: 0, y: oh }], q);
    const P = (u, v) => { const z = h[6] * u + h[7] * v + 1; return { x: (h[0] * u + h[1] * v + h[2]) / z, y: (h[3] * u + h[4] * v + h[5]) / z }; };
    const t = P(g.xt * ow, 0), b = P(g.xb * ow, oh);
    return [[q[0], t, b, q[3]], [t, q[1], q[2], b]];
  }

  /* ---------- 휜 쪽 펴기 (글줄 따라) ----------
   *  책을 펼치면 골 쪽으로 종이가 휘어서 글줄이 굽어요. 보정한(흰 종이 · 검은 글자) 그림에서 글줄 조각의 기울기를 모아
   *  "기울기 마당" s(x,y) = (x 의 3차식) + y·(x 의 2차식) 으로 맞추고, 가운데 세로줄에서 출발한 곡선을 따라 줄마다 곧게 펴요.
   *  글줄이 적거나 거의 곧으면 그대로 둬요. → {data, w, h} 또는 null(고칠 것 없음) */
  function dewarpData(d, W, H) {
    const s = Math.min(1, 900 / W), w = Math.max(40, Math.round(W * s)), h = Math.max(40, Math.round(H * s));
    const bin = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) { const Y = Math.min(H - 1, (y / s) | 0); for (let x = 0; x < w; x++) { const X = Math.min(W - 1, (x / s) | 0), i = (Y * W + X) * 4; if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] < 140) bin[y * w + x] = 1; } }
    // 글자 사이를 가로로 메워 글줄 덩어리로
    const gap = Math.max(3, Math.round(w / 70));
    for (let y = 0; y < h; y++) { let last = -1; const o = y * w; for (let x = 0; x < w; x++) if (bin[o + x]) { if (last >= 0 && x - last > 1 && x - last <= gap) for (let k = last + 1; k < x; k++) bin[o + k] = 2; last = x; } }
    // 덩어리 번호 매기기 (union-find)
    const lab = new Int32Array(w * h), par = [0]; const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (!bin[k]) continue; const l = x ? lab[k - 1] : 0, u = y ? lab[k - w] : 0; if (!l && !u) { lab[k] = par.length; par.push(par.length); } else if (l && u) { const a = find(l), b = find(u); lab[k] = Math.min(a, b); if (a !== b) par[Math.max(a, b)] = Math.min(a, b); } else lab[k] = l || u; }
    const n = par.length, mnx = new Int32Array(n).fill(1e9), mxx = new Int32Array(n).fill(-1), mny = new Int32Array(n).fill(1e9), mxy = new Int32Array(n).fill(-1), cnt = new Int32Array(n);
    for (let k = 0; k < w * h; k++) { if (!lab[k]) continue; const r = lab[k] = find(lab[k]), x = k % w, y = (k / w) | 0; cnt[r]++; if (x < mnx[r]) mnx[r] = x; if (x > mxx[r]) mxx[r] = x; if (y < mny[r]) mny[r] = y; if (y > mxy[r]) mxy[r] = y; }
    const ok = new Uint8Array(n);
    for (let r = 1; r < n; r++) { if (!cnt[r]) continue; const bw = mxx[r] - mnx[r] + 1, bh = mxy[r] - mny[r] + 1; if (bw >= Math.max(w * 0.05, bh * 4) && bh >= 3 && bh <= h * 0.05 && cnt[r] > bw * bh * 0.3) ok[r] = 1; }
    // 덩어리마다 세로 위치(가운데선)를 6px 칸으로
    const BK = 6, nb = Math.ceil(w / BK), acc = new Map();
    for (let k = 0; k < w * h; k++) { const r = lab[k]; if (!r || !ok[r]) continue; const key = r * nb + (((k % w) / BK) | 0); const a = acc.get(key); const y = (k / w) | 0; if (a) { a[0] += y; a[1]++; } else acc.set(key, [y, 1]); }
    const lines = new Map(); acc.forEach((a, key) => { if (a[1] < 2) return; const r = (key / nb) | 0, b = key % nb; let L = lines.get(r); if (!L) lines.set(r, (L = [])); L.push([(b + 0.5) * BK, a[0] / a[1]]); });
    const S = []; // [x, y, 기울기, 무게]
    lines.forEach((pts) => {
      pts.sort((a, b) => a[0] - b[0]); const WN = 6;
      for (let i = 0; i + WN <= pts.length; i += 3) { let sx = 0, sy = 0, sxx = 0, sxy = 0; for (let j = i; j < i + WN; j++) { const [x, y] = pts[j]; sx += x; sy += y; sxx += x * x; sxy += x * y; } const den = WN * sxx - sx * sx; if (!den) continue; const sl = (WN * sxy - sx * sy) / den; if (Math.abs(sl) < 0.3) S.push([sx / WN, sy / WN, sl, 1]); }
    });
    if (S.length < 15) return null;
    const feat = (x, y) => { const X = x / w - 0.5, Y = y / h - 0.5; return [1, X, X * X, X * X * X, Y, X * Y, X * X * Y]; };
    let coef = null;
    for (let pass = 0; pass < 3; pass++) {
      const M = new Float64Array(49), v = new Float64Array(7); let used = 0;
      for (const t of S) { if (!t[3]) continue; const f = feat(t[0], t[1]); used++; for (let i = 0; i < 7; i++) { v[i] += f[i] * t[2]; for (let j = 0; j < 7; j++) M[i * 7 + j] += f[i] * f[j]; } }
      if (used < 15) return null;
      for (let i = 0; i < 7; i++) M[i * 7 + i] += 1e-3;
      for (let c = 0; c < 7; c++) { let p = c; for (let r = c + 1; r < 7; r++) if (Math.abs(M[r * 7 + c]) > Math.abs(M[p * 7 + c])) p = r; for (let k = 0; k < 7; k++) { const t = M[c * 7 + k]; M[c * 7 + k] = M[p * 7 + k]; M[p * 7 + k] = t; } const t = v[c]; v[c] = v[p]; v[p] = t; for (let r = 0; r < 7; r++) { if (r === c) continue; const f = M[r * 7 + c] / M[c * 7 + c]; for (let k = c; k < 7; k++) M[r * 7 + k] -= f * M[c * 7 + k]; v[r] -= f * v[c]; } }
      coef = Array.from(v, (t, i) => t / M[i * 7 + i]);
      let se = 0, sn = 0; const res = S.map((t) => { const f = feat(t[0], t[1]); let p = 0; for (let i = 0; i < 7; i++) p += f[i] * coef[i]; const e = t[2] - p; if (t[3]) { se += e * e; sn++; } return e; });
      const rms = Math.sqrt(se / Math.max(1, sn)), lim = Math.max(0.006, 2.5 * rms); S.forEach((t, i) => { t[3] = Math.abs(res[i]) <= lim ? 1 : 0; });
    }
    // 글줄이 가로로 고르게 퍼져 있어야 믿어요
    let xs = 0, xq = 0, nn = 0; for (const t of S) if (t[3]) { xs += t[0]; xq += t[0] * t[0]; nn++; } if (nn < 15 || Math.sqrt(xq / nn - (xs / nn) ** 2) < w * 0.12) return null;
    // 글줄이 있는 범위 밖으로는 늘려 쓰지 않아요 (3차식이 가장자리에서 튀지 않게)
    const ux = S.filter((t) => t[3]).map((t) => t[0]).sort((a, b) => a - b), uy = S.filter((t) => t[3]).map((t) => t[1]).sort((a, b) => a - b);
    const qx0 = ux[Math.floor(ux.length * 0.03)], qx1 = ux[Math.floor(ux.length * 0.97)], qy0 = uy[Math.floor(uy.length * 0.03)], qy1 = uy[Math.floor(uy.length * 0.97)];
    const slope = (x, y) => { x = x < qx0 ? qx0 : x > qx1 ? qx1 : x; y = y < qy0 ? qy0 : y > qy1 ? qy1 : y; const f = feat(x, y); let p = 0; for (let i = 0; i < 7; i++) p += f[i] * coef[i]; return p > 0.3 ? 0.3 : p < -0.3 ? -0.3 : p; };
    // 격자: 가운데 세로줄(x0)의 높이 v 에서 출발한 글줄이 x 에서 지나는 높이 → 차이(dy)
    const G = 8, gw = Math.ceil(w / G) + 1, gh = Math.ceil(h / G) + 1, dy = new Float32Array(gw * gh), x0 = w / 2; let maxd = 0;
    for (let gy = 0; gy < gh; gy++) {
      const v = gy * G;
      for (const dir of [1, -1]) {
        let x = x0, y = v; const step = 2 * dir;
        for (let gx = dir > 0 ? Math.ceil(x0 / G) : Math.floor(x0 / G); gx >= 0 && gx < gw; gx += dir) {
          const tx = gx * G; while ((tx - x) * dir > 1e-6) { const st = Math.abs(tx - x) < 2 ? tx - x : step; const k1 = slope(x, y), k2 = slope(x + st, y + st * k1); y += st * (k1 + k2) / 2; x += st; }
          const e = y - v; dy[gy * gw + gx] = e; if (v > h * 0.05 && v < h * 0.95 && Math.abs(e) > maxd) maxd = Math.abs(e);
        }
      }
    }
    if (maxd < h * 0.004) return null;
    // 원래 크기로 다시 그려요 (글줄이 곧게)
    const od = new Uint8ClampedArray(W * H * 4), SW = W * 4;
    for (let Y = 0; Y < H; Y++) {
      const fy = Math.min(gh - 1.001, (Y * s) / G), y0 = fy | 0, ty = fy - y0;
      let o = Y * W * 4;
      for (let X = 0; X < W; X++, o += 4) {
        const fx = Math.min(gw - 1.001, (X * s) / G), x0g = fx | 0, tx = fx - x0g, k = y0 * gw + x0g;
        const e = (dy[k] * (1 - tx) + dy[k + 1] * tx) * (1 - ty) + (dy[k + gw] * (1 - tx) + dy[k + gw + 1] * tx) * ty;
        const sy = Y + e / s; if (sy < 0 || sy > H - 1.001) { od[o] = od[o + 1] = od[o + 2] = od[o + 3] = 255; continue; }
        const yi = sy | 0, f = sy - yi, i0 = yi * SW + X * 4, i1 = i0 + SW;
        od[o] = d[i0] * (1 - f) + d[i1] * f; od[o + 1] = d[i0 + 1] * (1 - f) + d[i1 + 1] * f; od[o + 2] = d[i0 + 2] * (1 - f) + d[i1 + 2] * f; od[o + 3] = 255;
      }
    }
    return { data: od, w: W, h: H, bend: maxd / s };
  }


  /* ---------- 손가락 지우기 ----------
   *  책을 잡은 손가락은 쪽 가장자리에서 들어와요. 살색 점 덩어리 중 가장자리에 닿은 것만 골라 흰 종이로 덮어요
   *  (주황 표 머리 · 분홍 스티커 같은 디자인 색은 살색 규칙(파랑 성분 비율)과 "가장자리에 닿음"으로 걸러요). → 지운 점 비율 */
  function handsData(d, W, H) {
    const s = Math.min(1, 400 / Math.max(W, H)), w = Math.max(8, Math.round(W * s)), h = Math.max(8, Math.round(H * s)), m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (Math.min(H - 1, (y / s) | 0) * W + Math.min(W - 1, (x / s) | 0)) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
      if (r > 120 && g > 60 && b > 40 && r > g && g >= b * 0.95 && r - g > 18 && r - b > 35 && b > r * 0.38 && g < r * 0.9) m[y * w + x] = 1;
    }
    // 가장자리에 닿은 덩어리만 남겨요 (테두리에서 번지기)
    const keep = new Uint8Array(w * h), st = [];
    for (let x = 0; x < w; x++) { st.push(x, (h - 1) * w + x); } for (let y = 0; y < h; y++) { st.push(y * w, y * w + w - 1); }
    while (st.length) { const k = st.pop(); if (!m[k] || keep[k]) continue; keep[k] = 1; const x = k % w, y = (k / w) | 0; if (x) st.push(k - 1); if (x < w - 1) st.push(k + 1); if (y) st.push(k - w); if (y < h - 1) st.push(k + w); }
    let n = 0; for (let k = 0; k < w * h; k++) n += keep[k]; if (n < w * h * 0.002) return 0;
    // 덩어리 둘레 그림자까지 조금 넓혀요
    const R = Math.max(2, Math.round(w / 90)), grow = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!keep[y * w + x]) continue; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) grow[yy * w + xx] = 1; } }
    for (let Y = 0; Y < H; Y++) { const y = Math.min(h - 1, (Y * s) | 0); let i = Y * W * 4; for (let X = 0; X < W; X++, i += 4) if (grow[y * w + Math.min(w - 1, (X * s) | 0)]) { d[i] = d[i + 1] = d[i + 2] = 255; } }
    return n / (w * h);
  }

  /** 찍은 그림 한 장 → 저장할 쪽들 [{data, w, h}]
   *  split: 'auto'(펼친 두 쪽이면 나눠요) · 'one' · 'two'   펴기 → 보정 → 휜 글줄 펴기 */
  function pagesData(sd, sw, sh, q, max, mode, split) {
    let quads = [q];
    if (split !== 'one') {
      const [ow, oh] = outSize(q, 640);
      if (split === 'two' || ow > oh * 1.12) {
        const t = warpData(sd, sw, sh, q, 640), g = gutterOf(t.data, t.w, t.h, split === 'two');
        if (g) quads = splitQuad(q, g);
      }
    }
    return quads.map((qq) => {
      const wp = warpData(sd, sw, sh, qq, max); enhanceData(wp.data, wp.w, wp.h, mode);
      if (mode !== 'color') { try { handsData(wp.data, wp.w, wp.h); } catch (e) {} }
      let dw = null; if (mode !== 'color') { try { dw = dewarpData(wp.data, wp.w, wp.h); } catch (e) { dw = null; } }
      return dw || wp;
    });
  }
  g.PEBImg = { outSize, homography, warpData, enhanceData, gutterOf, splitQuad, dewarpData, handsData, pagesData };
})(typeof self !== 'undefined' ? self : window);
