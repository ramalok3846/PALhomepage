/* PAL 아카데미 — 화면 공통 도구 (DOM · 모달 · 알림 · 날짜 · 데이터 · AI 호출 · 화면 전환)
 * 데이터 (palacademy/ 아래, 규칙: database.rules.all.json)
 *   academies/{aid}                 {name, kind, phone, address, owner, createdAt}
 *   members/{aid}/{uid}             {role: owner|manager|teacher|staff, name, email, at, invite?, perm?: {키: bool}}
 *   myAcademies/{uid}/{aid}         true
 *   invites/{CODE}                  {aid, role, by, at, exp}            — 선생님 초대 코드(8자리)
 *   data/{aid}/classes/{cid}        {name, subject, level, teacher, room, color, fee, sched:[{d,s,e}], memo, createdAt}
 *   data/{aid}/students/{sid}       {name, school, grade, phone, parent, parentPhone, status, classes:{cid:true}, memo, ava, pt, pos, neg, createdAt}
 *   data/{aid}/skills/{kid}         {name, pts, kind: pos|neg, ico}      — 포인트 항목(지각·문제 풀이 등)
 *   data/{aid}/points/{sid}/{id}    {k, name, pts, cid, at, by, note}
 *   data/{aid}/progress/{cid}/{id}  {ord, date, unit, content, hw, done, note}
 *   data/{aid}/tests/{tid}          {name, date, cid, max, subject, memo, createdAt}
 *   data/{aid}/scores/{tid}/{sid}   {score, note}
 *   data/{aid}/consult/{sid}/{id}   {at, text, by}
 *   data/{aid}/sets/{pid}           {title, subject, grade, n, json, updatedAt, by}   — 문제지 (나중에 학생 태블릿 풀이에 그대로 써요)
 *   data/{aid}/inviteList/{CODE}    {role, exp, at}
 *   fin/{aid}/bills/{YYYY-MM}/{id}  {sid, name, items, amount, status: unpaid|paid, paidAt, method, memo}   — 원장·실장만
 *   fin/{aid}/log/{id}              {at, ym, sid, name, amount, method, bill, by}                          — 수납 기록(쌓이기만 해요)
 *   (출결은 따로 만든 코드를 붙일 자리예요: data/{aid}/attendance — 아직 화면 없음) */
(function (g) {
  'use strict';
  const AC = g.AC = g.AC || {};
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else if (k === 'value') n.value = v;
      else if (k === 'checked' || k === 'selected' || k === 'disabled') n[k] = !!v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    add(n, kids);
    return n;
  }
  function add(n, kids) { for (const k of kids.flat(Infinity)) { if (k === null || k === undefined || k === false) continue; n.appendChild(k instanceof Node ? k : document.createTextNode(String(k))); } }
  const mount = (node, ...kids) => { node.replaceChildren(); add(node, kids); return node; };
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- 알림 · 모달 ---------- */
  function toast(msg, kind) {
    let box = $('#toasts'); if (!box) { box = el('div', { id: 'toasts', 'aria-live': 'polite' }); document.body.appendChild(box); }
    const t = el('div', { class: 'toast ' + (kind || '') }, msg); box.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3100);
  }
  /** modal(title, body, buttons=[{label, primary, danger, onclick → false 면 닫지 않음}], {wide}) → Promise(닫힐 때 누른 버튼 label), .close() 로 닫기 */
  function modal(title, body, buttons, opts) {
    opts = opts || {};
    let closer = null;
    const pr = new Promise((resolve) => {
      const close = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') close(null); };
      const foot = el('div', { class: 'm-foot' }, (buttons || [{ label: '닫기', primary: true }]).map((b) => el('button', { class: 'btn ' + (b.primary ? 'btn-primary' : b.danger ? 'btn-danger' : 'btn-ghost'), type: 'button', onclick: async (e) => { if (b.onclick) { const btn = e.currentTarget; btn.disabled = true; let r; try { r = await b.onclick(); } catch (err) { toast(err.message || String(err), 'err'); r = false; } btn.disabled = false; if (r === false) return; } close(b.label); } }, b.label)));
      const card = el('div', { class: 'm-card' + (opts.wide ? ' wide' : '') + (opts.full ? ' full' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        el('div', { class: 'm-head' }, el('h2', {}, title), el('button', { class: 'm-x', type: 'button', 'aria-label': '닫기', onclick: () => close(null) }, '✕')),
        el('div', { class: 'm-body' }, body), foot);
      const wrap = el('div', { class: 'm-wrap', onclick: (e) => { if (e.target === wrap && !opts.sticky) close(null); } }, card);
      document.body.appendChild(wrap); document.addEventListener('keydown', onKey);
      const f = card.querySelector('input,textarea,select'); if (f && !opts.nofocus) setTimeout(() => f.focus(), 30);
      closer = close;
    });
    pr.close = () => closer && closer(null);
    return pr;
  }
  const confirmBox = (title, msg, okLabel, danger) => modal(title, el('p', {}, msg), [{ label: '취소' }, { label: okLabel || '확인', primary: !danger, danger: !!danger }]).then((v) => v === (okLabel || '확인'));
  function prompt1(title, label, val, ph) {
    const inp = el('input', { type: 'text', value: val || '', placeholder: ph || '' });
    return modal(title, el('label', { class: 'fld' }, el('span', {}, label), inp), [{ label: '취소' }, { label: '확인', primary: true }]).then((v) => (v === '확인' ? inp.value.trim() : null));
  }
  const fld = (label, input, hint) => el(input && /^(INPUT|SELECT|TEXTAREA)$/.test(input.tagName) ? 'label' : 'div', { class: 'fld' }, el('span', {}, label), input, hint ? el('small', { class: 'faint' }, hint) : null);
  const busy = async (btn, fn) => { const t = btn.textContent; btn.disabled = true; btn.classList.add('loading'); try { return await fn(); } catch (e) { console.error(e); toast(e.message || String(e), 'err'); } finally { btn.disabled = false; btn.classList.remove('loading'); btn.textContent = t; } };

  /* ---------- 날짜 · 숫자 ---------- */
  const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => { d = d instanceof Date ? d : new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const ym = (d) => ymd(d || new Date()).slice(0, 7);
  const fmtDate = (ts) => (ts ? new Date(ts).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short' }) : '');
  const fmtDT = (ts) => (ts ? new Date(ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
  const won = (n) => (Number(n) || 0).toLocaleString('ko-KR') + '원';
  const toMin = (hm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const fromMin = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  const schedText = (sched) => (sched || []).map((x) => `${DAYS[x.d]} ${x.s}~${x.e}`).join(', ');
  /** 시작일부터 반 시간표 요일에 맞는 수업 날짜 n개 */
  function sessionDates(sched, start, n, skip) {
    const days = new Set((sched || []).map((x) => Number(x.d))); if (!days.size) return [];
    const out = [], d = new Date(start + 'T00:00:00'), sk = new Set(skip || []);
    for (let i = 0; out.length < n && i < 800; i++) { if (days.has(d.getDay()) && !sk.has(ymd(d))) out.push(ymd(d)); d.setDate(d.getDate() + 1); }
    return out;
  }

  /* ---------- 아이디 · 색 · 아바타 ---------- */
  const CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rid = (n) => { const a = new Uint32Array(n); g.crypto.getRandomValues(a); return Array.from(a, (v) => CH[v % CH.length]).join(''); };
  const COLORS = ['#2F5F9E', '#B5543C', '#3B7D57', '#B88A1E', '#5B6B7F', '#7A4E8C', '#2E7F86', '#9C3D54', '#6B7A2E', '#444B55'];
  const AVAS = [];
  // 이름 머리글자 (김민준 → 민준, Alex Kim → AK)
  const avaOf = (s) => { const n = String((s && s.name) || '?').trim(); if (/^[가-힣]{3,4}$/.test(n)) return n.slice(-2); if (/^[가-힣]{1,2}$/.test(n)) return n; return n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'; };
  const DEFAULT_SKILLS = [
    ['문제 풀이', 1, 'pos', ''], ['숙제 완료', 1, 'pos', ''], ['발표', 1, 'pos', ''], ['집중', 1, 'pos', ''], ['도움 주기', 1, 'pos', ''], ['오답 정리', 2, 'pos', ''], ['만점', 3, 'pos', ''],
    ['지각', -1, 'neg', ''], ['숙제 안 함', -1, 'neg', ''], ['떠들기', -1, 'neg', ''], ['준비물 없음', -1, 'neg', ''], ['휴대폰', -2, 'neg', ''],
  ];
  const ROLES = { owner: '원장', manager: '실장', teacher: '선생님', staff: '직원' };
  const RANK = ['owner', 'manager', 'teacher', 'staff'];
  const ROLE_DESC = { owner: '모든 권한 · 직원 관리', manager: '수납 · 상담 · 직원 관리 (원장이 조정)', teacher: '반 · 학생 · 성적 · 수업 자료', staff: '학생 등록 · 상담 · 일정 · 폴더' };
  /* 권한 — 원장은 늘 모두. 나머지는 직급 기본값 위에 원장(·실장)이 하나씩 켜고 꺼요: members/{aid}/{uid}/perm/{키} = true|false */
  const PERMS = [
    ['fin', '수납 · 청구', '수납 화면 · 학생별 수납 기록'],
    ['students', '학생 관리', '학생 등록 · 고치기 · 삭제'],
    ['classes', '반 관리', '반 만들기 · 고치기 · 학생 배정'],
    ['leads', '상담 · 입학 문의', '문의 보기 · 등록 · 상담 예약'],
    ['calendar', '일정 편집', '학사 일정 · 반 일정 추가 · 옮기기'],
    ['materials', '수업 자료', '문제지 · 발표 자료 · 포스터'],
    ['tests', '성적 입력', '시험 만들기 · 점수 입력'],
    ['folders', '폴더 파일', '파일 올리기 · 옮기기 · 지우기'],
    ['staff', '직원 관리', '초대 · 직급 · 권한 · 업무 지시'],
    ['settings', '학원 설정', '포인트 항목 · 백업 (원장만 줄 수 있어요)'],
  ];
  const ROLE_PERMS = {
    manager: ['fin', 'students', 'classes', 'leads', 'calendar', 'materials', 'tests', 'folders', 'staff'],
    teacher: ['students', 'classes', 'calendar', 'materials', 'tests', 'folders'],
    staff: ['students', 'leads', 'calendar', 'folders'],
  };
  const permOf = (role, perm, k) => role === 'owner' || (perm && typeof perm[k] === 'boolean' ? perm[k] : (ROLE_PERMS[role] || []).includes(k));
  const STATUS = { active: '재원', paused: '휴원', left: '퇴원', trial: '체험', expelled: '퇴학' };

  /* ---------- 상태 ---------- */
  /* 학원 과목 · 대상 (학원 등록 때 고른 것) */
  const SUBJECTS = ['국어', '수학', '과학', '영어'];
  const GRADES = ['초등', '중등', '고등'];
  const arr = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []).filter((x) => typeof x === 'string' && x);
  const subjects = () => { const a = arr(AC.S.academy && AC.S.academy.subjects); return a.length ? a : SUBJECTS.slice(); };
  const grades = () => arr(AC.S.academy && AC.S.academy.grades);
  const LV = { 초등: ['초1', '초2', '초3', '초4', '초5', '초6'], 중등: ['중1', '중2', '중3'], 고등: ['고1', '고2', '고3'] };
  const levelOptions = () => { const g = grades(); return (g.length ? g : GRADES).flatMap((x) => LV[x] || [x]).concat(['기초', '심화', '최상위', '내신', '선행']); };
  /* 여러 개 고르는 버튼 묶음: chips(['국어',…], ['수학']) → { node, get() } */
  function chips(options, picked, label) {
    const on = new Set(picked || []);
    const node = el('div', { class: 'chips', role: 'group', 'aria-label': label || '' }, options.map((o) => el('button', { type: 'button', class: 'chip' + (on.has(o) ? ' on' : ''), 'aria-pressed': String(on.has(o)), onclick: (e) => { const b = e.currentTarget; if (on.has(o)) on.delete(o); else on.add(o); b.classList.toggle('on', on.has(o)); b.setAttribute('aria-pressed', String(on.has(o))); } }, o)));
    return { node, get: () => options.filter((o) => on.has(o)), set disabled(v) { node.querySelectorAll('button').forEach((b) => { b.disabled = v; }); } };
  }

  const S = AC.S = { user: null, aid: null, academy: null, role: null, perm: null, classes: {}, students: {}, skills: {} };
  const db = () => g.acDb;
  const P = (sub) => `palacademy/data/${S.aid}${sub ? '/' + sub : ''}`;
  const F = (sub) => `palacademy/fin/${S.aid}${sub ? '/' + sub : ''}`;
  const can = (k) => permOf(S.role, S.perm, k);
  const canFin = () => can('fin');
  // 권한이 없으면 알려 주고 false
  const need = (k) => { if (can(k)) return true; const p = PERMS.find((x) => x[0] === k); AC.toast(`'${p ? p[1] : k}' 권한이 없어요. 원장님께 권한을 요청해 주세요.`, 'err'); return false; };
  const list = (obj) => Object.keys(obj || {}).map((id) => Object.assign({ id }, obj[id]));
  const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ko');
  async function loadBase() {
    const [c, s, k] = await Promise.all([db().get(P('classes')), db().get(P('students')), db().get(P('skills'))]);
    S.classes = c || {}; S.students = s || {};
    if (!k) { const seed = {}; DEFAULT_SKILLS.forEach(([name, pts, kind, ico], i) => { seed['k' + pad(i)] = { name, pts, kind, ico }; }); await db().set(P('skills'), seed); S.skills = seed; } else S.skills = k;
  }
  const classList = () => list(S.classes).filter((c) => !c.archived).sort(byName);
  const studentList = (cid, all) => list(S.students).filter((s) => (all || (s.status !== 'left' && s.status !== 'expelled')) && (!cid || (s.classes && s.classes[cid]))).sort(byName);
  const className = (cid) => (S.classes[cid] ? S.classes[cid].name : '');

  /** 포인트 주기: 기록 + 학생 합계(트랜잭션) */
  async function givePoint(sid, skill, cid, note) {
    const rec = { k: skill.id || '', name: skill.name, pts: Number(skill.pts) || 0, cid: cid || '', at: Date.now(), by: S.user.displayName || S.user.email || '', note: note || '' };
    await db().push(P(`points/${sid}`), rec);
    await db().inc(P(`students/${sid}/pt`), rec.pts);
    await db().inc(P(`students/${sid}/${rec.pts >= 0 ? 'pos' : 'neg'}`), Math.abs(rec.pts) || 1);
    const st = S.students[sid]; if (st) { st.pt = (st.pt || 0) + rec.pts; st[rec.pts >= 0 ? 'pos' : 'neg'] = (st[rec.pts >= 0 ? 'pos' : 'neg'] || 0) + (Math.abs(rec.pts) || 1); }
    return rec;
  }
  async function undoPoint(sid, id, rec) {
    await db().remove(P(`points/${sid}/${id}`));
    await db().inc(P(`students/${sid}/pt`), -(Number(rec.pts) || 0));
    await db().inc(P(`students/${sid}/${rec.pts >= 0 ? 'pos' : 'neg'}`), -(Math.abs(rec.pts) || 1));
    const st = S.students[sid]; if (st) { st.pt = (st.pt || 0) - rec.pts; st[rec.pts >= 0 ? 'pos' : 'neg'] = Math.max(0, (st[rec.pts >= 0 ? 'pos' : 'neg'] || 0) - (Math.abs(rec.pts) || 1)); }
  }

  /* ---------- AI (서버 /api/academy-ai 를 거쳐 Gemini 호출) ---------- */
  async function ai(action, payload) {
    const token = await g.palAuth.getIdToken(false);
    let r;
    try { r = await fetch('/api/academy-ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(Object.assign({ action, aid: S.aid }, payload || {})) }); }
    catch (e) { throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.'); }
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j || j.ok !== true) {
      if (r.status === 404 && !j) throw new Error('AI 서버(/api/academy-ai)를 찾지 못했어요. 배포된 주소에서 이용해 주세요.');
      if (j && j.error === 'server_misconfigured') throw new Error('서버 설정(Firebase 환경변수)이 아직이에요.');
      throw new Error((j && j.message) || ('AI 요청에 실패했어요 (' + ((j && j.error) || r.status) + ')'));
    }
    return j;
  }
  const fileToB64 = (file) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(new Error('파일을 읽지 못했어요.')); fr.readAsDataURL(file); });

  /* ---------- 수식(KaTeX) ---------- */
  function typeset(node) {
    if (!node || !g.renderMathInElement) return;
    try { g.renderMathInElement(node, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }, { left: '\\(', right: '\\)', display: false }], throwOnError: false }); } catch (e) {}
  }

  /* ---------- 내보내기 ---------- */
  function download(name, data, type) { const b = data instanceof Blob ? data : new Blob([data], { type: type || 'text/plain' }); const a = el('a', { href: URL.createObjectURL(b), download: name }); document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  const csv = (name, rows) => download(name, '﻿' + rows.map((r) => r.map((x) => `"${String(x === undefined || x === null ? '' : x).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
  // pre: 미리 열어 둔 창 (서버를 기다린 뒤 인쇄할 때 팝업 차단을 피하려고 버튼을 누를 때 먼저 열어요)
  function printHtml(title, inner, css, pre) {
    const w = pre || g.open('', '_blank'); if (!w) { toast('팝업을 허용해 주세요', 'err'); return; }
    w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="stylesheet" href="${location.origin}/palmath/vendor/katex/katex.min.css"><style>body{font-family:'Malgun Gothic',system-ui,sans-serif;margin:18mm 14mm;color:#111;font-size:13px}h1{font-size:20px;margin:0 0 4px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:5px 7px;text-align:left;vertical-align:top}th{background:#f3f3f3}.muted{color:#666}${css || ''}@media print{.noprint{display:none}}</style></head><body>${inner}<script src="${location.origin}/palmath/vendor/katex/katex.min.js"><\/script><script src="${location.origin}/palmath/vendor/katex/auto-render.min.js"><\/script><script>onload=function(){try{renderMathInElement(document.body,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}],throwOnError:false})}catch(e){}setTimeout(function(){print()},350)}<\/script></body></html>`);
    w.document.close();
  }

  /* ---------- 작은 차트 (SVG) ---------- */
  function lineChart(points, opts) { // points: [{label, v}] v: 0~max
    opts = opts || {}; const W = opts.w || 520, H = opts.h || 180, L = 34, B = 26, T = 12, R = 12, max = opts.max || 100;
    if (!points.length) return el('div', { class: 'empty' }, '기록이 없어요.');
    const x = (i) => L + (points.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (points.length - 1)), y = (v) => T + (1 - Math.max(0, Math.min(max, v)) / max) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(opts.label || '그래프')}">`;
    for (let k = 0; k <= 4; k++) { const v = (max * k) / 4, yy = y(v); s += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" class="grid"/><text x="${L - 6}" y="${yy + 4}" text-anchor="end" class="ax">${Math.round(v)}</text>`; }
    s += `<polyline fill="none" class="ln" points="${points.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')}"/>`;
    points.forEach((p, i) => { s += `<circle cx="${x(i)}" cy="${y(p.v)}" r="4" class="dot"><title>${esc(p.label)}: ${p.v}</title></circle><text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="ax">${esc(String(p.label).slice(0, 8))}</text>`; if (opts.values !== false) s += `<text x="${x(i)}" y="${y(p.v) - 8}" text-anchor="middle" class="val">${p.v}</text>`; });
    return el('div', { class: 'chart-wrap', html: s + '</svg>' });
  }
  function barChart(points, opts) {
    opts = opts || {}; const W = opts.w || 520, H = opts.h || 180, L = 8, B = 26, T = 18, R = 8;
    const max = Math.max(1, ...points.map((p) => p.v)); const bw = (W - L - R) / Math.max(1, points.length);
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(opts.label || '막대그래프')}">`;
    points.forEach((p, i) => { const h = (p.v / max) * (H - T - B), xx = L + i * bw + bw * 0.18; s += `<rect x="${xx}" y="${H - B - h}" width="${bw * 0.64}" height="${Math.max(0, h)}" rx="5" class="bar"><title>${esc(p.label)}: ${esc(opts.fmt ? opts.fmt(p.v) : p.v)}</title></rect><text x="${xx + bw * 0.32}" y="${H - 8}" text-anchor="middle" class="ax">${esc(p.label)}</text>${p.v ? `<text x="${xx + bw * 0.32}" y="${H - B - h - 5}" text-anchor="middle" class="val">${esc(opts.short ? opts.short(p.v) : p.v)}</text>` : ''}`; });
    return el('div', { class: 'chart-wrap', html: s + '</svg>' });
  }

  /* ---------- 화면 전환 (#/경로) ---------- */
  const routes = {};
  // 화면을 보려면 필요한 권한
  const ROUTE_PERM = { pay: 'fin', leads: 'leads', sets: 'materials', set: 'materials', code: 'materials', ppt: 'materials', design: 'materials', library: 'materials', parents: 'students' };
  AC.ROUTE_PERM = ROUTE_PERM;
  const route = (name, fn) => { routes[name] = fn; };
  // 화면을 떠날 때 할 일 (편집기 닫기 등)
  let leaves = [];
  const onLeave = (fn) => { leaves.push(fn); };
  const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };
  async function render() {
    const parts = (location.hash.replace(/^#\/?/, '').split('?')[0] || 'home').split('/');
    const fn = routes[parts[0]] || routes.home;
    const needP = ROUTE_PERM[parts[0]];
    const lv = leaves; leaves = []; lv.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    $$('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === parts[0] || (parts[0] === 'class' && a.dataset.r === 'classes') || (parts[0] === 'student' && a.dataset.r === 'students') || ((parts[0] === 'set' || parts[0] === 'code') && a.dataset.r === 'sets') || (parts[0] === 'pdf' && a.dataset.r === 'library')));
    const main = $('#main'); main.scrollTop = 0; g.scrollTo(0, 0);
    if (needP && !can(needP)) { const p = PERMS.find((x) => x[0] === needP); return mount(main, el('div', { class: 'card empty' }, el('b', {}, `'${p[1]}' 권한이 없어요.`), el('p', { class: 'muted' }, '원장님(또는 실장님)께 직원 관리 화면에서 권한을 켜 달라고 요청해 주세요.'))); }
    try { await fn(main, parts.slice(1).map(decodeURIComponent)); } catch (e) { console.error(e); mount(main, el('div', { class: 'card empty' }, '화면을 불러오지 못했어요. ', /permission/i.test(e && (e.code || e.message)) ? '권한이 없거나 데이터베이스 규칙이 아직 게시되지 않았어요.' : (e.message || ''))); }
  }
  g.addEventListener('hashchange', () => { if (S.aid) render(); });

  // 문서·표·발표 편집기(React, js/editors.js)를 화면에 띄워요. 다른 화면으로 가면 닫혀요.
  async function openEditor(main, kind, props) {
    if (!g.ACEditors) await new Promise((res) => { g.addEventListener('ac-editors-ready', res, { once: true }); setTimeout(res, 8000); });
    if (!g.ACEditors) throw new Error('편집기를 불러오지 못했어요. 새로고침해 주세요.');
    const host = el('div', { class: 'ofc-host' }); mount(main, host);
    const close = g.ACEditors[kind](host, props); onLeave(close); return close;
  }
  const head = (kicker, title, ...right) => el('div', { class: 'phead' }, el('div', {}, kicker ? el('div', { class: 'kicker' }, kicker) : null, el('h1', {}, title)), el('div', { class: 'row' }, right));
  const tabs = (items, cur, onPick) => el('div', { class: 'tabs', role: 'tablist' }, items.map(([k, t]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(k === cur), class: k === cur ? 'on' : '', onclick: () => onPick(k) }, t)));
  const stat = (v, label, cls) => el('div', { class: 'card stat ' + (cls || '') }, el('b', {}, v), el('span', {}, label));

  Object.assign(AC, { SUBJECTS, GRADES, subjects, grades, levelOptions, chips, $, $$, el, mount, esc, toast, modal, confirmBox, prompt1, fld, busy, DAYS, pad, ymd, ym, fmtDate, fmtDT, won, toMin, fromMin, schedText, sessionDates, rid, COLORS, AVAS, avaOf, ROLES, RANK, ROLE_DESC, PERMS, ROLE_PERMS, permOf, can, need, STATUS, DEFAULT_SKILLS, db, P, F, canFin, list, byName, loadBase, classList, studentList, className, givePoint, undoPoint, ai, fileToB64, typeset, download, csv, printHtml, lineChart, barChart, route, onLeave, openEditor, go, render, head, tabs, stat });
})(window);
