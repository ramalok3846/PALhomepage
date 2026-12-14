/* PAL Edu Book — 화면 공통 도구 (DOM · 모달 · 알림 · 데이터 · 그림 저장 · AI 호출 · 화면 전환)
 * 데이터 (paledubook/users/{uid}/ 아래, 규칙: database.rules.all.json — 본인만 읽고 써요)
 *   books/{bid}          {title, author, publisher, subject, level, area, memo, cover:bool, coverThumb, pages, items, pageSeq, createdAt, updatedAt}
 *   pages/{bid}/{pid}    {ord, thumb, w, h, mode, at, done: 정리한 항목 수, area}
 *   items/{bid}/{iid}    {area: word|listening|reading|problem, page: pid, ord, at, d: {영역별 내용 — docs/paledubook.md}}
 *   blobs/{key}/{i}      JPEG base64 조각 (key: 페이지 pid · 표지 'c_'+bid)
 * PAL 아카데미 가져오기: 같은 계정(uid)으로 items 를 골라 문제지·단어 시험으로 옮길 수 있게 id·영역을 고정해 두었어요. */
(function (g) {
  'use strict';
  const PEB = g.PEB = g.PEB || {};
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
      else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'hidden' || k === 'multiple' || k === 'muted' || k === 'autoplay' || k === 'playsinline') { n[k === 'playsinline' ? 'playsInline' : k] = !!v; if (v) n.setAttribute(k, ''); }
      else n.setAttribute(k, v === true ? '' : v);
    }
    add(n, kids);
    return n;
  }
  function add(n, kids) { for (const k of kids.flat(Infinity)) { if (k === null || k === undefined || k === false) continue; n.appendChild(k instanceof Node ? k : document.createTextNode(String(k))); } }
  const mount = (node, ...kids) => { node.replaceChildren(); add(node, kids); return node; };
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function toast(msg, kind) {
    let box = $('#toasts'); if (!box) { box = el('div', { id: 'toasts', 'aria-live': 'polite' }); document.body.appendChild(box); }
    const t = el('div', { class: 'toast ' + (kind || '') }, msg); box.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2800); setTimeout(() => t.remove(), 3300);
  }
  /** modal(title, body, buttons=[{label, primary, danger, onclick → false 면 닫지 않음}], {wide, full}) → Promise(누른 버튼 label) */
  function modal(title, body, buttons, opts) {
    opts = opts || {}; let closer = null;
    const pr = new Promise((resolve) => {
      const close = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.sc-root')) close(null); };
      const foot = el('div', { class: 'm-foot' }, (buttons || [{ label: '닫기', primary: true }]).map((b) => el('button', { class: 'btn ' + (b.primary ? 'btn-primary' : b.danger ? 'btn-danger' : 'btn-ghost'), type: 'button', onclick: async (e) => { if (b.onclick) { const btn = e.currentTarget; btn.disabled = true; btn.classList.add('loading'); let r; try { r = await b.onclick(); } catch (err) { console.error(err); toast(err.message || String(err), 'err'); r = false; } btn.disabled = false; btn.classList.remove('loading'); if (r === false) return; } close(b.label); } }, b.label)));
      const card = el('div', { class: 'm-card' + (opts.wide ? ' wide' : '') + (opts.full ? ' full' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        el('div', { class: 'm-head' }, el('h2', {}, title), el('button', { class: 'm-x', type: 'button', 'aria-label': '닫기', onclick: () => close(null) }, '✕')),
        el('div', { class: 'm-body' }, body), foot);
      const wrap = el('div', { class: 'm-wrap', onclick: (e) => { if (e.target === wrap && !opts.sticky) close(null); } }, card);
      document.body.appendChild(wrap); document.addEventListener('keydown', onKey);
      const f = card.querySelector('input:not([type=file]),textarea,select'); if (f && !opts.nofocus) setTimeout(() => f.focus(), 30);
      closer = close;
    });
    pr.close = () => closer && closer(null);
    return pr;
  }
  const confirmBox = (title, msg, okLabel, danger) => modal(title, el('p', {}, msg), [{ label: '취소' }, { label: okLabel || '확인', primary: !danger, danger: !!danger }]).then((v) => v === (okLabel || '확인'));
  const fld = (label, input, hint) => el(input && /^(INPUT|SELECT|TEXTAREA)$/.test(input.tagName) ? 'label' : 'div', { class: 'fld' }, el('span', {}, label), input, hint ? el('small', { class: 'faint' }, hint) : null);
  const busy = async (btn, fn) => { btn.disabled = true; btn.classList.add('loading'); try { return await fn(); } catch (e) { console.error(e); toast(e.message || String(e), 'err'); } finally { btn.disabled = false; btn.classList.remove('loading'); } };
  const fmtDate = (ts) => (ts ? new Date(ts).toLocaleDateString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric' }) : '');
  const CH = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const rid = (n) => { const a = new Uint32Array(n); g.crypto.getRandomValues(a); return Array.from(a, (v) => CH[v % CH.length]).join(''); };
  const list = (o) => Object.keys(o || {}).map((id) => Object.assign({ id }, o[id]));
  const arr = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);

  /* ---------- 과목 · 영역 ---------- */
  const AREAS = { word: '단어', grammar: '문법', listening: '리스닝', reading: '리딩', problem: '문제', answer: '답지', concept: '개념', math: '개념 + 문제' };
  const AREA_VIEW = { word: '단어장', grammar: '문법 (설명 · 문제)', listening: '리스닝 (대본 · 문제)', reading: '리딩 (지문 · 문제)', problem: '문제', answer: '답지 (정답 · 해설)', concept: '개념 (정의 · 공식 · 예제)', math: '개념 + 문제' };
  const SUBJECTS = ['영어', '수학', '국어', '과학', '사회', '기타'];
  const SUBJECT_AREAS = { 영어: ['word', 'grammar', 'listening', 'reading', 'problem'], 수학: ['math', 'concept', 'problem'], 국어: ['reading', 'grammar', 'problem', 'word'], 과학: ['problem', 'word'], 사회: ['problem', 'word'], 기타: ['word', 'grammar', 'listening', 'reading', 'problem'] };
  const LEVELS = { 영어: ['TOEFL', 'TOEIC', 'IELTS', 'TEPS', '수능', '고3', '고2', '고1', '중3', '중2', '중1', '초등'], 수학: ['수능', '고3', '고2', '고1', '중3', '중2', '중1', '초6', '초5', '초4', '초3'], '': ['수능', '고3', '고2', '고1', '중3', '중2', '중1', '초등'] };
  const SUBJ_COLOR = { 영어: '#2F5F9E', 수학: '#B5543C', 국어: '#3B7D57', 과학: '#2E7F86', 사회: '#7A4E8C', 기타: '#5B6B7F' };

  /* ---------- 데이터 ---------- */
  const S = PEB.S = { user: null, space: 'mine', admin: false };
  const raw = () => { if (!g.pebDb) throw new Error('데이터베이스에 연결하지 못했어요. 새로고침해 주세요.'); return g.pebDb; };
  /* 책장 두 곳: 내 책장 paledubook/users/{uid} · 공용 책장 paledubook/shared (모두 함께 쓰고, 고친 기록이 남아요) */
  const SH = 'paledubook/shared';
  // sp: 'shared' | 'mine' — 뒤에서 도는 일(업로드 · AI 정리)은 책이 있는 곳(b.space)을 넘겨서 화면을 옮겨도 엉뚱한 책장에 쓰지 않아요
  const U = (sub, sp) => ((sp || S.space) === 'shared' ? SH : `paledubook/users/${S.user.uid}`) + (sub ? '/' + sub : '');
  const db = (sp) => ((sp || S.space) === 'shared' ? shDb : raw());
  const userName = () => (S.user && (S.user.displayName || String(S.user.email || '').split('@')[0])) || '이름 없음';

  /* ---------- 공용 책장: 쓰기마다 고치기 전 · 후를 기록 (history/{bid}/{hid}) ---------- */
  // 기록 단위: 책(books/bid) · 쪽(pages/bid/pid) · 내용(items/bid/iid). 그림(blobs)은 기록하지 않고, 지우지도 않아요(되돌릴 수 있게)
  const IGN = ['updatedAt', 'updatedBy', 'updatedByName', 'pages', 'items', 'pageSeq', 'done'];
  const clone = (v) => (v === null || v === undefined ? null : JSON.parse(JSON.stringify(v)));
  function entOf(abs) {
    const m = /^paledubook\/shared\/(books|pages|items)\/([^/]+)(?:\/([^/]+))?/.exec(abs); if (!m) return null;
    return m[1] === 'books' ? { p: 'books/' + m[2], bid: m[2] } : m[3] ? { p: `${m[1]}/${m[2]}/${m[3]}`, bid: m[2] } : null;
  }
  function putAt(obj, rel, v) {
    if (!rel) return clone(v);
    obj = obj && typeof obj === 'object' ? obj : {}; const ks = rel.split('/'); let o = obj;
    for (let i = 0; i < ks.length - 1; i++) { if (!o[ks[i]] || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
    if (v === null || v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = clone(v);
    return Object.keys(obj).length ? obj : null;
  }
  const sig = (v) => { if (!v || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v); const o = Object.assign({}, v); IGN.forEach((k) => delete o[k]); return JSON.stringify(o); };
  const itemLabel = (it) => { const d = (it && it.d) || {}; const t = d.word || d.title || d.label || (d.no ? d.no + '번' : '') || String(d.stem || '').replace(/\$[^$]*\$/g, '…').slice(0, 18); return (AREAS[it && it.area] || '내용') + (t ? ` '${t}'` : ''); };
  function changeSum(ch) {
    const grp = {}; ch.forEach((c) => { const k = c.p.split('/')[0], t = c.b === null ? '추가' : c.a === null ? '지움' : '고침'; const g2 = grp[k + t] = grp[k + t] || { k, t, n: 0, first: c }; g2.n++; });
    return Object.values(grp).map((x) => { const one = x.k === 'books' ? '책 정보' : x.k === 'pages' ? `${(x.first.a || x.first.b || {}).ord || ''}쪽` : itemLabel(x.first.a || x.first.b);
      return `${one}${x.n > 1 ? ` 외 ${x.n - 1}개` : ''} ${x.t}`; }).join(' · ');
  }
  // 기록에 붙일 꼬리표 (AI 정리 · AI 수정 · 되돌림 …): 일을 시작할 때 note('…'), 끝나면 note(null)
  const note = (t) => { S.note = t ? { t, at: Date.now() } : null; };
  async function recWrite(writes) {
    const R = raw();
    writes = writes.filter(([p, v]) => !(v === null && p.startsWith(SH + '/blobs/'))); if (!writes.length) return;
    const ents = new Map(); writes.forEach(([p]) => { const e = entOf(p); if (e) ents.set(e.p, e); });
    const before = {}; await Promise.all([...ents.keys()].map(async (k) => { before[k] = await R.get(SH + '/' + k); }));
    const patch = {}; writes.forEach(([p, v]) => { patch[p.slice(SH.length + 1)] = v === undefined ? null : v; });
    await R.update(SH, patch);
    const ch = [];
    ents.forEach((e, k) => { let a = clone(before[k]); const full = SH + '/' + k;
      writes.forEach(([p, v]) => { if (p === full || p.startsWith(full + '/')) a = putAt(a, p.slice(full.length + 1), v); });
      if (sig(before[k]) !== sig(a)) ch.push({ bid: e.bid, p: k, b: before[k], a }); });
    if (!ch.length) return;
    const nt = S.note && Date.now() - S.note.at < 120000 ? S.note.t : '';
    const byBid = {}; ch.forEach((c) => { (byBid[c.bid] = byBid[c.bid] || []).push({ p: c.p, b: c.b, a: c.a }); });
    const now = Date.now(), hp = {};
    Object.keys(byBid).forEach((bid) => { hp[`history/${bid}/${R.key(SH + '/history/' + bid)}`] = { at: now, uid: S.user.uid, name: userName(), sum: changeSum(byBid[bid]).slice(0, 300), note: nt, ch: byBid[bid] };
      if (!(byBid[bid].some((c) => c.p === 'books/' + bid && c.a === null))) Object.assign(hp, { [`books/${bid}/updatedAt`]: now, [`books/${bid}/updatedBy`]: S.user.uid, [`books/${bid}/updatedByName`]: userName() }); });
    await R.update(SH, hp).catch((e) => console.warn('history', e));
  }
  const inSH = (p) => p === SH || p.startsWith(SH + '/');
  const shDb = {
    get: (p) => raw().get(p),
    key: (p) => raw().key(p), push: (p, v) => raw().push(p, v),
    set: (p, v) => (inSH(p) && p !== SH ? recWrite([[p, v]]) : raw().set(p, v)),
    update: (p, v) => (inSH(p) ? recWrite(Object.keys(v).map((k) => [p + '/' + k, v[k]])) : raw().update(p, v)),
    remove: (p) => (inSH(p) ? recWrite([[p, null]]) : raw().remove(p)),
  };
  /** 관리자: 홈페이지 관리자(admins/{uid}) 또는 Edu Book 관리자(paledubook/admins/{uid}) */
  async function checkAdmin() {
    const [a, b] = await Promise.all([raw().get('admins/' + S.user.uid).catch(() => null), raw().get('paledubook/admins/' + S.user.uid).catch(() => null)]);
    S.siteAdmin = a === true; S.admin = a === true || !!b; return S.admin;
  }

  /* ---------- 그림 저장 (JPEG → base64 조각) ---------- */
  const CHUNK = 700000;
  const jpeg64 = (canvas, q) => canvas.toDataURL('image/jpeg', q || 0.86).split(',')[1];
  function thumbOf(canvas, w) { const k = Math.min(1, (w || 200) / canvas.width); const c = document.createElement('canvas'); c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.62); }
  async function putImage(key, canvas, q, sp) {
    let data = jpeg64(canvas, q); if (data.length > 3600000) data = jpeg64(canvas, 0.7);
    const n = Math.ceil(data.length / CHUNK) || 1; const patch = {};
    for (let i = 0; i < n; i++) patch[i] = data.slice(i * CHUNK, (i + 1) * CHUNK);
    await db(sp).set(U('blobs/' + key, sp), patch);
    return n;
  }
  const blob64 = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(new Error('그림을 읽지 못했어요')); fr.readAsDataURL(blob); });
  const blobUrl = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(new Error('그림을 읽지 못했어요')); fr.readAsDataURL(blob); });
  /** 이미 JPEG base64 인 그림 올리기 */
  async function putB64(key, data, sp) {
    const n = Math.ceil(data.length / CHUNK) || 1; const patch = {};
    for (let i = 0; i < n; i++) patch[i] = data.slice(i * CHUNK, (i + 1) * CHUNK);
    await db(sp).set(U('blobs/' + key, sp), patch); return n;
  }
  const imgCache = new Map();
  async function getImage64(key, sp) { const v = await db(sp).get(U('blobs/' + key, sp)); if (!v) return ''; return arr(v).join(''); }
  async function imageUrl(key, sp) {
    if (imgCache.has(key)) return imgCache.get(key);
    const b = await getImage64(key, sp); if (!b) return '';
    const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u], { type: 'image/jpeg' })); imgCache.set(key, url); return url;
  }
  const dropImage = (key) => { const u = imgCache.get(key); if (u) URL.revokeObjectURL(u); imgCache.delete(key); };
  const loadImage = (url) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('그림을 열지 못했어요')); im.src = url; });

  /* ---------- AI (서버 /api/edubook-ai 를 거쳐 Gemini) ---------- */
  async function ai(action, payload) {
    const token = await g.palAuth.getIdToken(false);
    let r;
    try { r = await fetch('/api/edubook-ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(Object.assign({ action }, payload || {})) }); }
    catch (e) { throw new Error('AI 서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.'); }
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j || !j.ok) {
      if (r.status === 404 && !j) throw new Error('AI 서버(/api/edubook-ai)를 찾지 못했어요. 배포된 주소에서 이용해 주세요.');
      throw new Error((j && j.message) || ('AI 요청에 실패했어요 (' + ((j && j.error) || r.status) + ')'));
    }
    return j;
  }

  /* ---------- 발음 (브라우저 음성 합성) ---------- */
  function speak(text, opts) {
    if (!g.speechSynthesis) return toast('이 브라우저는 읽어 주기를 지원하지 않아요.', 'warn');
    g.speechSynthesis.cancel(); if (!text) return;
    const parts = String(text).split(/\n+/).map((s) => s.trim()).filter(Boolean);
    const voices = g.speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
    const pick = (i) => voices.length ? voices[i % Math.min(voices.length, 3)] : null;
    const speakers = {};
    parts.forEach((line) => {
      const m = /^([A-Za-z][A-Za-z .()]{0,24}|[MW]):\s*(.*)$/.exec(line); let who = '', say = line;
      if (m && opts && opts.script) { who = m[1].trim(); say = m[2]; }
      const u = new SpeechSynthesisUtterance(say); u.lang = 'en-US'; u.rate = (opts && opts.rate) || 0.95;
      if (who) { if (!(who in speakers)) speakers[who] = Object.keys(speakers).length; const v = pick(speakers[who]); if (v) u.voice = v; }
      else { const v = pick(0); if (v) u.voice = v; }
      g.speechSynthesis.speak(u);
    });
  }

  /* ---------- 수식 (KaTeX) ---------- */
  /** 수식 점검: 글 속 $..$ / $$..$$ 를 KaTeX 로 그려 보고 틀린 식을 돌려줘요 ([] 면 모두 괜찮아요) */
  function texErrors(text) {
    const K = g.katex; if (!K || !text) return [];
    const out = [], s = String(text), re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g; let m;
    while ((m = re.exec(s))) { const t = m[1] || m[2]; try { K.renderToString(t, { throwOnError: true, displayMode: !!m[1] }); } catch (e) { out.push({ tex: t, msg: String(e.message || e).replace(/^KaTeX parse error:\s*/, '').slice(0, 120) }); } }
    if ((s.replace(/\\\$/g, '').match(/\$/g) || []).length % 2) out.push({ tex: '$', msg: '$ 짝이 안 맞아요' });
    return out;
  }
  const tex = (t, display) => { try { return g.katex ? g.katex.renderToString(String(t || ''), { throwOnError: false, displayMode: !!display, output: 'html' }) : esc(t); } catch (e) { return esc(t); } };
  function typeset(node) { if (!node || !g.renderMathInElement) return; try { g.renderMathInElement(node, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }], throwOnError: false }); } catch (e) {} }

  /* ---------- 내보내기 ---------- */
  function download(name, data, type) { const b = data instanceof Blob ? data : new Blob([data], { type: type || 'text/plain' }); const a = el('a', { href: URL.createObjectURL(b), download: name }); document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  const csv = (name, rows) => download(name, '﻿' + rows.map((r) => r.map((x) => `"${String(x === undefined || x === null ? '' : x).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
  // 인쇄: 수식은 여기서 미리 KaTeX 로 그려 넣어요 (인쇄 창이 스크립트를 기다리지 않게)
  const unesc = (t) => String(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const texHtml = (html) => String(html).replace(/(<[^>]*>)|\$\$([\s\S]+?)\$\$|\$([^$\n<]+?)\$/g, (m, tag, a, b) => (tag ? tag : tex(unesc(a || b), !!a)));
  function printHtml(title, inner, css) {
    const w = g.open('', '_blank'); if (!w) { toast('팝업을 허용해 주세요', 'err'); return; }
    w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="stylesheet" href="${location.origin}/palmath/vendor/katex/katex.min.css"><style>body{font-family:'Malgun Gothic',system-ui,sans-serif;margin:16mm 14mm;color:#111;font-size:13px;line-height:1.55}h1{font-size:19px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 6px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:5px 7px;text-align:left;vertical-align:top}th{background:#f3f3f3}.muted{color:#666}.pre{white-space:pre-wrap}.katex-display{margin:.4em 0}${css || ''}</style></head><body>${texHtml(inner)}<script>window.onload=function(){(document.fonts&&document.fonts.ready||Promise.resolve()).then(function(){setTimeout(function(){print()},250)})}<\/script></body></html>`);
    w.document.close();
  }


  /* ---------- 화면 전환 (#/경로) ---------- */
  const routes = {}; let leaves = [];
  const route = (name, fn) => { routes[name] = fn; };
  const onLeave = (fn) => { leaves.push(fn); };
  // 공용 책장 주소: #/shared · #/sbook/… · #/spage/… · #/snew (같은 화면을 공용 데이터로)
  const SROUTE = { shared: 'home', sbook: 'book', spage: 'page', snew: 'new' };
  const K = (hash) => (S.space !== 'shared' ? hash : String(hash).replace(/^#\/(home|book|page|new)\b/, (m, r) => '#/' + { home: 'shared', book: 'sbook', page: 'spage', new: 'snew' }[r]));
  const go = (hash) => { hash = K(hash); if (location.hash === hash) render(); else location.hash = hash; };
  async function render(keep) {
    const parts = (location.hash.replace(/^#\/?/, '').split('?')[0] || 'home').split('/');
    S.space = SROUTE[parts[0]] ? 'shared' : 'mine';
    const fn = routes[parts[0]] || routes[SROUTE[parts[0]]] || routes.home;
    const lv = leaves; leaves = []; lv.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    $$('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.r === parts[0] || ((parts[0] === 'book' || parts[0] === 'page' || parts[0] === 'new') && a.dataset.r === 'home') || ((parts[0] === 'sbook' || parts[0] === 'spage' || parts[0] === 'snew') && a.dataset.r === 'shared')));
    const main = $('#main'); if (!main) return; const y = keep ? g.scrollY : 0; if (keep) main.style.minHeight = main.offsetHeight + 'px'; else g.scrollTo(0, 0);
    try { await fn(main, parts.slice(1).map(decodeURIComponent)); if (keep) { main.style.minHeight = ''; g.scrollTo(0, y); } } catch (e) { console.error(e); mount(main, el('div', { class: 'card empty' }, '화면을 불러오지 못했어요. ', /permission/i.test(e && (e.code || e.message)) ? '권한이 없거나 데이터베이스 규칙이 아직 게시되지 않았어요.' : (e.message || ''))); }
  }
  g.addEventListener('hashchange', () => { if (S.user) render(); });
  const head = (title, kicker, ...right) => el('div', { class: 'phead' }, el('div', { class: 'grow' }, kicker ? el('div', { class: 'kicker' }, kicker) : null, el('h1', {}, title)), el('div', { class: 'row' }, right));
  function tabs(items, cur, onPick) {
    const bar = el('div', { class: 'tabs', role: 'tablist' });
    items.forEach(([k, t]) => bar.appendChild(el('button', { type: 'button', class: k === cur ? 'on' : '', role: 'tab', onclick: () => { $$('button', bar).forEach((b) => b.classList.remove('on')); bar.querySelector(`[data-k="${k}"]`).classList.add('on'); onPick(k); }, 'data-k': k }, t)));
    return bar;
  }

  Object.assign(PEB, { $, $$, el, mount, esc, toast, modal, confirmBox, fld, busy, fmtDate, rid, list, arr, AREAS, AREA_VIEW, SUBJECTS, SUBJECT_AREAS, LEVELS, SUBJ_COLOR, db, raw, shDb, U, SH, K, note, recWrite, checkAdmin, userName, itemLabel, putImage, putB64, blob64, blobUrl, getImage64, imageUrl, dropImage, loadImage, thumbOf, ai, speak, typeset, texErrors, tex, download, csv, printHtml, route, onLeave, go, render, head, tabs });
})(window);
