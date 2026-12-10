/* PAL 아카데미 — 출결(출석 · 지각 · 결석) · 학생 사진/배너 도우미 · 반 출석부
 *   data/{aid}/attend/{sid}/{YYYY-MM-DD}/{cid}  {st: in|late|early|absent|excused, min?, note?, at, by}
 *   data/{aid}/faces/{sid}                      작은 얼굴 사진 (96px, 목록용 dataURL)
 *   data/{aid}/photos/{sid}                     {face: 320px dataURL, banner: dataURL | '', theme: 배너 색 키}
 */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, db, P, S } = AC;

  /* ---------- 출결 ---------- */
  const ATT = { in: ['출석', '#3B7D57'], late: ['지각', '#B88A1E'], early: ['조퇴', '#2E7F86'], absent: ['결석', '#C0392B'], excused: ['사유 결석', '#7A4E8C'] };
  AC.ATT = ATT;
  const present = (st) => st === 'in' || st === 'late' || st === 'early';
  AC.attPresent = present;
  AC.attChip = (r) => el('span', { class: 'att-chip att-' + r.st, title: r.note || '' }, ATT[r.st] ? ATT[r.st][0] : r.st, r.st === 'late' && r.min ? ` ${r.min}분` : '');
  AC.attendOf = async (sid) => (await db().get(P('attend/' + sid)).catch(() => null)) || {};
  AC.setAttend = async (sid, date, cid, rec) => {
    const path = P(`attend/${sid}/${date}/${cid || 'x'}`);
    if (!rec) return db().remove(path);
    return db().set(path, Object.assign({ at: Date.now(), by: S.user.displayName || S.user.email || '' }, rec));
  };
  // 출결 기록 요약: {n, in, late, early, absent, excused, rate}
  AC.attStats = (att, from, to) => {
    const o = { n: 0, in: 0, late: 0, early: 0, absent: 0, excused: 0 };
    Object.keys(att || {}).forEach((d) => { if ((from && d < from) || (to && d > to)) return; Object.values(att[d] || {}).forEach((r) => { if (!r || !ATT[r.st]) return; o.n++; o[r.st]++; }); });
    o.rate = o.n ? Math.round(((o.in + o.late + o.early) / o.n) * 100) : null;
    return o;
  };
  // 그 날 이 학생의 수업 (반 시간표 요일 기준)
  AC.sessionsOn = (s, date) => {
    const dow = new Date(date + 'T00:00:00').getDay(), out = [];
    Object.keys(s.classes || {}).forEach((cid) => { const c = S.classes[cid]; if (!c || c.archived) return; (c.sched || []).forEach((x) => { if (Number(x.d) === dow) out.push({ c: Object.assign({ id: cid }, c), s: x.s, e: x.e }); }); });
    return out.sort((a, b) => AC.toMin(a.s) - AC.toMin(b.s));
  };
  // 지각이면 '지각' 포인트 항목도 줄 수 있게
  const lateSkill = () => AC.list(S.skills).find((k) => k.name === '지각');

  /** 출결 고르기 창. 고른 기록(또는 null=지움)을 저장하고 true 를 돌려줘요. */
  AC.attendPick = async (s, date, cid, cur) => {
    if (!AC.need('students')) return false;
    const min = el('input', { type: 'number', min: 1, max: 300, value: (cur && cur.min) || '', placeholder: '분', style: 'width:80px' });
    const note = el('input', { type: 'text', maxlength: 100, value: (cur && cur.note) || '', placeholder: '사유 · 메모 (선택)' });
    const pt = lateSkill() ? el('input', { type: 'checkbox' }) : null;
    let pick = cur ? cur.st : 'in', changed = false;
    const btns = el('div', { class: 'att-btns' });
    const draw = () => mount(btns, Object.entries(ATT).map(([k, [t]]) => el('button', { type: 'button', class: 'att-b att-' + k + (pick === k ? ' on' : ''), onclick: () => { pick = k; draw(); } }, t)));
    draw();
    const c = S.classes[cid];
    await modal(`${s.name} · ${date.slice(5).replace('-', '/')} ${c ? c.name : ''}`, el('div', {}, btns,
      el('div', { class: 'row', style: 'margin-top:10px' }, el('span', { class: 'faint' }, '지각'), min, '분', note),
      pt ? el('label', { class: 'row faint', style: 'margin-top:6px' }, pt, ` 지각이면 '지각' 포인트(${lateSkill().pts})도 주기`) : null),
    [cur ? { label: '기록 지우기', danger: true, onclick: async () => { await AC.setAttend(s.id, date, cid, null); changed = true; } } : null, { label: '취소' }, { label: '저장', primary: true, onclick: async () => {
      const rec = { st: pick, cid: cid || '' }; if (pick === 'late' && Number(min.value) > 0) rec.min = Math.round(Number(min.value)); if (note.value.trim()) rec.note = note.value.trim();
      await AC.setAttend(s.id, date, cid, rec); changed = true;
      if (pick === 'late' && pt && pt.checked) await AC.givePoint(s.id, lateSkill(), cid, date + ' 지각');
    } }].filter(Boolean));
    return changed;
  };

  /* ---------- 사진 · 배너 ---------- */
  AC.pickFile = (accept) => new Promise((res) => { const i = el('input', { type: 'file', accept: accept || 'image/*', style: 'display:none' }); i.onchange = () => { res(i.files[0] || null); i.remove(); }; document.body.appendChild(i); i.click(); });
  // 그림을 w×h 로 잘라 줄여서 dataURL 로
  AC.imgData = (file, w, h, q) => new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type)) return rej(new Error('그림 파일을 골라 주세요'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); const r = Math.max(w / img.width, h / img.height), dw = img.width * r, dh = img.height * r; x.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', q || 0.85)); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('그림을 읽지 못했어요')); };
    img.src = url;
  });
  AC.BANNERS = {
    navy: 'linear-gradient(120deg,#1F3A5F 0%,#2F5F9E 55%,#6C8EBF 100%)', sunset: 'linear-gradient(120deg,#B5543C 0%,#E08E45 60%,#F2C46D 100%)',
    forest: 'linear-gradient(120deg,#244B3A 0%,#3B7D57 55%,#8DBF8F 100%)', berry: 'linear-gradient(120deg,#5B2A6E 0%,#9C3D54 60%,#E07A8F 100%)',
    ocean: 'linear-gradient(120deg,#0F4C5C 0%,#2E7F86 50%,#7CC6C8 100%)', slate: 'linear-gradient(120deg,#2B2F36 0%,#5B6B7F 60%,#A3B0BF 100%)',
    lemon: 'linear-gradient(120deg,#8A6A10 0%,#B88A1E 45%,#F2D675 100%)', grape: 'linear-gradient(120deg,#2E2A6E 0%,#5A4FCF 55%,#A49BF2 100%)',
    dots: 'radial-gradient(circle at 20% 30%,rgba(255,255,255,.25) 0 2px,transparent 3px) 0 0/22px 22px,linear-gradient(120deg,#2F5F9E,#7A4E8C)',
    grid: 'linear-gradient(rgba(255,255,255,.12) 1px,transparent 1px) 0 0/24px 24px,linear-gradient(90deg,rgba(255,255,255,.12) 1px,transparent 1px) 0 0/24px 24px,linear-gradient(120deg,#244B3A,#2E7F86)',
  };
  AC.faces = null;
  AC.loadFaces = async () => { if (!AC.faces) AC.faces = (await db().get(P('faces')).catch(() => null)) || {}; return AC.faces; };
  // 얼굴(사진이 있으면 사진, 없으면 머리글자)
  AC.faceEl = (s, cls) => { const src = AC.faces && s && AC.faces[s.id]; return src ? el('img', { class: 'ava face ' + (cls || ''), src, alt: s.name || '' }) : el('span', { class: 'ava ' + (cls || '') }, AC.avaOf(s)); };
  AC.saveFace = async (sid, file) => {
    const [big, small] = await Promise.all([AC.imgData(file, 320, 320, 0.86), AC.imgData(file, 96, 96, 0.8)]);
    await db().update(P('photos/' + sid), { face: big }); await db().set(P('faces/' + sid), small);
    if (AC.faces) AC.faces[sid] = small;
    return big;
  };
  AC.removeFace = async (sid) => { await db().update(P('photos/' + sid), { face: null }); await db().remove(P('faces/' + sid)); if (AC.faces) delete AC.faces[sid]; };

  /* ---------- 반 > 출석부 ---------- */
  AC.classAttend = async (pane, cid) => {
    const c = S.classes[cid]; const studs = AC.studentList(cid);
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    const today = AC.ymd(new Date());
    let date = q.get('d') || today;
    const days = new Set((c.sched || []).map((x) => Number(x.d)));
    const step = (k, dir) => { const d = new Date(k + 'T00:00:00'); for (let i = 0; i < 14; i++) { d.setDate(d.getDate() + dir); if (!days.size || days.has(d.getDay())) break; } return AC.ymd(d); };
    const att = {}; (await Promise.all(studs.map((s) => AC.attendOf(s.id)))).forEach((a, i) => { att[studs[i].id] = a; });
    const box = el('div');
    const draw = () => {
      const recOf = (s) => ((att[s.id] || {})[date] || {})[cid];
      const set = async (s, rec) => { await AC.setAttend(s.id, date, cid, rec); att[s.id] = att[s.id] || {}; att[s.id][date] = Object.assign({}, att[s.id][date], { [cid]: rec ? Object.assign({ at: Date.now() }, rec) : undefined }); if (!rec) delete att[s.id][date][cid]; draw(); };
      const cnt = { in: 0, late: 0, early: 0, absent: 0, excused: 0, none: 0 }; studs.forEach((s) => { const r = recOf(s); cnt[r ? r.st : 'none']++; });
      const isDay = !days.size || days.has(new Date(date + 'T00:00:00').getDay());
      // 이번 달 표
      const ym = date.slice(0, 7), mdays = []; const d0 = new Date(ym + '-01T00:00:00');
      for (const d = new Date(d0); d.getMonth() === d0.getMonth(); d.setDate(d.getDate() + 1)) if (!days.size || days.has(d.getDay())) mdays.push(AC.ymd(d));
      mount(box,
        el('div', { class: 'row between toolbar' },
          el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { date = step(date, -1); draw(); } }, '‹ 이전 수업'), el('input', { type: 'date', value: date, onchange: (e) => { date = e.target.value || today; draw(); } }), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { date = step(date, 1); draw(); } }, '다음 수업 ›'), date !== today ? el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { date = today; draw(); } }, '오늘') : null),
          el('div', { class: 'row' }, el('span', { class: 'muted' }, `출석 ${cnt.in} · 지각 ${cnt.late} · 조퇴 ${cnt.early} · 결석 ${cnt.absent + cnt.excused} · 미체크 ${cnt.none}`),
            el('button', { class: 'btn btn-primary btn-sm', onclick: async () => { if (!AC.need('students')) return; for (const s of studs) if (!recOf(s)) await AC.setAttend(s.id, date, cid, { st: 'in', cid }); toast('미체크 학생을 모두 출석으로 했어요', 'ok'); AC.render(); } }, '나머지 모두 출석'))),
        isDay ? null : el('p', { class: 'faint' }, '이 날은 이 반 수업 요일이 아니에요. (보강이면 그대로 체크해도 돼요)'),
        el('div', { class: 'card' }, studs.length ? studs.map((s) => { const r = recOf(s);
          return el('div', { class: 'list-row att-row' }, AC.faceEl(s, 'sm'), el('a', { class: 'grow', href: '#/student/' + s.id }, el('b', {}, s.name)),
            el('div', { class: 'att-btns' }, Object.entries(ATT).map(([k, [t]]) => el('button', { type: 'button', class: 'att-b att-' + k + (r && r.st === k ? ' on' : ''), onclick: async () => { if (!AC.need('students')) return; if (k === 'late') { if (await AC.attendPick(s, date, cid, Object.assign({}, r, { st: 'late' }))) AC.render(); return; } await set(s, r && r.st === k ? null : { st: k, cid }); } }, t))),
            r && (r.min || r.note) ? el('span', { class: 'faint' }, [r.min ? r.min + '분' : '', r.note].filter(Boolean).join(' · ')) : null);
        }) : el('p', { class: 'muted' }, '이 반에 학생이 없어요.')),
        el('div', { class: 'card sec' }, el('h3', {}, `${Number(ym.slice(5))}월 출석표`), el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl att-tbl' },
          el('thead', {}, el('tr', {}, el('th', {}, '이름'), mdays.map((k) => el('th', { class: k === date ? 'on' : '', onclick: () => { date = k; draw(); } }, `${Number(k.slice(8))}`, el('small', {}, AC.DAYS[new Date(k + 'T00:00:00').getDay()]))), el('th', {}, '출석률'))),
          el('tbody', {}, studs.map((s) => { const st = AC.attStats(Object.fromEntries(Object.entries(att[s.id] || {}).map(([k, v]) => [k, { x: (v || {})[cid] }])), ym + '-01', ym + '-31');
            return el('tr', {}, el('td', {}, el('a', { href: '#/student/' + s.id }, s.name)), mdays.map((k) => { const r = ((att[s.id] || {})[k] || {})[cid]; return el('td', { class: 'att-cell' + (r ? ' att-' + r.st : '') + (k === date ? ' on' : ''), title: r ? ATT[r.st][0] : '' }, r ? ATT[r.st][0].slice(0, 1) : ''); }), el('td', {}, st.rate === null ? '-' : st.rate + '%')); }))))));
    };
    mount(pane, box); draw();
  };
})(window);
