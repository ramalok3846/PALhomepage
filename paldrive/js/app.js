/* PAL Drive 화면 — 목록은 POST /api/paldrive (lib/paldrive-core.js), 파일 내용은 서명 링크로 저장소와 직접 주고받아요. 이름은 textContent 로만 보여요. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => { if (v == null || v === false) return; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'class') n.className = v; else n.setAttribute(k, v); });
    kids.flat().forEach((c) => { if (c != null && c !== false) n.append(c); }); return n;
  };
  const icon = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); return s; };
  const FOLDER = 'M3 6h6l2 3h10v10H3z', FILE = 'M6 3h8l4 4v14H6zM14 3v4h4';
  const ICONS = { dir: FOLDER, image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', video: 'M4 5h16v14H4zM10 9l5 3-5 3z', audio: 'M9 18V6l10-2v12M9 18a3 2 0 1 1-3-2 3 2 0 0 1 3 2zM19 16a3 2 0 1 1-3-2 3 2 0 0 1 3 2z', pdf: FILE, doc: FILE + 'M9 12h6M9 16h6', text: FILE + 'M9 12h6M9 16h6', zip: FILE + 'M10 6h2M10 9h2M10 12h2M10 15h2', file: FILE };
  const SHEET = ['xlsx', 'xlsm', 'xltx', 'ods', 'csv', 'tsv', 'xls'], SLIDE = ['pptx', 'pptm', 'ppsx', 'potx', 'odp', 'ppt'], HWP = ['hwp', 'hwpx'];
  const kindOf = (i) => { const e = extOf(i.name); return i.dir ? 'dir' : SHEET.includes(e) ? 'sheet' : SLIDE.includes(e) ? 'slide' : HWP.includes(e) ? 'hwp' : i.view || 'file'; };
  const extOf = (n) => { const k = n.lastIndexOf('.'); return k < 0 ? '' : n.slice(k + 1).toLowerCase(); };
  const fileIcon = (i) => { const k = kindOf(i); return el('span', { class: 'fi fi-' + k }, icon(ICONS[k] || (k === 'file' ? FILE : ICONS.doc))); };
  /** 메뉴. PC 에서는 누른 곳(at = { x, y }) 옆에, 휴대폰에서는 아래에서 올라와요 */
  function menu(title, list, at) {
    const d = $('menu'), near = at && window.matchMedia('(min-width: 721px)').matches;
    d.replaceChildren(title ? el('b', {}, title) : '', ...list.filter(Boolean).map(([label, fn, cls]) => el('button', { type: 'button', class: cls, onclick: () => { d.close(); fn(); } }, label)));
    d.onclick = (e) => { if (e.target === d) d.close(); }; d.oncontextmenu = (e) => { if (e.target === d) { e.preventDefault(); d.close(); } };
    d.classList.toggle('near', !!near); d.style.left = d.style.top = ''; d.showModal();
    if (near) { const b = d.getBoundingClientRect(); d.style.left = Math.max(8, Math.min(at.x, innerWidth - b.width - 8)) + 'px'; d.style.top = Math.max(8, Math.min(at.y, innerHeight - b.height - 8)) + 'px'; }
  }
  const under = (e) => { const b = e.currentTarget.getBoundingClientRect(); return { x: b.left, y: b.bottom + 4 }; };
  const S = { items: [], used: 0, limit: 0, fileLimit: 0, trashDays: 30, dir: '', trash: false, shared: false, recent: false, mode: 'list', inbox: [], q: '', block: [], warn: [], sort: 'name', features: {}, linkMaxDays: 30 };
  const fmtSize = (n) => (n < 1024 ? n + 'B' : n < 1048576 ? Math.round(n / 1024) + 'KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + 'MB' : (n / 1073741824).toFixed(2) + 'GB');
  let tt = 0;
  const toast = (m) => { $('toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => { $('toast').textContent = ''; }, 4000); };

  const MSG = { invalid_token: '로그인이 풀렸어요. 다시 로그인해 주세요.', missing_token: '로그인이 풀렸어요. 다시 로그인해 주세요.', server_misconfigured: '이 주소에서는 드라이브 서버가 설정되지 않았어요.' };
  async function api(action, data) {
    let r, j = {};
    try {
      const token = await window.palAuth.getIdToken();
      r = await fetch('/api/paldrive', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify({ ...data, action }) });
      j = await r.json().catch(() => ({}));
    } catch (e) { throw new Error('인터넷 연결을 확인해 주세요.'); }
    if (!r.ok) throw new Error(j.message || MSG[j.error] || '처리하지 못했어요. 잠시 뒤 다시 해 주세요.');
    return j;
  }
  const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };

  /** 확인/입력 창. input 이 null 이면 확인만 (true/null), 아니면 적은 글 */
  function ask(title, ok, input, lines) {
    return new Promise((done) => {
      const d = $('dlg'), box = input == null ? null : el('input', { maxlength: '120', 'aria-label': title });
      if (box) box.value = input;
      let out = null;
      const form = el('form', { onsubmit: (e) => { e.preventDefault(); out = box ? box.value.trim() : true; d.close(); } }, el('h2', {}, title), (lines || []).map((l) => el('p', {}, l)), box,
        el('div', {}, el('button', { type: 'button', class: 'ds-btn', onclick: () => d.close() }, '취소'), el('button', { type: 'submit', class: 'ds-btn ds-btn--primary' }, ok)));
      d.replaceChildren(form); d.onclose = () => done(out); d.showModal(); if (box) box.select();
    });
  }

  async function load() { const r = await api('list'); Object.assign(S, { items: r.items, used: r.used, limit: r.limit, fileLimit: r.fileLimit, trashDays: r.trashDays, block: r.block || [], warn: r.warn || [], features: r.features || {}, linkMaxDays: r.linkMaxDays || 30, notice: r.notice || '' }); $('adminLink').hidden = !r.admin;
    $('btnGuard').hidden = !(r.child && r.child.guardianEmail);
    $('btnGuard').onclick = async () => {
      if (!confirm(`${r.child.guardianEmail} 로 자녀 보호 설정 링크를 보낼까요?`)) return;
      try { await window.palAuth.sendEmailLink(r.child.guardianEmail, `https://${location.hostname.endsWith('ramalok.kr') ? 'www.ramalok.kr' : location.host}/guardian-mail?c=${encodeURIComponent(r.child.uid)}`); alert('보호자에게 메일을 보냈어요.'); }
      catch (e) { alert('메일을 보내지 못했어요. 잠시 뒤 다시 해 주세요.'); }
    };
    $('notice').textContent = S.notice; document.body.classList.toggle('no-remove', S.features.remove === false); $('notice').hidden = !S.notice; if (S.dir && !alive(byId(S.dir))) S.dir = ''; render(); }
  const byId = (id) => S.items.find((i) => i.id === id);
  const chainOf = (i) => { const c = []; for (let p = i; p && c.length < 20; p = byId(p.parent)) c.unshift(p); return c; }; // 맨 위 폴더부터 자기까지
  const alive = (i) => !!i && !chainOf(i).some((x) => x.trashedAt);
  const go = (id) => { S.dir = id; S.trash = false; S.shared = false; S.recent = false; S.q = ''; $('q').value = ''; render(); };

  const download = guard(async (i) => {
    let r = await api('download', { id: i.id, shared: !!i.from });
    if (r.warn) { // 한 번 알리고, 무시하면 받을 수 있어요
      if (!(await ask(`주의: ${i.name}`, '무시하고 내려받기', null, r.warn))) return;
      r = await api('download', { id: i.id, shared: !!i.from, ack: true });
    } const a = el('a', { href: r.url, rel: 'noopener' }); document.body.append(a); a.click(); a.remove(); });
  const rename = guard(async (i) => { // 파일은 확장자를 빼고 고쳐요
    const k = i.dir ? -1 : i.name.lastIndexOf('.'), base = k < 0 ? i.name : i.name.slice(0, k), ext = k < 0 ? '' : i.name.slice(k);
    const next = await ask('이름 바꾸기', '바꾸기', base, ext ? [`확장자 ${ext} 는 그대로예요.`] : null);
    if (!next || next === base) return;
    await api('rename', { id: i.id, name: next + ext }); await load();
  });
  const toTrash = guard(async (i) => { await api('trash', { id: i.id }); await load(); toast('휴지통으로 옮겼어요.'); });
  const restore = guard(async (i) => { const r = await api('restore', { id: i.id }); await load(); toast(r.moved ? '원래 폴더가 없어서 내 드라이브로 꺼냈어요.' : '복원했어요.'); });
  const remove = guard(async (i) => {
    if (!(await ask(`"${i.name}" ${i.dir ? '폴더와 그 안의 모든 것을' : '파일을'} 완전히 지울까요? 되돌릴 수 없어요.`, '완전히 지우기', null))) return;
    await api('remove', { id: i.id }); await load(); toast('지웠어요.');
  });
  const emptyTrash = guard(async () => {
    if (!(await ask('휴지통을 비울까요? 되돌릴 수 없어요.', '비우기', null))) return;
    await api('empty'); await load(); toast('휴지통을 비웠어요.');
  });
  let shown = []; // 지금 화면의 목록 (미리보기의 이전 · 다음)
  const preview = guard(async (i) => {
    const d = $('view'), body = el('div', { class: 'view-b' }, el('p', {}, '여는 중이에요…')), list = shown.filter((x) => x.view), at = list.findIndex((x) => x.id === i.id);
    const step = (n) => { const x = list[at + n]; if (x) preview(x); };
    const head = (r) => el('div', { class: 'view-h' }, fileIcon(i), el('b', {}, i.name), arrow(-1, '이전 파일', 'M15 5l-7 7 7 7'), arrow(1, '다음 파일', 'M9 5l7 7-7 7'),
      r && r.tab && el('a', { class: 'link', href: r.url, target: '_blank', rel: 'noopener noreferrer' }, '새 탭'),
      S.features.download !== false && el('button', { type: 'button', class: 'link', onclick: () => download(i) }, '내려받기'),
      el('button', { type: 'button', class: 'link', 'aria-label': '닫기', onclick: () => d.close() }, '✕'));
    const arrow = (n, label, path) => list[at + n] && at >= 0 && el('button', { type: 'button', class: 'step', title: label, 'aria-label': label, onclick: () => step(n) }, icon(path));
    const draw = (r) => d.replaceChildren(head(r), body);
    draw(null); d.onclose = () => d.replaceChildren();
    d.onkeydown = (e) => { if (/^(VIDEO|AUDIO|INPUT)$/.test(e.target.tagName)) return; if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };
    if (!d.open) d.showModal();
    let r; try { r = await api('preview', { id: i.id, shared: !!i.from }); } catch (e) { if (body.isConnected) body.replaceChildren(el('p', {}, e.message)); return; }
    if (!body.isConnected) return; // 그 사이에 닫았거나 다른 파일로 넘어갔어요
    draw(r); await window.PalDriveView(body, { ...r, name: i.name, size: i.size });
  });
  /** 옮길 폴더 고르기 */
  function moveBox(i) {
    const d = $('dlg'); let at = i.parent && alive(byId(i.parent)) ? i.parent : '';
    const inside = (f) => chainOf(f).some((x) => x.id === i.id);
    const draw = () => {
      const subs = S.items.filter((x) => x.dir && x.parent === at && alive(x) && !inside(x)).sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
      d.replaceChildren(el('form', { onsubmit: guard(async (e) => { e.preventDefault(); d.close(); await api('move', { id: i.id, parent: at }); await load(); toast('옮겼어요.'); }) },
        el('h2', {}, `"${i.name}" 옮기기`),
        el('nav', { class: 'path' }, [null, ...chainOf(byId(at))].flatMap((f, n) => [n ? '›' : null, el('button', { type: 'button', class: 'link', onclick: () => { at = f ? f.id : ''; draw(); } }, f ? f.name : '내 드라이브')])),
        el('ul', { class: 'pick' }, subs.length ? subs.map((f) => el('li', {}, el('button', { type: 'button', onclick: () => { at = f.id; draw(); } }, fileIcon(f), f.name))) : el('li', {}, '안에 폴더가 없어요.')),
        el('div', {}, el('button', { type: 'button', class: 'ds-btn', onclick: () => d.close() }, '취소'), el('button', { type: 'submit', class: 'ds-btn ds-btn--primary', disabled: at === (i.parent || '') ? 'disabled' : null }, '여기로 옮기기'))));
    };
    d.onclose = null; draw(); d.showModal();
  }
  const open = (i) => (i.dir ? go(i.id) : i.view && S.features.preview !== false ? preview(i) : download(i));
  const loadShared = async () => { S.inbox = (await api('inbox')).items; render(); };
  const leave = guard(async (i, block) => {
    if (!(await ask(block ? `${i.from} 님을 차단할까요? 이 사람이 공유한 것이 모두 빠지고 앞으로도 받지 않아요.` : `"${i.name}" 을(를) 목록에서 뺄까요?`, block ? '차단' : '빼기', null))) return;
    await api('leave', { id: i.id, block }); await loadShared();
  });

  /** 공유 창: 링크 만들기 · PAL 아이디로 공유 */
  function shareBox(id) {
    const d = $('share'), i = byId(id);
    if (!i) return d.close();
    const redo = async () => { await load(); shareBox(id); };
    const linkUrl = i.link && `${location.origin}/paldrive/share.html#${i.link.t}`;
    const days = el('select', { 'aria-label': '링크 유효 기간' }, [1, 7, 30].filter((n) => n <= S.linkMaxDays || n === 1).map((n) => el('option', { value: String(n) }, n + '일')));
    days.value = S.linkMaxDays >= 7 ? '7' : '1';
    const make = guard(async () => { await api('link', { id, days: Number(days.value) }); await redo(); });
    const to = el('input', { placeholder: 'PAL 아이디', 'aria-label': '공유할 PAL 아이디', autocapitalize: 'off', spellcheck: 'false', maxlength: '40' });
    const add = guard(async () => { if (!to.value.trim()) return; await api('share', { id, to: to.value }); await redo(); toast('공유했어요.'); });
    d.replaceChildren(...[el('div', { class: 'view-h' }, el('b', {}, i.name), el('button', { type: 'button', class: 'link', onclick: () => d.close() }, '닫기')),
      S.features.shareLink !== false && el('section', {}, el('h3', {}, '링크로 공유'), el('p', {}, '링크를 가진 사람은 로그인 없이 보고 받을 수 있어요.'),
        linkUrl ? [el('input', { readonly: 'readonly', value: linkUrl, 'aria-label': '공유 링크', onfocus: (e) => e.target.select() }), el('p', {}, `${new Date(i.link.until).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}까지`),
          el('div', { class: 'row' },
            el('button', { type: 'button', class: 'ds-btn ds-btn--primary', onclick: async () => { try { await navigator.clipboard.writeText(linkUrl); toast('링크를 복사했어요.'); } catch (e) { toast('주소를 길게 눌러 복사해 주세요.'); } } }, '링크 복사'),
            el('a', { class: 'ds-btn', href: '/palmail/#drive=' + i.link.t + '&name=' + encodeURIComponent(i.name) }, 'PAL Mail로 보내기'),
            el('button', { type: 'button', class: 'link danger', onclick: guard(async () => { await api('unlink', { id }); await redo(); }) }, '링크 끊기'))]
          : el('div', { class: 'row' }, days, el('button', { type: 'button', class: 'ds-btn ds-btn--primary', onclick: make }, '링크 만들기'))),
      S.features.shareUser !== false && el('section', {}, el('h3', {}, 'PAL 아이디로 공유'),
        el('form', { class: 'row', onsubmit: (e) => { e.preventDefault(); add(); } }, to, el('button', { type: 'submit', class: 'ds-btn' }, '공유')),
        el('ul', {}, i.to.map((p) => el('li', {}, el('span', {}, p.id), el('button', { type: 'button', class: 'link danger', onclick: guard(async () => { await api('unshare', { id, toUid: p.uid }); await redo(); }) }, '빼기')))))].filter(Boolean));
    if (!d.open) d.showModal();
  }

  // 끌어서 옮기기: 파일 · 폴더를 폴더나 위쪽 경로에 놓아요 (컴퓨터에서 끌어온 파일과는 구분해요)
  let drag = null;
  const canPut = (to) => drag && drag.id !== to && drag.parent !== to && !chainOf(byId(to)).some((f) => f.id === drag.id);
  const target = (n, to) => { const off = () => n.classList.remove('drop');
    n.addEventListener('dragover', (e) => { if (canPut(to)) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; n.classList.add('drop'); } }); n.addEventListener('dragleave', off);
    n.addEventListener('drop', guard(async (e) => { off(); if (!canPut(to)) return; e.preventDefault(); const i = drag; drag = null; await api('move', { id: i.id, parent: to }); await load(); toast(`${to ? byId(to).name : '내 드라이브'}(으)로 옮겼어요.`); })); return n; };
  const movable = (n, i) => { if (S.trash || S.shared) return n; n.draggable = true;
    n.addEventListener('dragstart', (e) => { drag = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', i.name); n.classList.add('dragging'); }); n.addEventListener('dragend', () => { drag = null; n.classList.remove('dragging'); });
    return i.dir ? target(n, i.id) : n; };
  function render() {
    $('useBar').style.width = (S.limit ? Math.min(100, S.used / S.limit * 100) : 0) + '%'; $('useBar').parentElement.hidden = !S.limit;
    $('useTxt').textContent = S.limit ? `${fmtSize(S.limit)} 중 ${fmtSize(S.used)} 사용 · 파일당 ${fmtSize(S.fileLimit)}` : `${fmtSize(S.used)} 사용 · 관리자라 제한이 없어요`;
    const q = S.q.trim().toLowerCase(), act = (label, fn, cls) => el('button', { type: 'button', class: 'link ' + (cls || ''), onclick: fn }, label);
    $('btnNew').hidden = S.features.upload === false;
    $('btnShared').hidden = S.features.shareUser === false;
    for (const [id, on] of [['btnHome', !S.trash && !S.shared && !S.recent], ['btnRecent', S.recent], ['btnShared', S.shared], ['btnTrash', S.trash]]) $(id).setAttribute('aria-current', String(on));
    $('sort').hidden = S.trash || S.shared || S.recent;
    const order = { name: (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }), new: (a, b) => b.at - a.at, size: (a, b) => b.size - a.size }[S.sort];
    let list;
    if (S.shared) list = S.inbox;
    else if (S.trash) list = S.items.filter((i) => i.trashedAt && !(byId(i.parent) && !alive(byId(i.parent)))).sort((a, b) => b.trashedAt - a.trashedAt);
    else if (S.recent) list = S.items.filter((i) => !i.dir && alive(i)).sort((a, b) => b.at - a.at).slice(0, 50);
    else list = S.items.filter((i) => alive(i) && (q ? i.name.toLowerCase().includes(q) : i.parent === S.dir)).sort((a, b) => (b.dir - a.dir) || order(a, b));
    if (S.shared) $('path').replaceChildren(act('내 드라이브', () => go('')), '›', el('b', {}, '공유받은 파일'));
    else if (S.trash) $('path').replaceChildren(act('내 드라이브', () => go('')), '›', el('b', {}, '휴지통'), el('small', {}, `${S.trashDays}일이 지나면 완전히 지워져요`), list.length ? act('휴지통 비우기', emptyTrash, 'danger') : '');
    else if (S.recent) $('path').replaceChildren(el('b', {}, '최근에 올린 파일'));
    else if (q) $('path').replaceChildren(el('b', {}, `검색 결과 ${list.length}개`));
    else $('path').replaceChildren(target(act('내 드라이브', () => go('')), ''), ...chainOf(byId(S.dir)).flatMap((f) => ['›', target(act(f.name, () => go(f.id)), f.id)]));
    shown = list;
    const where = (i) => (i.from ? ' · ' + i.from + ' 님이 공유' : (q || S.recent) && !S.trash ? ' · ' + ['내 드라이브', ...chainOf(i).slice(0, -1).map((x) => x.name)].join(' › ') : '');
    const acts = (i) => (S.shared ? [[i.view && '미리보기', () => preview(i)], ['내려받기', () => download(i)], ['목록에서 빼기', () => leave(i, false)], ['보낸 사람 차단', () => leave(i, true), 'danger']]
      : S.trash ? [['복원', () => restore(i)], ['완전 삭제', () => remove(i), 'danger']]
        : [[(i.dir || (i.view && S.features.preview !== false)) && (i.dir ? '열기' : '미리보기'), () => open(i)], !i.dir && S.features.download !== false && ['내려받기', () => download(i)], !i.dir && (S.features.shareLink !== false || S.features.shareUser !== false) && ['공유', () => shareBox(i.id)], ['이름 바꾸기', () => rename(i)], ['옮기기', () => moveBox(i)], ['휴지통으로', () => toTrash(i), 'danger']]).filter((a) => a && a[0]);
    const empty = () => el('li', { class: 'empty' }, el('span', { class: 'fi fi-dir' }, icon(S.trash ? FILE : FOLDER)),
      el('b', {}, S.shared ? '공유받은 파일이 없어요' : S.trash ? '휴지통이 비어 있어요' : q ? '찾는 파일이 없어요' : S.recent ? '아직 올린 파일이 없어요' : '여기는 비어 있어요'),
      !S.shared && !S.trash && !q && !S.recent && S.features.upload !== false && el('span', {}, '파일이나 폴더를 끌어다 놓거나 아래 버튼을 누르세요.'),
      !S.shared && !S.trash && !q && !S.recent && S.features.upload !== false && el('button', { type: 'button', class: 'ds-btn ds-btn--primary', onclick: () => $('file').click() }, '파일 올리기'));
    const day = (i) => new Date(i.trashedAt || i.at).toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' });
    $('rows').className = 'rows ' + S.mode; $('cols').hidden = S.mode === 'grid' || !list.length;
    for (const [id, m] of [['modeList', 'list'], ['modeGrid', 'grid']]) $(id).setAttribute('aria-pressed', String(S.mode === m));
    $('rows').replaceChildren(...(list.length ? list.map((i) => movable(el('li', { class: i.dir ? 'is-dir' : '', oncontextmenu: (e) => { e.preventDefault(); menu(i.name, acts(i), { x: e.clientX, y: e.clientY }); } },
      el('button', { type: 'button', class: 'name', title: i.name, onclick: () => (S.trash ? toast('복원한 뒤에 열 수 있어요.') : open(i)) }, fileIcon(i),
        el('span', { class: 'nm' }, el('span', { class: 't' }, i.name), !S.shared && !S.trash && (i.link || (i.to && i.to.length)) ? el('span', { class: 'badge' }, '공유 중') : null,
          el('small', {}, el('span', { class: 'meta' }, `${day(i)}${i.dir ? '' : ' · ' + fmtSize(i.size)}`), where(i)))),
      el('span', { class: 'c' }, day(i)), el('span', { class: 'c' }, i.dir ? '' : fmtSize(i.size)),
      el('button', { type: 'button', class: 'more', 'aria-label': i.name + ' 메뉴', onclick: (e) => menu(i.name, acts(i), under(e)) }, icon('M12 5h.01M12 12h.01M12 19h.01'))), i))
      : [empty()]));
  }

  const put = (url, headers, file, onPct) => new Promise((ok, no) => {
    const x = new XMLHttpRequest(); x.open('PUT', url);
    Object.entries(headers).forEach(([k, v]) => x.setRequestHeader(k, v));
    x.upload.onprogress = (e) => { if (e.lengthComputable) onPct(Math.floor(e.loaded / e.total * 100)); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? ok() : no(new Error('저장소가 업로드를 거절했어요.')));
    x.onerror = () => no(new Error('저장소에 연결하지 못했어요.'));
    x.send(file);
  });
  let queue = Promise.resolve(); // 여러 번 올려도 한 번에 하나씩
  const upload = (files) => { const dir = S.dir; queue = queue.then(() => send(files, dir)).catch((e) => toast(e.message)); return queue; };
  /** 폴더째 올리기: list = [{ file, path:'폴더/안/파일.txt' }]. 같은 이름의 폴더가 있으면 거기에 넣어요 */
  function uploadTree(list, dirs) {
    const base = S.dir;
    queue = queue.then(async () => {
      const made = { '': base }, groups = new Map();
      const ensure = async (p) => {
        if (p in made) return made[p];
        const k = p.lastIndexOf('/'), parent = await ensure(k < 0 ? '' : p.slice(0, k)), name = p.slice(k + 1).normalize('NFC');
        const had = S.items.find((x) => x.dir && x.parent === parent && x.name === name && alive(x));
        return (made[p] = had ? had.id : (await api('mkdir', { name, parent })).id);
      };
      for (const p of dirs || []) await ensure(p);
      for (const x of list) { const k = x.path.lastIndexOf('/'), p = k < 0 ? '' : x.path.slice(0, k); if (!groups.has(p)) groups.set(p, []); groups.get(p).push(x.file); }
      for (const [p, files] of groups) await send(files, await ensure(p));
      await load();
    }).catch((e) => toast(e.message)); return queue;
  }
  /** 끌어다 놓은 폴더 안을 모두 읽어요 */
  async function readEntry(entry, out, dirs) {
    if (entry.isFile) { out.push({ file: await new Promise((ok, no) => entry.file(ok, no)), path: entry.fullPath.slice(1) }); return; }
    dirs.push(entry.fullPath.slice(1)); const rd = entry.createReader();
    for (;;) { const part = await new Promise((ok, no) => rd.readEntries(ok, no)); if (!part.length) break; for (const x of part) await readEntry(x, out, dirs); }
  }
  async function send(files, dir) {
    const blocked = files.filter((f) => S.block.includes(extOf(f.name))), risky = files.filter((f) => S.warn.includes(extOf(f.name)));
    if (blocked.length) await ask('올릴 수 없는 파일이 있어요', '확인', null, blocked.map((f) => `${f.name} — .${extOf(f.name)} 파일은 보안상 차단돼요.`));
    files = files.filter((f) => !blocked.includes(f));
    if (risky.length && !(await ask('주의가 필요한 파일이에요', '무시하고 올리기', null, [...risky.map((f) => f.name), '실행되면 기기를 바꿀 수 있는 형식이에요. 믿을 수 있는 파일만 올리세요.']))) files = files.filter((f) => !risky.includes(f));
    for (const f of files) { // 한 번에 하나씩
      const state = el('span', {}, '0%'), fill = el('i'), row = el('li', {}, el('span', {}, f.name), state, fill);
      $('ups').append(row);
      let id = '';
      try {
        if (S.fileLimit && f.size > S.fileLimit) throw new Error(`파일 하나는 ${fmtSize(S.fileLimit)}까지예요.`);
        const r = await api('upload', { name: f.name, size: f.size, type: f.type, parent: dir }); id = r.id;
        await put(r.url, r.headers, f, (p) => { state.textContent = p < 100 ? p + '%' : '확인 중…'; fill.style.width = p + '%'; });
        await api('done', { id }); row.remove();
      } catch (e) {
        state.textContent = e.message; setTimeout(() => row.remove(), 8000);
        if (id) await api('remove', { id }).catch(() => {});
      }
      await load().catch((e) => toast(e.message));
    }
  }

  const gate = (...kids) => { $('app').hidden = true; $('gate').hidden = false; $('gate').replaceChildren(el('div', { class: 'ds-card gate-card' }, el('img', { src: '/brand/svc/paldrive.svg', alt: '', width: '48', height: '48' }), ...kids)); };
  const here = () => location.origin + '/paldrive/';
  const btn = (label, fn) => el('button', { type: 'button', class: 'ds-btn ds-btn--primary', onclick: fn }, label);
  function showLogin() {
    gate(el('h1', {}, 'PAL Drive'), el('p', {}, '내 파일을 어디서나. 로그인하면 바로 이 화면으로 돌아와요.'),
      el('ul', {}, el('li', {}, '올린 파일은 PAL 서버(Firebase)에 저장돼요. 종단 간 암호화는 아니에요.'), el('li', {}, '삭제한 파일은 휴지통에 30일 있다가 지워지고, 탈퇴하면 모든 파일이 지워져요.')),
      el('a', { class: 'ds-btn ds-btn--primary', href: '/login?redirect=' + encodeURIComponent(here()) + '&service=paldrive', onclick: (e) => { if (!window.PalSSO) return; e.preventDefault(); window.PalSSO.login({ redirect: here(), service: 'paldrive' }); } }, 'Google · 이메일로 로그인'),
      el('a', { class: 'ds-btn', href: '/signup?redirect=' + encodeURIComponent(here()) }, '가입하기'));
  }

  async function start() {
    const ok = window.palAuth || await new Promise((res) => { window.addEventListener('pal-firebase-ready', () => res(true), { once: true }); setTimeout(() => res(!!window.palAuth), 8000); });
    if (!ok) return gate(el('h1', {}, '연결하지 못했어요'), el('p', {}, '인터넷 연결을 확인한 뒤 다시 열어 주세요.'), btn('다시 열기', () => location.reload()));
    let user = await new Promise((res) => { let d = false; window.palAuth.onAuthStateChanged((u) => { if (!d) { d = true; res(u); } }); setTimeout(() => { if (!d) { d = true; res(null); } }, 6000); });
    // drive. 같은 전용 주소는 허브(www)의 로그인을 이어받는 데 몇 초 걸려요
    if (!user) user = await new Promise((res) => { window.addEventListener('pal-sso-signed-in', () => res(window.palAuth.currentUser()), { once: true }); setTimeout(() => res(window.palAuth.currentUser()), location.hostname === 'drive.ramalok.kr' ? 8000 : 1800); });
    if (!user) { window.addEventListener('pal-sso-signed-in', () => location.reload(), { once: true }); return showLogin(); }
    const uid = user.uid; window.palAuth.onAuthStateChanged((u) => { if (!u || u.uid !== uid) location.reload(); });
    try { await load(); } catch (e) { return gate(el('h1', {}, '드라이브를 열지 못했어요'), el('p', {}, e.message), btn('다시 시도', () => location.reload()), el('a', { class: 'ds-btn', href: '/' }, 'PAL 홈으로')); }
    $('gate').hidden = true; $('app').hidden = false;
    const canMake = () => S.trash || S.shared || S.recent || S.q;
    $('btnNew').onclick = (e) => { const at = under(e); if (canMake()) go(S.dir); menu('', [['파일 올리기', () => $('file').click()], ['폴더 올리기', () => $('folder').click()], ['새 폴더', newDir]], at); };
    $('folder').onchange = (e) => { const l = [...e.target.files].map((file) => ({ file, path: file.webkitRelativePath || file.name })); e.target.value = ''; if (l.length) uploadTree(l); };
    const setMode = (m) => { S.mode = m; try { localStorage.setItem('paldrive_mode', m); } catch (err) {} render(); };
    $('modeList').onclick = () => setMode('list'); $('modeGrid').onclick = () => setMode('grid');
    try { S.mode = localStorage.getItem('paldrive_mode') === 'grid' ? 'grid' : 'list'; } catch (e) {}
    $('btnRecent').onclick = () => { go(S.dir); S.recent = true; render(); };
    $('q').oninput = (e) => { S.q = e.target.value; if (S.q) { S.trash = false; S.shared = false; S.recent = false; } render(); };
    $('btnHome').onclick = () => go('');
    try { S.sort = localStorage.getItem('paldrive_sort') || 'name'; } catch (e) {}
    $('sort').value = S.sort; S.sort = $('sort').value || 'name';
    $('sort').onchange = (e) => { S.sort = e.target.value; try { localStorage.setItem('paldrive_sort', S.sort); } catch (err) {} render(); };
    render();
    $('btnShared').onclick = guard(async () => { go(S.dir); S.shared = true; await loadShared(); });
    $('btnTrash').onclick = () => { go(S.dir); S.trash = true; render(); };
    // 끌어다 놓기: 파일이 아닌 곳에 놓아도 브라우저가 파일을 열지 않게 창 전체에서 받아요
    const hasFiles = (e) => [...(e.dataTransfer ? e.dataTransfer.types : [])].includes('Files');
    const canDrop = () => !S.trash && !S.shared && !S.recent && S.features.upload !== false && !$('dlg').open && !$('view').open && !$('share').open && !$('menu').open;
    let depth = 0; const hint = (on) => document.body.classList.toggle('dropping', on);
    window.addEventListener('dragenter', (e) => { if (hasFiles(e) && canDrop()) { depth++; hint(true); } });
    window.addEventListener('dragleave', (e) => { if (hasFiles(e) && depth && !--depth) hint(false); });
    window.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = canDrop() ? 'copy' : 'none'; } });
    window.addEventListener('drop', guard(async (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); depth = 0; hint(false);
      if (!canDrop()) return;
      const entries = [...e.dataTransfer.items].filter((x) => x.kind === 'file').map((x) => x.webkitGetAsEntry && x.webkitGetAsEntry()), plain = [...e.dataTransfer.files];
      if (!entries.some((x) => x && x.isDirectory)) { if (plain.length) await upload(plain); return; }
      const list = [], dirs = []; for (const x of entries) if (x) await readEntry(x, list, dirs);
      await uploadTree(list, dirs);
    }));
    $('file').onchange = guard(async (e) => { const l = [...e.target.files]; e.target.value = ''; await upload(l); });
    const newDir = guard(async () => { const name = await ask('새 폴더', '만들기', ''); if (!name) return; await api('mkdir', { name, parent: S.dir }); await load(); });
    $('btnOut').onclick = async () => { try { await window.PalSSO.logout({ page: true, redirect: here(), service: 'paldrive' }); } catch (e) { location.href = '/logout'; } };
    window.addEventListener('beforeunload', (e) => { if ($('ups').childElementCount) e.preventDefault(); });
  }
  start();
})();
