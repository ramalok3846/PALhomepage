/* PaLMath figure library — generates clean, print-safe inline SVG for problems and lessons. */
(function (g) {
  'use strict';
  const PAL = g.PAL = g.PAL || {};
  const C = { stroke: '#5B3FD9', fill: 'rgba(124,92,252,.13)', fill2: 'rgba(243,198,232,.55)', fill3: 'rgba(88,201,163,.28)', text: '#2A2440', mute: '#6E6690', grid: '#E7E1FF', red: '#E0457B', green: '#2FA67E', amber: '#E8A33D' };
  const COLORS = ['#7C5CFC', '#F08AB5', '#58C9A3', '#F2B84B', '#5BA7F0', '#B07CF0', '#F0805B', '#8AA0B8'];
  const r1 = (x) => Math.round(x * 100) / 100;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  function Svg(w, h, opts) {
    opts = opts || {};
    const parts = [];
    const s = {
      w, h,
      add(x) { parts.push(x); return s; },
      line(x1, y1, x2, y2, o) { o = o || {}; return s.add(`<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" stroke="${o.c || C.stroke}" stroke-width="${o.w || 1.8}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''} stroke-linecap="round"${o.marker ? ` marker-end="url(#ah)"` : ''}/>`); },
      poly(pts, o) { o = o || {}; return s.add(`<polygon points="${pts.map((p) => r1(p[0]) + ',' + r1(p[1])).join(' ')}" fill="${o.fill === undefined ? C.fill : o.fill}" stroke="${o.c || C.stroke}" stroke-width="${o.w || 1.8}" stroke-linejoin="round"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`); },
      path(d, o) { o = o || {}; return s.add(`<path d="${d}" fill="${o.fill || 'none'}" stroke="${o.c === undefined ? C.stroke : o.c}" stroke-width="${o.w || 1.8}" stroke-linecap="round" stroke-linejoin="round"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`); },
      circle(cx, cy, r, o) { o = o || {}; return s.add(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${o.fill === undefined ? C.fill : o.fill}" stroke="${o.c === undefined ? C.stroke : o.c}" stroke-width="${o.w || 1.8}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`); },
      ell(cx, cy, rx, ry, o) { o = o || {}; return s.add(`<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="${o.fill === undefined ? C.fill : o.fill}" stroke="${o.c || C.stroke}" stroke-width="${o.w || 1.8}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`); },
      rect(x, y, w2, h2, o) { o = o || {}; return s.add(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w2)}" height="${r1(h2)}" rx="${o.rx || 0}" fill="${o.fill === undefined ? C.fill : o.fill}" stroke="${o.c === undefined ? C.stroke : o.c}" stroke-width="${o.w || 1.8}"/>`); },
      text(x, y, t, o) { o = o || {}; return s.add(`<text x="${r1(x)}" y="${r1(y)}" fill="${o.c || C.text}" font-size="${o.size || 13}" font-weight="${o.bold ? 700 : 500}" text-anchor="${o.anchor || 'middle'}"${o.rot ? ` transform="rotate(${o.rot} ${r1(x)} ${r1(y)})"` : ''} font-family="Pretendard,system-ui,sans-serif">${esc(t)}</text>`); },
      dot(x, y, o) { o = o || {}; return s.add(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${o.r || 3.5}" fill="${o.fill || C.stroke}" stroke="${o.c || '#fff'}" stroke-width="1.2"/>`); },
      toString() {
        const defs = `<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.stroke}"/></marker></defs>`;
        return `<svg class="fig" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(w)} ${r1(h)}" width="${opts.width || Math.min(w, 340)}" role="img" aria-label="${esc(opts.label || '그림')}">${defs}${parts.join('')}</svg>`;
      }
    };
    return s;
  }
  const rad = (d) => (d * Math.PI) / 180;
  const pol = (cx, cy, r, deg) => [cx + r * Math.cos(rad(deg)), cy - r * Math.sin(rad(deg))]; // math orientation (y up)
  /** arc path from angle a0 to a1 (deg, math orientation, ccw) */
  function arcPath(cx, cy, r, a0, a1, move) {
    const p0 = pol(cx, cy, r, a0), p1 = pol(cx, cy, r, a1);
    const large = ((a1 - a0 + 360) % 360) > 180 ? 1 : 0;
    return `${move === false ? '' : `M${r1(p0[0])},${r1(p0[1])} `}A${r},${r} 0 ${large} 0 ${r1(p1[0])},${r1(p1[1])}`;
  }
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  /** push label away from centroid */
  function out(p, cen, d) { const dx = p[0] - cen[0], dy = p[1] - cen[1], l = Math.hypot(dx, dy) || 1; return [p[0] + (dx / l) * d, p[1] + (dy / l) * d]; }
  const cent = (pts) => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  function rightMark(s, v, p1, p2, k) { // right-angle square at vertex v between directions to p1,p2
    k = k || 9;
    const u1 = [p1[0] - v[0], p1[1] - v[1]], u2 = [p2[0] - v[0], p2[1] - v[1]];
    const l1 = Math.hypot(...u1), l2 = Math.hypot(...u2);
    const a = [v[0] + (u1[0] / l1) * k, v[1] + (u1[1] / l1) * k], b = [v[0] + (u2[0] / l2) * k, v[1] + (u2[1] / l2) * k], c = [a[0] + b[0] - v[0], a[1] + b[1] - v[1]];
    s.path(`M${r1(a[0])},${r1(a[1])} L${r1(c[0])},${r1(c[1])} L${r1(b[0])},${r1(b[1])}`, { w: 1.3 });
  }

  const Fig = { C, COLORS, Svg };

  /* ---------- plane figures ---------- */
  Fig.rect = (a, b, o) => {
    o = o || {};
    const sc = 150 / Math.max(a, b), W = a * sc, H = b * sc, s = Svg(W + 70, H + 50, { label: '직사각형' });
    s.rect(35, 20, W, H, { fill: o.fill });
    s.text(35 + W / 2, 20 + H + 18, o.la !== undefined ? o.la : a + (o.unit || 'cm'), { bold: 1 });
    s.text(35 + W + 8, 20 + H / 2 + 4, o.lb !== undefined ? o.lb : b + (o.unit || 'cm'), { bold: 1, anchor: 'start' });
    if (o.diag) s.line(35, 20, 35 + W, 20 + H, { dash: '4 3', w: 1.4 });
    if (o.square) rightMark(s, [35, 20 + H], [35 + W, 20 + H], [35, 20]);
    return s.toString();
  };
  Fig.triangle = (a, b, c, o) => { // sides: base a (bottom), b = left side, c = right side
    o = o || {};
    const cosA = (a * a + b * b - c * c) / (2 * a * b), A = Math.acos(Math.max(-1, Math.min(1, cosA)));
    const sc = 160 / Math.max(a, b, c, 1), W = a * sc, px = b * Math.cos(A) * sc, py = b * Math.sin(A) * sc;
    const minx = Math.min(0, px), maxx = Math.max(W, px), s = Svg(maxx - minx + 80, py + 56, { label: '삼각형' });
    const ox = 40 - minx, oy = py + 22;
    const P = [[ox, oy], [ox + W, oy], [ox + px, oy - py]];
    s.poly(P, { fill: o.fill });
    s.text(ox + W / 2, oy + 18, o.la !== undefined ? o.la : a + 'cm', { bold: 1 });
    const cen = cent(P);
    const l2 = out(mid(P[0], P[2]), cen, 14), l3 = out(mid(P[1], P[2]), cen, 14);
    s.text(l2[0], l2[1] + 4, o.lb !== undefined ? o.lb : b + 'cm', { bold: 1 });
    s.text(l3[0], l3[1] + 4, o.lc !== undefined ? o.lc : c + 'cm', { bold: 1 });
    if (o.height) {
      s.line(P[2][0], P[2][1], P[2][0], oy, { dash: '4 3', c: C.red, w: 1.5 });
      s.text(P[2][0] + 6, oy - py / 2, o.height, { c: C.red, bold: 1, anchor: 'start' });
      rightMark(s, [P[2][0], oy], [P[2][0] + 10, oy], [P[2][0], oy - 10], 7);
    }
    if (o.names) o.names.forEach((n, i) => { const p = out(P[i], cen, 14); s.text(p[0], p[1] + 5, n, { bold: 1, c: C.mute }); });
    return s.toString();
  };
  Fig.rightTri = (a, b, o) => { // legs a (horizontal), b (vertical)
    o = o || {};
    const sc = 150 / Math.max(a, b), W = a * sc, H = b * sc, s = Svg(W + 90, H + 60, { label: '직각삼각형' });
    const A = [35, 20 + H], B = [35 + W, 20 + H], Cc = [35, 20];
    s.poly([A, B, Cc]); rightMark(s, A, B, Cc);
    s.text(35 + W / 2, 20 + H + 18, o.la !== undefined ? o.la : a + 'cm', { bold: 1 });
    s.text(26, 20 + H / 2 + 4, o.lb !== undefined ? o.lb : b + 'cm', { bold: 1, anchor: 'end' });
    const h = out(mid(B, Cc), [A[0], A[1]], 14);
    s.text(h[0] + 2, h[1] + 4, o.lc !== undefined ? o.lc : '', { bold: 1, anchor: 'start' });
    if (o.names) { s.text(A[0] - 10, A[1] + 14, o.names[0], { c: C.mute, bold: 1 }); s.text(B[0] + 10, B[1] + 14, o.names[1], { c: C.mute, bold: 1 }); s.text(Cc[0] - 10, Cc[1] - 4, o.names[2], { c: C.mute, bold: 1 }); }
    if (o.angle) { s.path(arcPath(B[0], B[1], 24, 180 - Math.atan2(b, a) * 180 / Math.PI, 180), { w: 1.4 }); s.text(B[0] - 38, B[1] - 6, o.angle, { c: C.red, bold: 1 }); }
    return s.toString();
  };
  Fig.parallelogram = (base, h, slant, o) => {
    o = o || {};
    const k = 150 / Math.max(base + slant, h * 1.4), W = base * k, H = h * k, S = slant * k, s = Svg(W + S + 70, H + 60, { label: '평행사변형' });
    const P = [[35 + S, 20], [35 + S + W, 20], [35 + W, 20 + H], [35, 20 + H]];
    s.poly(P);
    s.line(P[0][0], 20, P[0][0], 20 + H, { dash: '4 3', c: C.red, w: 1.5 }); rightMark(s, [P[0][0], 20 + H], [P[0][0] + 10, 20 + H], [P[0][0], 20 + H - 10], 7);
    s.text(35 + W / 2 + 4, 20 + H + 18, o.lb !== undefined ? o.lb : base + 'cm', { bold: 1 });
    s.text(P[0][0] - 6, 20 + H / 2 + 4, o.lh !== undefined ? o.lh : h + 'cm', { c: C.red, bold: 1, anchor: 'end' });
    if (o.ls) s.text(35 + S / 2 - 6, 20 + H / 2, o.ls, { bold: 1, anchor: 'end' });
    return s.toString();
  };
  Fig.trapezoid = (top, bottom, h, o) => {
    o = o || {};
    const k = 170 / Math.max(top, bottom, h * 1.3), T = top * k, B = bottom * k, H = h * k, off = (B - T) / 2, s = Svg(B + 80, H + 56, { label: '사다리꼴' });
    const P = [[40 + off, 18], [40 + off + T, 18], [40 + B, 18 + H], [40, 18 + H]];
    s.poly(P);
    const hx = 40 + off + Math.min(T * 0.2, 14);
    s.line(hx, 18, hx, 18 + H, { dash: '4 3', c: C.red, w: 1.5 });
    s.text(40 + off + T / 2, 12, o.lt !== undefined ? o.lt : top + 'cm', { bold: 1 });
    s.text(40 + B / 2, 18 + H + 18, o.lb !== undefined ? o.lb : bottom + 'cm', { bold: 1 });
    s.text(hx + 6, 18 + H / 2 + 4, o.lh !== undefined ? o.lh : h + 'cm', { c: C.red, bold: 1, anchor: 'start' });
    return s.toString();
  };
  Fig.rhombus = (d1, d2, o) => {
    o = o || {};
    const k = 150 / Math.max(d1, d2), W = d1 * k, H = d2 * k, s = Svg(W + 80, H + 50, { label: '마름모' });
    const cx = 40 + W / 2, cy = 25 + H / 2, P = [[cx, 25], [cx + W / 2, cy], [cx, 25 + H], [cx - W / 2, cy]];
    s.poly(P); s.line(cx - W / 2, cy, cx + W / 2, cy, { dash: '4 3', w: 1.4 }); s.line(cx, 25, cx, 25 + H, { dash: '4 3', w: 1.4 });
    s.text(cx, cy - 6, o.l1 !== undefined ? o.l1 : d1 + 'cm', { bold: 1, size: 12 }); s.text(cx + 6, 25 + H * 0.28, o.l2 !== undefined ? o.l2 : d2 + 'cm', { bold: 1, size: 12, anchor: 'start' });
    return s.toString();
  };
  Fig.polygonRegular = (n, o) => {
    o = o || {};
    const s = Svg(180, 170, { label: n + '각형' }), P = [];
    for (let i = 0; i < n; i++) P.push(pol(90, 88, 66, 90 + (360 / n) * i));
    s.poly(P);
    if (o.diagonals) for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) if (!(i === 0 && j === n - 1)) s.line(P[i][0], P[i][1], P[j][0], P[j][1], { dash: '3 3', w: 1.1, c: C.mute });
    return s.toString();
  };
  Fig.circle = (o) => {
    o = o || {};
    const s = Svg(190, 170, { label: '원' }), cx = 95, cy = 85, r = 62;
    s.circle(cx, cy, r);
    s.dot(cx, cy);
    if (o.show === 'diameter') { s.line(cx - r, cy, cx + r, cy); s.text(cx, cy - 8, o.label || '', { bold: 1 }); }
    else if (o.show === 'radius') { s.line(cx, cy, cx + r, cy); s.text(cx + r / 2, cy - 8, o.label || '', { bold: 1 }); }
    else if (o.show === 'chord') { const a = pol(cx, cy, r, 150), b = pol(cx, cy, r, 30); s.line(a[0], a[1], b[0], b[1]); s.line(cx, cy, cx, a[1], { dash: '4 3', c: C.red }); s.text(cx, a[1] - 6, o.label || '', { bold: 1 }); }
    return s.toString();
  };
  Fig.sector = (r, deg, o) => {
    o = o || {};
    const s = Svg(210, 190, { label: '부채꼴' }), cx = 70, cy = 110, R = 80, a0 = 0, a1 = deg;
    const p0 = pol(cx, cy, R, a0), p1 = pol(cx, cy, R, a1);
    s.path(`M${cx},${cy} L${r1(p0[0])},${r1(p0[1])} ${arcPath(cx, cy, R, a0, a1, false)} Z`, { fill: C.fill });
    s.path(arcPath(cx, cy, 20, a0, a1), { w: 1.3 });
    const m = pol(cx, cy, 36, a1 / 2); s.text(m[0] + 4, m[1] + 4, o.deg !== undefined ? o.deg : deg + '°', { bold: 1, c: C.red, size: 12 });
    s.text(cx + R / 2, cy + 16, o.lr !== undefined ? o.lr : 'r=' + r + 'cm', { bold: 1, size: 12 });
    return s.toString();
  };
  Fig.angle = (deg, o) => {
    o = o || {};
    const s = Svg(220, 150, { label: '각' }), v = [50, 120], L = 120;
    const p1 = [v[0] + L, v[1]], p2 = pol(v[0], v[1], L, deg);
    s.line(v[0], v[1], p1[0], p1[1]); s.line(v[0], v[1], p2[0], p2[1]);
    if (deg === 90) rightMark(s, v, p1, p2, 14); else s.path(arcPath(v[0], v[1], 30, 0, deg), { w: 1.5, c: C.red });
    const m = pol(v[0], v[1], 46, deg / 2); s.text(m[0] + 6, m[1] + 4, o.label !== undefined ? o.label : '?', { bold: 1, c: C.red });
    if (o.names) { s.text(v[0] - 10, v[1] + 14, o.names[0], { bold: 1, c: C.mute }); s.text(p1[0] + 12, p1[1] + 4, o.names[1], { bold: 1, c: C.mute }); s.text(p2[0] + 10, p2[1] - 4, o.names[2], { bold: 1, c: C.mute }); }
    return s.toString();
  };
  /** triangle with given interior angles (deg) and optional labels; for angle-sum questions */
  Fig.triAngles = (A, B, Cc, labels, o) => {
    o = o || {};
    labels = labels || [A + '°', B + '°', Cc + '°'];
    const base = 160, k = Math.sin(rad(Cc)) / Math.sin(rad(A)); // side b (left) opposite B ... use law of sines
    const bLen = base * Math.sin(rad(B)) / Math.sin(rad(Cc)); // side from A to Cvertex
    const px = bLen * Math.cos(rad(A)), py = bLen * Math.sin(rad(A));
    const minx = Math.min(0, px), maxx = Math.max(base, px), s = Svg(maxx - minx + 100, py + 60, { label: '삼각형' });
    const ox = 50 - minx, oy = py + 24;
    const P = [[ox, oy], [ox + base, oy], [ox + px, oy - py]];
    s.poly(P);
    const cen = cent(P);
    [[0, A, 1], [1, B, 1], [2, Cc, 1]].forEach(([i, ang], idx) => {
      const p = P[i], toC = [cen[0] - p[0], cen[1] - p[1]], l = Math.hypot(...toC), q = [p[0] + (toC[0] / l) * 26, p[1] + (toC[1] / l) * 26];
      s.text(q[0], q[1] + 4, labels[idx], { bold: 1, c: C.red, size: 12 });
    });
    if (o.names) o.names.forEach((n, i) => { const p = out(P[i], cen, 13); s.text(p[0], p[1] + 5, n, { bold: 1, c: C.mute }); });
    return s.toString();
  };
  Fig.parallelLines = (deg, labelA, labelB) => {
    const s = Svg(240, 170, { label: '평행선과 동위각' });
    s.line(20, 45, 220, 45); s.line(20, 125, 220, 125);
    const t = Math.tan(rad(deg)), dx = 80 / t, x1 = 130, x0 = x1 - dx;
    s.line(x0 - 30 * Math.cos(rad(deg)), 125 + 30 * Math.sin(rad(deg)), x1 + 30 * Math.cos(rad(deg)), 45 - 30 * Math.sin(rad(deg)), { c: C.red });
    s.text(x1 + 24, 40, labelA, { bold: 1, c: C.red }); s.text(x0 + 24, 120, labelB, { bold: 1, c: C.red });
    s.text(14, 40, 'l', { c: C.mute, bold: 1 }); s.text(14, 120, 'm', { c: C.mute, bold: 1 });
    s.line(228, 32, 228, 38, { w: 0.01 });
    return s.toString();
  };
  Fig.circleAngles = (central, o) => {
    o = o || {};
    const s = Svg(210, 190, { label: '원주각과 중심각' }), cx = 105, cy = 100, r = 70, half = central / 2;
    const A = pol(cx, cy, r, 270 - half), B = pol(cx, cy, r, 270 + half), P = pol(cx, cy, r, 90);
    s.circle(cx, cy, r); s.dot(cx, cy, { r: 2.5 });
    s.line(P[0], P[1], A[0], A[1]); s.line(P[0], P[1], B[0], B[1]);
    s.line(cx, cy, A[0], A[1], { c: C.red }); s.line(cx, cy, B[0], B[1], { c: C.red });
    s.text(cx, cy - 18, o.center !== undefined ? o.center : '?', { bold: 1, c: C.red, size: 12 });
    s.text(P[0], P[1] + 24, o.inscribed !== undefined ? o.inscribed : '', { bold: 1, size: 12 });
    s.text(A[0] - 6, A[1] + 16, 'A', { bold: 1, c: C.mute }); s.text(B[0] + 8, B[1] + 16, 'B', { bold: 1, c: C.mute }); s.text(P[0], P[1] - 6, 'P', { bold: 1, c: C.mute });
    return s.toString();
  };
  Fig.tangent = (r, d) => { // external point P, tangent length
    const s = Svg(260, 170, { label: '접선' }), cx = 70, cy = 85, R = 55, px = cx + (d / r) * R, k = R * R / (px - cx);
    const tx = cx + k, ty = cy - Math.sqrt(R * R - k * k);
    s.circle(cx, cy, R); s.dot(cx, cy, { r: 2.5 }); s.dot(px, cy); s.dot(tx, ty);
    s.line(px, cy, tx, ty, { c: C.red }); s.line(cx, cy, tx, ty); s.line(cx, cy, px, cy, { dash: '4 3' });
    s.text(cx - 8, cy + 14, 'O', { bold: 1, c: C.mute }); s.text(px + 8, cy + 16, 'P', { bold: 1, c: C.mute }); s.text(tx, ty - 8, 'T', { bold: 1, c: C.mute });
    return s.toString();
  };

  /* ---------- solids ---------- */
  Fig.cuboid = (a, b, c, o) => {
    o = o || {};
    const k = 120 / Math.max(a, b + c * 0 + 1, c), W = a * k, H = c * k, D = b * k * 0.55, s = Svg(W + D + 80, H + D + 50, { label: '직육면체' });
    const x0 = 36, y0 = D + 18;
    const F = [[x0, y0], [x0 + W, y0], [x0 + W, y0 + H], [x0, y0 + H]];
    s.poly([F[0], F[1], [F[1][0] + D, F[1][1] - D], [F[0][0] + D, F[0][1] - D]], { fill: 'rgba(124,92,252,.22)' });
    s.poly([F[1], [F[1][0] + D, F[1][1] - D], [F[2][0] + D, F[2][1] - D], F[2]], { fill: 'rgba(124,92,252,.08)' });
    s.poly(F, { fill: C.fill });
    s.text(x0 + W / 2, y0 + H + 18, o.la !== undefined ? o.la : a + 'cm', { bold: 1 });
    s.text(x0 + W + D / 2 + 22, y0 + H - D * 0.2 + 2, o.lb !== undefined ? o.lb : b + 'cm', { bold: 1, size: 12 });
    s.text(x0 - 6, y0 + H / 2 + 4, o.lc !== undefined ? o.lc : c + 'cm', { bold: 1, anchor: 'end' });
    return s.toString();
  };
  Fig.cube = (a, o) => Fig.cuboid(a, a, a, o);
  Fig.cylinder = (r, h, o) => {
    o = o || {};
    const s = Svg(190, 190, { label: '원기둥' }), cx = 95, rx = 50, ry = 15, top = 36, bot = 150;
    s.path(`M${cx - rx},${top} L${cx - rx},${bot} A${rx},${ry} 0 0 0 ${cx + rx},${bot} L${cx + rx},${top}`, { fill: C.fill });
    s.ell(cx, top, rx, ry, { fill: 'rgba(124,92,252,.25)' });
    s.path(`M${cx - rx},${bot} A${rx},${ry} 0 0 1 ${cx + rx},${bot}`, { dash: '4 3', w: 1.3 });
    s.line(cx, top, cx + rx, top, { dash: '3 3', c: C.red, w: 1.4 }); s.text(cx + rx / 2, top - 4, o.lr !== undefined ? o.lr : 'r=' + r + 'cm', { bold: 1, c: C.red, size: 12 });
    s.text(cx + rx + 8, (top + bot) / 2 + 4, o.lh !== undefined ? o.lh : h + 'cm', { bold: 1, anchor: 'start' });
    return s.toString();
  };
  Fig.cone = (r, h, o) => {
    o = o || {};
    const s = Svg(190, 190, { label: '원뿔' }), cx = 95, rx = 55, ry = 15, apex = 22, bot = 150;
    s.path(`M${cx},${apex} L${cx - rx},${bot} A${rx},${ry} 0 0 0 ${cx + rx},${bot} Z`, { fill: C.fill });
    s.path(`M${cx - rx},${bot} A${rx},${ry} 0 0 1 ${cx + rx},${bot}`, { dash: '4 3', w: 1.3 });
    s.line(cx, apex, cx, bot, { dash: '3 3', c: C.red, w: 1.4 }); s.line(cx, bot, cx + rx, bot, { dash: '3 3', c: C.red, w: 1.4 });
    s.text(cx + 6, (apex + bot) / 2, o.lh !== undefined ? o.lh : h + 'cm', { bold: 1, c: C.red, anchor: 'start', size: 12 });
    s.text(cx + rx / 2, bot + 14, o.lr !== undefined ? o.lr : 'r=' + r + 'cm', { bold: 1, c: C.red, size: 12 });
    if (o.ls) s.text(cx + rx / 2 + 10, (apex + bot) / 2 - 10, o.ls, { bold: 1, size: 12, anchor: 'start' });
    return s.toString();
  };
  Fig.sphere = (r, o) => {
    o = o || {};
    const s = Svg(180, 170, { label: '구' }), cx = 90, cy = 85, R = 62;
    s.circle(cx, cy, R, { fill: 'rgba(124,92,252,.14)' });
    s.path(`M${cx - R},${cy} A${R},${22} 0 0 0 ${cx + R},${cy}`, { w: 1.3 }); s.path(`M${cx - R},${cy} A${R},${22} 0 0 1 ${cx + R},${cy}`, { w: 1.3, dash: '4 3' });
    s.line(cx, cy, cx + R, cy, { c: C.red, w: 1.5 }); s.dot(cx, cy, { r: 2.5 });
    s.text(cx + R / 2, cy - 6, o.lr !== undefined ? o.lr : 'r=' + r + 'cm', { bold: 1, c: C.red, size: 12 });
    return s.toString();
  };
  Fig.prism = (n, o) => { // n-gonal prism, schematic
    o = o || {};
    const s = Svg(190, 190, { label: n + '각기둥' }), cx = 95, ry = 17, rx = 48, top = 40, bot = 146, P = [], Q = [];
    for (let i = 0; i < n; i++) { const a = 90 + (360 / n) * i; P.push([cx + rx * Math.cos(rad(a)), top - ry * Math.sin(rad(a))]); Q.push([P[i][0], P[i][1] + (bot - top)]); }
    // back-bottom edges dashed
    s.poly(Q, { fill: 'none', dash: '4 3', w: 1.2 });
    P.forEach((p, i) => { const q = Q[i]; s.line(p[0], p[1], q[0], q[1], { w: i === 0 || p[1] > top ? 1.8 : 1.2 }); });
    s.poly(P, { fill: 'rgba(124,92,252,.22)' });
    return s.toString();
  };
  Fig.pyramid = (n, o) => {
    const s = Svg(190, 180, { label: n + '각뿔' }), cx = 95, ry = 18, rx = 56, base = 138, apex = [95, 24], Q = [];
    for (let i = 0; i < n; i++) { const a = 90 + (360 / n) * i; Q.push([cx + rx * Math.cos(rad(a)), base - ry * Math.sin(rad(a))]); }
    s.poly(Q, { fill: 'rgba(124,92,252,.08)', dash: '4 3', w: 1.2 });
    Q.forEach((q) => s.line(apex[0], apex[1], q[0], q[1], { w: q[1] >= base ? 1.8 : 1.2 }));
    return s.toString();
  };
  /** net of a cuboid (전개도) */
  Fig.net = (a, b, c) => {
    const k = 70 / Math.max(a, b, c), A = a * k, B = b * k, Cc = c * k, s = Svg(A * 2 + B * 2 + 40, B + Cc * 2 + 40, { label: '전개도' }), x = 20, y = 20 + Cc;
    s.rect(x + B, y, A, B); s.rect(x + B, y - Cc, A, Cc); s.rect(x + B, y + B, A, Cc);
    s.rect(x, y, B, B, {}); s.rect(x + B + A, y, B, B); s.rect(x + B + A + B, y, A, B);
    return s.toString();
  };

  /* ---------- clocks, lines, counting ---------- */
  Fig.clock = (hh, mm) => {
    const s = Svg(180, 180, { label: `시계 ${hh}시 ${mm}분` }), cx = 90, cy = 90;
    s.circle(cx, cy, 78, { fill: '#fff', w: 3 });
    for (let i = 1; i <= 12; i++) { const p = pol(cx, cy, 62, 90 - i * 30); s.text(p[0], p[1] + 5, i, { bold: 1, size: 14 }); }
    for (let i = 0; i < 60; i++) { const a = 90 - i * 6, p = pol(cx, cy, 78, a), q = pol(cx, cy, i % 5 ? 73 : 70, a); s.line(p[0], p[1], q[0], q[1], { w: i % 5 ? 0.8 : 1.6, c: C.mute }); }
    const ha = 90 - ((hh % 12) * 30 + mm * 0.5), ma = 90 - mm * 6;
    const hp = pol(cx, cy, 38, ha), mp = pol(cx, cy, 56, ma);
    s.line(cx, cy, hp[0], hp[1], { w: 4.5 }); s.line(cx, cy, mp[0], mp[1], { w: 2.6, c: C.red }); s.dot(cx, cy, { r: 4 });
    return s.toString();
  };
  Fig.dots = (n, o) => {
    o = o || {};
    const per = o.cols || 5, rows = Math.ceil(n / per), s = Svg(per * 30 + 20, rows * 30 + 14, { label: n + '개' });
    for (let i = 0; i < n; i++) s.circle(24 + (i % per) * 30, 22 + Math.floor(i / per) * 30, 10, { fill: o.fill || COLORS[o.color || 0], c: 'none' });
    return s.toString();
  };
  /** base-ten blocks: hundreds flats, tens rods, ones */
  Fig.blocks = (h, t, u) => {
    const s = Svg(40 + h * 52 + t * 14 + u * 14 + 30, 80, { label: '수 모형' }); let x = 10;
    for (let i = 0; i < h; i++) { s.rect(x, 10, 46, 46, { fill: 'rgba(124,92,252,.25)' }); for (let j = 1; j < 5; j++) { s.line(x + j * 9.2, 10, x + j * 9.2, 56, { w: 0.6 }); s.line(x, 10 + j * 9.2, x + 46, 10 + j * 9.2, { w: 0.6 }); } x += 52; }
    for (let i = 0; i < t; i++) { s.rect(x, 10, 9, 46, { fill: 'rgba(240,138,181,.45)' }); for (let j = 1; j < 5; j++) s.line(x, 10 + j * 9.2, x + 9, 10 + j * 9.2, { w: 0.6 }); x += 14; }
    x += 6;
    for (let i = 0; i < u; i++) { s.rect(x, 47, 9, 9, { fill: 'rgba(88,201,163,.55)' }); x += 14; }
    return s.toString();
  };
  Fig.numberLine = (o) => {
    const min = o.min, max = o.max, step = o.step || 1, W = o.width || 340, pad = 26, s = Svg(W, 74, { label: '수직선' });
    const X = (v) => pad + ((v - min) / (max - min)) * (W - 2 * pad), y = 34;
    s.line(pad - 12, y, W - pad + 12, y, { w: 1.8 });
    s.add(`<path d="M${W - pad + 12},${y} l-7,-4 v8z" fill="${C.stroke}"/><path d="M${pad - 12},${y} l7,-4 v8z" fill="${C.stroke}"/>`);
    for (let v = min; v <= max + 1e-9; v += step) { const x = X(v); s.line(x, y - 5, x, y + 5, { w: 1.3 }); if (!o.hideTicks) s.text(x, y + 22, Number.isInteger(v) ? v : r1(v), { size: 12, c: C.mute }); }
    (o.ranges || []).forEach((rg) => {
      const x1 = rg.from === null ? pad - 10 : X(rg.from), x2 = rg.to === null ? W - pad + 10 : X(rg.to);
      s.line(x1, y, x2, y, { w: 5, c: C.red });
      if (rg.from !== null) s.circle(x1, y, 5, { fill: rg.fromOpen ? '#fff' : C.red, c: C.red, w: 2 });
      if (rg.to !== null) s.circle(x2, y, 5, { fill: rg.toOpen ? '#fff' : C.red, c: C.red, w: 2 });
    });
    (o.points || []).forEach((p) => { const x = X(p.v); s.dot(x, y, { r: 5, fill: p.color || C.red }); if (p.label) s.text(x, y - 12, p.label, { bold: 1, c: p.color || C.red }); });
    return s.toString();
  };
  Fig.ruler = (len, objLen) => {
    const W = 330, s = Svg(W, 100, { label: '자' }), k = (W - 40) / Math.max(len, objLen + 2);
    s.rect(14, 50, len * k + 12, 32, { fill: '#FFF7D6', c: C.amber });
    for (let i = 0; i <= len * 2; i++) { const x = 20 + (i / 2) * k; s.line(x, 50, x, 50 + (i % 2 ? 7 : 13), { w: 1, c: '#7a6a2f' }); if (i % 2 === 0) s.text(x, 74, i / 2, { size: 11, c: '#7a6a2f' }); }
    s.rect(20, 14, objLen * k, 22, { fill: COLORS[2], c: '#2b8a68', rx: 5 });
    s.line(20, 38, 20, 50, { dash: '2 2', w: 1, c: C.mute }); s.line(20 + objLen * k, 38, 20 + objLen * k, 50, { dash: '2 2', w: 1, c: C.mute });
    return s.toString();
  };

  /* ---------- fractions ---------- */
  Fig.fracBar = (n, d, o) => {
    o = o || {};
    const W = 300, s = Svg(W + 20, 56, { label: `${n}/${d}` }), w = W / d;
    for (let i = 0; i < d; i++) s.rect(10 + i * w, 12, w, 32, { fill: i < n ? (o.color || COLORS[0]) : '#fff', c: C.stroke });
    return s.toString();
  };
  Fig.fracCircle = (n, d) => {
    const s = Svg(150, 150, { label: `${n}/${d}` }), cx = 75, cy = 75, R = 60;
    s.circle(cx, cy, R, { fill: '#fff' });
    for (let i = 0; i < n; i++) { const a0 = 90 - (360 / d) * (i + 1), a1 = 90 - (360 / d) * i; const p0 = pol(cx, cy, R, a0), p1 = pol(cx, cy, R, a1); s.path(`M${cx},${cy} L${r1(p0[0])},${r1(p0[1])} ${arcPath(cx, cy, R, a0, a1, false)} Z`, { fill: COLORS[0], c: C.stroke }); }
    if (d > 1) for (let i = 0; i < d; i++) { const p = pol(cx, cy, R, 90 - (360 / d) * i); s.line(cx, cy, p[0], p[1], { w: 1.2 }); }
    return s.toString();
  };
  /** area model for a/b × c/d */
  Fig.fracGrid = (n1, d1, n2, d2) => {
    const W = 160, H = 160, s = Svg(W + 40, H + 40, { label: '분수 곱셈 모형' });
    s.rect(20, 20, W, H, { fill: '#fff' });
    for (let i = 0; i < d1; i++) for (let j = 0; j < d2; j++) {
      const a = i < n1 ? 1 : 0, b = j < n2 ? 1 : 0; const x = 20 + (W / d1) * i, y = 20 + (H / d2) * j;
      s.rect(x, y, W / d1, H / d2, { fill: a && b ? 'rgba(124,92,252,.6)' : a ? 'rgba(124,92,252,.18)' : b ? 'rgba(240,138,181,.25)' : '#fff', c: C.stroke, w: 1 });
    }
    return s.toString();
  };

  /* ---------- statistics ---------- */
  const niceMax = (m) => { const p = Math.pow(10, Math.floor(Math.log10(m))); for (const f of [1, 2, 2.5, 5, 10]) if (f * p >= m) return f * p; return m; };
  Fig.bar = (labels, values, o) => {
    o = o || {};
    const W = Math.max(280, labels.length * 52 + 70), H = 200, s = Svg(W, H, { label: o.title || '막대그래프' });
    const max = o.max || niceMax(Math.max(...values)), step = o.step || max / 5, left = 46, bottom = 160, top = 28, ph = bottom - top, bw = (W - left - 16) / labels.length;
    for (let v = 0; v <= max + 1e-9; v += step) { const y = bottom - (v / max) * ph; s.line(left, y, W - 10, y, { c: C.grid, w: 1 }); s.text(left - 6, y + 4, r1(v), { anchor: 'end', size: 11, c: C.mute }); }
    values.forEach((v, i) => { const h = (v / max) * ph, x = left + i * bw + bw * 0.18; s.rect(x, bottom - h, bw * 0.64, h, { fill: COLORS[o.color === undefined ? 0 : o.color], c: 'none', rx: 3 }); if (o.showValues) s.text(x + bw * 0.32, bottom - h - 5, v, { size: 11, bold: 1 }); s.text(x + bw * 0.32, bottom + 16, labels[i], { size: 12 }); });
    s.line(left, top - 6, left, bottom, { c: C.mute, w: 1.3 }); s.line(left, bottom, W - 10, bottom, { c: C.mute, w: 1.3 });
    if (o.unit) s.text(left - 6, top - 12, o.unit, { size: 11, c: C.mute, anchor: 'end' });
    if (o.title) s.text(W / 2, 14, o.title, { bold: 1, size: 12 });
    return s.toString();
  };
  Fig.lineChart = (labels, values, o) => {
    o = o || {};
    const W = Math.max(290, labels.length * 52 + 70), H = 200, s = Svg(W, H, { label: o.title || '꺾은선그래프' });
    const lo = o.min === undefined ? 0 : o.min, max = o.max || niceMax(Math.max(...values)), step = o.step || (max - lo) / 5, left = 46, bottom = 160, top = 28, ph = bottom - top, bw = (W - left - 20) / labels.length;
    for (let v = lo; v <= max + 1e-9; v += step) { const y = bottom - ((v - lo) / (max - lo)) * ph; s.line(left, y, W - 10, y, { c: C.grid, w: 1 }); s.text(left - 6, y + 4, r1(v), { anchor: 'end', size: 11, c: C.mute }); }
    const pts = values.map((v, i) => [left + bw * (i + 0.5), bottom - ((v - lo) / (max - lo)) * ph]);
    s.path('M' + pts.map((p) => r1(p[0]) + ',' + r1(p[1])).join(' L'), { w: 2.4 });
    pts.forEach((p, i) => { s.dot(p[0], p[1], { r: 4 }); s.text(p[0], bottom + 16, labels[i], { size: 12 }); if (o.showValues) s.text(p[0], p[1] - 9, values[i], { size: 11, bold: 1 }); });
    s.line(left, top - 6, left, bottom, { c: C.mute, w: 1.3 }); s.line(left, bottom, W - 10, bottom, { c: C.mute, w: 1.3 });
    if (o.unit) s.text(left - 6, top - 12, o.unit, { size: 11, c: C.mute, anchor: 'end' });
    if (o.title) s.text(W / 2, 14, o.title, { bold: 1, size: 12 });
    return s.toString();
  };
  Fig.pie = (labels, pcts, o) => {
    o = o || {};
    const s = Svg(330, 190, { label: '원그래프' }), cx = 95, cy = 95, R = 70; let a = 90;
    pcts.forEach((p, i) => {
      const a1 = a, a0 = a - (p / 100) * 360, p0 = pol(cx, cy, R, a0), p1 = pol(cx, cy, R, a1);
      if (p >= 99.9) s.circle(cx, cy, R, { fill: COLORS[i % 8] }); else s.path(`M${cx},${cy} L${r1(p1[0])},${r1(p1[1])} A${R},${R} 0 ${p > 50 ? 1 : 0} 1 ${r1(p0[0])},${r1(p0[1])} Z`, { fill: COLORS[i % 8], c: '#fff', w: 2 });
      a = a0;
    });
    // legend (fix sweep direction: drawn clockwise)
    labels.forEach((l, i) => { s.rect(190, 28 + i * 24, 14, 14, { fill: COLORS[i % 8], c: 'none', rx: 3 }); s.text(210, 40 + i * 24, l + (o.showPct ? ` ${pcts[i]}%` : ''), { anchor: 'start', size: 13 }); });
    return s.toString();
  };
  Fig.band = (labels, pcts, o) => {
    o = o || {};
    const W = 340, s = Svg(W, 100, { label: '띠그래프' }); let x = 15; const total = 310;
    pcts.forEach((p, i) => { const w = (p / 100) * total; s.rect(x, 30, w, 34, { fill: COLORS[i % 8], c: '#fff', w: 1.5 }); s.text(x + w / 2, 52, o.showPct === false ? '' : p + '%', { size: 11, bold: 1, c: '#fff' }); s.text(x + w / 2, 22, labels[i], { size: 11 }); x += w; });
    for (let i = 0; i <= 10; i++) { s.line(15 + i * 31, 66, 15 + i * 31, 72, { w: 1, c: C.mute }); if (i % 2 === 0) s.text(15 + i * 31, 86, i * 10, { size: 10, c: C.mute }); }
    return s.toString();
  };
  Fig.hist = (classes, freqs, o) => {
    o = o || {};
    const W = Math.max(300, classes.length * 46 + 70), H = 200, s = Svg(W, H, { label: '히스토그램' }), max = niceMax(Math.max(...freqs)), left = 46, bottom = 158, top = 26, ph = bottom - top, bw = (W - left - 14) / classes.length;
    for (let v = 0; v <= max; v += max / 5) { const y = bottom - (v / max) * ph; s.line(left, y, W - 10, y, { c: C.grid, w: 1 }); s.text(left - 6, y + 4, r1(v), { anchor: 'end', size: 11, c: C.mute }); }
    freqs.forEach((f, i) => { const h = (f / max) * ph; s.rect(left + i * bw, bottom - h, bw, h, { fill: 'rgba(124,92,252,.45)', c: C.stroke, w: 1.4 }); if (o.showValues) s.text(left + i * bw + bw / 2, bottom - h - 5, f, { size: 11, bold: 1 }); });
    classes.forEach((c, i) => s.text(left + i * bw, bottom + 15, c, { size: 11, c: C.mute }));
    s.text(W / 2, H - 4, o.xlabel || '', { size: 11, c: C.mute });
    s.line(left, bottom, W - 8, bottom, { c: C.mute, w: 1.3 }); s.line(left, top - 6, left, bottom, { c: C.mute, w: 1.3 });
    if (o.unit) s.text(left - 6, top - 10, o.unit, { size: 11, c: C.mute, anchor: 'end' });
    return s.toString();
  };
  Fig.box = (min, q1, med, q3, max, o) => {
    o = o || {};
    const W = 340, s = Svg(W, 110, { label: '상자그림' }), lo = o.lo === undefined ? Math.floor(min / 5) * 5 - 5 : o.lo, hi = o.hi === undefined ? Math.ceil(max / 5) * 5 + 5 : o.hi;
    const X = (v) => 24 + ((v - lo) / (hi - lo)) * (W - 48), y = 40;
    s.line(X(min), y, X(q1), y); s.line(X(q3), y, X(max), y);
    s.line(X(min), y - 10, X(min), y + 10); s.line(X(max), y - 10, X(max), y + 10);
    s.rect(X(q1), y - 18, X(q3) - X(q1), 36, { fill: C.fill }); s.line(X(med), y - 18, X(med), y + 18, { c: C.red, w: 2.4 });
    const step = (hi - lo) / 10; for (let v = lo; v <= hi + 1e-9; v += step) { s.line(X(v), 78, X(v), 84, { w: 1, c: C.mute }); s.text(X(v), 98, Math.round(v), { size: 10, c: C.mute }); }
    s.line(24, 78, W - 24, 78, { w: 1, c: C.mute });
    return s.toString();
  };
  Fig.scatter = (pts, o) => {
    o = o || {};
    const s = Svg(260, 210, { label: '산점도' }), l = 40, b = 175, t = 16, r = 246, mx = o.xmax || 10, my = o.ymax || 10;
    s.line(l, t, l, b, { c: C.mute, w: 1.3 }); s.line(l, b, r, b, { c: C.mute, w: 1.3 });
    for (let i = 0; i <= 5; i++) { s.line(l, b - ((b - t) / 5) * i, r, b - ((b - t) / 5) * i, { c: C.grid, w: 1 }); s.text(l - 5, b - ((b - t) / 5) * i + 4, r1((my / 5) * i), { anchor: 'end', size: 10, c: C.mute }); s.text(l + ((r - l) / 5) * i, b + 14, r1((mx / 5) * i), { size: 10, c: C.mute }); }
    pts.forEach((p) => s.dot(l + (p[0] / mx) * (r - l), b - (p[1] / my) * (b - t), { r: 4, fill: C.stroke }));
    s.text(r, b + 28, o.xlabel || '', { size: 11, c: C.mute, anchor: 'end' }); s.text(l, t - 4, o.ylabel || '', { size: 11, c: C.mute, anchor: 'start' });
    return s.toString();
  };
  Fig.venn = (a, b, both, o) => {
    o = o || {};
    const s = Svg(250, 150, { label: '벤 다이어그램' });
    s.circle(92, 76, 52, { fill: 'rgba(124,92,252,.2)' }); s.circle(158, 76, 52, { fill: 'rgba(240,138,181,.25)' });
    s.text(66, 80, a, { bold: 1, size: 14 }); s.text(125, 80, both, { bold: 1, size: 14 }); s.text(184, 80, b, { bold: 1, size: 14 });
    s.text(80, 22, o.nameA || 'A', { bold: 1, c: C.mute }); s.text(172, 22, o.nameB || 'B', { bold: 1, c: C.mute });
    return s.toString();
  };

  /* ---------- coordinate plane / graphs ---------- */
  /** o: {xmin,xmax,ymin,ymax, fns:[{f,color,dash,from,to}], pts:[{x,y,label,color}], segs:[{x1,y1,x2,y2,dash,color}], polys:[{pts,fill}], curves:[{pts:[[x,y]..]}], shade:{f,g,from,to}, grid, width, height, labels} */
  Fig.plane = (o) => {
    const W = o.width || 300, H = o.height || 300, s = Svg(W, H, { label: o.label || '좌표평면' }), m = 24;
    const sx = (W - 2 * m) / (o.xmax - o.xmin), sy = (H - 2 * m) / (o.ymax - o.ymin);
    const X = (x) => m + (x - o.xmin) * sx, Y = (y) => H - m - (y - o.ymin) * sy;
    const gx = o.gx || 1, gy = o.gy || gx;
    for (let x = Math.ceil(o.xmin / gx) * gx; x <= o.xmax + 1e-9; x += gx) { s.line(X(x), Y(o.ymin), X(x), Y(o.ymax), { c: C.grid, w: 1 }); if (x !== 0 && !o.noTicks) s.text(X(x), Y(0) + 13, r1(x), { size: 10, c: C.mute }); }
    for (let y = Math.ceil(o.ymin / gy) * gy; y <= o.ymax + 1e-9; y += gy) { s.line(X(o.xmin), Y(y), X(o.xmax), Y(y), { c: C.grid, w: 1 }); if (y !== 0 && !o.noTicks) s.text(X(0) - 5, Y(y) + 4, r1(y), { size: 10, c: C.mute, anchor: 'end' }); }
    const ax = Math.min(Math.max(0, o.xmin), o.xmax), ay = Math.min(Math.max(0, o.ymin), o.ymax);
    s.line(X(o.xmin), Y(ay), X(o.xmax), Y(ay), { c: '#4a4466', w: 1.5, marker: 1 }); s.line(X(ax), Y(o.ymin), X(ax), Y(o.ymax), { c: '#4a4466', w: 1.5, marker: 1 });
    s.text(X(o.xmax) - 2, Y(ay) - 6, 'x', { size: 12, c: C.mute, bold: 1 }); s.text(X(ax) + 8, Y(o.ymax) + 8, 'y', { size: 12, c: C.mute, bold: 1 }); s.text(X(ax) - 7, Y(ay) + 13, 'O', { size: 11, c: C.mute });
    (o.polys || []).forEach((p) => s.poly(p.pts.map((q) => [X(q[0]), Y(q[1])]), { fill: p.fill === undefined ? C.fill : p.fill, c: p.color || C.stroke, dash: p.dash }));
    if (o.shade) { // area between f and g (g default 0)
      const sh = o.shade, n = 80, top = [], bot = [];
      for (let i = 0; i <= n; i++) { const x = sh.from + ((sh.to - sh.from) * i) / n; top.push([X(x), Y(sh.f(x))]); bot.unshift([X(x), Y(sh.g ? sh.g(x) : 0)]); }
      s.poly(top.concat(bot), { fill: 'rgba(240,138,181,.35)', c: 'none' });
    }
    (o.fns || []).forEach((fn, k) => {
      const a = fn.from === undefined ? o.xmin : fn.from, b = fn.to === undefined ? o.xmax : fn.to, n = 240; let d = '', pen = false, prev = null;
      for (let i = 0; i <= n; i++) {
        const x = a + ((b - a) * i) / n, y = fn.f(x);
        if (!isFinite(y) || y > o.ymax * 3 + 50 || y < o.ymin * 3 - 50 || (prev !== null && Math.abs(y - prev) > (o.ymax - o.ymin) * 1.2)) { pen = false; prev = isFinite(y) ? y : null; continue; }
        d += (pen ? ' L' : ' M') + r1(X(x)) + ',' + r1(Math.max(-200, Math.min(H + 200, Y(y)))); pen = true; prev = y;
      }
      s.add(`<path d="${d}" fill="none" stroke="${fn.color || COLORS[k % 3 === 0 ? 0 : k % 3 === 1 ? 1 : 2]}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"${fn.dash ? ` stroke-dasharray="${fn.dash}"` : ''} clip-path="url(#pc)"/>`);
      if (fn.label) s.text(X(fn.lx), Y(fn.ly), fn.label, { c: fn.color || COLORS[0], bold: 1, size: 12 });
    });
    (o.curves || []).forEach((cv) => s.path('M' + cv.pts.map((p) => r1(X(p[0])) + ',' + r1(Y(p[1]))).join(' L'), { w: 2.4, c: cv.color || COLORS[0], dash: cv.dash }));
    (o.segs || []).forEach((sg) => s.line(X(sg.x1), Y(sg.y1), X(sg.x2), Y(sg.y2), { c: sg.color || C.stroke, dash: sg.dash, w: sg.w || 2 }));
    (o.pts || []).forEach((p) => { s.dot(X(p.x), Y(p.y), { r: 4, fill: p.color || C.red }); if (p.label) s.text(X(p.x) + (p.dx === undefined ? 10 : p.dx), Y(p.y) + (p.dy === undefined ? -7 : p.dy), p.label, { bold: 1, size: 12, c: p.color || C.text }); });

    // 범례: 곡선에 eq(식 이름)가 있으면 왼쪽 위에 "● y = ..." 로 보여 줘요
    const legend = (o.fns || []).map((fn, k) => ({ eq: fn.eq, c: fn.color || COLORS[k % 3 === 0 ? 0 : k % 3 === 1 ? 1 : 2] })).filter((x) => x.eq).concat((o.curves || []).filter((cv) => cv.eq).map((cv) => ({ eq: cv.eq, c: cv.color || COLORS[0] })));
    if (legend.length) {
      const w = Math.max(...legend.map((l) => l.eq.length)) * 7.4 + 34, h = legend.length * 18 + 8;
      let lg = `<rect x="${m + 4}" y="${m - 2}" width="${r1(w)}" height="${h}" rx="6" fill="#fff" fill-opacity=".92" stroke="${C.grid}"/>`;
      legend.forEach((l, i) => { lg += `<line x1="${m + 10}" y1="${m + 14 + i * 18 - 5}" x2="${m + 26}" y2="${m + 14 + i * 18 - 5}" stroke="${l.c}" stroke-width="3" stroke-linecap="round"/><text x="${m + 31}" y="${m + 14 + i * 18 - 1}" font-size="12" font-weight="600" fill="${C.text}" font-family="Pretendard,system-ui,sans-serif">${esc(l.eq)}</text>`; });
      s.add(lg);
    }
    // clip path so curves stay in the frame
    const out = s.toString().replace('</defs>', `<clipPath id="pc"><rect x="${m - 4}" y="${m - 4}" width="${W - 2 * m + 8}" height="${H - 2 * m + 8}"/></clipPath></defs>`);
    return out;
  };
  Fig.vector = (vs, o) => {
    o = o || {};
    const R = o.range || 5;
    return Fig.plane({ xmin: -R, xmax: R, ymin: -R, ymax: R, segs: vs.map((v) => ({ x1: v.x0 || 0, y1: v.y0 || 0, x2: (v.x0 || 0) + v.x, y2: (v.y0 || 0) + v.y, color: v.color || C.red, w: 2.4 })), pts: vs.map((v) => ({ x: (v.x0 || 0) + v.x, y: (v.y0 || 0) + v.y, label: v.label || '', color: v.color || C.red })), width: 280, height: 280 });
  };

  /* ---------- 이동·대칭 on grid ---------- */
  Fig.gridShape = (cells, o) => { // cells: array of [col,row]; o.mirror:'h'|'v' draws line; o.twin cells
    o = o || {};
    const n = o.n || 8, k = 26, W = n * k + 20, s = Svg(W, W, { label: '모눈 도형' });
    for (let i = 0; i <= n; i++) { s.line(10 + i * k, 10, 10 + i * k, 10 + n * k, { c: C.grid, w: 1 }); s.line(10, 10 + i * k, 10 + n * k, 10 + i * k, { c: C.grid, w: 1 }); }
    (o.twin || []).forEach((c) => s.rect(10 + c[0] * k, 10 + c[1] * k, k, k, { fill: o.twinFill || 'rgba(88,201,163,.4)', c: C.green, w: 1 }));
    cells.forEach((c) => s.rect(10 + c[0] * k, 10 + c[1] * k, k, k, { fill: 'rgba(124,92,252,.45)', c: C.stroke, w: 1 }));
    if (o.axisV !== undefined) s.line(10 + o.axisV * k, 4, 10 + o.axisV * k, 16 + n * k, { c: C.red, dash: '5 3', w: 2 });
    if (o.axisH !== undefined) s.line(4, 10 + o.axisH * k, 16 + n * k, 10 + o.axisH * k, { c: C.red, dash: '5 3', w: 2 });
    if (o.point) s.dot(10 + o.point[0] * k, 10 + o.point[1] * k, { r: 4, fill: C.red });
    return s.toString();
  };
  /** simple shape icons for 도형 이름 맞추기 */
  Fig.shape = (name, o) => {
    o = o || {};
    const s = Svg(130, 110, { label: name }), cx = 65, cy = 55, f = o.fill || C.fill;
    switch (name) {
      case '원': s.circle(cx, cy, 40, { fill: f }); break;
      case '삼각형': s.poly([[cx, 14], [cx + 46, 94], [cx - 46, 94]], { fill: f }); break;
      case '사각형': s.rect(cx - 40, cy - 30, 80, 60, { fill: f }); break;
      case '정사각형': s.rect(cx - 36, cy - 36, 72, 72, { fill: f }); break;
      case '직사각형': s.rect(cx - 48, cy - 28, 96, 56, { fill: f }); break;
      case '오각형': s.poly([0, 1, 2, 3, 4].map((i) => pol(cx, cy + 4, 46, 90 + 72 * i)), { fill: f }); break;
      case '육각형': s.poly([0, 1, 2, 3, 4, 5].map((i) => pol(cx, cy, 44, 90 + 60 * i)), { fill: f }); break;
      case '마름모': s.poly([[cx, 10], [cx + 44, cy], [cx, 100], [cx - 44, cy]], { fill: f }); break;
      case '평행사변형': s.poly([[cx - 20, 22], [cx + 52, 22], [cx + 20, 90], [cx - 52, 90]], { fill: f }); break;
      case '사다리꼴': s.poly([[cx - 24, 22], [cx + 24, 22], [cx + 52, 90], [cx - 52, 90]], { fill: f }); break;
      case '반원': s.path(`M${cx - 46},${cy + 14} A46,46 0 0 1 ${cx + 46},${cy + 14} Z`, { fill: f }); break;
      case '별': s.poly([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => pol(cx, cy + 3, i % 2 ? 20 : 46, 90 + 36 * i)), { fill: f }); break;
      default: s.circle(cx, cy, 40, { fill: f });
    }
    return s.toString();
  };
  /** objects: icons for counting (apple, star ...) rendered as colored shapes */
  Fig.stars = (n, o) => {
    o = o || {};
    const per = o.cols || 5, rows = Math.ceil(n / per), s = Svg(per * 34 + 16, rows * 34 + 12, { label: n + '개' });
    for (let i = 0; i < n; i++) { const cx = 25 + (i % per) * 34, cy = 24 + Math.floor(i / per) * 34; s.poly([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((j) => pol(cx, cy + 1, j % 2 ? 6 : 14, 90 + 36 * j)), { fill: COLORS[o.color === undefined ? 3 : o.color], c: '#c98a1a', w: 1 }); }
    return s.toString();
  };
  /** rule/pattern strip: sequence of colored shapes */
  Fig.pattern = (seq) => {
    const s = Svg(seq.length * 44 + 16, 56, { label: '규칙' });
    seq.forEach((c, i) => { const x = 28 + i * 44; if (c === '?') { s.rect(x - 16, 12, 32, 32, { fill: '#fff', c: C.red, w: 2, rx: 6 }); s.text(x, 35, '?', { bold: 1, size: 18, c: C.red }); } else if (c[0] === 'c') s.circle(x, 28, 15, { fill: COLORS[+c[1]], c: 'none' }); else if (c[0] === 's') s.rect(x - 14, 14, 28, 28, { fill: COLORS[+c[1]], c: 'none', rx: 3 }); else s.poly([[x, 11], [x + 16, 43], [x - 16, 43]], { fill: COLORS[+c[1]], c: 'none' }); });
    return s.toString();
  };
  /** bar model for ratio/proportional allocation */
  Fig.ratioBar = (a, b, o) => {
    o = o || {};
    const W = 300, s = Svg(W + 20, 84, { label: `${a}:${b}` }), tot = a + b, w1 = (a / tot) * W;
    s.rect(10, 14, w1, 28, { fill: COLORS[0], c: '#fff', w: 2 }); s.rect(10 + w1, 14, W - w1, 28, { fill: COLORS[1], c: '#fff', w: 2 });
    s.text(10 + w1 / 2, 33, o.la || a, { bold: 1, c: '#fff' }); s.text(10 + w1 + (W - w1) / 2, 33, o.lb || b, { bold: 1, c: '#fff' });
    if (o.total) { s.line(10, 56, 10 + W, 56, { w: 1.4 }); s.line(10, 52, 10, 60, { w: 1.4 }); s.line(10 + W, 52, 10 + W, 60, { w: 1.4 }); s.text(10 + W / 2, 74, o.total, { bold: 1 }); }
    return s.toString();
  };
  Fig.balance = (left, right) => {
    const s = Svg(260, 120, { label: '저울' });
    s.line(130, 26, 130, 100, { w: 3 }); s.line(100, 100, 160, 100, { w: 3 }); s.line(40, 36, 220, 36, { w: 3 });
    s.rect(24, 52, 64, 30, { fill: C.fill, rx: 6 }); s.rect(172, 52, 64, 30, { fill: C.fill2, rx: 6 });
    s.line(56, 36, 36, 52); s.line(56, 36, 76, 52); s.line(204, 36, 184, 52); s.line(204, 36, 224, 52);
    s.text(56, 72, left, { bold: 1 }); s.text(204, 72, right, { bold: 1 });
    return s.toString();
  };
  /** tree diagram schematic for counting */
  Fig.tree = (top, bottom) => {
    const s = Svg(260, 40 + Math.max(top.length, bottom.length) * 0 + top.length * bottom.length * 22, { label: '수형도' }), n = bottom.length;
    top.forEach((t, i) => { const y = 24 + i * n * 22 + (n * 22) / 2 - 11; s.text(24, y + 4, t, { bold: 1 }); bottom.forEach((b, j) => { const yy = 24 + (i * n + j) * 22; s.line(38, y, 110, yy, { w: 1.3 }); s.text(124, yy + 4, b, { size: 12 }); }); });
    return s.toString();
  };
  /** lattice paths: a columns × b rows, A bottom-left, B top-right, one sample path highlighted */
  Fig.lattice = (a, b) => {
    const k = Math.min(36, 220 / Math.max(a, b)), W = a * k + 60, H = b * k + 50, s = Svg(W, H, { label: '격자 길' });
    const X = (i) => 30 + i * k, Y = (j) => H - 25 - j * k;
    for (let i = 0; i <= a; i++) s.line(X(i), Y(0), X(i), Y(b), { c: C.grid, w: 1.4 });
    for (let j = 0; j <= b; j++) s.line(X(0), Y(j), X(a), Y(j), { c: C.grid, w: 1.4 });
    s.path(`M${X(0)},${Y(0)} L${X(a)},${Y(0)} L${X(a)},${Y(b)}`, { c: C.red, w: 3, dash: '6 4' });
    s.dot(X(0), Y(0), { r: 5 }); s.dot(X(a), Y(b), { r: 5, fill: C.red });
    s.text(X(0) - 12, Y(0) + 5, 'A', { bold: 1 }); s.text(X(a) + 12, Y(b) - 2, 'B', { bold: 1 });
    return s.toString();
  };
  Fig.venn3 = null;
  Fig.arrowDiagram = (xs, ys, pairs) => { // 함수 대응
    const s = Svg(260, 40 + Math.max(xs.length, ys.length) * 34, { label: '함수 대응도' });
    s.ell(60, 20 + (xs.length * 34) / 2, 36, 10 + (xs.length * 34) / 2, { fill: C.fill }); s.ell(200, 20 + (ys.length * 34) / 2, 36, 10 + (ys.length * 34) / 2, { fill: C.fill2 });
    xs.forEach((x, i) => s.text(60, 32 + i * 34, x, { bold: 1 })); ys.forEach((y, i) => s.text(200, 32 + i * 34, y, { bold: 1 }));
    pairs.forEach(([i, j]) => s.line(76, 28 + i * 34, 184, 28 + j * 34, { marker: 1, w: 1.5 }));
    return s.toString();
  };
  Fig.matrixNote = null;


  /* 식 이름(유니코드): Fig.eq([a,b,c]) → "y = ax² + bx + c" */
  const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  Fig.eq = (cs, v) => {
    v = v || 'x'; const n = cs.length - 1; let t = '';
    cs.forEach((c, i) => { if (c === 0) return; const p = n - i, a = Math.abs(c); let term = p === 0 ? String(a) : (a === 1 ? '' : String(a)) + v + (p > 1 ? String(p).split('').map((d) => SUP[d]).join('') : ''); t += t === '' ? (c < 0 ? '−' : '') + term : (c < 0 ? ' − ' : ' + ') + term; });
    return 'y = ' + (t || '0');
  };
  PAL.Fig = Fig;
})(typeof window !== 'undefined' ? window : globalThis);
