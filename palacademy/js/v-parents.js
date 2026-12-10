/* PAL 아카데미 — PAL 학생번호 · 학부모 메시지(PAL edu 패런츠) · 출석체크 설정과 오늘 등하원
 *   data/{aid}/students/{sid}/palNo   PAL 학생번호 (영어 대문자 + 숫자 8자. 서버 /api/pal-parents 가 겹치지 않게 만들어요)
 *   data/{aid}/msgs/{sid}/{id}        {from: 'parent'|'academy', text, at, by}
 *   data/{aid}/msgMeta/{sid}          {last, lastAt, lastFrom, unreadA(학원이 안 읽은 수), unreadP(학부모가 안 읽은 수)}
 *   data/{aid}/pfeed/{sid}/{id}       {t: 'in'|'out'|'note', text, at}   학부모 앱 소식 (등원 · 하원 · 공지)
 *   data/{aid}/checkins/{날짜}/{sid}   {in, out, n, by}                  출석체크(키오스크) 기록 — v-kiosk.js
 *   data/{aid}/kiosk                  출석체크 설정 {grace, before, early, latePoint, phone4, camera, pin, hello}
 * 학부모 앱: /palparents/ (웹 · 안드로이드 · 아이폰) — 학생번호로 로그인해요.
 */
(function (g) {
  'use strict';
  const AC = g.AC, { $, el, mount, toast, modal, confirmBox, fld, busy, db, P, S, STATUS } = AC;
  const VBASE = (() => { try { return new URL('../vendor/', document.currentScript.src).href; } catch (e) { return location.origin + '/palacademy/vendor/'; } })();
  const APP_URL = location.origin + '/palparents/';
  const KIOSK_URL = location.origin + '/palacademy/?mode=attend';
  const KDEF = { grace: 0, before: 120, early: true, latePoint: false, phone4: true, camera: true, pin: '', hello: '' };
  AC.KIOSK_DEF = KDEF;
  const fmtNo = (c) => (c ? String(c).slice(0, 4) + '-' + String(c).slice(4) : '');
  const hm = (t) => { const d = new Date(t); return AC.pad(d.getHours()) + ':' + AC.pad(d.getMinutes()); };
  const clsNames = (s) => Object.keys(s.classes || {}).map(AC.className).filter(Boolean).join(', ');
  const copy = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg || '복사했어요', 'ok'); } catch (e) { toast('복사하지 못했어요', 'err'); } };
  const guide = (s) => `[${S.academy.name}] ${s.name} 학생의 PAL 학생번호는 ${fmtNo(s.palNo)} 예요. PAL edu 패런츠(${APP_URL})에서 이 번호로 들어오면 등원 · 하원, 숙제, 포인트를 보고 학원에 메시지를 보낼 수 있어요.`;

  /* ---------- 서버 (학생번호 만들기 · 지우기) ---------- */
  async function api(action, payload) {
    if (!g.palAuth) throw new Error('로그인 정보를 불러오지 못했어요. 새로고침해 주세요.');
    const token = await g.palAuth.getIdToken(false);
    let r;
    try { r = await fetch('/api/pal-parents', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(Object.assign({ action, aid: S.aid }, payload || {})) }); }
    catch (e) { throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.'); }
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j || j.ok !== true) {
      if (r.status === 404 && !j) throw new Error('학생번호 서버(/api/pal-parents)를 찾지 못했어요. 배포된 주소에서 이용해 주세요.');
      if (j && j.error === 'server_misconfigured') throw new Error('서버 설정(Firebase 환경변수)이 아직이에요.');
      throw new Error((j && j.message) || '요청에 실패했어요 (' + ((j && j.error) || r.status) + ')');
    }
    return j;
  }
  /** 학생번호 만들기 (이미 있으면 새 번호로 바꿔요). 서버 한도 때문에 10명씩 나눠 불러요. */
  async function issue(sids) {
    if (!AC.need('students')) throw new Error('권한이 없어요');
    const out = {};
    for (let i = 0; i < sids.length; i += 10) {
      const r = await api('issue', { sids: sids.slice(i, i + 10) });
      Object.entries(r.codes || {}).forEach(([sid, code]) => { out[sid] = code; if (S.students[sid]) S.students[sid].palNo = code; });
    }
    return out;
  }
  async function revoke(sid) { if (!AC.need('students')) return; await api('revoke', { sid }); if (S.students[sid]) delete S.students[sid].palNo; }
  AC.palNo = { api, issue, revoke, fmt: fmtNo, APP_URL, KIOSK_URL };

  /* ---------- QR 코드 (학생 카드 · 출석체크 주소) ---------- */
  let qrP = null;
  const qrLib = () => qrP || (qrP = new Promise((res, rej) => {
    if (g.qrcode) return res(g.qrcode);
    const s = document.createElement('script'); s.src = VBASE + 'qrcode/qrcode.js';
    s.onload = () => (g.qrcode ? res(g.qrcode) : rej(new Error('QR 코드 도구를 불러오지 못했어요.')));
    s.onerror = () => { qrP = null; rej(new Error('QR 코드 도구를 불러오지 못했어요.')); };
    document.head.appendChild(s);
  }));
  async function qrSvg(text) { const q = await qrLib(); const qr = q(0, 'M'); qr.addData(text); qr.make(); return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
  AC.qrSvg = qrSvg;
  const qrBox = (text, cls) => { const b = el('div', { class: 'qr-box ' + (cls || ''), 'aria-label': 'QR 코드' }); qrSvg(text).then((svg) => { b.innerHTML = svg; }).catch((e) => { b.textContent = e.message; }); return b; };

  /* ---------- 학생 카드 인쇄 (신용카드 크기 · A4 한 장에 10장) ---------- */
  const CARD_CSS = '@page{size:A4;margin:9mm}body{margin:0}.cards{display:grid;grid-template-columns:repeat(2,85.6mm);gap:3mm 5mm;justify-content:center}'
    + '.pc{width:85.6mm;height:54mm;border:1px dashed #999;border-radius:3mm;padding:3.2mm 4mm;box-sizing:border-box;display:flex;flex-direction:column;break-inside:avoid;overflow:hidden}'
    + '.pc-top{display:flex;align-items:center;gap:2mm;font-size:7.5pt;color:#333}.pc-top b{background:#1F2328;color:#fff;padding:0 1.4mm;border-radius:1mm;letter-spacing:.04em}.pc-top span{margin-left:auto;font-weight:700;max-width:40mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.pc-mid{display:flex;gap:3.5mm;align-items:center;flex:1;min-height:0}.pc-qr{width:26mm;height:26mm;flex:none}.pc-qr svg{width:100%;height:100%;display:block}'
    + '.pc-name{font-size:14pt;font-weight:700;line-height:1.2}.pc-sub{font-size:7.5pt;color:#666}.pc-lbl{font-size:6.5pt;color:#666;margin-top:1.6mm}.pc-no{font-family:Consolas,Menlo,monospace;font-size:16.5pt;font-weight:700;letter-spacing:.05em;white-space:nowrap}'
    + '.pc-foot{font-size:6pt;color:#555;line-height:1.35;border-top:1px solid #e3e3e3;padding-top:1.2mm}';
  async function printCards(list) {
    if (!list.length) return toast('카드를 만들 학생이 없어요', 'err');
    const need = list.filter((s) => !(S.students[s.id] || s).palNo);
    if (need.length && !(await confirmBox('학생번호 만들기', `${need.length}명은 아직 PAL 학생번호가 없어요. 지금 만들고 카드를 인쇄할까요?`, '만들고 인쇄'))) return;
    const w = g.open('', '_blank'); if (!w) return toast('팝업을 허용해 주세요', 'err');
    try { w.document.write('<p style="font-family:sans-serif">학생 카드를 만드는 중…</p>'); w.document.close(); } catch (e) {} // 닫아 둬야 나중 write 가 새 문서로 들어가요
    try {
      if (need.length) await issue(need.map((s) => s.id));
      const rows = await Promise.all(list.map(async (s) => { const st = S.students[s.id] || s, code = st.palNo; return { s: st, code, svg: code ? await qrSvg(APP_URL + '?code=' + code) : '' }; }));
      const ac = AC.esc(S.academy.name || ''), host = AC.esc(APP_URL.replace(/^https?:\/\//, ''));
      AC.printHtml('PAL 학생 카드', `<div class="cards">${rows.filter((r) => r.code).map((r) => `<div class="pc"><div class="pc-top"><b>PAL</b> 학생 카드<span>${ac}</span></div><div class="pc-mid"><div class="pc-qr">${r.svg}</div><div><div class="pc-name">${AC.esc(r.s.name)}</div><div class="pc-sub">${AC.esc([r.s.school, r.s.grade].filter(Boolean).join(' '))}</div><div class="pc-lbl">PAL 학생번호</div><div class="pc-no">${fmtNo(r.code)}</div></div></div><div class="pc-foot">출석체크: 번호를 누르거나 QR을 보여 주세요<br>학부모: PAL edu 패런츠(${host})에 이 번호로 로그인</div></div>`).join('')}</div>`, CARD_CSS, w);
    } catch (e) { try { w.close(); } catch (x) {} toast(e.message || String(e), 'err'); }
  }
  AC.printStudentCards = printCards;

  /* ---------- 메시지 ---------- */
  async function sendTo(sid, text) {
    const t = Date.now(), by = S.user.displayName || S.user.email || '학원';
    await db().push(P('msgs/' + sid), { from: 'academy', text, at: t, by });
    await db().update(P('msgMeta/' + sid), { last: text.slice(0, 80), lastAt: t, lastFrom: 'academy', unreadA: 0 });
    await db().inc(P('msgMeta/' + sid + '/unreadP'), 1);
  }
  AC.parentMsg = sendTo;
  const QUICK = ['오늘 수업 잘 마쳤어요.', '오늘 숙제 확인 부탁드려요.', '내일 보강이 있어요. 시간 확인 부탁드려요.', '상담 가능한 시간을 알려 주세요.', '감사합니다. 확인했어요.'];
  const dayLabel = (k) => { const d = new Date(k + 'T00:00:00'); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${AC.DAYS[d.getDay()]})`; };

  /** 한 학생과의 대화 창. {node, close} — close 는 화면을 떠날 때 불러요 (실시간 듣기 끝) */
  function threadView(sid, opts) {
    opts = opts || {};
    const s = Object.assign({ id: sid }, S.students[sid] || { name: '(지운 학생)' });
    const body = el('div', { class: 'pm-body', role: 'log', 'aria-live': 'polite' }, el('p', { class: 'faint center' }, '불러오는 중…'));
    const ta = el('textarea', { rows: 2, maxlength: 1000, placeholder: `${s.name} 학부모에게 보낼 말 (Enter 보내기 · Shift+Enter 줄바꿈)`, onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendBtn.click(); } } });
    const sendBtn = el('button', { class: 'btn btn-primary', onclick: (e) => busy(e.currentTarget, async () => { const v = ta.value.trim(); if (!v) return; if (!AC.need('students')) return; await sendTo(sid, v); ta.value = ''; if (!db().on) load(); }) }, '보내기');
    const quick = el('select', { 'aria-label': '자주 쓰는 말', onchange: (e) => { if (e.target.value) { ta.value = (ta.value ? ta.value + ' ' : '') + e.target.value; ta.focus(); } e.target.value = ''; } }, el('option', { value: '' }, '자주 쓰는 말'), QUICK.map((q) => el('option', { value: q }, q)));
    const draw = (raw) => {
      const msgs = AC.list(raw).filter((m) => m && m.text).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-300);
      let last = ''; const items = [];
      msgs.forEach((m) => { const d = AC.ymd(new Date(m.at || 0)); if (d !== last) { items.push(el('div', { class: 'pm-day' }, dayLabel(d))); last = d; }
        items.push(el('div', { class: 'pm-msg ' + (m.from === 'parent' ? 'in' : 'out') }, el('div', { class: 'pm-bub' }, m.text), el('div', { class: 'pm-meta' }, (m.from === 'parent' ? '학부모' : (m.by || '학원')) + ' · ' + hm(m.at || 0)))); });
      mount(body, items.length ? items : el('p', { class: 'faint center pm-empty' }, s.palNo ? '아직 주고받은 메시지가 없어요. 먼저 인사를 보내 보세요.' : '아직 주고받은 메시지가 없어요. 학부모가 PAL edu 패런츠에 들어오려면 먼저 학생번호를 만들어 주세요.'));
      body.scrollTop = body.scrollHeight;
      if (msgs.length) db().get(P('msgMeta/' + sid + '/unreadA')).then((n) => { if (Number(n) > 0) db().update(P('msgMeta/' + sid), { unreadA: 0, readA: Date.now() }); }).catch(() => {});
    };
    const load = () => db().get(P('msgs/' + sid)).then(draw).catch(() => draw(null));
    const off = db().on ? db().on(P('msgs/' + sid), draw) : (load(), null);
    const node = el('div', { class: 'pm-thread' + (opts.card ? ' card' : '') },
      opts.head === false ? null : el('div', { class: 'pm-head' }, AC.faceEl(s, 'sm'), el('div', { class: 'grow' }, el('b', {}, s.name), ' ', el('span', { class: 'faint' }, [s.school, s.grade].filter(Boolean).join(' ')), el('div', { class: 'faint pm-sub' }, s.palNo ? `학생번호 ${fmtNo(s.palNo)} · ${clsNames(s) || '반 없음'}` : '학생번호 없음 — 학부모 앱에 들어올 수 없어요')),
        el('a', { class: 'btn btn-ghost btn-sm', href: '#/student/' + sid + '/parent' }, '학생 창')),
      body, el('div', { class: 'pm-send' }, ta, el('div', { class: 'pm-sbtns' }, quick, sendBtn)));
    return { node, close: () => { if (typeof off === 'function') off(); }, focus: () => ta.focus() };
  }

  /* 여러 학부모에게 한꺼번에 보내기 */
  async function broadcast() {
    if (!AC.need('students')) return;
    const picked = new Set();
    const cls = el('div', { class: 'assign' }, AC.classList().map((c) => el('label', { class: 'chk' }, el('input', { type: 'checkbox', value: c.id, onchange: (e) => { if (e.target.checked) picked.add(c.id); else picked.delete(c.id); cnt(); } }), el('span', { class: 'dot', style: { background: c.color } }), c.name)));
    const ta = el('textarea', { rows: 4, maxlength: 1000, placeholder: '예) 다음 주 화요일은 학원 정기 휴일이에요. 보강 일정은 따로 안내드릴게요.' });
    const note = el('input', { type: 'checkbox', checked: true });
    const info = el('p', { class: 'faint' });
    const targets = () => AC.studentList('', false).filter((s) => (s.status || 'active') !== 'paused' && (!picked.size || Object.keys(s.classes || {}).some((c) => picked.has(c))));
    const cnt = () => { const t = targets(); info.textContent = `${picked.size ? '고른 반' : '재원 · 체험 학생 모두'} ${t.length}명 (학생번호가 있는 학생 ${t.filter((s) => s.palNo).length}명)`; };
    cnt();
    await modal('여러 학부모에게 보내기', el('div', {}, fld('반 (안 고르면 모두)', cls), fld('보낼 말', ta), el('label', { class: 'row faint' }, note, ' 학부모 앱 첫 화면 소식에도 띄우기'), info),
      [{ label: '취소' }, { label: '보내기', primary: true, onclick: async () => {
        const v = ta.value.trim(); if (!v) { toast('보낼 말을 적어 주세요', 'err'); return false; }
        const list = targets(); if (!list.length) { toast('받을 학생이 없어요', 'err'); return false; }
        if (!(await confirmBox('보내기', `${list.length}명의 학부모에게 보낼까요?`, '보내기'))) return false;
        for (let i = 0; i < list.length; i += 8) await Promise.all(list.slice(i, i + 8).map(async (s) => { await sendTo(s.id, v); if (note.checked) await db().push(P('pfeed/' + s.id), { t: 'note', text: v.slice(0, 120), at: Date.now() }); }));
        toast(`${list.length}명에게 보냈어요`, 'ok');
      } }], { wide: true });
  }

  /* ---------- 학원 > 학부모 · 출석체크 ---------- */
  let unread = 0;
  AC.route('parents', async (main, [tab, arg]) => {
    tab = tab || 'nos';
    const T = [['nos', 'PAL 학생번호'], ['msgs', '메시지' + (unread ? ` (${unread})` : '')], ['kiosk', '출석체크 · 오늘 등하원']];
    const pane = el('div', { id: 'pane' });
    mount(main, AC.head('PAL EDU PARENTS', '학부모 · 출석체크', el('a', { class: 'btn btn-ghost', href: APP_URL, target: '_blank', rel: 'noopener' }, '학부모 앱 열어 보기'), el('button', { class: 'btn btn-primary', onclick: openKiosk }, '출석체크 화면 열기')),
      el('div', { class: 'sp-tabs' }, AC.tabs(T, tab, (k) => AC.go('#/parents/' + k))), pane);
    if (tab === 'msgs') return inbox(pane, arg);
    if (tab === 'kiosk') return kioskTab(pane);
    return numbersTab(pane);
  });
  const openKiosk = () => { location.href = KIOSK_URL + '&aid=' + encodeURIComponent(S.aid); };

  /* 탭: PAL 학생번호 */
  function numbersTab(pane) {
    let st = 'cur', cid = '', kw = '';
    const pick = new Set(), box = el('div');
    const okSt = (s) => { const v = s.status || 'active'; return st === 'all' || (st === 'cur' ? v === 'active' || v === 'trial' : v === st); };
    const rows = () => AC.list(S.students).filter((s) => okSt(s) && (!cid || (s.classes && s.classes[cid])) && (!kw || [s.name, s.school, s.grade, s.palNo, fmtNo(s.palNo)].join(' ').toUpperCase().includes(kw.toUpperCase()))).sort(AC.byName);
    const draw = () => {
      const list = rows(), none = list.filter((s) => !s.palNo), has = AC.list(S.students).filter((s) => s.palNo).length;
      [...pick].forEach((id) => { if (!list.some((s) => s.id === id)) pick.delete(id); });
      mount(box,
        el('div', { class: 'row toolbar' },
          el('button', { class: 'btn btn-primary btn-sm', disabled: !none.length, onclick: (e) => busy(e.currentTarget, async () => { const n = none.length; if (!(await confirmBox('학생번호 만들기', `번호가 없는 ${n}명에게 PAL 학생번호(영어 대문자 + 숫자 8자리)를 만들어요.`, '만들기'))) return; await issue(none.map((s) => s.id)); toast(`${n}명에게 학생번호를 만들었어요`, 'ok'); draw(); }) }, `번호 없는 학생 모두 만들기 (${none.length})`),
          el('button', { class: 'btn btn-ghost btn-sm', disabled: !list.length, onclick: () => printCards(pick.size ? list.filter((s) => pick.has(s.id)) : list) }, pick.size ? `고른 ${pick.size}명 학생 카드 인쇄` : '보이는 학생 카드 인쇄 (QR)'),
          el('button', { class: 'btn btn-ghost btn-sm', disabled: !list.length, onclick: () => AC.csv(`PAL학생번호_${AC.ymd(new Date())}.csv`, [['이름', '학교', '학년', '반', 'PAL 학생번호', '학부모', '학부모 연락처', '안내 문구']].concat(list.map((s) => [s.name, s.school, s.grade, clsNames(s), fmtNo(s.palNo), s.parent, s.parentPhone, s.palNo ? guide(s) : '']))) }, 'CSV (안내 문구 포함)'),
          el('span', { class: 'faint' }, `번호 있는 학생 ${has}명`)),
        el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl pn-tbl' },
          el('thead', {}, el('tr', {}, el('th', {}, el('input', { type: 'checkbox', 'aria-label': '모두 고르기', checked: !!list.length && pick.size === list.length, onchange: (e) => { list.forEach((s) => (e.target.checked ? pick.add(s.id) : pick.delete(s.id))); draw(); } })), ['이름', '학교 · 학년', '반', 'PAL 학생번호', ''].map((h) => el('th', {}, h)))),
          el('tbody', {}, list.length ? list.map((s) => el('tr', {},
            el('td', {}, el('input', { type: 'checkbox', checked: pick.has(s.id), 'aria-label': s.name + ' 고르기', onchange: (e) => { if (e.target.checked) pick.add(s.id); else pick.delete(s.id); draw(); } })),
            el('td', {}, AC.faceEl(s, 'sm'), ' ', el('a', { href: '#/student/' + s.id + '/parent' }, el('b', {}, s.name)), s.status && s.status !== 'active' ? el('span', { class: 'pill st-' + s.status }, STATUS[s.status]) : null),
            el('td', { class: 'faint' }, [s.school, s.grade].filter(Boolean).join(' ') || '-'),
            el('td', {}, clsNames(s) || el('span', { class: 'faint' }, '-')),
            el('td', {}, s.palNo ? el('b', { class: 'pn-no mono' }, fmtNo(s.palNo)) : el('span', { class: 'faint' }, '없음')),
            el('td', { class: 'pn-act' }, s.palNo ? [
              el('button', { class: 'btn btn-ghost btn-xs', onclick: () => copy(guide(s), '안내 문구를 복사했어요') }, '안내 복사'),
              el('button', { class: 'btn btn-ghost btn-xs', onclick: () => printCards([s]) }, '카드'),
              el('button', { class: 'btn btn-ghost btn-xs', onclick: (e) => busy(e.currentTarget, async () => { if (!(await confirmBox('학생번호 다시 만들기', `${s.name} 학생의 번호를 새로 만들까요? 옛 번호(${fmtNo(s.palNo)})로는 학부모 앱 · 출석체크를 더 쓸 수 없어요.`, '다시 만들기'))) return; await issue([s.id]); toast('새 번호: ' + fmtNo(S.students[s.id].palNo), 'ok'); draw(); }) }, '다시 만들기'),
              el('button', { class: 'btn btn-ghost btn-xs', onclick: (e) => busy(e.currentTarget, async () => { if (!(await confirmBox('학생번호 지우기', `${s.name} 학생의 번호를 지울까요? 학부모 앱에서 바로 나가져요.`, '지우기', true))) return; await revoke(s.id); draw(); }) }, '지우기')]
              : el('button', { class: 'btn btn-primary btn-xs', onclick: (e) => busy(e.currentTarget, async () => { await issue([s.id]); draw(); }) }, '만들기')))) : el('tr', {}, el('td', { colspan: 6, class: 'empty' }, '조건에 맞는 학생이 없어요.'))))));
    };
    const search = el('input', { type: 'search', placeholder: '이름 · 학교 · 번호 검색', oninput: (e) => { kw = e.target.value.trim(); draw(); } });
    const stTabs = el('div', { class: 'pn-st' });
    const drawTabs = () => mount(stTabs, AC.tabs([['cur', '재원 · 체험'], ['paused', '휴원'], ['left', '퇴원'], ['all', '전체']], st, (k) => { st = k; drawTabs(); draw(); }));
    drawTabs();
    mount(pane,
      el('div', { class: 'card sec pn-intro' }, el('div', { class: 'pn-ibox' },
        el('div', {}, el('h3', {}, 'PAL 학생번호란?'), el('p', { class: 'muted' }, '학생마다 하나씩 주는 영어 대문자 + 숫자 8자리 번호예요 (헷갈리는 I · O · 0 · 1은 쓰지 않아요).'),
          el('ul', { class: 'pn-ul' }, el('li', {}, el('b', {}, '학부모'), ' — PAL edu 패런츠(웹 · 안드로이드 · 아이폰 앱)에 이 번호로 들어와 등원 · 하원, 숙제, 포인트, 성적을 보고 학원에 메시지를 보내요.'), el('li', {}, el('b', {}, '학생'), ' — 학원 입구의 PAL 출석체크에서 번호를 누르거나 QR 학생 카드를 보여 주면 등원 · 하원이 찍혀요.'), el('li', {}, '번호는 비밀번호처럼 다뤄 주세요. 다시 만들면 옛 번호로 받은 로그인은 바로 끝나요.'))),
        el('figure', { class: 'pn-qfig' }, qrBox(APP_URL, 'pn-qr'), el('figcaption', {}, '학부모 앱 주소')))),
      el('div', { class: 'row toolbar' }, stTabs,
        el('select', { 'aria-label': '반', onchange: (e) => { cid = e.target.value; draw(); } }, el('option', { value: '' }, '모든 반'), AC.classList().map((c) => el('option', { value: c.id }, c.name))), search),
      box);
    draw();
  }

  /* 탭: 메시지함 */
  function inbox(pane, sid) {
    let meta = {}, kw = '', th = null;
    const listBox = el('div', { class: 'pm-items' }), right = el('div', { class: 'pm-right' });
    const rows = () => {
      const all = AC.list(S.students);
      if (kw) return all.filter((s) => [s.name, s.school, s.grade, s.parent].join(' ').includes(kw)).sort(AC.byName).slice(0, 60).map((s) => ({ s, m: meta[s.id] || null }));
      return Object.keys(meta).filter((id) => meta[id] && meta[id].lastAt).map((id) => ({ s: Object.assign({ id }, S.students[id] || { name: '(지운 학생)' }), m: meta[id] })).sort((a, b) => (b.m.lastAt || 0) - (a.m.lastAt || 0));
    };
    const drawList = () => {
      const r = rows();
      mount(listBox, r.length ? r.map(({ s, m }) => el('button', { type: 'button', class: 'pm-item' + (s.id === sid ? ' on' : '') + (m && m.unreadA ? ' unread' : ''), onclick: () => AC.go('#/parents/msgs/' + s.id) },
        AC.faceEl(s, 'sm'), el('div', { class: 'grow' }, el('div', { class: 'row between' }, el('b', {}, s.name), el('span', { class: 'faint' }, m && m.lastAt ? (AC.ymd(new Date(m.lastAt)) === AC.ymd(new Date()) ? hm(m.lastAt) : AC.fmtDate(m.lastAt)) : '')),
          el('div', { class: 'pm-last faint' }, m ? (m.lastFrom === 'academy' ? '나: ' : '') + (m.last || '') : [s.school, s.grade].filter(Boolean).join(' ') || '새 대화')),
        m && m.unreadA ? el('span', { class: 'pm-badge' }, String(m.unreadA)) : null))
        : el('p', { class: 'faint pm-none' }, kw ? '찾는 학생이 없어요.' : '아직 대화가 없어요. 위에서 학생을 찾아 먼저 보내 보세요.'));
    };
    const off = db().on ? db().on(P('msgMeta'), (v) => { meta = v || {}; drawList(); }) : (db().get(P('msgMeta')).then((v) => { meta = v || {}; drawList(); }), null);
    AC.onLeave(() => { if (typeof off === 'function') off(); if (th) th.close(); });
    if (sid && S.students[sid]) { th = threadView(sid); mount(right, th.node); setTimeout(() => th.focus(), 50); }
    else mount(right, el('div', { class: 'pm-blank card' }, el('b', {}, '왼쪽에서 학부모 대화를 골라요'), el('p', { class: 'faint' }, '학부모가 PAL edu 패런츠에서 보낸 메시지가 여기에 와요. 새 메시지가 오면 메뉴에 숫자가 떠요.')));
    mount(pane, el('div', { class: 'pm-wrap' },
      el('div', { class: 'pm-left card' }, el('div', { class: 'row' }, el('input', { type: 'search', placeholder: '학생 찾아 새 메시지', oninput: (e) => { kw = e.target.value.trim(); drawList(); } })), el('button', { class: 'btn btn-ghost btn-sm wfull', onclick: broadcast }, '여러 학부모에게 보내기 (공지)'), listBox),
      right));
    drawList();
  }

  /* 탭: 출석체크 설정 + 오늘 등하원 */
  async function kioskTab(pane) {
    const cfg = Object.assign({}, KDEF, (await db().get(P('kiosk')).catch(() => null)) || {});
    const today = AC.ymd(new Date());
    const num = (v, a, b, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
    const f = {
      grace: el('input', { type: 'number', min: 0, max: 60, value: cfg.grace }), before: el('input', { type: 'number', min: 10, max: 240, value: cfg.before }),
      early: el('input', { type: 'checkbox', checked: cfg.early }), latePoint: el('input', { type: 'checkbox', checked: cfg.latePoint }),
      phone4: el('input', { type: 'checkbox', checked: cfg.phone4 }), camera: el('input', { type: 'checkbox', checked: cfg.camera }),
      pin: el('input', { type: 'text', inputmode: 'numeric', maxlength: 6, value: cfg.pin || '', placeholder: '비워 두면 없음', autocomplete: 'off' }), hello: el('input', { type: 'text', maxlength: 40, value: cfg.hello || '', placeholder: '오늘도 화이팅!' }),
    };
    const lateSkill = AC.list(S.skills).find((k) => k.name === '지각');
    const save = el('button', { class: 'btn btn-primary btn-sm', onclick: (e) => busy(e.currentTarget, async () => {
      if (!AC.need('students')) return;
      const v = { grace: num(f.grace.value, 0, 60, 0), before: num(f.before.value, 10, 240, 120), early: f.early.checked, latePoint: f.latePoint.checked, phone4: f.phone4.checked, camera: f.camera.checked, pin: f.pin.value.replace(/\D/g, '').slice(0, 6), hello: f.hello.value.trim().slice(0, 40) };
      await db().set(P('kiosk'), v); toast('출석체크 설정을 저장했어요', 'ok');
    }) }, '설정 저장');
    const board = el('div'), sum = el('span', { class: 'muted' });
    let chk = {};
    const drawBoard = () => {
      const studs = AC.studentList().filter((s) => AC.sessionsOn(s, today).length || chk[s.id]);
      const c = { in: 0, out: 0, wait: 0 };
      studs.forEach((s) => { const r = chk[s.id]; if (!r || !r.in) c.wait++; else if (r.out && r.out >= r.in) c.out++; else c.in++; });
      sum.textContent = `학원에 있음 ${c.in} · 하원 ${c.out} · 아직 안 옴 ${c.wait}`;
      const act = async (s, kind) => { if (!AC.need('students')) return; try { const r = await AC.kioskCheck(s.id, cfg, { force: kind, by: S.user.displayName || S.user.email || '선생님' }); toast(`${s.name} ${kind === 'in' ? '등원' : '하원'} ${hm(r.t)}`, 'ok'); if (!db().on) load(); } catch (e) { toast(e.message, 'err'); } };
      mount(board, studs.length ? el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['이름', '오늘 수업', '등원', '하원', ''].map((h) => el('th', {}, h)))),
        el('tbody', {}, studs.sort((a, b) => ((chk[b.id] && chk[b.id].in) || 0) - ((chk[a.id] && chk[a.id].in) || 0) || AC.byName(a, b)).map((s) => { const r = chk[s.id] || {}, here = r.in && !(r.out && r.out >= r.in);
          return el('tr', { class: here ? 'pk-here' : '' }, el('td', {}, AC.faceEl(s, 'sm'), ' ', el('a', { href: '#/student/' + s.id + '/attend' }, el('b', {}, s.name))),
            el('td', { class: 'faint' }, AC.sessionsOn(s, today).map((x) => `${x.c.name} ${x.s}~${x.e}`).join(', ') || '-'),
            el('td', {}, r.in ? hm(r.in) : el('span', { class: 'faint' }, '-')), el('td', {}, r.out && r.out >= (r.in || 0) ? hm(r.out) : el('span', { class: 'faint' }, '-')),
            el('td', {}, here ? el('button', { class: 'btn btn-ghost btn-xs', onclick: () => act(s, 'out') }, '하원 처리') : el('button', { class: 'btn btn-ghost btn-xs', onclick: () => act(s, 'in') }, '등원 처리'))); }))))
        : el('p', { class: 'muted' }, '오늘 수업이 있는 학생이 없어요.'));
    };
    const load = () => db().get(P('checkins/' + today)).then((v) => { chk = v || {}; drawBoard(); }).catch(() => drawBoard());
    const off = db().on ? db().on(P('checkins/' + today), (v) => { chk = v || {}; drawBoard(); }) : (load(), null);
    AC.onLeave(() => { if (typeof off === 'function') off(); });
    mount(pane,
      el('div', { class: 'grid g2 sec' },
        el('div', { class: 'card pk-card' }, el('h3', {}, 'PAL 출석체크 (입구 태블릿)'),
          el('p', { class: 'muted' }, '학원 입구 태블릿에서 아래 주소를 열어 두세요. 학생이 PAL 학생번호 · QR 학생 카드 · 전화번호 뒤 4자리로 등원 · 하원을 찍으면 반 출석부에 바로 들어가고 학부모 앱에 알림이 가요.'),
          el('div', { class: 'pk-urlrow' }, qrBox(KIOSK_URL + '&aid=' + S.aid, 'pk-qr'), el('div', { class: 'grow' }, el('code', { class: 'pk-url' }, KIOSK_URL + '&aid=' + S.aid), el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { class: 'btn btn-primary btn-sm', onclick: openKiosk }, '이 기기에서 열기 (전체 화면)'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => copy(KIOSK_URL + '&aid=' + S.aid) }, '주소 복사')))),
          el('ul', { class: 'pn-ul faint' }, el('li', {}, '태블릿은 \'학생 관리\' 권한이 있는 학원 계정으로 로그인해 두세요.'), el('li', {}, '처음 찍으면 등원, 10분이 지나 다시 찍으면 하원이에요.'), el('li', {}, 'USB · 블루투스 바코드 스캐너로 QR 카드를 읽어도 돼요.'), el('li', {}, '나갈 때는 오른쪽 아래 관리를 눌러요 (잠금 번호를 정하면 그 번호가 필요해요).'))),
        el('div', { class: 'card' }, el('h3', {}, '출석체크 설정'),
          el('div', { class: 'grid g2' }, fld('지각 기준 (수업 시작 후 몇 분까지 출석)', f.grace, '0이면 1분만 늦어도 지각'), fld('등원 인정 (수업 시작 몇 분 전부터)', f.before, '이보다 일찍 온 수업은 나중에 체크')),
          el('label', { class: 'row' }, f.early, ' 수업이 10분 넘게 남았을 때 하원하면 조퇴로 바꾸기'),
          el('label', { class: 'row' }, f.latePoint, ` 지각이면 '지각' 포인트도 주기`, lateSkill ? el('span', { class: 'faint' }, ` (${lateSkill.pts}점)`) : el('span', { class: 'faint' }, ' (포인트 항목에 \'지각\'이 없어요)')),
          el('label', { class: 'row' }, f.phone4, ' 전화번호 뒤 4자리로도 찍기'), el('label', { class: 'row' }, f.camera, ' 카메라로 QR 학생 카드 읽기'),
          el('div', { class: 'grid g2', style: 'margin-top:8px' }, fld('화면 잠금 번호 (나갈 때)', f.pin), fld('등원 인사말', f.hello)),
          el('div', { class: 'row' }, save))),
      el('div', { class: 'card sec' }, el('div', { class: 'row between' }, el('h3', {}, `오늘 등하원 · ${dayLabel(today)}`), sum), board));
  }

  /* ---------- 학생 창 > 학부모 탭 ---------- */
  AC.parentTab = async (pane, s) => {
    const st = S.students[s.id] || s;
    const noBox = el('div');
    const drawNo = () => {
      const code = (S.students[s.id] || st).palNo;
      mount(noBox, code
        ? el('div', { class: 'pt-no' }, qrBox(APP_URL + '?code=' + code, 'pt-qr'), el('div', { class: 'grow' }, el('div', { class: 'faint' }, 'PAL 학생번호'), el('div', { class: 'pt-code mono' }, fmtNo(code)),
          el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => copy(code) }, '번호 복사'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => copy(guide(Object.assign({ id: s.id }, S.students[s.id]))) }, '안내 문구 복사'), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => printCards([Object.assign({ id: s.id }, S.students[s.id])]) }, '학생 카드 인쇄')),
          el('div', { class: 'row', style: 'margin-top:6px' }, el('button', { class: 'btn btn-ghost btn-xs', onclick: (e) => busy(e.currentTarget, async () => { if (!(await confirmBox('학생번호 다시 만들기', '새 번호를 만들면 옛 번호로는 학부모 앱 · 출석체크를 쓸 수 없어요.', '다시 만들기'))) return; await issue([s.id]); drawNo(); }) }, '다시 만들기'), el('button', { class: 'btn btn-ghost btn-xs', onclick: (e) => busy(e.currentTarget, async () => { if (!(await confirmBox('학생번호 지우기', '지우면 학부모 앱에서 바로 나가져요.', '지우기', true))) return; await revoke(s.id); drawNo(); }) }, '지우기'))))
        : el('div', { class: 'pt-no' }, el('div', { class: 'grow' }, el('b', {}, '아직 PAL 학생번호가 없어요'), el('p', { class: 'faint' }, '번호를 만들면 학부모가 PAL edu 패런츠에 들어올 수 있고, 학생은 출석체크에서 이 번호로 등원 · 하원을 찍어요.')),
          el('button', { class: 'btn btn-primary', onclick: (e) => busy(e.currentTarget, async () => { await issue([s.id]); drawNo(); }) }, '학생번호 만들기')));
    };
    drawNo();
    const th = threadView(s.id, { head: false });
    AC.onLeave(th.close);
    const feed = AC.list(await db().get(P('pfeed/' + s.id)).catch(() => null)).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 12);
    const chk = (await db().get(P('checkins/' + AC.ymd(new Date()) + '/' + s.id)).catch(() => null)) || null;
    mount(pane, el('div', { class: 'sp-grid' },
      el('div', { class: 'sp-col' }, el('div', { class: 'card' }, el('h3', {}, '학부모 메시지'), th.node)),
      el('div', { class: 'sp-col' },
        el('div', { class: 'card' }, el('h3', {}, 'PAL 학생번호'), noBox),
        el('div', { class: 'card' }, el('div', { class: 'row between' }, el('h3', {}, '오늘 등하원'), AC.kioskCheck ? el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { if (!AC.need('students')) return; const cfg = Object.assign({}, KDEF, (await db().get(P('kiosk')).catch(() => null)) || {}); await AC.kioskCheck(s.id, cfg, { force: 'in', by: S.user.displayName || S.user.email || '선생님' }); AC.render(); } }, '등원 처리'), el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { if (!AC.need('students')) return; const cfg = Object.assign({}, KDEF, (await db().get(P('kiosk')).catch(() => null)) || {}); await AC.kioskCheck(s.id, cfg, { force: 'out', by: S.user.displayName || S.user.email || '선생님' }); AC.render(); } }, '하원 처리')) : null),
          el('p', {}, chk && chk.in ? `등원 ${hm(chk.in)}` + (chk.out && chk.out >= chk.in ? ` · 하원 ${hm(chk.out)}` : ' · 학원에 있어요') : el('span', { class: 'faint' }, '오늘은 아직 등원 기록이 없어요.')),
          el('h4', {}, '학부모 앱에 간 소식'), feed.length ? feed.map((x) => el('div', { class: 'list-row' }, el('span', { class: 'pf-t pf-' + x.t }, x.t === 'in' ? '등원' : x.t === 'out' ? '하원' : '공지'), el('span', { class: 'grow' }, x.text), el('span', { class: 'faint' }, AC.fmtDate(x.at)))) : el('p', { class: 'faint' }, '아직 없어요.')),
        el('div', { class: 'card' }, el('h3', {}, '학부모 앱 공개 항목'), el('p', { class: 'faint' }, '등원 · 하원 시간과 출결, 반 시간표, 숙제(반 진도표의 숙제 · 개별 진도), 포인트, 시험 점수, 메시지예요. 연락처 · 수강료 · 상담 기록 · 메모는 보이지 않아요.')))));
  };

  /* ---------- 메뉴의 새 메시지 숫자 ---------- */
  let badgeOff = null, prevUnread = null;
  AC.parentsBadge = () => {
    if (typeof badgeOff === 'function') badgeOff(); badgeOff = null; prevUnread = null;
    if (!db() || !db().on || !AC.can('students')) return;
    badgeOff = db().on(P('msgMeta'), (v) => {
      const n = Object.values(v || {}).reduce((a, m) => a + (Number(m && m.unreadA) || 0), 0);
      unread = n;
      const a = $('.nav a[data-r="parents"]');
      if (a) { let b = a.querySelector('.nav-badge'); if (!n) { if (b) b.remove(); } else { if (!b) { b = el('span', { class: 'nav-badge' }); a.appendChild(b); } b.textContent = n > 99 ? '99+' : String(n); } }
      if (prevUnread !== null && n > prevUnread && !/^#\/parents\/msgs/.test(location.hash)) toast('학부모 메시지가 왔어요 (학부모 · 출석체크 › 메시지)', 'ok');
      prevUnread = n;
    });
  };
})(window);
