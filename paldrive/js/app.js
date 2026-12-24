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
  const S = { items: [], used: 0, limit: 0, fileLimit: 0, dir: '' };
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
  function ask(title, ok, input) {
    return new Promise((done) => {
      const d = $('dlg'), box = input == null ? null : el('input', { maxlength: '120', 'aria-label': title });
      if (box) box.value = input;
      let out = null;
      const form = el('form', { onsubmit: (e) => { e.preventDefault(); out = box ? box.value.trim() : true; d.close(); } }, el('h2', {}, title), box,
        el('div', {}, el('button', { type: 'button', class: 'ds-btn', onclick: () => d.close() }, '취소'), el('button', { type: 'submit', class: 'ds-btn ds-btn--primary' }, ok)));
      d.replaceChildren(form); d.onclose = () => done(out); d.showModal(); if (box) box.select();
    });
  }

  async function load() { const r = await api('list'); Object.assign(S, { items: r.items, used: r.used, limit: r.limit, fileLimit: r.fileLimit }); if (S.dir && !S.items.some((i) => i.id === S.dir)) S.dir = ''; render(); }
  const go = (id) => { S.dir = id; render(); };

  const download = guard(async (i) => { const r = await api('download', { id: i.id }); const a = el('a', { href: r.url, rel: 'noopener' }); document.body.append(a); a.click(); a.remove(); });
  const rename = guard(async (i) => { const name = await ask('이름 바꾸기', '바꾸기', i.name); if (!name || name === i.name) return; await api('rename', { id: i.id, name }); await load(); });
  const remove = guard(async (i) => {
    if (!(await ask(`"${i.name}" ${i.dir ? '폴더와 그 안의 모든 것을' : '파일을'} 지울까요? 되돌릴 수 없어요.`, '지우기', null))) return;
    await api('remove', { id: i.id }); await load(); toast('지웠어요.');
  });

  function render() {
    $('useBar').style.width = Math.min(100, S.used / S.limit * 100) + '%';
    $('useTxt').textContent = `${fmtSize(S.used)} / ${fmtSize(S.limit)} 사용 · 파일 하나는 ${fmtSize(S.fileLimit)}까지`;
    const chain = []; for (let p = S.items.find((i) => i.id === S.dir); p; p = S.items.find((i) => i.id === p.parent)) chain.unshift(p);
    $('path').replaceChildren(el('button', { type: 'button', class: 'link', onclick: () => go('') }, '내 드라이브'), ...chain.flatMap((f) => ['›', el('button', { type: 'button', class: 'link', onclick: () => go(f.id) }, f.name)]));
    const list = S.items.filter((i) => i.parent === S.dir).sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name, 'ko', { numeric: true }));
    const act = (label, fn, cls) => el('button', { type: 'button', class: 'link ' + (cls || ''), onclick: fn }, label);
    $('rows').replaceChildren(...(list.length ? list.map((i) => el('li', {},
      el('button', { type: 'button', class: 'name', onclick: () => (i.dir ? go(i.id) : download(i)) }, icon(i.dir ? FOLDER : FILE),
        el('span', {}, i.name, el('small', {}, `${new Date(i.at).toLocaleDateString('ko-KR')}${i.dir ? '' : ' · ' + fmtSize(i.size)}`))),
      el('span', { class: 'acts' }, !i.dir && act('내려받기', () => download(i)), act('이름 바꾸기', () => rename(i)), act('삭제', () => remove(i), 'danger'))))
      : [el('li', { class: 'empty' }, '비어 있어요. 파일을 올려 보세요.')]));
  }

  const put = (url, headers, file, onPct) => new Promise((ok, no) => {
    const x = new XMLHttpRequest(); x.open('PUT', url);
    Object.entries(headers).forEach(([k, v]) => x.setRequestHeader(k, v));
    x.upload.onprogress = (e) => { if (e.lengthComputable) onPct(Math.floor(e.loaded / e.total * 100)); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? ok() : no(new Error('저장소가 업로드를 거절했어요.')));
    x.onerror = () => no(new Error('저장소에 연결하지 못했어요.'));
    x.send(file);
  });
  async function upload(files) {
    const dir = S.dir;
    for (const f of files) { // 한 번에 하나씩
      const state = el('span', {}, '0%'), row = el('li', {}, el('span', {}, f.name), state);
      $('ups').append(row);
      let id = '';
      try {
        if (f.size > S.fileLimit) throw new Error(`파일 하나는 ${fmtSize(S.fileLimit)}까지예요.`);
        const r = await api('upload', { name: f.name, size: f.size, type: f.type, parent: dir }); id = r.id;
        await put(r.url, r.headers, f, (p) => { state.textContent = p + '%'; });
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
    gate(el('h1', {}, 'PAL Drive'), el('p', {}, 'PAL 계정으로 로그인해 주세요.'),
      el('ul', {}, el('li', {}, '올린 파일은 PAL 서버(Firebase)에 저장돼요. 종단 간 암호화는 아니에요.'), el('li', {}, '삭제하면 바로 지워지고, 탈퇴하면 모든 파일이 지워져요.')),
      btn('PAL 계정으로 로그인', async () => {
        try { if (!window.PalSSO) throw 0; const r = await window.PalSSO.login({ popup: true, redirect: here(), service: 'paldrive' }); if (r && r.user) location.reload(); } catch (e) { location.href = '/login?redirect=' + encodeURIComponent(here()) + '&service=paldrive'; }
      }),
      el('a', { class: 'ds-btn', href: '/signup?redirect=' + encodeURIComponent(here()) }, '가입하기'));
  }

  async function start() {
    const ok = window.palAuth || await new Promise((res) => { window.addEventListener('pal-firebase-ready', () => res(true), { once: true }); setTimeout(() => res(!!window.palAuth), 8000); });
    if (!ok) return gate(el('h1', {}, '연결하지 못했어요'), el('p', {}, '인터넷 연결을 확인한 뒤 다시 열어 주세요.'), btn('다시 열기', () => location.reload()));
    let user = await new Promise((res) => { let d = false; window.palAuth.onAuthStateChanged((u) => { if (!d) { d = true; res(u); } }); setTimeout(() => { if (!d) { d = true; res(null); } }, 6000); });
    if (!user) user = await new Promise((res) => { window.addEventListener('pal-sso-signed-in', () => res(window.palAuth.currentUser()), { once: true }); setTimeout(() => res(null), 1800); });
    if (!user) return showLogin();
    const uid = user.uid; window.palAuth.onAuthStateChanged((u) => { if (!u || u.uid !== uid) location.reload(); });
    try { await load(); } catch (e) { return gate(el('h1', {}, '드라이브를 열지 못했어요'), el('p', {}, e.message), btn('다시 시도', () => location.reload()), el('a', { class: 'ds-btn', href: '/' }, 'PAL 홈으로')); }
    $('gate').hidden = true; $('app').hidden = false;
    $('btnUp').onclick = () => $('file').click();
    $('file').onchange = guard(async (e) => { const l = [...e.target.files]; e.target.value = ''; await upload(l); });
    $('btnDir').onclick = guard(async () => { const name = await ask('새 폴더', '만들기', ''); if (!name) return; await api('mkdir', { name, parent: S.dir }); await load(); });
    $('btnOut').onclick = async () => { try { await window.PalSSO.logout({ page: true, redirect: here(), service: 'paldrive' }); } catch (e) { location.href = '/logout'; } };
    window.addEventListener('beforeunload', (e) => { if ($('ups').childElementCount) e.preventDefault(); });
  }
  start();
})();
