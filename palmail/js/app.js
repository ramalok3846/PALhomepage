/* PAL Mail 화면 — 데이터는 모두 POST /api/palmail (lib/palmail-core.js) 로 주고받아요. 받은 메일 내용은 textContent 또는 막아 둔 iframe 으로만 보여요. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => { if (v == null || v === false) return; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'class') n.className = v; else if (k in n && typeof v !== 'string') n[k] = v; else n.setAttribute(k, v); });
    kids.flat().forEach((c) => { if (c != null && c !== false) n.append(c); }); return n;
  };
  const PATHS = {
    menu: 'M4 7h16M4 12h16M4 17h16', reload: 'M20 11a8 8 0 1 0-2 6M20 5v6h-6', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', x: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7',
    inbox: 'M4 13l3-8h10l3 8v6H4zM4 13h5l1 3h4l1-3h5', star: 'M12 4l2.5 5.2 5.5.8-4 4 1 5.6-5-2.7-5 2.7 1-5.6-4-4 5.5-.8z', sent: 'M4 12l16-8-6 16-3-6z', drafts: 'M5 19h3L19 8l-3-3L5 16z', spam: 'M12 4l9 16H3zM12 10v4M12 17v.1', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', unread: 'M4 6h16v12H4zM4 7l8 6 8-6', read: 'M4 10l8-6 8 6v9H4zM4 10l8 5 8-5', undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2', clip: 'M8 12l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l8-8', big: 'M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', archive: 'M4 5h16v4H4zM5 9v10h14V9M9 13h6', tag: 'M4 5v7l8 8 8-8-8-8H5zM8 9v.1', print: 'M7 8V4h10v4M7 17H4V9h16v8h-3M7 14h10v6H7z', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  };
  const icon = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', PATHS[n]); s.append(p); return s; };
  const icBtn = (n, label, fn, cls) => el('button', { type: 'button', class: 'ic ' + (cls || ''), 'aria-label': label, title: label, onclick: fn }, icon(n));
  const btn = (label, fn, cls) => el('button', { type: 'button', class: cls || 'ds-btn', onclick: fn }, label);
  const FOLD = [['inbox', '받은 메일'], ['star', '별표'], ['sent', '보낸 메일'], ['drafts', '임시 보관'], ['archive', '보관함'], ['spam', '스팸'], ['trash', '휴지통']];
  const S = { me: null, items: [], more: false, n: 300, folder: 'inbox', q: '', f: 'all', sel: null, picked: new Set(), open: null };
  const PREF = (() => { let p = {}; try { p = JSON.parse(localStorage.getItem('palmail_pref')) || {}; } catch (e) {} return { density: p.density === 'compact' ? 'compact' : 'roomy', undo: [0, 5, 10, 30].includes(p.undo) ? p.undo : 5, notify: p.notify === true }; })();
  const savePref = () => { try { localStorage.setItem('palmail_pref', JSON.stringify(PREF)); } catch (e) {} document.documentElement.dataset.density = PREF.density; };
  savePref();
  const fmtSize = (n) => (n < 1024 ? n + 'B' : n < 1048576 ? Math.round(n / 1024) + 'KB' : (n / 1048576).toFixed(1) + 'MB');
  const fmtDate = (t, full) => { const d = new Date(t), now = new Date(); if (full) return d.toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }); if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }); return d.getFullYear() === now.getFullYear() ? `${d.getMonth() + 1}월 ${d.getDate()}일` : d.toLocaleDateString('ko-KR'); };
  let tt = 0;
  /** 알림. act 를 주면 [글자, 함수, 시간] 버튼(실행 취소 등)이 같이 보여요 */
  const toast = (m, act) => {
    $('toastT').textContent = m; const b = $('toastB'), off = () => $('toast').classList.remove('on');
    b.hidden = !act; if (act) { b.textContent = act[0]; b.onclick = () => { off(); act[1](); }; }
    $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(off, act ? act[2] || 6000 : 3500);
  };

  const MSG = { invalid_token: '로그인이 풀렸어요. 다시 로그인해 주세요.', missing_token: '로그인이 풀렸어요. 다시 로그인해 주세요.', server_misconfigured: '이 주소에서는 메일 서버가 설정되지 않았어요.' };
  async function api(action, data) {
    let r, j = {};
    try {
      const token = await window.palAuth.getIdToken();
      r = await fetch('/api/palmail', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify({ ...data, action }) });
      j = await r.json().catch(() => ({}));
    } catch (e) { throw Object.assign(new Error('인터넷 연결을 확인해 주세요.'), { code: 'network' }); }
    if (!r.ok) throw Object.assign(new Error(j.message || MSG[j.error] || (r.status === 413 ? '메일이 너무 커요. 첨부 파일을 줄여 주세요.' : '처리하지 못했어요. 잠시 뒤 다시 해 주세요.')), { code: j.error });
    return j;
  }
  const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message); } };

  // ---------- 시작 화면 ----------
  const gate = (...kids) => { $('app').hidden = true; $('gate').hidden = false; $('gate').replaceChildren(el('div', { class: 'ds-card gate-card' }, el('img', { src: '/brand/svc/palmail.svg', alt: '', width: '48', height: '48' }), ...kids)); };
  const here = () => location.origin + '/palmail/';
  function showLogin() {
    gate(el('h1', {}, 'PAL Mail'), el('p', {}, 'PAL 아이디가 그대로 메일 주소가 돼요. PAL 계정으로 로그인해 주세요.'),
      btn('PAL 계정으로 로그인', async () => {
        try { if (!window.PalSSO) throw 0; const r = await window.PalSSO.login({ popup: true, redirect: here(), service: 'palmail' }); if (r && r.user) location.reload(); } catch (e) { if (window.PalSSO) window.PalSSO.login({ redirect: here(), service: 'palmail' }); else location.href = '/login?redirect=' + encodeURIComponent(here()) + '&service=palmail'; }
      }, 'ds-btn ds-btn--primary'),
      el('a', { class: 'ds-btn', href: '/signup?redirect=' + encodeURIComponent(here()) }, '가입하기'));
  }
  function showStart(me) {
    if (!me.id) return gate(el('h1', {}, 'PAL 아이디가 필요해요'), el('p', {}, `아이디를 만들면 "아이디@${me.domain}" 주소를 쓸 수 있어요.`), el('a', { class: 'ds-btn ds-btn--primary', href: '/account' }, '내 계정에서 아이디 만들기'), btn('만들었어요, 다시 확인', () => location.reload()));
    const ck = el('input', { type: 'checkbox' }), err = el('p', { class: 'err', role: 'alert', hidden: true });
    const go = btn('이 주소로 시작하기', async () => { go.disabled = true; err.hidden = true; try { const r = await api('open', { agree: true }); await enter(r); } catch (e) { err.textContent = e.message; err.hidden = false; go.disabled = !ck.checked; } }, 'ds-btn ds-btn--primary');
    go.disabled = true; ck.onchange = () => { go.disabled = !ck.checked; };
    gate(el('h1', {}, '내 메일 주소'), el('p', { class: 'addr-big' }, `${me.id}@${me.domain}`),
      el('ul', {}, el('li', {}, '주고받은 메일과 첨부 파일은 PAL 서버(Firebase)에 저장돼요. 종단 간 암호화는 아니에요.'), el('li', {}, '휴지통에 넣은 메일은 30일 뒤에, 탈퇴하면 메일함 전체가 지워져요.'), el('li', {}, '주소는 PAL 아이디라서, 아이디를 아는 사람은 메일을 보낼 수 있어요. 원하지 않는 사람은 차단할 수 있어요.')),
      el('label', {}, ck, '위 내용을 확인했고 PAL Mail을 시작할게요.'), err, go);
  }

  // ---------- 목록 ----------
  const inFolder = (i, f) => (f.startsWith('label:') ? !!(i.labels || {})[f.slice(6)] && i.folder !== 'trash' && i.folder !== 'spam' : f === 'star' ? i.star && i.folder !== 'trash' && i.folder !== 'spam' : i.folder === f);
  const whoOf = (i) => (i.folder === 'sent' || i.folder === 'drafts' ? '받는 사람: ' + ((i.to || []).join(', ') || '없음') : i.fromName || i.from);
  function visible() {
    const q = S.q.trim().toLowerCase();
    const f = (i) => S.f === 'all' || i.id === S.sel || S.picked.has(i.id) || (S.f === 'unread' ? !i.read : i.files > 0); // 방금 연 메일은 읽음이 돼도 목록에 남겨 둬요
    return S.items.filter((i) => inFolder(i, S.folder) && f(i) && (!q || [i.from, i.fromName, (i.to || []).join(' '), i.subject, i.snippet].join(' ').toLowerCase().includes(q)));
  }
  const labelsOf = (i) => (S.me.labels || []).filter((l) => (i.labels || {})[l.id]);
  const chips = (i) => labelsOf(i).map((l) => el('span', { class: 'tag tag' + l.color }, l.name));
  const folderName = (f) => (f.startsWith('label:') ? ((S.me.labels || []).find((l) => l.id === f.slice(6)) || {}).name || '라벨' : FOLD.find((x) => x[0] === f)[1]);
  const goFolder = (id) => { S.folder = id; S.f = 'all'; S.picked.clear(); closeRead(); menu(false); render(); };
  function renderSide() {
    $('folders').replaceChildren(...FOLD.map(([id, name]) => {
      const n = id === 'inbox' || id === 'spam' ? S.items.filter((i) => i.folder === id && !i.read).length : id === 'drafts' ? S.items.filter((i) => i.folder === id).length : 0;
      return el('button', { type: 'button', class: 'fold', 'aria-current': String(S.folder === id), onclick: () => goFolder(id) }, icon(id), el('span', {}, name), n ? el('b', {}, String(n)) : null);
    }), el('div', { class: 'side-h' }, el('span', {}, '라벨'), btn('관리', editLabels, 'link')),
    ...(S.me.labels || []).map((l) => el('button', { type: 'button', class: 'fold', 'aria-current': String(S.folder === 'label:' + l.id), onclick: () => goFolder('label:' + l.id) }, el('i', { class: 'dot tag' + l.color, 'aria-hidden': 'true' }), el('span', {}, l.name))));
    const un = S.items.filter((i) => i.folder === 'inbox' && !i.read).length;
    document.title = (un ? `(${un}) ` : '') + 'PAL Mail';
    $('myAddr').textContent = S.me.address;
    $('useBar').style.width = Math.min(100, S.me.used / S.me.limit * 100) + '%';
    $('useTxt').textContent = `${fmtSize(S.me.used)} / ${fmtSize(S.me.limit)} 사용`;
  }
  const put = (ids, patch) => S.items.forEach((i) => { if (ids.includes(i.id)) Object.assign(i, patch); });
  const mark = async (ids, data) => { for (let i = 0; i < ids.length; i += 200) await api('mark', { ids: ids.slice(i, i + 200), ...data }); };
  const act = guard(async (ids, data, msg, undo) => {
    await mark(ids, data); if (data.folder) await load(); else put(ids, data);
    ids.forEach((k) => S.picked.delete(k)); if (S.open && ids.includes(S.open.item.id)) Object.assign(S.open.item, data.folder ? {} : data); render();
    if (msg) toast(msg, undo && ['실행 취소', () => act(ids, { folder: 'inbox' }, '되돌렸어요.')]);
  });
  const wipe = guard(async (ids) => {
    if (!(await ask('완전히 지울까요?', `메일 ${ids.length}개를 지워요. 되돌릴 수 없어요.`, '완전히 지우기'))) return;
    if (W && ids.includes(W.o.draftId)) { clearTimeout(W.timer); W = null; } // 보내기를 기다리던 메일을 지우면 보내지 않아요
    for (let i = 0; i < ids.length; i += 200) await api('delete', { ids: ids.slice(i, i + 200) });
    S.picked.clear(); closeRead(); await refresh(); toast('완전히 지웠어요.');
  });
  const moveBtns = (ids, folder, done) => {
    const label = (S.me.labels || []).length && folder !== 'drafts' && folder !== 'trash' && folder !== 'spam' && icBtn('tag', '라벨', () => pickLabels(ids));
    const mv = (f, msg, undo) => async () => { await act(ids, { folder: f }, msg, undo); if (done) done(); };
    if (folder === 'trash') return [icBtn('undo', '복원', mv('inbox', '되돌렸어요.')), icBtn('trash', '완전히 지우기', () => wipe(ids))];
    if (folder === 'spam') return [icBtn('inbox', '스팸 아님', mv('inbox', '받은 메일로 옮겼어요.')), icBtn('trash', '완전히 지우기', () => wipe(ids))];
    if (folder === 'drafts') return [icBtn('trash', '지우기', () => wipe(ids))];
    return [label, folder === 'inbox' && icBtn('archive', '보관', mv('archive', '보관함으로 옮겼어요.', true)), folder === 'archive' && icBtn('inbox', '받은 메일로', mv('inbox', '받은 메일로 옮겼어요.')), folder === 'inbox' && icBtn('spam', '스팸으로 보내기', mv('spam', '스팸으로 옮겼어요.', true)), icBtn('trash', '휴지통으로 보내기', mv('trash', '휴지통으로 옮겼어요.', true))];
  };
  // 보낸 사람 동그라미: 이름 첫 글자. 색은 테마 색 네 가지 중에서 주소마다 늘 같은 걸 써요
  const nameOf = (i) => (i.folder === 'sent' || i.folder === 'drafts' ? (i.to || [])[0] || '?' : i.fromName || i.from || '?');
  const avatar = (name, key) => { let h = 0; for (const c of String(key || name)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return el('span', { class: 'av av' + (h % 4), 'aria-hidden': 'true' }, (Array.from(String(name).replace(/^[^\p{L}\p{N}]+/u, ''))[0] || '?').toUpperCase()); };
  const dayName = (t) => { const d0 = new Date(); d0.setHours(0, 0, 0, 0); const n = Math.ceil((d0 - t) / 864e5); if (n <= 0) return '오늘'; if (n === 1) return '어제'; if (n < 7) return '지난 7일'; const d = new Date(t); return d.getFullYear() === d0.getFullYear() ? d.getMonth() + 1 + '월' : d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월'; };
  const FILTERS = [['all', '전체'], ['unread', '안 읽음'], ['file', '첨부 있음']];
  function renderRow(i) {
    return el('li', { class: `row${i.read ? '' : ' un'}${S.sel === i.id ? ' sel' : ''}${S.picked.has(i.id) ? ' pick' : ''}` },
      el('label', {}, avatar(nameOf(i), i.folder === 'sent' || i.folder === 'drafts' ? nameOf(i) : i.from), el('input', { type: 'checkbox', 'data-k': 'c' + i.id, 'aria-label': '선택: ' + (i.subject || '(제목 없음)'), checked: S.picked.has(i.id), onchange: (e) => { if (e.target.checked) S.picked.add(i.id); else S.picked.delete(i.id); render(); } })),
      el('button', { type: 'button', class: 'open', 'data-k': 'o' + i.id, onclick: () => openMail(i.id) }, !i.read && el('span', { class: 'sr' }, '안 읽음. '), el('span', { class: 'l1' }, el('span', { class: 'who' }, whoOf(i)), i.files ? el('span', { class: 'clip', title: `첨부 ${i.files}개` }, icon('clip'), el('span', { class: 'sr' }, `첨부 ${i.files}개`)) : null, el('time', {}, fmtDate(i.at))), el('span', { class: 'sub' }, i.important && el('b', { class: 'imp-mark', title: '중요' }, '! '), chips(i), i.subject || '(제목 없음)'), el('span', { class: 'snip' }, i.snippet || '')),
      el('div', { class: 'quick' }, i.folder !== 'drafts' && i.folder !== 'trash' && el('span', { class: 'hov' }, icBtn('trash', i.folder === 'spam' ? '완전히 지우기' : '휴지통으로 보내기', () => (i.folder === 'spam' ? wipe([i.id]) : act([i.id], { folder: 'trash' }, '휴지통으로 옮겼어요.', true).then(() => { if (S.sel === i.id) { closeRead(); render(); } }))), icBtn(i.read ? 'unread' : 'read', i.read ? '안 읽음으로 표시' : '읽음으로 표시', () => act([i.id], { read: !i.read }))),
        i.folder !== 'drafts' && (() => { const b = icBtn('star', '별표', () => act([i.id], { star: !i.star }).then(() => { if (S.open && S.open.item.id === i.id) renderRead(S.images); }), i.star ? 'on' : ''); b.setAttribute('aria-pressed', String(!!i.star)); b.dataset.k = 's' + i.id; return b; })()));
  }
  function render() {
    renderSide();
    const rows = visible(), ids = [...S.picked];
    const all = el('input', { type: 'checkbox', 'aria-label': '모두 선택', checked: !!rows.length && rows.every((r) => S.picked.has(r.id)), onchange: (e) => { S.picked = new Set(e.target.checked ? rows.slice(0, 200).map((r) => r.id) : []); render(); } });
    const tools = [all, el('b', {}, ids.length ? `${ids.length}개 선택` : folderName(S.folder))];
    const picked = S.folder.startsWith('label:') ? 'all' : S.folder;
    if (ids.length) { if (S.folder !== 'drafts') { const un = S.items.some((r) => S.picked.has(r.id) && !r.read); tools.push(icBtn(un ? 'read' : 'unread', un ? '읽음으로 표시' : '안 읽음으로 표시', () => act(ids, { read: un }))); } tools.push(...moveBtns(ids, picked === 'all' ? 'archive-label' : picked).filter(Boolean)); }
    else if (rows.length && !S.q && (S.folder === 'trash' || S.folder === 'spam')) tools.push(btn('비우기', () => wipe(rows.map((r) => r.id)), 'link'));
    else if (S.folder === 'inbox' && !S.q && rows.some((r) => !r.read)) tools.push(btn('모두 읽음', () => { const un = rows.filter((r) => !r.read).map((r) => r.id); act(un, { read: true }, `${un.length}개를 읽음으로 표시했어요.`); }, 'link'));
    $('app').classList.toggle('picking', ids.length > 0);
    $('filters').hidden = S.folder === 'drafts';
    $('filters').replaceChildren(...FILTERS.map(([k, name]) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.f === k), onclick: () => { S.f = k; S.picked.clear(); render(); } }, name)));
    $('tools').replaceChildren(...tools);
    const note = S.me.problem || (S.folder === 'trash' ? '휴지통의 메일은 30일 뒤에 지워져요.' : '');
    $('note').replaceChildren(...(note ? [note] : S.me.external.why === 'terms' ? ['외부 메일(Gmail·네이버 등)은 약관에 동의해야 주고받을 수 있어요. ', btn('확인하고 켜기', consent, 'link')] : S.me.external.why === 'guardian' ? ['외부 메일은 보호자가 허용해야 주고받을 수 있어요. ', btn('보호자에게 요청', askGuardian, 'link')] : []));
    const top = $('rows').scrollTop, fk = $('rows').contains(document.activeElement) ? document.activeElement.dataset.k : ''; let day = '';
    $('rows').replaceChildren(...rows.flatMap((i) => { const d = dayName(i.at), head = d !== day ? el('li', { class: 'day' }, d) : null; day = d; return [head, renderRow(i)].filter(Boolean); }),
    ...(rows.length ? [] : [el('li', { class: 'empty' }, icon(S.folder.startsWith('label:') ? 'tag' : S.folder), el('b', {}, S.q ? '찾는 메일이 없어요' : S.f !== 'all' ? '해당하는 메일이 없어요' : S.folder === 'inbox' ? '받은 메일이 없어요' : '비어 있어요'), S.folder === 'inbox' && !S.q && S.f === 'all' ? el('span', {}, S.me.address + ' 로 메일을 받을 수 있어요.') : null)]),
    ...(S.more ? [el('li', { class: 'empty' }, btn('이전 메일 더 불러오기', guard(async () => { S.n = Math.min(2000, S.n + 300); await refresh(); })))] : []));
    $('rows').scrollTop = top;
    if (fk) { const f = $('rows').querySelector(`[data-k="${fk}"]`); if (f) f.focus({ preventScroll: true }); }
  }
  async function load() { const r = await api('list', { n: S.n }); S.items = r.items; S.more = r.more && S.n < 2000; }
  async function refresh() { const [me] = await Promise.all([api('status'), load()]); S.me = me; render(); }

  // ---------- 만 14세 미만: 보호자에게 요청 ----------
  const askGuardian = guard(async () => {
    const c = S.me.child;
    if (!c.guardianEmail) throw new Error('보호자 이메일이 없어요. 고객지원으로 문의해 주세요.');
    if (!(await ask('보호자에게 메일을 보낼까요?', `${c.guardianEmail} 로 아이 관리 링크를 보내요.`, '보내기'))) return;
    await window.palAuth.sendEmailLink(c.guardianEmail, `https://${location.hostname.endsWith('ramalok.kr') ? 'www.ramalok.kr' : location.host}/guardian-mail?c=${encodeURIComponent(c.uid)}`);
    toast('보호자에게 메일을 보냈어요.');
  });
  const childInfo = (c) => [el('p', {}, c.external ? '보호자가 허용한 주소: ' + (c.allow.map((x) => (x.label ? x.label + ' ' : '') + x.address).join(', ') || '아직 없어요') : '보호자 허용 전이에요.'), btn('보호자에게 자녀 보호 설정 메일 보내기', () => { $('dlg').close(); askGuardian(); })];

  // ---------- 외부 메일 약관 동의 ----------
  function consent() {
    const ck = el('input', { type: 'checkbox' });
    const go = btn('동의하고 켜기', guard(async () => { await api('agreeExternal', { agree: true, version: S.me.external.version }); d.close(); S.me = await api('status'); render(); toast('외부 메일을 켰어요.'); }), 'ds-btn ds-btn--primary');
    go.disabled = true; ck.onchange = () => { go.disabled = !ck.checked; };
    const d = dialog([el('h2', {}, '외부 메일 이용 동의'),
      el('p', {}, '보내는 메일(주소·제목·내용·첨부)은 발송 업체 Resend 를, 받는 메일은 Cloudflare 를 거쳐요. 서버가 국외에 있어 개인정보가 국외로 이전돼요.'),
      el('p', {}, '광고·스팸·피싱·사칭 메일은 보낼 수 없고, 어기면 이용이 제한돼요. 하루에 보낼 수 있는 수가 정해져 있어요. 동의하지 않아도 PAL 회원끼리는 그대로 쓸 수 있어요.'),
      el('p', {}, el('a', { href: '/palmail/terms.html', target: '_blank', rel: 'noopener' }, '외부 메일 이용 약관 전문'), ' · ', el('a', { href: '/privacy', target: '_blank', rel: 'noopener' }, '개인정보처리방침')),
      el('label', { class: 'pick-l' }, ck, '약관과 개인정보 국외 이전 내용을 확인했고 동의해요.')], [btn('나중에', () => d.close()), go]);
  }

  // ---------- 라벨 ----------
  function pickLabels(ids) {
    const d = dialog([el('h2', {}, '라벨'), ...S.me.labels.map((l) => {
      const c = el('input', { type: 'checkbox' }); c.checked = ids.every((k) => ((S.items.find((i) => i.id === k) || {}).labels || {})[l.id]);
      c.onchange = guard(async () => { await mark(ids, { label: l.id, on: c.checked }); S.items.forEach((i) => { if (!ids.includes(i.id)) return; i.labels = { ...i.labels, [l.id]: c.checked }; if (S.open && S.open.item.id === i.id) S.open.item.labels = i.labels; }); render(); if (S.open && ids.includes(S.open.item.id)) renderRead(S.images); });
      return el('label', { class: 'pick-l' }, c, el('i', { class: 'dot tag' + l.color }), l.name);
    })], [btn('라벨 관리', () => { d.close(); editLabels(); }), btn('닫기', () => d.close(), 'ds-btn ds-btn--primary')]);
  }
  function editLabels() {
    const list = el('div'), row = (l) => {
      const name = el('input', { type: 'text', maxlength: '20', 'aria-label': '라벨 이름', placeholder: '라벨 이름' }); name.value = l.name || '';
      const color = el('select', { 'aria-label': '색' }, ['보라', '초록', '주황', '빨강', '파랑', '회색'].map((t, n) => el('option', { value: String(n) }, t))); color.value = String(l.color || 0);
      const r = el('div', { class: 'label-row' }, name, color, btn('삭제', () => r.remove(), 'link')); r.data = () => ({ id: l.id, name: name.value, color: Number(color.value) }); return r;
    };
    list.append(...(S.me.labels || []).map(row));
    const d = dialog([el('h2', {}, '라벨 관리'), el('p', {}, '라벨을 지워도 메일은 남아요.'), list, btn('+ 라벨 추가', () => { if (list.children.length < 20) { list.append(row({})); list.lastChild.firstChild.focus(); } }, 'link')],
      [btn('취소', () => d.close()), btn('저장', guard(async () => { S.me.labels = (await api('labels', { labels: [...list.children].map((r) => r.data()) })).labels; if (S.folder.startsWith('label:') && !S.me.labels.some((l) => 'label:' + l.id === S.folder)) S.folder = 'inbox'; d.close(); render(); if (S.open) renderRead(S.images); toast('저장했어요.'); }), 'ds-btn ds-btn--primary')]);
  }

  // ---------- 첨부 미리보기 (그림·PDF·글) ----------
  const viewType = (a) => (/^image\/(png|jpeg|gif|webp|bmp)$/.test(a.type) ? 'img' : a.type === 'application/pdf' ? 'pdf' : /^text\//.test(a.type) || /\.(txt|md|csv|log|json)$/i.test(a.name) ? 'text' : '');
  const preview = guard(async (id, a) => {
    const kind = viewType(a), r = await api('att', { id, n: a.n }), bytes = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0));
    let url = '', node;
    if (kind === 'text') node = el('pre', { class: 'pv-text' }, new TextDecoder().decode(bytes.subarray(0, 300000))); // textContent 로만 보여요
    else { url = URL.createObjectURL(new Blob([bytes], { type: kind === 'pdf' ? 'application/pdf' : a.type })); node = kind === 'img' ? el('img', { class: 'pv-img', src: url, alt: a.name }) : el('iframe', { class: 'pv-pdf', src: url, title: a.name }); }
    const d = dialog([el('h2', {}, a.name), node], [btn('내려받기', () => saveFile(id, a)), btn('닫기', () => d.close(), 'ds-btn ds-btn--primary')]);
    d.classList.add('wide'); d.addEventListener('close', () => { d.classList.remove('wide'); if (url) URL.revokeObjectURL(url); }, { once: true });
  });

  // ---------- PAL Drive 에서 첨부 (링크) ----------
  const driveApi = async (data) => {
    const r = await fetch('/api/paldrive', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await window.palAuth.getIdToken()) }, body: JSON.stringify(data) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || 'PAL Drive 를 열지 못했어요.'); return j;
  };
  const fromDrivePick = guard(async () => {
    const r = await driveApi({ action: 'list' }), files = r.items.filter((i) => !i.dir && !i.pending && !i.trashedAt).sort((a, b) => b.at - a.at);
    const q = el('input', { type: 'search', placeholder: '파일 이름 검색', 'aria-label': '파일 이름 검색' }), list = el('div', { class: 'drive-list' });
    const d = dialog([el('h2', {}, 'PAL Drive에서 첨부'), el('p', {}, '7일 동안 열 수 있는 링크를 메일에 넣어요. 링크를 아는 사람은 누구나 받을 수 있어요.'), q, list], [btn('닫기', () => d.close())]);
    const draw = () => list.replaceChildren(...files.filter((f) => f.name.toLowerCase().includes(q.value.trim().toLowerCase())).slice(0, 50).map((f) => el('button', { type: 'button', class: 'file', onclick: guard(async () => {
      const l = await driveApi({ action: 'link', id: f.id, days: 7 }), t = $('cText');
      t.value = `${t.value.replace(/\s+$/, '')}\n\n[PAL Drive] ${f.name} (${fmtSize(f.size)})\nhttps://www.ramalok.kr/paldrive/share#${l.token}\n`;
      t.dispatchEvent(new Event('input', { bubbles: true })); d.close(); toast('링크를 넣었어요.');
    }) }, f.name + ' ', el('small', {}, fmtSize(f.size)))), ...(files.length ? [] : [el('p', {}, 'PAL Drive에 파일이 없어요.')]));
    q.oninput = draw; draw();
  });

  // ---------- 읽기 ----------
  function closeRead() { S.sel = null; S.open = null; $('app').classList.remove('reading'); $('read').replaceChildren(el('div', { class: 'empty' }, icon('unread'), el('b', {}, '읽을 메일을 골라 주세요'), el('span', { class: 'keys' }, '단축키: C 쓰기 · R 답장 · E 보관 · J/K 다음·이전 · / 검색'))); }
  /** 외부 HTML 메일: 위험한 태그를 빼고, 스크립트를 막은 iframe + CSP 안에서만 보여요. 외부 그림은 눌러야 불러와요(읽음 추적 방지). */
  function htmlFrame(html, inline, images) {
    const d = new DOMParser().parseFromString(html, 'text/html');
    d.querySelectorAll('script,meta,base,link,iframe,frame,object,embed,form,input,button,textarea,select,svg,math,template').forEach((n) => { if (n.tagName === 'FORM') n.replaceWith(...n.childNodes); else n.remove(); });
    d.querySelectorAll('*').forEach((n) => { [...n.attributes].forEach((a) => { if (/^on/i.test(a.name)) n.removeAttribute(a.name); }); });
    d.querySelectorAll('a[href],area[href]').forEach((a) => { if (/^(https?:|mailto:)/i.test(a.getAttribute('href').trim())) { a.target = '_blank'; a.rel = 'noopener noreferrer nofollow'; } else a.removeAttribute('href'); });
    d.querySelectorAll('img[src]').forEach((i) => { const m = /^cid:(.+)$/i.exec(i.getAttribute('src').trim()); if (m) { let k = m[1]; try { k = decodeURIComponent(k); } catch (e) {} if (inline[k]) i.src = inline[k]; else i.removeAttribute('src'); } });
    const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data:${images ? ' https:' : ''}`;
    const f = el('iframe', { class: 'mailframe', title: '메일 본문', sandbox: 'allow-same-origin allow-popups allow-popups-to-escape-sandbox', referrerpolicy: 'no-referrer' }); // allow-scripts 는 절대 넣지 않아요
    f.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><style>body{margin:0;padding:12px;font:15px/1.6 sans-serif;color:#1e1b3a;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style>${d.head.innerHTML}${d.body.outerHTML}`;
    f.onload = () => { const b = f.contentDocument.body; const fit = () => { f.style.height = '0'; f.style.height = Math.min(20000, f.contentDocument.documentElement.scrollHeight + 4) + 'px'; }; fit(); b.querySelectorAll('img').forEach((i) => i.addEventListener('load', fit)); };
    return f;
  }
  const saveFile = guard(async (id, a) => {
    const r = await api('att', { id, n: a.n }), bin = atob(r.data), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u], { type: 'application/octet-stream' })); const l = el('a', { href: url, download: a.name }); document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
  const openMail = guard(async (id) => {
    S.sel = id; render();
    const r = await api('get', { id });
    if (S.sel !== id) return;
    put([id], { read: true });
    if (r.item.folder === 'drafts') { S.sel = null; render(); return compose({ draftId: id, replyId: r.body.references, to: r.body.to.join(', '), cc: r.body.cc.join(', '), subject: r.item.subject, text: r.body.text, important: r.item.important, individual: r.item.individual }); }
    S.open = r; render(); renderRead(false);
  });
  /** 글 메일: 주소(http)는 눌러서 열 수 있게, 아래쪽 인용문은 접어서 보여요. 모두 textContent 라서 태그는 실행되지 않아요. */
  function linkify(text) {
    const out = []; let at = 0;
    for (const m of text.matchAll(/https?:\/\/[^\s<>"']+/g)) { const u = m[0].replace(/[).,!?;:\]]+$/, ''); out.push(text.slice(at, m.index), el('a', { href: u, target: '_blank', rel: 'noopener noreferrer nofollow' }, u)); at = m.index + u.length; }
    out.push(text.slice(at)); return out;
  }
  function textBody(text) {
    const lines = text.split('\n'); let k = lines.length;
    while (k > 0 && /^(>|\s*$)/.test(lines[k - 1])) k--;
    if (!lines.slice(k).some((l) => l.startsWith('>'))) k = lines.length;
    else if (k > 0 && /<[^<>\s]+@[^<>\s]+>.*:$/.test(lines[k - 1])) k--;
    const head = lines.slice(0, k).join('\n').trimEnd(), tail = lines.slice(k).join('\n').trim();
    return el('div', { class: 'txt' }, linkify(head || (tail ? '' : '(내용 없음)')), tail ? el('details', {}, el('summary', {}, '이전 내용 보기'), el('div', {}, linkify(tail))) : null);
  }
  /** 목록에서 다음(1)·이전(-1) 메일 */
  const step = (d) => { const r = visible(), n = r.findIndex((i) => i.id === S.sel), t = r[n < 0 ? 0 : n + d]; if (t && t.folder !== 'drafts') openMail(t.id); };
  function renderRead(images) {
    S.images = images;
    const { item: i, body: b, inline } = S.open, mine = i.from === S.me.address || S.me.addresses.includes(i.from), blocked = S.me.blocked.includes(i.from);
    const star = icBtn('star', '별표', async () => { await act([i.id], { star: !i.star }); star.classList.toggle('on', i.star); star.setAttribute('aria-pressed', String(i.star)); }, i.star ? 'on' : ''); star.setAttribute('aria-pressed', String(i.star));
    const remote = !!b.html && /<img[^>]+src\s*=\s*["']?\s*https?:|url\(\s*["']?https?:|background\s*=\s*["']?https?:/i.test(b.html);
    const notes = [];
    if (b.warn) notes.push(el('div', { class: 'ds-note ds-note--danger' }, b.warn === 'forged' ? 'PAL 회원 주소를 흉내 낸 외부 메일이에요. 링크나 첨부 파일을 열지 마세요.' : '보낸 사람 주소가 진짜인지 확인되지 않은 메일이에요. 링크나 첨부 파일을 조심하세요.'));
    if (remote && !images) notes.push(el('div', { class: 'ds-note' }, '외부 그림을 막아 뒀어요. 그림을 불러오면 보낸 사람이 읽었는지 알 수 있어요. ', btn('그림 보기', () => renderRead(true), 'link')));
    if (b.skipped.length) notes.push(el('div', { class: 'ds-note ds-note--warn' }, '너무 커서 저장하지 못한 첨부 파일이 있어요: ' + b.skipped.join(', ')));
    const files = b.atts.filter((a) => !a.cid || !b.html);
    $('read').replaceChildren(
      el('div', { class: 'read-t' }, icBtn('back', '목록으로', () => { closeRead(); render(); }, 'only-n'), ...moveBtns([i.id], i.folder, () => { closeRead(); render(); }).filter(Boolean), icBtn('unread', '안 읽음으로 표시', async () => { await act([i.id], { read: false }); closeRead(); render(); }), star, icBtn('print', '인쇄', () => window.print(), 'only-d'), el('span', { class: 'sp' }), icBtn('up', '이전 메일', () => step(-1)), icBtn('down', '다음 메일', () => step(1))),
      el('article', { class: 'read-b' }, el('h1', {}, i.important && el('span', { class: 'imp-mark', title: '중요' }, '! '), i.subject || '(제목 없음)'), labelsOf(i).length ? el('div', { class: 'tags' }, chips(i)) : null,
        el('div', { class: 'meta' }, avatar(i.fromName || i.from, i.from), el('div', {}, el('b', {}, i.fromName || i.from), ` <${i.from}>`, el('br'), (b.individual && i.folder === 'sent' ? '받는 사람(개별 발송): ' : '받는 사람: ') + (b.to.join(', ') || '표시 안 됨'), ...(b.cc.length ? [el('br'), '참조: ' + b.cc.join(', ')] : []), ...(b.replyTo && b.replyTo !== i.from ? [el('br'), '답장 받을 주소: ' + b.replyTo] : [])), el('time', {}, fmtDate(i.at, true))),
        ...notes, b.html ? htmlFrame(b.html, inline, images) : textBody(b.text || ''),
        el('div', { class: 'files' }, files.map((a) => el('span', { class: 'att' }, el('button', { type: 'button', class: 'file', title: '내려받기', onclick: () => saveFile(i.id, a) }, icon('clip'), a.name + ' ', el('small', {}, fmtSize(a.size))), viewType(a) && icBtn('eye', a.name + ' 미리보기', () => preview(i.id, a))))),
        el('div', { class: 'read-f' }, btn('답장', () => reply(false), 'ds-btn ds-btn--primary'), b.to.length + b.cc.length > 1 && btn('모두에게 답장', () => reply(true)), btn('전달', forward),
          !mine && btn(blocked ? '차단 풀기' : '보낸 사람 차단', guard(async () => { if (!blocked && !(await ask('차단할까요?', `${i.from} 이 보내는 메일은 앞으로 스팸으로 가요.`, '차단'))) return; await api('block', { address: i.from, on: !blocked }); S.me = await api('status'); toast(blocked ? '차단을 풀었어요.' : '차단했어요.'); renderRead(images); })))));
    $('app').classList.add('reading'); $('read').scrollTop = 0;
  }
  const quote = () => { const { item: i, body: b } = S.open; return `\n\n${fmtDate(i.at, true)}, ${i.fromName || ''} <${i.from}>:\n` + (b.text || '').slice(0, 20000).split('\n').map((l) => '> ' + l).join('\n'); };
  const sig = () => (S.me.signature ? '\n\n' + S.me.signature : '');
  const pre = (p, s) => (new RegExp('^' + p + ':', 'i').test(s) ? s : p + ': ' + s);
  function reply(all) {
    const { item: i, body: b } = S.open, own = S.me.addresses, mine = own.includes(i.from);
    const to = mine ? b.to : [b.replyTo || i.from], cc = all ? [...(mine ? [] : b.to), ...b.cc].filter((a) => !own.includes(a) && !to.includes(a)) : [];
    compose({ title: '답장', replyId: i.id, to: to.join(', '), cc: cc.join(', '), subject: pre('Re', i.subject), text: sig() + quote(), focus: 'cText' });
  }
  const forward = guard(async () => {
    const { item: i, body: b } = S.open, files = []; let sum = 0, left = 0;
    for (const a of b.atts.filter((x) => !x.cid || !b.html)) { if (sum + a.size > 2 * 1048576 || files.length >= 5) { left++; continue; } sum += a.size; files.push({ name: a.name, type: a.type, size: a.size, data: (await api('att', { id: i.id, n: a.n })).data }); }
    compose({ title: '전달', subject: pre('Fwd', i.subject), text: sig() + quote(), files }); if (left) toast(`첨부 파일 ${left}개는 한도(2MB, 5개)를 넘어 빠졌어요.`);
  });

  // ---------- 쓰기 ----------
  const C = { draftId: '', replyId: '', files: [], dirty: false, timer: 0, saving: null, sending: false, seq: 0 };
  const impOn = () => $('cImp').getAttribute('aria-pressed') === 'true';
  const fields = () => ({ to: $('cTo').value, cc: $('cCc').value, subject: $('cSub').value, text: $('cText').value, important: impOn(), individual: $('cEach').checked });
  // 주소 추천: 주고받은 메일에 나온 사람들 (최근 순)
  function contacts() {
    const m = new Map(), own = S.me.addresses, add = (a, n) => { if (a && a.includes('@') && !own.includes(a) && !/^(no-?reply|mailer-daemon|palmail)@/i.test(a) && (!m.has(a) || (!m.get(a) && n))) m.set(a, n || ''); };
    S.items.forEach((i) => { if (i.folder === 'spam' || i.folder === 'trash') return; if (i.folder === 'inbox') add(i.from, i.fromName); if (i.folder === 'sent') (i.to || []).forEach((a) => add(a)); });
    return [...m];
  }
  const G = { input: null, list: [], n: -1 };
  const sugOff = () => { $('cSug').hidden = true; G.list = []; G.n = -1; [$('cTo'), $('cCc')].forEach((x) => { x.setAttribute('aria-expanded', 'false'); x.removeAttribute('aria-activedescendant'); }); };
  const sugPick = (a) => { const i = G.input, p = i.value.split(','); p[p.length - 1] = (p.length > 1 ? ' ' : '') + a; i.value = p.join(',') + ', '; sugOff(); i.focus(); i.dispatchEvent(new Event('input', { bubbles: true })); };
  function sugDraw() {
    $('cSug').replaceChildren(...G.list.map(([a, n], k) => el('li', { role: 'option', id: 'sug' + k, 'aria-selected': String(k === G.n), onmousedown: (e) => { e.preventDefault(); sugPick(a); } }, avatar(n || a, a), el('span', {}, el('b', {}, n || a.split('@')[0]), el('small', {}, a)))));
    if (G.n >= 0) G.input.setAttribute('aria-activedescendant', 'sug' + G.n); else G.input.removeAttribute('aria-activedescendant');
  }
  function sugFind(input) {
    const parts = input.value.split(',').map((x) => x.trim().toLowerCase()), q = parts.pop(); G.input = input; G.n = -1;
    G.list = q ? contacts().filter(([a, n]) => !parts.includes(a) && a !== q && (a.includes(q) || n.toLowerCase().includes(q))).slice(0, 6) : [];
    if (!G.list.length) return sugOff();
    $('cSug').style.top = input.closest('.f').offsetTop + input.closest('.f').offsetHeight + 'px'; $('cSug').hidden = false; input.setAttribute('aria-expanded', 'true'); sugDraw();
  }
  const ccShow = (on) => { $('cCcRow').hidden = !on; $('cCcOn').hidden = on; };
  async function addFiles(list) {
    for (const f of list) { if (C.files.length >= 5 || C.files.reduce((a, x) => a + x.size, 0) + f.size > 2 * 1048576) { toast('첨부는 5개, 모두 합쳐 2MB까지예요.'); break; } if (!f.size) { toast('빈 파일은 보낼 수 없어요.'); continue; } try { C.files.push({ name: f.name, type: f.type, size: f.size, data: await readB64(f) }); } catch (x) { toast('파일을 읽지 못했어요.'); } }
    renderFiles();
  }

  // 보내기 취소: 임시 보관에 먼저 저장하고 5초 뒤에 보내요. 화면을 떠나면 기다리지 않고 바로 보내요.
  let W = null; // { data, o, timer }
  async function flush() {
    if (!W) return; const w = W; W = null; clearTimeout(w.timer);
    try { const r = await api('send', w.data); toast(r.failed.length ? '일부에게 전달하지 못했어요: ' + r.failed.join(', ') : '보냈어요.'); }
    catch (x) { if (x.code === 'terms_required') consent(); if ($('comp').hidden) { await compose({ ...w.o, error: x.message }); } else toast('보내지 못했어요: ' + x.message + ' 쓴 글은 임시 보관에 있어요.'); }
    refresh().catch(() => {});
  }
  const unsend = () => { if (!W) return; const w = W; W = null; clearTimeout(w.timer); toast('보내기를 취소했어요.'); compose(w.o); };

  async function compose(o) {
    if (C.sending) return;
    if (W && o.draftId && o.draftId === W.o.draftId) { if (!o.error) return unsend(); }
    if (!$('comp').hidden && !(await closeComp())) return;
    menu(false); C.seq++;
    Object.assign(C, { draftId: o.draftId || '', replyId: o.replyId || '', files: o.files || [], dirty: false });
    $('cTitle').textContent = o.title || '새 메일'; $('cSaved').textContent = ''; $('cErr').hidden = true;
    $('cImp').setAttribute('aria-pressed', String(!!o.important)); $('cEach').checked = !!o.individual;
    $('cTo').value = o.to || ''; $('cCc').value = o.cc || ''; $('cSub').value = o.subject || ''; $('cText').value = o.text === undefined ? sig() : o.text;
    sugOff(); ccShow(!!$('cCc').value); renderFiles(); $('comp').hidden = false;
    if (o.error) { C.dirty = true; $('cErr').textContent = o.error; $('cErr').hidden = false; }
    const f = $(o.focus || 'cTo'); f.focus(); if (f === $('cText')) { f.setSelectionRange(0, 0); f.scrollTop = 0; }
  }
  function renderFiles() { $('cFiles').replaceChildren(...C.files.map((f, n) => el('button', { type: 'button', class: 'file', 'aria-label': f.name + ' 첨부 빼기', onclick: () => { C.files.splice(n, 1); renderFiles(); } }, f.name + ' ', el('small', {}, fmtSize(f.size) + ' · 빼기')))); }
  /** 임시 저장 (한 번에 하나씩). 첨부 파일은 저장하지 않아요. */
  function saveDraft() {
    clearTimeout(C.timer);
    const seq = C.seq, prev = C.saving || Promise.resolve();
    const run = prev.catch(() => {}).then(async () => {
      if (!C.dirty || seq !== C.seq) return;
      C.dirty = false;
      try { const r = await api('draft', { ...fields(), id: C.draftId || undefined, replyId: C.replyId }); if (seq === C.seq) { C.draftId = r.id; $('cSaved').textContent = '임시 저장됨' + (C.files.length ? ' (첨부 제외)' : ''); } }
      catch (e) { C.dirty = true; $('cSaved').textContent = '임시 저장 실패'; throw e; }
    });
    C.saving = run; return run;
  }
  async function closeComp() {
    if (C.sending) return false;
    if (C.files.length && !(await ask('첨부 파일은 저장되지 않아요', '글은 임시 보관함에 저장하고, 첨부 파일은 다시 넣어야 해요.', '닫기'))) return false;
    try { await saveDraft(); } catch (e) { if (!(await ask('저장하지 못했어요', e.message + ' 닫으면 쓰던 내용이 사라져요.', '그래도 닫기'))) return false; }
    $('comp').hidden = true; C.dirty = false; C.seq++; refresh().catch(() => {}); return true;
  }
  const readB64 = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(f); });

  // ---------- 창 ----------
  function dialog(kids, acts) { const d = $('dlg'); d.replaceChildren(...kids, el('div', { class: 'dlg-f' }, acts)); if (!d.open) d.showModal(); return d; }
  const ask = (title, text, yes) => new Promise((res) => { let ok = false; const d = dialog([el('h2', {}, title), el('p', {}, text)], [btn('취소', () => d.close()), btn(yes, () => { ok = true; d.close(); }, 'ds-btn ds-btn--primary')]); d.addEventListener('close', () => res(ok), { once: true }); });
  function settings() {
    const me = S.me, ta = el('textarea', { maxlength: '1000', 'aria-label': '서명' }); ta.value = me.signature;
    const ext = me.external, why = { guardian: '보호자가 허용하면 쓸 수 있어요.', terms: '약관에 동의하면 쓸 수 있어요.', minor: '만 14세 미만 회원은 PAL 회원끼리만 주고받을 수 있어요.', off: '아직 준비 중이에요. 지금은 PAL 회원끼리 주고받을 수 있어요.', unverified: '내 계정에서 이메일 인증을 하면 쓸 수 있어요.' };
    const bl = me.blocked.map((a) => { const r = el('div', { class: 'bl' }, a, btn('풀기', guard(async () => { await api('block', { address: a, on: false }); me.blocked = me.blocked.filter((x) => x !== a); r.remove(); }), 'link')); return r; });
    const d = dialog([el('h2', {}, '설정'), el('h3', {}, '내 주소'), el('p', {}, me.addresses.join(', ')), el('p', {}, '내 계정에서 아이디를 바꾸면 새 주소가 생기고, 예전 주소로 온 메일도 계속 받아요.'),
      el('h3', {}, '외부 메일'), el('p', {}, '보내기: ' + (ext.send ? '쓸 수 있어요.' : why[ext.why])), el('p', {}, '받기: ' + (ext.receive ? '쓸 수 있어요.' : ext.why === 'guardian' || ext.why === 'terms' ? why[ext.why] : why.off)),
      ...(me.child ? childInfo(me.child) : []),
      ext.why === 'terms' && btn('약관 확인하고 켜기', () => { d.close(); consent(); }),
      el('p', {}, `하루 발송 한도: PAL 회원 ${me.limits.intDay}명 · 외부 ${me.limits.extDay}명`),
      me.admin && el('p', {}, el('a', { href: 'https://drive.ramalok.kr/admin' }, '관리자 설정')),
      el('h3', {}, '서명'), ta, el('h3', {}, '화면'),
      el('label', { class: 'set-l' }, '목록 간격', el('select', { onchange: (e) => { PREF.density = e.target.value; savePref(); } }, [['roomy', '넓게'], ['compact', '좁게']].map(([v, t]) => el('option', { value: v, selected: PREF.density === v ? 'selected' : null }, t)))),
      el('label', { class: 'set-l' }, '보내기 취소 시간', el('select', { onchange: (e) => { PREF.undo = Number(e.target.value); savePref(); } }, [0, 5, 10, 30].map((n) => el('option', { value: String(n), selected: PREF.undo === n ? 'selected' : null }, n ? n + '초' : '바로 보내기')))),
      'Notification' in window && el('label', { class: 'set-l' }, '새 메일 알림 (이 기기)', el('input', { type: 'checkbox', checked: PREF.notify && Notification.permission === 'granted' ? 'checked' : null, onchange: async (e) => { PREF.notify = e.target.checked && (await Notification.requestPermission()) === 'granted'; e.target.checked = PREF.notify; savePref(); if (!PREF.notify && Notification.permission === 'denied') toast('브라우저 설정에서 알림을 허용해 주세요.'); } })),
      ...(bl.length ? [el('h3', {}, '차단한 주소'), ...bl] : [])],
    [btn('로그아웃', async () => { d.close(); if (!$('comp').hidden && !(await closeComp())) return; await flush(); try { await window.PalSSO.logout({ page: true, redirect: here(), service: 'palmail' }); } catch (e) { location.href = '/logout'; } }), btn('닫기', () => d.close()), btn('저장', guard(async () => { await api('settings', { signature: ta.value }); me.signature = ta.value; d.close(); toast('저장했어요.'); }), 'ds-btn ds-btn--primary')]);
  }
  const menu = (on) => { $('app').classList.toggle('menu', on); $('btnMenu').setAttribute('aria-expanded', String(on)); };

  function wire() {
    $('btnMenu').append(icon('menu')); $('btnReload').append(icon('reload')); $('btnSet').append(icon('gear')); $('cClose').append(icon('x'));
    $('btnMenu').onclick = (e) => { e.stopPropagation(); menu(!$('app').classList.contains('menu')); };
    $('app').addEventListener('click', (e) => { if ($('app').classList.contains('menu') && !$('side').contains(e.target)) menu(false); });
    $('btnReload').onclick = guard(async () => { await refresh(); toast('새로 확인했어요.'); });
    $('btnWriteM').prepend(icon('drafts')); $('cBig').append(icon('big'));
    $('cBig').onclick = () => { const on = $('comp').classList.toggle('big'); $('cBig').setAttribute('aria-pressed', String(on)); };
    $('cImp').onclick = () => { $('cImp').setAttribute('aria-pressed', String(!impOn())); $('cImp').dispatchEvent(new Event('input', { bubbles: true })); };
    $('cCcOn').onclick = () => { ccShow(true); $('cCc').focus(); };
    [$('cTo'), $('cCc')].forEach((x) => {
      Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-controls': 'cSug', 'aria-expanded': 'false' }).forEach(([k, v]) => x.setAttribute(k, v));
      x.addEventListener('input', () => sugFind(x)); x.addEventListener('blur', sugOff);
      x.addEventListener('keydown', (e) => { if (!G.list.length || e.isComposing) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); G.n = (G.n + (e.key === 'ArrowDown' ? 1 : -1) + G.list.length) % G.list.length; sugDraw(); } else if (e.key === 'Enter' || (e.key === 'Tab' && G.n >= 0)) { e.preventDefault(); sugPick(G.list[Math.max(0, G.n)][0]); } else if (e.key === 'Escape') { e.stopPropagation(); sugOff(); } });
    });
    const comp = $('comp'), hasFile = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    comp.addEventListener('dragover', (e) => { if (hasFile(e)) { e.preventDefault(); comp.classList.add('drop'); } });
    comp.addEventListener('dragleave', (e) => { if (!comp.contains(e.relatedTarget)) comp.classList.remove('drop'); });
    comp.addEventListener('drop', (e) => { comp.classList.remove('drop'); if (hasFile(e)) { e.preventDefault(); addFiles([...e.dataTransfer.files]); } });
    $('cText').addEventListener('paste', (e) => { const l = [...e.clipboardData.files]; if (l.length && !e.clipboardData.getData('text/plain')) { e.preventDefault(); addFiles(l); } });
    document.addEventListener('keydown', (e) => {
      if ($('dlg').open || e.isComposing) return;
      const inComp = comp.contains(e.target);
      if (inComp && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); return comp.requestSubmit(); }
      if (e.key === 'Escape') { if (inComp) return closeComp(); if (e.target === $('q')) { $('q').value = S.q = ''; $('q').blur(); return render(); } if (S.open) { closeRead(); render(); } return; }
      if (e.ctrlKey || e.metaKey || e.altKey || inComp || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'checkbox') return;
      const k = { c: () => compose({}), '/': () => $('q').focus(), j: () => step(1), k: () => step(-1), r: () => S.open && reply(false), e: () => { const i = S.items.find((x) => x.id === S.sel); if (i && i.folder === 'inbox') act([i.id], { folder: 'archive' }, '보관함으로 옮겼어요.', true).then(() => { closeRead(); render(); }); } }[e.key.toLowerCase()];
      if (k) { e.preventDefault(); k(); }
    });
    $('btnSet').onclick = settings; $('btnWrite').onclick = $('btnWriteM').onclick = () => compose({});
    $('q').oninput = (e) => { S.q = e.target.value; S.picked.clear(); render(); };
    $('cClose').onclick = closeComp; $('cAtt').onclick = () => $('cFile').click(); $('cDrive').onclick = fromDrivePick;
    $('cFile').onchange = async (e) => {
      const list = [...e.target.files]; e.target.value = ''; await addFiles(list);
    };
    $('comp').addEventListener('input', (e) => { if (e.target === $('cFile')) return; C.dirty = true; $('cSaved').textContent = ''; clearTimeout(C.timer); C.timer = setTimeout(() => { if (!C.sending) saveDraft().catch(() => {}); }, 4000); });
    $('cDel').onclick = guard(async () => { if (!(await ask('쓰던 메일을 지울까요?', '되돌릴 수 없어요.', '지우기'))) return; clearTimeout(C.timer); C.dirty = false; C.sending = true; try { if (C.saving) await C.saving.catch(() => {}); if (C.draftId) await api('delete', { ids: [C.draftId] }); $('comp').hidden = true; C.seq++; } finally { C.sending = false; } await refresh(); });
    $('comp').onsubmit = async (e) => {
      e.preventDefault(); if (C.sending) return;
      C.sending = true; clearTimeout(C.timer); $('cSend').disabled = true; $('cSend').textContent = '준비 중…'; $('cErr').hidden = true;
      try {
        if (C.saving) await C.saving.catch(() => {});
        const f = fields();
        if (!f.to.trim()) throw new Error('받는 사람을 적어 주세요.');
        if (!f.text.trim() && !C.files.length) throw new Error('내용을 적어 주세요.');
        await flush(); C.dirty = true; await saveDraft();
        const o = { ...f, title: $('cTitle').textContent, replyId: C.replyId, draftId: C.draftId, files: C.files, focus: 'cText' };
        W = { o, data: { ...f, files: C.files.map(({ name, type, data }) => ({ name, type, data })), replyId: C.replyId || undefined, draftId: C.draftId || undefined }, timer: setTimeout(flush, PREF.undo * 1000) };
        $('comp').hidden = true; C.dirty = false; C.seq++; toast('메일을 보내는 중이에요.', PREF.undo ? ['보내기 취소', unsend, PREF.undo * 1000] : null);
        refresh().catch(() => {});
      } catch (x) { C.dirty = true; $('cErr').textContent = x.message; $('cErr').hidden = false; }
      finally { C.sending = false; $('cSend').disabled = false; $('cSend').textContent = '보내기'; }
    };
    window.addEventListener('beforeunload', (e) => { if (W || (!$('comp').hidden && (C.dirty || C.files.length))) { flush(); e.preventDefault(); } });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    const poll = () => { if ((document.visibilityState === 'visible' || PREF.notify) && !S.picked.size) { const had = new Set(S.items.map((i) => i.id)); load().then(() => { render(); const n = S.items.filter((i) => i.folder === 'inbox' && !i.read && !had.has(i.id)).length; if (n) { toast(`새 메일 ${n}개가 왔어요.`); if (PREF.notify && window.Notification && Notification.permission === 'granted') try { new Notification('PAL Mail', { body: `새 메일 ${n}개가 왔어요.`, icon: '/brand/svc/palmail-180.png', tag: 'palmail' }); } catch (e) {} } }).catch(() => {}); } };
    let last = Date.now(); setInterval(() => { last = Date.now(); poll(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 20000) { last = Date.now(); poll(); } });
  }
  async function enter(me) { S.me = me; await load(); $('gate').hidden = true; $('app').hidden = false; wire(); closeRead(); render(); }

  /** PAL Drive 의 "PAL Mail로 보내기": 링크를 넣은 새 메일을 열어요. 받는 사람은 비워 두고, 보내기는 직접 눌러야 해요 */
  function fromDrive() {
    const p = new URLSearchParams(location.hash.slice(1)), t = p.get('drive') || '';
    if (!/^[a-f0-9]{32}$/.test(t)) return;
    history.replaceState(null, '', location.pathname);
    const name = (p.get('name') || '파일').replace(/[\u0000-\u001f]+/g, ' ').slice(0, 120);
    compose({ subject: `[PAL Drive] ${name}`, text: `${name}\n${location.origin}/paldrive/share.html#${t}\n${sig()}` });
  }

  async function boot() {
    const ok = window.palAuth || await new Promise((res) => { window.addEventListener('pal-firebase-ready', () => res(true), { once: true }); setTimeout(() => res(!!window.palAuth), 8000); });
    if (!ok) return gate(el('h1', {}, '연결하지 못했어요'), el('p', {}, '인터넷 연결을 확인한 뒤 다시 열어 주세요.'), btn('다시 열기', () => location.reload(), 'ds-btn ds-btn--primary'));
    let user = await new Promise((res) => { let d = false; window.palAuth.onAuthStateChanged((u) => { if (!d) { d = true; res(u); } }); setTimeout(() => { if (!d) { d = true; res(null); } }, 6000); });
    if (!user) user = await new Promise((res) => { window.addEventListener('pal-sso-signed-in', () => res(window.palAuth.currentUser()), { once: true }); setTimeout(() => res(window.palAuth.currentUser()), location.hostname === 'mail.ramalok.kr' ? 8000 : 1800); });
    if (!user) { window.addEventListener('pal-sso-signed-in', () => location.reload(), { once: true }); return showLogin(); }
    const uid = user.uid; window.palAuth.onAuthStateChanged((u) => { if (!u || u.uid !== uid) location.reload(); });
    try { const me = await api('status'); if (me.active) { await enter(me); fromDrive(); } else showStart(me); }
    catch (e) { gate(el('h1', {}, '메일함을 열지 못했어요'), el('p', {}, e.message), btn('다시 시도', () => location.reload(), 'ds-btn ds-btn--primary'), el('a', { class: 'ds-btn', href: '/' }, 'PAL 홈으로')); }
  }
  boot();
})();
