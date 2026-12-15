// 관리자 > 계정 설정: Firebase 인증(Auth) 계정을 콘솔처럼 조회·수정·삭제합니다.
// 실제 처리는 서버(/api/admin-accounts, Admin SDK)가 하고, 여기서는 화면과 확인 절차만 맡습니다.
// Auth가 원본이라서 별도 복사본이 없고, 계정을 삭제하면 Auth와 DB 기록이 함께 정리됩니다.

export function init(ctx) {
  const { h, $, $$, toast, askConfirm, fmtTime, P } = ctx;

  let users = [];
  let nextToken = null;
  let loadedOnce = false;
  let loading = false;
  let selUid = null;
  const detail = new Map(); // uid -> 서버에서 받은 상세(동의 정보 등)

  const fmtDate = (ms) => {
    if (!ms) return '-';
    try { return new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium' }).format(new Date(ms)); } catch (e) { return String(ms); }
  };
  const PROV = { password: '이메일', 'google.com': 'Google' };
  const provLabel = (u) => (u.providers.length ? u.providers.map((p) => PROV[p] || p).join(' · ') : '-');
  const meUid = () => (P.currentUser() ? P.currentUser().uid : '');

  // ---------- 서버 호출 ----------
  class ApiError extends Error {
    constructor(status, data) { super((data && (data.message || data.error)) || `http_${status}`); this.status = status; this.data = data || {}; this.code = (data && data.error) || `http_${status}`; }
  }
  async function api(action, payload) {
    const once = async (force) => {
      const token = await P.getIdToken(force);
      if (!token) throw new ApiError(401, { error: 'invalid_token' });
      const r = await fetch('/api/admin-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ action, ...(payload || {}) })
      });
      let j = null;
      try { j = await r.json(); } catch (e) { /* 서버가 JSON이 아닌 응답(404 페이지 등)을 준 경우 */ }
      return { r, j };
    };
    let { r, j } = await once(false);
    if (r.status === 401) ({ r, j } = await once(true));
    if (!r.ok || !j || j.ok !== true) throw new ApiError(r.status, j);
    return j;
  }

  const MESSAGES = {
    not_admin: '관리자 권한이 없어요.',
    invalid_token: '로그인이 만료됐어요. 다시 로그인해 주세요.',
    missing_token: '로그인이 필요해요.',
    email_exists: '이미 가입된 이메일이에요.',
    invalid_email: '이메일 형식이 올바르지 않아요.',
    weak_password: '비밀번호는 6자 이상이어야 해요.',
    cannot_delete_self: '본인 계정은 여기서 삭제할 수 없어요.',
    cannot_disable_self: '본인 계정은 비활성화할 수 없어요.',
    cannot_change_self: '본인의 관리자 권한은 바꿀 수 없어요.',
    last_admin: '마지막 관리자는 해제하거나 삭제할 수 없어요.',
    user_not_found: '이 계정을 찾을 수 없어요. (이미 삭제됐을 수 있어요)',
    invalid_photo_url: '사진 주소는 https:// 로 시작해야 해요.',
    nothing_to_update: '바꿀 내용이 없어요.',
    confirm_required: '확인 문구가 필요해요.',
    cannot_merge_self: '지금 로그인한 본인 계정은 합쳐서 없앨 계정으로 고를 수 없어요. 반대로 골라 주세요.',
    last_owner: '합친 뒤 최고관리자가 한 명도 남지 않아요. 관리자 구역은 최고관리자 쪽을 가져와 주세요.',
    forbidden: '이 작업을 할 권한이 없어요. (관리자 계정이 들어 있는 통합은 최고관리자만 할 수 있어요)',
    server_error: '서버에서 문제가 생겼어요. 잠시 후 다시 시도해 주세요.'
  };
  function explain(e) {
    if (e && e.code === 'server_misconfigured') return '서버에 Firebase 서비스 계정 설정(환경변수)이 없어요.';
    if (e && (e.code === 'not_supported_on_this_host' || e.status === 404 || e.status === 501)) return '이 주소에서는 계정 관리 서버(API)를 쓸 수 없어요. (Vercel에 배포된 주소에서만 동작해요)';
    if (e && e.code === 'server_error' && e.data && e.data.detail) return MESSAGES.server_error + ' (원인: ' + e.data.detail + ')';
    if (e && MESSAGES[e.code]) return MESSAGES[e.code];
    return (e && e.message && !/^http_/.test(e.message)) ? e.message : '처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
  function banner(e) {
    const el = $('#ac-msg');
    if (!e) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = '';
    el.appendChild(document.createTextNode(explain(e) + ' '));
    if (e.code === 'server_misconfigured' && e.data && Array.isArray(e.data.missing)) {
      el.appendChild(document.createTextNode('Vercel > Settings > Environment Variables 에 다음 값을 추가한 뒤 다시 배포해 주세요: '));
      e.data.missing.forEach((n, i) => { if (i) el.appendChild(document.createTextNode(', ')); el.appendChild(h('code', { text: n })); });
    }
  }
  async function guard(btn, fn) {
    if (btn) btn.disabled = true;
    try { return await fn(); }
    catch (e) { console.error(e); toast(explain(e), 'err'); }
    finally { if (btn) btn.disabled = false; }
  }

  // ---------- 목록 ----------
  const statusPills = (u) => [
    u.admin ? h('span', { class: 'pill', text: ctx.Roles.resolve(u.role || null).label }) : null,
    u.disabled ? h('span', { class: 'pill off', text: '비활성' }) : null,
    !u.emailVerified && u.providers.includes('password') ? h('span', { class: 'pill warn', text: '미인증' }) : null,
    !u.disabled && !u.admin && (u.emailVerified || !u.providers.includes('password')) ? h('span', { class: 'pill ok', text: '정상' }) : null
  ];
  function avatar(u, big) {
    const a = h('span', { class: 'avatar' + (big ? ' avatar-lg' : '') });
    const ini = (u.displayName || u.email || '?').trim().charAt(0).toUpperCase();
    if (u.photoURL) {
      const img = h('img', { src: u.photoURL, alt: '', referrerpolicy: 'no-referrer' });
      img.addEventListener('error', () => { a.textContent = ini; });
      a.appendChild(img);
    } else a.textContent = ini;
    return a;
  }

  function filtered() {
    const q = $('#ac-q').value.trim().toLowerCase();
    const f = $('#ac-f').value;
    return users.filter((u) => {
      if (q && !(`${u.displayName} ${u.email} ${u.uid}`.toLowerCase().includes(q))) return false;
      if (f === 'admin') return u.admin;
      if (f === 'disabled') return u.disabled;
      if (f === 'unverified') return !u.emailVerified;
      if (f === 'google') return u.providers.includes('google.com');
      if (f === 'password') return u.providers.includes('password');
      return true;
    }).sort((a, b) => b.createdAt - a.createdAt);
  }

  function renderRows() {
    const rows = filtered();
    const tb = $('#ac-rows');
    tb.textContent = '';
    rows.forEach((u) => {
      const tr = h('tr', { class: u.uid === selUid ? 'is-sel' : '', 'data-uid': u.uid, tabindex: '0' },
        h('td', null, h('div', { class: 'ac-user' }, avatar(u), h('div', null, h('b', { text: u.displayName || '(이름 없음)' }), h('small', { text: u.email || u.uid })))),
        h('td', { text: provLabel(u) }),
        h('td', { text: fmtDate(u.createdAt) }),
        h('td', { text: u.lastSignInAt ? fmtDate(u.lastSignInAt) : '기록 없음' }),
        h('td', null, statusPills(u)));
      tr.addEventListener('click', () => openDrawer(u.uid));
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDrawer(u.uid); } });
      tb.appendChild(tr);
    });
    $('#ac-empty').hidden = rows.length > 0 || loading;
    $('#ac-count').textContent = `${rows.length}명 표시 · 불러온 ${users.length}명` + (nextToken ? ' · 더 있어요' : '');
    $('#ac-more').hidden = !nextToken;
  }

  async function load(reset) {
    if (loading) return;
    loading = true;
    banner(null);
    $('#ac-more').disabled = true;
    try {
      const r = await api('list', { pageSize: 50, pageToken: reset ? undefined : nextToken || undefined });
      users = reset ? r.users : users.concat(r.users.filter((n) => !users.some((o) => o.uid === n.uid)));
      nextToken = r.nextPageToken || null;
      loadedOnce = true;
    } catch (e) { console.error(e); banner(e); if (reset) { users = []; nextToken = null; } }
    finally { loading = false; $('#ac-more').disabled = false; renderRows(); }
  }

  function upsert(u) {
    const i = users.findIndex((x) => x.uid === u.uid);
    if (i > -1) users[i] = { ...users[i], ...u }; else users.unshift(u);
    renderRows();
  }

  // ---------- 상세 서랍 ----------
  const drawer = () => $('#ac-drawer');
  function closeDrawer() {
    selUid = null; drawer().hidden = true; $('.ac-body').classList.remove('has-drawer'); renderRows();
  }


  // ---------- 계정 통합 창 ----------
  function openMergeDialog(base) {
    const ov = h('div', { class: 'mg-ov', role: 'dialog', 'aria-modal': 'true', 'aria-label': '계정 통합' });
    const box = h('div', { class: 'mg-dlg' });
    ov.appendChild(box); document.body.appendChild(ov);
    const close = () => { document.removeEventListener('keydown', onKey); ov.remove(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
    const head = (t, sub) => { box.textContent = ''; const x = h('button', { type: 'button', class: 'x', 'aria-label': '닫기', text: '✕' }); x.addEventListener('click', close); box.append(h('div', { class: 'mg-h' }, h('div', null, h('h3', { text: t }), sub ? h('p', { class: 'ac-note', text: sub }) : null), x)); };

    // 1단계: 합칠 상대 고르기 (같은 이메일의 계정이 있으면 먼저 보여 줘요)
    function pick() {
      head('합칠 계정 고르기', `${base.email || base.uid} 와 합칠 다른 계정을 골라 주세요.`);
      const q = h('input', { type: 'search', placeholder: '이메일·이름·UID 로 찾기', 'aria-label': '합칠 계정 찾기' });
      const list = h('div', { class: 'mg-list' });
      const draw = () => {
        list.textContent = '';
        const s = q.value.trim().toLowerCase();
        const same = (u) => base.email && u.email && u.email.toLowerCase() === base.email.toLowerCase();
        const cands = users.filter((u) => u.uid !== base.uid && (!s || `${u.displayName} ${u.email} ${u.uid}`.toLowerCase().includes(s)))
          .sort((a, b) => (same(b) ? 1 : 0) - (same(a) ? 1 : 0) || b.createdAt - a.createdAt).slice(0, 12);
        if (!cands.length) list.appendChild(h('p', { class: 'ac-note', text: '불러온 계정 중에 없어요. 계정 목록에서 "더 불러오기"를 누르거나 다른 말로 찾아 보세요.' }));
        cands.forEach((u) => {
          const b = h('button', { type: 'button', class: 'mg-cand' }, avatar(u), h('div', null, h('b', { text: u.displayName || '(이름 없음)' }), h('small', { text: `${u.email || u.uid} · ${provLabel(u)}` })), same(u) ? h('span', { class: 'pill ok', text: '같은 이메일' }) : null);
          b.addEventListener('click', () => compare(u.uid));
          list.appendChild(b);
        });
      };
      q.addEventListener('input', draw); box.append(q, list); draw(); q.focus();
    }

    // 2단계: 나란히 비교 + 구역별 선택
    async function compare(otherUid) {
      head('불러오는 중…');
      let r;
      try { r = await api('compare', { a: base.uid, b: otherUid }); } catch (e) { console.error(e); head('비교하지 못했어요', explain(e)); const back = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '다시 고르기' }); back.addEventListener('click', pick); box.append(back); return; }
      const A = r.a, B = r.b;
      let keep = 'a'; // 남길 이메일(계정)
      const picks = {}; // 구역 → 'a' | 'b'
      const info = (u, tag) => h('div', { class: 'mg-acc' }, h('b', { text: `${tag} · ${u.displayName || '(이름 없음)'}` }), h('div', { text: u.email || '(이메일 없음)' }), h('small', { text: `${provLabel(u)} · 가입 ${fmtDate(u.createdAt)} · 마지막 로그인 ${u.lastSignInAt ? fmtDate(u.lastSignInAt) : '기록 없음'}` }), u.admin ? h('div', null, h('span', { class: 'pill', text: '관리자' + (u.role && u.role.grade ? ` · ${u.role.grade}` : '') })) : null, h('small', { class: 'mg-uid', text: u.uid }));
      const rows = r.sections.slice();
      rows.unshift({ id: 'authProfile', label: '이름·프로필 사진(로그인 계정 정보)', a: { exists: !!(A.displayName || A.photoURL), text: [A.displayName, A.photoURL].filter(Boolean).join(' · ') }, b: { exists: !!(B.displayName || B.photoURL), text: [B.displayName, B.photoURL].filter(Boolean).join(' · ') }, identical: A.displayName === B.displayName && A.photoURL === B.photoURL });
      head('두 계정 비교 · 통합', '남길 이메일을 고르고, 구역마다 가져올 계정을 고르세요. 고르지 않은 쪽의 해당 구역은 합친 뒤 사라져요.');
      const kp = h('div', { class: 'mg-keep' }, h('b', { text: '남길 이메일(계정)' }));
      [['a', A], ['b', B]].forEach(([k, u]) => { const rd = h('input', { type: 'radio', name: 'mg-keep', value: k }); rd.checked = k === keep; rd.addEventListener('change', () => { keep = k; sync(); }); kp.appendChild(h('label', null, rd, ` ${k.toUpperCase()} · ${u.email || u.uid}`)); });
      box.append(h('div', { class: 'mg-accs' }, info(A, 'A'), info(B, 'B')), kp);
      const tb = h('table', { class: 'mg-tbl' }, h('thead', null, h('tr', null, h('th', { text: '구역' }), h('th', { text: 'A 의 내용' }), h('th', { text: 'B 의 내용' }), h('th', { text: '가져올 곳' }))));
      const body = h('tbody');
      rows.forEach((s) => {
        picks[s.id] = s.a.exists && !s.b.exists ? 'a' : s.b.exists && !s.a.exists ? 'b' : 'a';
        const cell = (c) => h('td', { class: 'mg-c' + (c.exists ? '' : ' none') }, c.exists ? h('code', { text: c.text || '(있음)' }) : '없음');
        const mkRadio = (k, enabled) => { const rd = h('input', { type: 'radio', name: 'mg-' + s.id, value: k, disabled: !enabled }); rd.checked = picks[s.id] === k; rd.addEventListener('change', () => { picks[s.id] = k; }); return h('label', null, rd, ' ' + k.toUpperCase()); };
        body.appendChild(h('tr', null, h('td', null, h('b', { text: s.label }), s.identical ? h('small', { text: ' 같음' }) : null), cell(s.a), cell(s.b), h('td', { class: 'mg-pick' }, mkRadio('a', s.a.exists), mkRadio('b', s.b.exists))));
      });
      tb.appendChild(body); box.appendChild(h('div', { class: 'mg-scroll' }, tb));
      const note = h('p', { class: 'ac-note' }); const nm = (u, t) => `${t}(${u.email || u.uid}${u.displayName ? ' · ' + u.displayName : ''})`;
      const sync = () => { const o = keep === 'a' ? B : A, k = keep === 'a' ? A : B, kt = keep === 'a' ? 'A' : 'B', ot = keep === 'a' ? 'B' : 'A'; const moved = o.providers.filter((p) => !k.providers.includes(p) && p !== 'password').map((p) => PROV[p] || p).join('·'); note.textContent = `${nm(k, kt)} 계정이 남고, ${nm(o, ot)} 계정은 삭제돼요. ` + (moved ? `${moved} 로그인은 남는 계정에 이어 붙어요. ` : '') + (o.providers.includes('password') && !k.providers.includes('password') ? '이메일 비밀번호는 옮길 수 없어서, 필요하면 남는 이메일로 비밀번호 재설정을 안내해 주세요.' : ''); }; sync();
      const ack = h('input', { type: 'checkbox' }); const go = h('button', { type: 'button', class: 'btn btn-danger btn-sm', text: '계정 합치기', disabled: true });
      ack.addEventListener('change', () => { go.disabled = !ack.checked; });
      const back = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '다시 고르기' }); back.addEventListener('click', pick);
      box.append(note, h('label', { class: 'mg-ack' }, ack, ' 합치면 되돌릴 수 없다는 것을 확인했어요. (바꾸기 전 데이터는 서버에 백업으로 남아요)'), h('div', { class: 'mg-foot' }, back, go));
      go.addEventListener('click', () => guard(go, async () => {
        const kuid = keep === 'a' ? A.uid : B.uid, fuid = keep === 'a' ? B.uid : A.uid, kk = keep;
        const choices = {}; rows.forEach((s) => { choices[s.id] = picks[s.id] === kk ? 'keep' : 'from'; });
        if (!(await askConfirm({ title: '정말 합칠까요?', message: `${(keep === 'a' ? A : B).email || kuid} 계정만 남기고 ${(keep === 'a' ? B : A).email || fuid} 계정은 삭제해요. 되돌릴 수 없어요.`, okText: '합치기', danger: true }))) return;
        const res = await api('merge', { keep: kuid, from: fuid, choices, confirm: 'MERGE' });
        const msgs = [`합쳤어요. 구역 ${res.copied.length}개를 가져왔어요.`];
        if (res.linked.length) msgs.push(`${res.linked.map((p) => PROV[p] || p).join('·')} 로그인을 남은 계정에 연결했어요.`);
        if (res.notes.includes('password_not_moved')) msgs.push('이메일 비밀번호는 옮길 수 없어요. 사용자에게 비밀번호 재설정을 안내해 주세요.');
        if (res.notes.some((n) => n.startsWith('link_failed'))) msgs.push('일부 로그인 방법을 연결하지 못했어요. 백업(' + res.backup + ')을 확인해 주세요.');
        toast(msgs.join(' '), res.notes.some((n) => n.startsWith('link_failed')) ? 'err' : undefined); close(); closeDrawer(); await load(true);
      }));
    }
    pick();
  }

  async function openDrawer(uid) {
    selUid = uid;
    $('.ac-body').classList.add('has-drawer');
    drawer().hidden = false;
    drawer().textContent = '불러오는 중…';
    renderRows();
    try {
      const r = await api('get', { uid });
      detail.set(uid, r.user);
      upsert(r.user);
    } catch (e) { console.error(e); drawer().textContent = explain(e); return; }
    if (selUid === uid) renderDrawer(uid);
  }

  function field(label, input, btn) {
    return h('div', { class: 'fld' }, h('span', { text: label }), h('div', { class: 'inline' }, input, btn));
  }

  function renderDrawer(uid) {
    const u = detail.get(uid) || users.find((x) => x.uid === uid);
    if (!u) return;
    const me = u.uid === meUid();
    const box = drawer();
    box.textContent = '';

    const close = h('button', { type: 'button', class: 'x', 'aria-label': '닫기', text: '✕' });
    close.addEventListener('click', closeDrawer);
    box.appendChild(h('div', { class: 'ac-dh' }, avatar(u, true),
      h('div', null, h('b', { text: u.displayName || '(이름 없음)' }), h('small', { text: u.email || '(이메일 없음)' }), h('div', null, statusPills(u))), close));

    // 상세 정보
    const c = u.consent;
    const consentText = c ? `${c.version || '-'} · ${fmtTime(c.at)}${c.marketing ? ' · 소식 수신 동의' : ''}` : '동의 기록 없음 (다음 로그인 때 받아요)';
    const copy = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '복사' });
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(u.uid); toast('UID를 복사했어요'); } catch (e) { toast('복사하지 못했어요.', 'err'); } });
    box.appendChild(h('div', { class: 'ac-sec' }, h('h4', { text: '상세 정보' }),
      h('dl', { class: 'kv' },
        h('dt', { text: 'UID' }), h('dd', null, h('code', { text: u.uid }), ' ', copy),
        h('dt', { text: '로그인 방식' }), h('dd', { text: provLabel(u) }),
        h('dt', { text: '이메일 인증' }), h('dd', { text: u.emailVerified ? '인증됨' : '인증 전' }),
        h('dt', { text: '가입일' }), h('dd', { text: u.createdAt ? fmtTime(u.createdAt) : '-' }),
        h('dt', { text: '마지막 로그인' }), h('dd', { text: u.lastSignInAt ? fmtTime(u.lastSignInAt) : '기록 없음' }),
        h('dt', { text: '약관 동의' }), h('dd', { text: consentText }),
        h('dt', { text: '프로필 사진' }), h('dd', { text: u.photoURL ? '주소로 설정됨' : (u.hasAvatar ? '관리자 화면용 업로드 사진' : '없음') }))));

    // 프로필 수정
    const nameIn = h('input', { type: 'text', maxlength: '80', value: u.displayName || '', 'aria-label': '표시 이름' });
    const nameBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '저장' });
    nameBtn.addEventListener('click', () => guard(nameBtn, async () => {
      const r = await api('update', { uid, displayName: nameIn.value.trim() });
      merge(uid, r.user); toast('이름을 저장했어요.');
    }));
    const mailIn = h('input', { type: 'email', value: u.email || '', 'aria-label': '이메일' });
    const mailBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '바꾸기' });
    mailBtn.addEventListener('click', () => guard(mailBtn, async () => {
      const next = mailIn.value.trim();
      if (!next || next === u.email) { toast('바꿀 이메일을 입력해 주세요.', 'err'); return; }
      if (!(await askConfirm({ title: '이메일을 바꿀까요?', message: `${u.email || '(없음)'} → ${next}\n이 계정은 앞으로 새 이메일로 로그인해요.`, okText: '바꾸기' }))) return;
      const r = await api('update', { uid, email: next });
      merge(uid, r.user); toast('이메일을 바꿨어요.');
    }));
    box.appendChild(h('div', { class: 'ac-sec' }, h('h4', { text: '프로필' }), field('표시 이름', nameIn, nameBtn), field('이메일', mailIn, mailBtn)));

    // 인증 · 비밀번호
    const verBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: u.emailVerified ? '인증 해제' : '인증됨으로 처리' });
    verBtn.addEventListener('click', () => guard(verBtn, async () => {
      if (!(await askConfirm({ title: u.emailVerified ? '이메일 인증을 해제할까요?' : '이메일 인증됨으로 처리할까요?', message: u.email || u.uid, okText: '확인' }))) return;
      const r = await api('update', { uid, emailVerified: !u.emailVerified });
      merge(uid, r.user); toast('이메일 인증 상태를 바꿨어요.');
    }));
    const pwIn = h('input', { type: 'password', autocomplete: 'new-password', placeholder: '새 비밀번호 (6자 이상)', 'aria-label': '새 비밀번호' });
    const pwBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '설정' });
    pwBtn.addEventListener('click', () => guard(pwBtn, async () => {
      if (pwIn.value.length < 6) { toast('비밀번호는 6자 이상으로 해 주세요.', 'err'); return; }
      if (!(await askConfirm({ title: '비밀번호를 직접 설정할까요?', message: `${u.email || u.uid} 의 비밀번호가 바로 바뀌어요. 본인에게 안전하게 알려 주세요.`, okText: '설정', danger: true }))) return;
      await api('update', { uid, password: pwIn.value });
      pwIn.value = ''; toast('비밀번호를 설정했어요.');
    }));
    const resetBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '재설정 메일 보내기' });
    resetBtn.addEventListener('click', () => guard(resetBtn, async () => {
      if (!u.email) { toast('이메일이 없는 계정이에요.', 'err'); return; }
      if (!(await askConfirm({ title: '재설정 메일을 보낼까요?', message: `${u.email} 로 비밀번호 재설정 링크가 발송돼요.`, okText: '보내기' }))) return;
      await P.resetPassword(u.email); toast('재설정 메일을 보냈어요.');
    }));
    box.appendChild(h('div', { class: 'ac-sec' }, h('h4', { text: '인증 · 비밀번호' }),
      verBtn, resetBtn, field('새 비밀번호 직접 설정', pwIn, pwBtn)));

    // 권한 · 접근
    const canRoles = !!ctx.getMe().perms.roles;
    const adminBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: u.admin ? '관리자 권한 해제' : '관리자 권한 부여', disabled: me || !canRoles, title: canRoles ? '' : '관리자 지정은 최고관리자만 할 수 있어요' });
    adminBtn.addEventListener('click', () => guard(adminBtn, async () => {
      if (!(await askConfirm({ title: u.admin ? '관리자 권한을 해제할까요?' : '관리자 권한을 줄까요?', message: `${u.email || u.uid} ${u.admin ? '는 더 이상 관리자 화면을 쓸 수 없어요.' : '는 "편집 담당" 등급으로 시작해요. (아래 "관리자 등급"에서 바꿀 수 있어요)'}`, okText: u.admin ? '해제' : '부여', danger: !u.admin }))) return;
      const r = await api('setAdmin', { uid, admin: !u.admin });
      merge(uid, { admin: !u.admin, role: !u.admin ? { grade: ctx.Roles.DEFAULT_NEW } : null }); toast('관리자 권한을 바꿨어요.');
    }));
    const disBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: u.disabled ? '계정 활성화' : '계정 비활성화', disabled: me });
    disBtn.addEventListener('click', () => guard(disBtn, async () => {
      if (!(await askConfirm({ title: u.disabled ? '계정을 다시 활성화할까요?' : '계정을 비활성화할까요?', message: u.disabled ? '다시 로그인할 수 있게 돼요.' : '이 계정은 로그인할 수 없게 되고, 이미 로그인한 기기도 곧 로그아웃돼요.', okText: u.disabled ? '활성화' : '비활성화', danger: !u.disabled }))) return;
      const r = await api('update', { uid, disabled: !u.disabled });
      merge(uid, r.user); toast(r.user.disabled ? '계정을 비활성화했어요.' : '계정을 활성화했어요.');
    }));
    const revBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '모든 기기에서 로그아웃시키기' });
    revBtn.addEventListener('click', () => guard(revBtn, async () => {
      if (!(await askConfirm({ title: '모든 기기에서 로그아웃시킬까요?', message: `${u.email || u.uid} 가 로그인해 둔 모든 기기의 로그인이 풀려요.`, okText: '로그아웃시키기', danger: true }))) return;
      await api('revoke', { uid }); toast('모든 기기의 로그인을 해제했어요.');
    }));
    box.appendChild(h('div', { class: 'ac-sec' }, h('h4', { text: '권한 · 접근' }), adminBtn, disBtn, revBtn,
      me ? h('p', { class: 'ac-note', text: '본인 계정은 관리자 권한 변경·비활성화·삭제를 할 수 없어요. (스스로 잠기는 것을 막기 위해서예요)' }) : null));

    // 관리자 등급 (최고관리자만 바꿀 수 있어요)
    if (u.admin) {
      const R = ctx.Roles, cur = R.resolve(u.role || null);
      const sel = h('select', { 'aria-label': '관리자 등급', disabled: !canRoles || me });
      Object.keys(R.GRADES).forEach((g) => { const o = h('option', { value: g, text: R.GRADES[g].label }); if (g === cur.grade) o.selected = true; sel.appendChild(o); });
      const boxes = {}, list = h('div', { class: 'perm-list' });
      const paint = (grade, over) => {
        const eff = R.resolve({ grade, perms: over });
        list.textContent = '';
        R.PERMS.forEach((p) => {
          const cb = h('input', { type: 'checkbox' });
          cb.checked = !!eff.perms[p.id];
          cb.disabled = !canRoles || me || grade === 'owner' || p.id === 'roles';
          boxes[p.id] = cb;
          list.appendChild(h('label', { class: 'perm-row' }, cb, h('span', null, h('b', { text: p.label }), h('small', { text: p.desc }))));
        });
      };
      paint(cur.grade, u.role && u.role.perms);
      sel.addEventListener('change', () => paint(sel.value, null));
      const saveBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '등급 저장', disabled: !canRoles || me });
      saveBtn.addEventListener('click', () => guard(saveBtn, async () => {
        const perms = {}; R.PERMS.forEach((p) => { if (p.id !== 'roles') perms[p.id] = boxes[p.id].checked; });
        const next = { grade: sel.value, perms };
        if (!(await askConfirm({ title: '관리자 등급을 바꿀까요?', message: `${u.email || u.uid} → ${R.GRADES[sel.value].label}`, okText: '저장', danger: sel.value === 'owner' }))) return;
        const r = await api('setRole', { uid, role: next });
        merge(uid, { role: r.role }); toast('관리자 등급을 저장했어요.');
      }));
      box.appendChild(h('div', { class: 'ac-sec' }, h('h4', { text: '관리자 등급' }), sel, list, saveBtn,
        !canRoles ? h('p', { class: 'ac-note', text: '등급은 최고관리자만 바꿀 수 있어요.' }) : me ? h('p', { class: 'ac-note', text: '본인의 등급은 바꿀 수 없어요.' }) : h('p', { class: 'ac-note', text: '등급 기본값에서 항목을 켜거나 꺼서 개별로 조정할 수 있어요. 방문자 화면 편집·게시는 Firebase 규칙이 최종 확인해요.' })));
    }

    // 삭제
    const delBtn = h('button', { type: 'button', class: 'btn danger btn-sm', text: '계정 삭제', disabled: me });
    delBtn.addEventListener('click', () => guard(delBtn, async () => {
      const word = ctx.confirmWord(u);
      if (!(await askConfirm({
        title: '계정을 삭제할까요?',
        message: `${u.email || u.uid} 계정이 Firebase 인증(Auth)에서 삭제되고, 이 계정의 DB 기록(프로필·동의·PAL Canva 디자인 등)도 함께 지워져요. 되돌릴 수 없어요.`,
        okText: '삭제', danger: true, requireText: word
      }))) return;
      const r = await api('delete', { uid });
      users = users.filter((x) => x.uid !== uid); detail.delete(uid);
      closeDrawer();
      toast(r.warnings && r.warnings.length ? '계정은 삭제했지만 일부 기록 정리는 실패했어요. "동기화 점검"에서 확인해 주세요.' : '계정을 삭제했어요. (Auth와 DB 기록 모두)', r.warnings && r.warnings.length ? 'err' : '');
    }));
    // 계정 통합: 같은 사람이 Google 과 이메일로 따로 가입해 계정이 둘일 때 하나로 합쳐요
    const mgBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '다른 계정과 합치기…' });
    mgBtn.addEventListener('click', () => openMergeDialog(u));
    box.appendChild(h('div', { class: 'ac-sec' }, h('h4', { text: '계정 통합' }), mgBtn,
      h('p', { class: 'ac-note', text: '같은 사람이 Google 과 이메일로 따로 가입해 계정이 둘이 됐을 때 쓰세요. 남길 이메일을 고르고, 요금제·역할 같은 구역마다 어느 계정 것을 가져올지 비교해서 정해요.' })));
    box.appendChild(h('div', { class: 'ac-sec' }, h('h4', { text: '위험 구역' }), delBtn));
  }

  function merge(uid, patch) {
    const base = detail.get(uid) || users.find((x) => x.uid === uid) || {};
    const next = { ...base, ...patch };
    detail.set(uid, next);
    upsert({ ...next });
    if (selUid === uid) renderDrawer(uid);
  }

  // ---------- 계정 추가 ----------
  const mAdd = $('#modal-adduser');
  const bindModal = (m) => {
    m.addEventListener('mousedown', (e) => { if (e.target === m) m.hidden = true; });
    m.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) m.hidden = true; });
  };
  bindModal(mAdd); bindModal($('#modal-audit'));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!mAdd.hidden) mAdd.hidden = true; if (!$('#modal-audit').hidden) $('#modal-audit').hidden = true; } });

  $('#ac-add').addEventListener('click', () => {
    ['#au-email', '#au-pw', '#au-name'].forEach((s) => ($(s).value = ''));
    $('#au-verified').checked = false; $('#au-admin').checked = false;
    $('#au-msg').hidden = true; mAdd.hidden = false; $('#au-email').focus();
  });
  $('#au-save').addEventListener('click', (e) => guard(e.currentTarget, async () => {
    const email = $('#au-email').value.trim(), password = $('#au-pw').value;
    const msg = $('#au-msg');
    msg.hidden = true;
    if (!email) { msg.hidden = false; msg.dataset.k = 'err'; msg.textContent = '이메일을 입력해 주세요.'; return; }
    if (password.length < 6) { msg.hidden = false; msg.dataset.k = 'err'; msg.textContent = '비밀번호는 6자 이상으로 해 주세요.'; return; }
    const wantAdmin = $('#au-admin').checked;
    if (!(await askConfirm({ title: '계정을 만들까요?', message: `${email}${wantAdmin ? ' (관리자 권한 포함)' : ''}`, okText: '만들기', danger: wantAdmin }))) return;
    try {
      const r = await api('create', { email, password, displayName: $('#au-name').value.trim(), emailVerified: $('#au-verified').checked, admin: wantAdmin });
      upsert(r.user); mAdd.hidden = true; toast('계정을 만들었어요.');
    } catch (err) { msg.hidden = false; msg.dataset.k = 'err'; msg.textContent = explain(err); }
  }));

  // ---------- 동기화 점검 ----------
  async function runAudit() {
    const body = $('#ad-body');
    body.textContent = '점검하는 중… (계정이 많으면 조금 걸려요)';
    $('#modal-audit').hidden = false;
    try {
      const r = await api('audit');
      body.textContent = '';
      body.appendChild(h('div', { class: 'row' }, h('span', { text: 'Firebase 인증(Auth) 계정' }), h('b', { text: `${r.authCount}개` })));
      if (!r.orphans.length) body.appendChild(h('div', { class: 'row' }, h('span', { text: '정리할 남은 기록' }), h('b', { text: '없음 · 모두 맞아요 ✓' })));
      else {
        body.appendChild(h('div', { class: 'row' }, h('span', { text: 'Auth에 없는 계정의 남은 DB 기록' }), h('b', { text: `${r.orphans.length}건` })));
        r.orphans.forEach((o) => body.appendChild(h('div', { class: 'row' }, h('code', { text: o.uid }), h('small', { text: o.nodes.join(' · ') }))));
        const clean = h('button', { type: 'button', class: 'btn danger', text: '남은 기록 모두 정리' });
        clean.addEventListener('click', () => guard(clean, async () => {
          if (!(await askConfirm({ title: '남은 기록을 정리할까요?', message: `Auth에 없는 계정 ${r.orphans.length}건의 DB 기록(프로필·관리자 등록·PAL Canva 데이터)이 지워져요. 되돌릴 수 없어요.`, okText: '정리', danger: true }))) return;
          const c = await api('cleanup', { uids: r.orphans.map((o) => o.uid) });
          toast(`${c.cleaned.length}건 정리했어요.`); runAudit();
        }));
        body.appendChild(clean);
      }
      body.appendChild(h('div', { class: 'row' }, h('span', { text: 'DB 프로필(동의 기록)이 없는 Auth 계정' }), h('b', { text: `${r.noProfile.length}개` })));
      if (r.noProfile.length) body.appendChild(h('p', { class: 'ac-note', text: '관리자가 직접 만들었거나 이전에 가입한 계정이에요. 해당 사용자가 다음에 로그인하면 약관 동의를 다시 받고, 그때 기록이 생겨요.' }));
    } catch (e) { console.error(e); body.textContent = explain(e); }
  }
  $('#ac-audit').addEventListener('click', async () => {
    if (await askConfirm({ title: '동기화를 점검할까요?', message: 'Auth와 데이터베이스의 사용자 기록을 비교만 해요. 점검만으로는 아무것도 지워지지 않아요.', okText: '점검' })) runAudit();
  });

  // ---------- 상단 도구 ----------
  $('#ac-mine').addEventListener('click', () => ctx.openMine());
  $('#ac-refresh').addEventListener('click', () => { detail.clear(); load(true); if (selUid) openDrawer(selUid); });
  $('#ac-more').addEventListener('click', () => load(false));
  $('#ac-q').addEventListener('input', renderRows);
  $('#ac-f').addEventListener('change', renderRows);

  return {
    show() { if (!loadedOnce) load(true); else renderRows(); }
  };
}
