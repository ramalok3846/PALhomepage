/* PAL 아카데미 — 시간표 만들기: 엑셀처럼 표로 편집 · AI(말·사진)로 만들기 · 그림(PNG)·엑셀(XLSX)·PDF 내려받기
 * 저장: data/{aid}/timetables/{tid} = { title, brand, phone, phoneLabel, banner, note, days:[1..6], start, end, cats:[{name,bg,fg}], blocks:[{d,s,e,title,sub,cat}], updatedAt }
 * 포스터 모양은 진주수과람학원 시간표(남색 머리·주황 강조·과목별 칸 색)를 기본으로 해요. */
(function (g) {
  'use strict';
  const AC = g.AC, { $$, el, mount, toast, modal, confirmBox, fld, busy, db, P, S, DAYS } = AC;
  const NAVY = '#16284A', ACC = '#F5B37A', BAND = '#F9C590';
  const PALETTE = [['E3EAF8', '1B2B52'], ['FCE7DA', '7A2E0E'], ['E2F4EA', '14532D'], ['F3E8FF', '4C1D95'], ['FEF3C7', '78350F'], ['FCE7F3', '831843'], ['E0F2FE', '0C4A6E'], ['F1F5F9', '1E293B']];
  const toMin = AC.toMin, fromMin = AC.fromMin;
  const h12 = (m) => { const h = Math.floor(m / 60), mm = m % 60, hh = h % 12 === 0 ? 12 : h % 12; return `${hh}:${AC.pad(mm)}`; };
  const label = (m, first, prevPm) => { const h = Math.floor(m / 60), mm = m % 60, pm = h >= 12, hh = h % 12 === 0 ? 12 : h % 12; const pre = first || (pm && !prevPm) ? (pm ? '오후 ' : '오전 ') : ''; return pre + (mm ? `${hh}:${AC.pad(mm)}` : `${hh}시`); };
  const blankDoc = () => ({ title: '새 시간표', brand: S.academy.name || '', phone: S.academy.phone || '', phoneLabel: '상담 · 신청', banner: '', note: '', days: [1, 2, 3, 4, 5, 6], start: '14:00', end: '21:00', cats: [{ name: '수학', bg: PALETTE[0][0], fg: PALETTE[0][1] }, { name: '과학', bg: PALETTE[1][0], fg: PALETTE[1][1] }], blocks: [] });
  const catOf = (doc, name) => doc.cats.find((c) => c.name === name) || doc.cats[0] || { name: '', bg: PALETTE[0][0], fg: PALETTE[0][1] };
  function ensureCats(doc) { doc.blocks.forEach((b) => { if (b.cat && !doc.cats.find((c) => c.name === b.cat)) { const p = PALETTE[doc.cats.length % PALETTE.length]; doc.cats.push({ name: b.cat, bg: p[0], fg: p[1] }); } }); }
  function fitRange(doc) { const bs = doc.blocks.filter((b) => toMin(b.s) !== null && toMin(b.e) !== null); if (!bs.length) return; const mn = Math.min(...bs.map((b) => toMin(b.s))), mx = Math.max(...bs.map((b) => toMin(b.e))); doc.start = fromMin(Math.floor(mn / 30) * 30); doc.end = fromMin(Math.ceil(mx / 30) * 30); const used = new Set(bs.map((b) => Number(b.d))); if (used.has(0) && !doc.days.includes(0)) doc.days.push(0); used.forEach((d) => { if (!doc.days.includes(d)) doc.days.push(d); }); doc.days.sort((a, b) => ((a || 7) - (b || 7))); }

  /* ---------- 포스터 그리기 (캔버스) ---------- */
  function wrap(ctx, text, maxW) { const out = []; String(text || '').split('\n').forEach((para) => { let line = ''; for (const word of para.split(/(\s+)/)) { const t = line + word; if (ctx.measureText(t).width <= maxW || !line.trim()) { if (ctx.measureText(t).width > maxW && !line.trim()) { for (const ch of word) { if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch; } } else line = t; } else { out.push(line.trim()); line = word.trimStart(); } } if (line.trim() || !para) out.push(line.trim()); }); return out; }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  const F = (w, px) => `${w} ${px}px Pretendard, 'Noto Sans KR', 'Malgun Gothic', sans-serif`;
  function layout(doc) {
    const W = 1800, days = doc.days.length ? doc.days : [1, 2, 3, 4, 5];
    const st = toMin(doc.start) ?? 840, en = Math.max(st + 60, toMin(doc.end) ?? 1260);
    const headH = 262, bandH = doc.banner ? 116 : 0, cardX = 34, cardY = headH + bandH + 24, timeW = 150, dayH = 86;
    const ppm = Math.max(1.3, Math.min(3.2, 1240 / (en - st)));
    const bodyH = (en - st) * ppm, legendH = (doc.cats.length || doc.note) ? 74 : 24;
    const cardH = dayH + bodyH + 50 + legendH, footY = cardY + cardH + 22, H = footY + 136;
    const colW = (W - cardX * 2 - timeW) / days.length;
    return { W, H, days, st, en, headH, bandH, cardX, cardY, cardH, timeW, dayH, ppm, bodyY: cardY + dayH, colW, footY, legendY: cardY + dayH + bodyH + 50 };
  }
  function lanes(doc, L) { const out = []; L.days.forEach((d, di) => { const bs = doc.blocks.map((b, i) => ({ b, i, s: toMin(b.s), e: toMin(b.e) })).filter((x) => Number(x.b.d) === d && x.s !== null && x.e > x.s).sort((a, b) => a.s - b.s); const ln = []; bs.forEach((x) => { let k = ln.findIndex((end) => end <= x.s); if (k < 0) { k = ln.length; ln.push(0); } ln[k] = x.e; x.lane = k; }); bs.forEach((x) => { x.n = Math.max(1, ln.length); x.di = di; out.push(x); }); }); return out; }
  function draw(canvas, doc, scale) {
    const L = layout(doc); scale = scale || 1;
    canvas.width = L.W * scale; canvas.height = L.H * scale;
    const c = canvas.getContext('2d'); c.setTransform(scale, 0, 0, scale, 0, 0);
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, L.W, L.H);
    // 머리
    c.fillStyle = NAVY; c.fillRect(0, 0, L.W, L.headH);
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.fillStyle = ACC; c.font = F(800, 50); c.fillText(doc.brand || '', 88, 98);
    c.fillStyle = '#FFFFFF'; let tsz = 92; c.font = F(900, tsz); while (c.measureText(doc.title || '').width > L.W - 88 - 640 && tsz > 48) { tsz -= 4; c.font = F(900, tsz); } c.fillText(doc.title || '', 84, 210);
    c.textAlign = 'right'; if (doc.phone) { c.font = F(800, 30); c.fillText(doc.phoneLabel || '상담 · 신청', L.W - 88, 135); c.font = F(800, 74); c.fillText(doc.phone, L.W - 88, 218); }
    if (L.bandH) { c.fillStyle = BAND; c.fillRect(0, L.headH, L.W, L.bandH); c.fillStyle = '#1B2B52'; c.fillRect(0, L.headH + L.bandH - 4, L.W, 4); c.textAlign = 'center'; let bs = 60; c.font = F(900, bs); while (c.measureText(doc.banner).width > L.W - 120 && bs > 30) { bs -= 2; c.font = F(900, bs); } c.fillText(doc.banner, L.W / 2, L.headH + L.bandH / 2 + bs * 0.36); }
    // 표
    c.fillStyle = '#FFFFFF'; rr(c, L.cardX, L.cardY, L.W - L.cardX * 2, L.cardH, 16); c.fill(); c.lineWidth = 2; c.strokeStyle = '#1B2B52'; c.stroke();
    const gx = L.cardX + L.timeW, gw = L.W - L.cardX - gx;
    c.textAlign = 'center'; c.font = F(600, 30); c.fillStyle = '#5B6782'; c.fillText('시간', L.cardX + L.timeW / 2, L.cardY + 56);
    L.days.forEach((d, i) => { c.font = F(900, 50); c.fillStyle = d === 6 ? '#C2570C' : d === 0 ? '#DC2626' : '#1B2B52'; c.fillText(DAYS[d], gx + L.colW * (i + 0.5), L.cardY + 62); });
    c.strokeStyle = '#1B2B52'; c.lineWidth = 2; c.beginPath(); c.moveTo(L.cardX, L.bodyY); c.lineTo(L.W - L.cardX, L.bodyY); c.stroke();
    c.strokeStyle = '#D3D8E3'; c.lineWidth = 1.5; for (let i = 0; i <= L.days.length; i++) { const x = gx + L.colW * i; c.beginPath(); c.moveTo(x, L.cardY); c.lineTo(x, L.bodyY + (L.en - L.st) * L.ppm + 30); c.stroke(); }
    const marks = new Set(); for (let m = Math.ceil(L.st / 60) * 60; m <= L.en; m += 60) marks.add(m); marks.add(L.st); doc.blocks.forEach((b) => { const s = toMin(b.s), e = toMin(b.e); [s, e].forEach((x) => { if (x !== null && x % 60 && x >= L.st && x <= L.en) marks.add(x); }); });
    for (let m = Math.ceil(L.st / 30) * 30; m <= L.en; m += 30) { const y = L.bodyY + (m - L.st) * L.ppm; c.strokeStyle = m % 60 ? '#E4E7EE' : '#CDD3E0'; c.setLineDash(m % 60 ? [6, 6] : []); c.beginPath(); c.moveTo(L.cardX, y); c.lineTo(L.W - L.cardX, y); c.stroke(); }
    c.setLineDash([]);
    let prevPm = false, first = true; [...marks].sort((a, b) => a - b).forEach((m) => { const y = L.bodyY + (m - L.st) * L.ppm; c.textAlign = 'left'; c.fillStyle = '#111827'; c.font = F(800, 32); c.fillText(label(m, first, prevPm), L.cardX + 10, y + 36); prevPm = m >= 720; first = false; });
    // 블록
    lanes(doc, L).forEach((x) => {
      const cat = catOf(doc, x.b.cat), bx = gx + L.colW * x.di + (L.colW / x.n) * x.lane + 6, bw = L.colW / x.n - 12, by = L.bodyY + (x.s - L.st) * L.ppm + 6, bh = (x.e - x.s) * L.ppm - 12;
      c.fillStyle = '#' + cat.bg; rr(c, bx, by, bw, bh, 12); c.fill();
      c.fillStyle = '#' + cat.fg; c.textAlign = 'center';
      let ts = x.n > 1 ? 34 : 46, lines, subs, total;
      for (;;) { c.font = F(900, ts); lines = wrap(c, x.b.title, bw - 20); c.font = F(800, ts * 0.72); subs = x.b.sub ? wrap(c, x.b.sub, bw - 20) : []; total = lines.length * ts * 1.15 + ts * 0.95 + subs.length * ts * 0.82; if (total <= bh - 16 || ts <= 18) break; ts -= 2; }
      let y = by + (bh - total) / 2 + ts * 0.95;
      c.font = F(900, ts); lines.forEach((l) => { c.fillText(l, bx + bw / 2, y); y += ts * 1.15; });
      c.font = F(800, ts * 0.78); c.fillText(`${h12(x.s)} ~ ${h12(x.e)}`, bx + bw / 2, y + 2); y += ts * 0.95;
      c.font = F(800, ts * 0.7); subs.forEach((l) => { c.fillText(l, bx + bw / 2, y + 4); y += ts * 0.82; });
    });
    // 범례 · 안내
    let lx = L.cardX + 26; const ly = L.legendY + 18; c.textAlign = 'left';
    doc.cats.forEach((cat) => { c.fillStyle = '#' + cat.bg; rr(c, lx, ly, 30, 30, 5); c.fill(); c.strokeStyle = '#' + cat.fg + '55'; c.lineWidth = 1.5; c.stroke(); c.fillStyle = '#1B2B52'; c.font = F(800, 30); c.fillText(cat.name, lx + 42, ly + 26); lx += 42 + c.measureText(cat.name).width + 40; });
    if (doc.note) { c.font = F(800, 29); c.fillStyle = '#1B2B52'; const nx = doc.cats.length ? lx + 20 : L.cardX + 26; c.fillText(doc.note, nx, ly + 26, L.W - L.cardX - 26 - nx); }
    // 꼬리
    c.fillStyle = NAVY; c.fillRect(0, L.footY, L.W, L.H - L.footY);
    c.fillStyle = '#FFFFFF'; c.font = F(900, 58); c.textAlign = 'left'; c.fillText(doc.brand || '', 88, L.footY + 88);
    if (doc.phone) { c.textAlign = 'right'; c.fillStyle = ACC; c.font = F(900, 58); const pw = c.measureText(doc.phone).width; c.fillText(doc.phone, L.W - 88, L.footY + 88); c.fillStyle = '#FFFFFF'; c.font = F(900, 52); c.fillText('상담 및 신청 ', L.W - 88 - pw, L.footY + 88); }
    return L;
  }
  async function fontsReady() { try { await Promise.all([document.fonts.load(F(900, 40)), document.fonts.load(F(800, 40)), document.fonts.load(F(600, 30))]); } catch (e) {} }

  /* ---------- 엑셀(XLSX) 내려받기 ---------- */
  function toXlsx(doc) {
    const L = layout(doc), days = L.days, nC = days.length + 1, step = 30;
    const st = Math.floor(L.st / step) * step, en = Math.ceil(L.en / step) * step, nR = (en - st) / step;
    const navy = '16284A', rows = [], merges = [], heights = {};
    const last = AC.office.colName(nC - 1);
    const fillRow = (cells, s) => { const r = Array.from({ length: nC }, (_, i) => (i < cells.length ? cells[i] : { v: '', s })); rows.push(r); return rows.length; };
    let r = fillRow([{ v: doc.brand, s: { fill: navy, color: 'F5B37A', b: true, sz: 14, align: 'left', border: false } }], { fill: navy, border: false }); merges.push(`A${r}:${last}${r}`); heights[r] = 24;
    r = fillRow([{ v: doc.title, s: { fill: navy, color: 'FFFFFF', b: true, sz: 22, align: 'left', border: false } }], { fill: navy, border: false }); merges.push(`A${r}:${AC.office.colName(Math.max(0, nC - 3))}${r}`); heights[r] = 40;
    rows[r - 1][nC - 2] = { v: (doc.phoneLabel || '상담 · 신청') + '  ' + (doc.phone || ''), s: { fill: navy, color: 'FFFFFF', b: true, sz: 14, align: 'right', border: false } }; rows[r - 1][nC - 1] = { v: '', s: { fill: navy, border: false } }; merges.push(`${AC.office.colName(nC - 2)}${r}:${last}${r}`);
    if (doc.banner) { r = fillRow([{ v: doc.banner, s: { fill: 'F9C590', color: '1B2B52', b: true, sz: 16 } }], { fill: 'F9C590' }); merges.push(`A${r}:${last}${r}`); heights[r] = 30; }
    r = fillRow([{ v: '시간', s: { color: '5B6782', b: true } }].concat(days.map((d) => ({ v: DAYS[d], s: { b: true, sz: 14, color: d === 6 ? 'C2570C' : d === 0 ? 'DC2626' : '1B2B52' } })))); heights[r] = 28;
    const top = r + 1;
    for (let i = 0; i < nR; i++) { const m = st + i * step; r = fillRow([{ v: m % 60 ? h12(m) : label(m, i === 0, m - 60 >= 720), s: { b: true, align: 'left' } }].concat(days.map(() => ({ v: '', s: {} })))); heights[r] = 22; }
    const used = new Set();
    lanes(doc, L).forEach((x) => {
      const r0 = top + Math.floor((x.s - st) / step), r1 = top + Math.ceil((x.e - st) / step) - 1, col = x.di + 1, cat = catOf(doc, x.b.cat);
      let free = true; for (let k = r0; k <= r1; k++) if (used.has(k + ':' + col)) free = false;
      const text = `${x.b.title}\n${h12(x.s)} ~ ${h12(x.e)}${x.b.sub ? '\n' + x.b.sub : ''}`;
      if (!free) { const cell = rows[r0 - 1][col]; cell.v = (cell.v ? cell.v + '\n' : '') + text; return; }
      for (let k = r0; k <= r1; k++) { used.add(k + ':' + col); rows[k - 1][col] = { v: '', s: { fill: cat.bg, color: cat.fg, b: true } }; }
      rows[r0 - 1][col] = { v: text, s: { fill: cat.bg, color: cat.fg, b: true, sz: 12 } };
      if (r1 > r0) merges.push(`${AC.office.colName(col)}${r0}:${AC.office.colName(col)}${r1}`);
    });
    if (doc.cats.length || doc.note) { r = fillRow([{ v: doc.cats.map((c) => '■ ' + c.name).join('   ') + (doc.note ? '    ' + doc.note : ''), s: { b: true, align: 'left', color: '1B2B52' } }], {}); merges.push(`A${r}:${last}${r}`); heights[r] = 24; }
    r = fillRow([{ v: `${doc.brand || ''}${doc.phone ? '        상담 및 신청 ' + doc.phone : ''}`, s: { fill: navy, color: 'FFFFFF', b: true, sz: 16, align: 'left', border: false } }], { fill: navy, border: false }); merges.push(`A${r}:${last}${r}`); heights[r] = 36;
    return AC.office.xlsx({ name: doc.title || '시간표', cols: [12].concat(days.map(() => 22)), rows, merges, heights });
  }

  /* ---------- 목록 ---------- */
  AC.route('timetable', async (main, [tid]) => {
    if (tid === 'auto') return AC.autoTimetable(main, decodeURIComponent((location.hash.split('?')[1] || '').replace(/^v=/, '')) || 'all');
    if (tid) return editor(main, tid);
    const list = AC.list(await db().get(P('timetables'))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const create = async (doc) => { const id = AC.rid(10); doc.updatedAt = Date.now(); await db().set(P('timetables/' + id), doc); AC.go('#/timetable/' + id); };
    const fromClasses = () => { const doc = blankDoc(); doc.title = '전체 시간표'; AC.classList().forEach((c) => (c.sched || []).forEach((x) => doc.blocks.push({ d: Number(x.d), s: x.s, e: x.e, title: c.name, sub: [c.room, c.teacher].filter(Boolean).join(' · '), cat: c.subject || '' }))); if (!doc.blocks.length) return toast('수업 시간이 정해진 반이 없어요.', 'err'); doc.cats = []; ensureCats(doc); fitRange(doc); create(doc); };
    mount(main, AC.head('TIMETABLE', '시간표', el('a', { class: 'btn btn-ghost', href: '#/timetable/auto' }, '반별 자동 시간표'), el('button', { class: 'btn btn-ghost', onclick: fromClasses }, '반 시간으로 만들기'), el('button', { class: 'btn btn-primary', onclick: () => create(blankDoc()) }, '+ 새 시간표')),
      el('p', { class: 'muted', style: 'margin-bottom:12px' }, '엑셀처럼 표로 수업을 넣거나, AI에게 "토요일 2시~4시 실전초급 기하대수, 4시~6시 KMO 기출…"처럼 말하면 시간표 포스터가 만들어져요. 그림(PNG)·엑셀·PDF로 내려받아 학부모 안내·게시판에 쓰세요.'),
      list.length ? el('div', { class: 'grid g3' }, list.map((t) => el('a', { class: 'card set-card', href: '#/timetable/' + t.id }, el('b', {}, t.title || '제목 없음'), el('div', { class: 'muted' }, `${(t.blocks || []).length}개 수업${t.banner ? ' · ' + t.banner : ''}`), el('div', { class: 'faint', style: 'font-size:.82rem' }, AC.fmtDT(t.updatedAt))))) : el('div', { class: 'card empty' }, '만든 시간표가 없어요. "+ 새 시간표" 또는 "반 시간으로 만들기"를 눌러 보세요.'));
  });

  /* ---------- 편집기 ---------- */
  async function editor(main, tid) {
    const raw = await db().get(P('timetables/' + tid));
    if (!raw) return mount(main, el('div', { class: 'card empty' }, '없는 시간표예요. ', el('a', { href: '#/timetable' }, '목록')));
    const doc = Object.assign(blankDoc(), raw); doc.blocks = (raw.blocks || []).filter(Boolean); doc.cats = raw.cats || []; doc.days = raw.days || [1, 2, 3, 4, 5, 6];
    let dirty = false, timer = null, undo = null;
    const state = el('span', { class: 'faint save-state' }, '저장됨');
    const save = async () => { clearTimeout(timer); if (!dirty) return; state.textContent = '저장 중…'; try { await db().set(P('timetables/' + tid), Object.assign({}, doc, { updatedAt: Date.now() })); dirty = false; state.textContent = '저장됨'; } catch (e) { state.textContent = '저장 실패'; toast(e.message, 'err'); } };
    const touch = (redrawTable) => { dirty = true; state.textContent = '저장 대기…'; clearTimeout(timer); timer = setTimeout(save, 1200); paint(); if (redrawTable) drawTable(); };
    g.addEventListener('hashchange', () => { if (dirty) save(); }, { once: true });
    const canvas = el('canvas', { class: 'tt-canvas', 'aria-label': '시간표 미리보기 (누르면 수업을 넣거나 고쳐요)' });
    let L = null;
    const paint = () => { L = draw(canvas, doc, 0.5); };

    // 캔버스 누르기: 빈 칸 → 수업 추가, 수업 → 고치기
    canvas.addEventListener('click', (e) => {
      const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) * (L.W / r.width), y = (e.clientY - r.top) * (L.H / r.height);
      const gx = L.cardX + L.timeW; if (x < gx || y < L.bodyY || x > L.W - L.cardX) return;
      const di = Math.floor((x - gx) / L.colW), m = L.st + (y - L.bodyY) / L.ppm; if (di < 0 || di >= L.days.length || m > L.en) return;
      const hit = lanes(doc, L).find((q) => q.di === di && m >= q.s && m <= q.e && (q.n === 1 || Math.floor(((x - gx - L.colW * di) / L.colW) * q.n) === q.lane));
      if (hit) return blockForm(doc.blocks[hit.i], hit.i);
      const s = Math.floor(m / 30) * 30; blockForm({ d: L.days[di], s: fromMin(s), e: fromMin(Math.min(s + 120, 1439)), title: '', sub: '', cat: (doc.cats[0] || {}).name || '' }, -1);
    });
    async function blockForm(b, i) {
      const f = { d: el('select', {}, DAYS.map((d, k) => el('option', { value: k, selected: k === Number(b.d) }, d + '요일'))), s: el('input', { type: 'time', value: b.s, step: 300 }), e: el('input', { type: 'time', value: b.e, step: 300 }), title: el('input', { type: 'text', value: b.title, maxlength: 60, placeholder: '예: 실전초급 기하대수' }), sub: el('textarea', { rows: 2, maxlength: 160, placeholder: '보조 글 (예: 2F · 1/18 · 1/25 (총 4회))' }, b.sub || ''), cat: el('input', { type: 'text', value: b.cat || '', list: 'dl-cat', placeholder: '수학' }) };
      const res = await modal(i < 0 ? '수업 넣기' : '수업 고치기', el('div', {}, el('datalist', { id: 'dl-cat' }, doc.cats.map((c) => el('option', { value: c.name }))), el('div', { class: 'grid g3' }, fld('요일', f.d), fld('시작', f.s), fld('끝', f.e)), fld('수업 이름', f.title), fld('보조 글', f.sub), fld('분류(색)', f.cat)),
        (i < 0 ? [] : [{ label: '삭제', danger: true, onclick: () => { doc.blocks.splice(i, 1); touch(true); } }, { label: '복사해서 다른 요일에', onclick: () => { doc.blocks.push(Object.assign({}, doc.blocks[i], { d: (Number(doc.blocks[i].d) % 6) + 1 })); touch(true); } }]).concat([{ label: '취소' }, { label: '저장', primary: true, onclick: () => {
          if (!f.title.value.trim()) { toast('수업 이름을 넣어 주세요', 'err'); return false; } if (!(toMin(f.e.value) > toMin(f.s.value))) { toast('끝 시간이 시작보다 늦어야 해요', 'err'); return false; }
          const nb = { d: Number(f.d.value), s: f.s.value, e: f.e.value, title: f.title.value.trim(), sub: f.sub.value.trim(), cat: f.cat.value.trim() };
          if (i < 0) doc.blocks.push(nb); else doc.blocks[i] = nb; ensureCats(doc); fitRange(doc); touch(true); setForm();
        } }]), { wide: true });
      return res;
    }

    // 엑셀처럼 표 편집
    const tbl = el('tbody');
    function drawTable() {
      const cell = (b, k, type, attrs) => el('td', {}, el(type === 'select' ? 'select' : 'input', Object.assign({ class: 'xl', type: type === 'select' ? undefined : type, value: b[k] === undefined ? '' : b[k], 'aria-label': k, onchange: (e) => { b[k] = k === 'd' ? Number(e.target.value) : e.target.value; if (k === 'cat') ensureCats(doc); if (k === 's' || k === 'e' || k === 'd') fitRange(doc); touch(k === 'cat'); if (k === 'cat') drawCats(); } }, attrs || {}), type === 'select' ? DAYS.map((d, i) => el('option', { value: i, selected: i === Number(b.d) }, d)) : null));
      mount(tbl, doc.blocks.map((b, i) => el('tr', {}, el('td', { class: 'faint xl-n' }, i + 1), cell(b, 'd', 'select'), cell(b, 's', 'time'), cell(b, 'e', 'time'), cell(b, 'title', 'text', { placeholder: '수업 이름' }), cell(b, 'sub', 'text', { placeholder: '보조 글' }), cell(b, 'cat', 'text', { list: 'dl-cat2', placeholder: '분류' }), el('td', {}, el('button', { class: 'btn btn-ghost btn-xs', 'aria-label': '삭제', onclick: () => { doc.blocks.splice(i, 1); touch(true); } }, '✕')))));
    }
    const paste = (text) => { // 엑셀에서 복사한 칸: 요일 · 시작 · 끝 · 수업 · 보조 · 분류
      const rows = text.split(/\r?\n/).map((l) => l.split('\t')).filter((r) => r.length >= 4 && r.join('').trim());
      const dn = (v) => { v = String(v).trim().replace('요일', ''); const k = DAYS.indexOf(v); return k >= 0 ? k : Number(v); };
      const tm = (v) => { const m = /(\d{1,2})[:시]\s*(\d{0,2})/.exec(String(v)); return m ? fromMin(Number(m[1]) * 60 + (Number(m[2]) || 0)) : ''; };
      const add = rows.map((r) => ({ d: dn(r[0]), s: tm(r[1]), e: tm(r[2]), title: (r[3] || '').trim(), sub: (r[4] || '').trim(), cat: (r[5] || '').trim() })).filter((b) => b.d >= 0 && b.d <= 6 && b.s && b.e && b.title);
      if (!add.length) return false; undo = JSON.stringify(doc.blocks); doc.blocks.push(...add); ensureCats(doc); fitRange(doc); setForm(); touch(true); toast(`${add.length}개 수업을 붙여 넣었어요`, 'ok'); return true;
    };
    const tableCard = el('div', { class: 'card sec' }, el('div', { class: 'row between' }, el('h3', {}, '📋 표로 편집 (엑셀처럼)'), el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-xs', onclick: () => { doc.blocks.push({ d: 1, s: '16:00', e: '18:00', title: '새 수업', sub: '', cat: (doc.cats[0] || {}).name || '' }); fitRange(doc); touch(true); } }, '+ 한 줄'), el('button', { class: 'btn btn-ghost btn-xs', onclick: () => { doc.blocks.sort((a, b) => ((a.d || 7) - (b.d || 7)) || String(a.s).localeCompare(String(b.s))); touch(true); } }, '요일·시간순 정렬'))),
      el('p', { class: 'faint', style: 'font-size:.82rem;margin:2px 0 6px' }, '엑셀에서 [요일 | 시작 | 끝 | 수업 | 보조 | 분류] 칸을 복사해 아래 표에 붙여 넣으면(Ctrl+V) 한 번에 들어가요. 미리보기의 빈 칸을 눌러도 수업을 넣을 수 있어요.'),
      el('datalist', { id: 'dl-cat2' }), el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl xl-tbl', onpaste: (e) => { const t = (e.clipboardData || g.clipboardData).getData('text'); if (t.includes('\t') && paste(t)) e.preventDefault(); } }, el('thead', {}, el('tr', {}, ['#', '요일', '시작', '끝', '수업 이름', '보조 글', '분류', ''].map((h) => el('th', {}, h)))), tbl)));

    // 설정
    const inp = (k, ph, attrs) => el('input', Object.assign({ type: 'text', value: doc[k] || '', placeholder: ph || '', oninput: (e) => { doc[k] = e.target.value; touch(); } }, attrs || {}));
    const form = el('div');
    const catBox = el('div');
    function drawCats() {
      const dl = document.getElementById('dl-cat2'); if (dl) mount(dl, doc.cats.map((c) => el('option', { value: c.name })));
      mount(catBox, doc.cats.map((c, i) => el('div', { class: 'row cat-row' }, el('input', { type: 'text', value: c.name, style: 'max-width:110px', 'aria-label': '분류 이름', onchange: (e) => { const old = c.name; c.name = e.target.value.trim(); doc.blocks.forEach((b) => { if (b.cat === old) b.cat = c.name; }); touch(true); } }),
        el('div', { class: 'swatches' }, PALETTE.map(([bg, fg]) => el('button', { type: 'button', class: 'sw' + (c.bg === bg ? ' on' : ''), style: { background: '#' + bg, outline: '1px solid #' + fg + '44' }, 'aria-label': '색', onclick: () => { c.bg = bg; c.fg = fg; touch(); drawCats(); } }))),
        el('button', { class: 'btn btn-ghost btn-xs', 'aria-label': '분류 삭제', onclick: () => { doc.cats.splice(i, 1); touch(); drawCats(); } }, '✕'))), el('button', { class: 'btn btn-ghost btn-xs', onclick: () => { const p = PALETTE[doc.cats.length % PALETTE.length]; doc.cats.push({ name: '분류' + (doc.cats.length + 1), bg: p[0], fg: p[1] }); touch(); drawCats(); } }, '+ 분류'));
    }
    function setForm() {
      mount(form, fld('제목', inp('title', '실전초급반 시간표')), el('div', { class: 'grid g2' }, fld('학원 이름', inp('brand')), fld('전화', inp('phone', '010-0000-0000'))), fld('기간 띠 (없으면 비워요)', inp('banner', '1차 1/14(목) ~ 1/27(수)  2차 2/10(수) ~ 2/26(금)')), fld('아래 안내', inp('note', '각 23회 (특강 기간 월~금 매일)')),
        el('div', { class: 'fld' }, el('span', {}, '요일'), el('div', { class: 'row' }, [1, 2, 3, 4, 5, 6, 0].map((d) => el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: doc.days.includes(d), onchange: (e) => { if (e.target.checked) doc.days.push(d); else doc.days = doc.days.filter((x) => x !== d); doc.days.sort((a, b) => (a || 7) - (b || 7)); touch(); } }), DAYS[d])))),
        el('div', { class: 'grid g2' }, fld('시작 시각', el('input', { type: 'time', value: doc.start, step: 1800, onchange: (e) => { doc.start = e.target.value; touch(); } })), fld('끝 시각', el('input', { type: 'time', value: doc.end, step: 1800, onchange: (e) => { doc.end = e.target.value; touch(); } }))),
        el('div', { class: 'fld' }, el('span', {}, '분류 · 색'), catBox));
      drawCats();
    }

    // AI
    const aiText = el('textarea', { rows: 4, placeholder: '예) 월 7~9시 화학 세페이드 2F, 수 5~7시 세페이드 물리학 2F, 수 7~9시 실전초급 정수조합, 금 5~7 물리학, 금 7~9 화학, 토 2~4 실전초급 기하대수, 토 4~6 KMO 기출. 수학은 파랑, 과학은 주황.' });
    const aiFile = el('input', { type: 'file', accept: '.png,.jpg,.jpeg,.webp,.pdf,.xlsx,.csv,.txt' });
    const aiCard = el('div', { class: 'card ai-panel' }, el('h3', {}, '🤖 AI로 만들기 · 고치기'), aiText, el('div', { class: 'faint', style: 'font-size:.8rem;margin:6px 0' }, '사진·PDF(옛 시간표)나 엑셀 파일을 같이 올리면 그 내용을 읽어서 옮겨요.'), aiFile,
      el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { class: 'btn btn-primary', onclick: (e) => busy(e.currentTarget, async () => {
        const f = aiFile.files[0]; if (!aiText.value.trim() && !f) return toast('어떤 시간표인지 적거나 파일을 올려 주세요', 'err');
        let file = null, extra = '';
        if (f) { const n = f.name.toLowerCase(); if (/\.(png|jpe?g|webp|pdf)$/.test(n)) { if (f.size > 3 * 1024 * 1024) return toast('파일이 3MB보다 커요', 'err'); file = { mime: n.endsWith('.pdf') ? 'application/pdf' : n.endsWith('.png') ? 'image/png' : n.endsWith('.webp') ? 'image/webp' : 'image/jpeg', data: await AC.fileToB64(f) }; } else if (n.endsWith('.xlsx')) extra = (await AC.office.readXlsx(f)).map((r) => r.join('\t')).join('\n'); else extra = await f.text(); }
        e.currentTarget.textContent = 'AI가 시간표를 만드는 중…';
        const r = await AC.ai('timetable', { instruction: (aiText.value.trim() || '첨부한 시간표를 그대로 옮겨 줘') + (extra ? '\n[파일 내용]\n' + extra.slice(0, 20000) : ''), current: doc.blocks.length ? { title: doc.title, blocks: doc.blocks } : null, file });
        if (!r.blocks.length) return toast('AI가 수업을 찾지 못했어요. 더 자세히 적어 주세요.', 'err');
        undo = JSON.stringify(doc.blocks); doc.blocks = r.blocks;
        if (r.title && (doc.title === '새 시간표' || !doc.title)) doc.title = r.title; if (r.banner && !doc.banner) doc.banner = r.banner; if (r.note && !doc.note) doc.note = r.note;
        ensureCats(doc); fitRange(doc); setForm(); touch(true); toast(`수업 ${r.blocks.length}개로 시간표를 만들었어요`, 'ok');
      }) }, '🤖 만들기'), el('button', { class: 'btn btn-ghost', onclick: () => { if (!undo) return toast('되돌릴 것이 없어요'); doc.blocks = JSON.parse(undo); undo = null; fitRange(doc); touch(true); } }, '되돌리기')));

    // 내려받기
    const big = async () => { await save(); await fontsReady(); const cv = document.createElement('canvas'); draw(cv, doc, 1); return cv; };
    const dl = { png: async () => { const cv = await big(); cv.toBlob((b) => AC.download(`${doc.title || '시간표'}.png`, b), 'image/png'); },
      xlsx: async () => { await save(); AC.download(`${doc.title || '시간표'}.xlsx`, toXlsx(doc)); },
      pdf: async () => { const cv = await big(); const url = cv.toDataURL('image/png'); const w = g.open('', '_blank'); if (!w) return toast('팝업을 허용해 주세요', 'err'); w.document.write(`<!doctype html><title>${AC.esc(doc.title)}</title><style>@page{size:A4;margin:8mm}body{margin:0;display:flex;justify-content:center}img{width:100%;max-width:190mm}</style><img src="${url}" onload="setTimeout(function(){print()},200)">`); w.document.close(); } };

    mount(main, el('div', { class: 'phead' }, el('div', {}, el('div', { class: 'kicker' }, el('a', { href: '#/timetable' }, '시간표'), ' › ', state), el('h1', {}, doc.title || '시간표')),
      el('div', { class: 'row' }, el('button', { class: 'btn btn-primary btn-sm', onclick: (e) => busy(e.currentTarget, dl.png) }, '그림(PNG) 내려받기'), el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => busy(e.currentTarget, dl.xlsx) }, '엑셀'), el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => busy(e.currentTarget, dl.pdf) }, 'PDF·인쇄'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { const id = AC.rid(10); await db().set(P('timetables/' + id), Object.assign({}, doc, { title: doc.title + ' (복사)', updatedAt: Date.now() })); AC.go('#/timetable/' + id); } }, '복제'),
        el('button', { class: 'btn btn-danger btn-sm', onclick: async () => { if (await confirmBox('시간표 삭제', `"${doc.title}"을 지울까요?`, '삭제', true)) { dirty = false; await db().remove(P('timetables/' + tid)); AC.go('#/timetable'); } } }, '삭제'))),
      el('div', { class: 'tt-editor' }, el('div', { class: 'tt-side' }, aiCard, el('div', { class: 'card sec' }, el('h3', {}, '꾸미기'), form)), el('div', { class: 'tt-main' }, el('div', { class: 'card tt-prev' }, canvas), tableCard)));
    setForm(); drawTable(); paint();
    fontsReady().then(paint);
  }
  AC.timetable = { draw, toXlsx, layout };
})(window);
