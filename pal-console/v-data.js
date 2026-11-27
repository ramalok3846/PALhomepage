// Authentication(회원) · Realtime Database · Firestore · Storage 화면
import { ico } from './icons.js';
import { h, n, ago, fmtTime, bytes, page, stat, modal, confirmBox, toast, copy } from './util.js';

export function dataModule(ctx) {
  const { P, db, rtdb, app, DB_URL } = ctx;
  const { ref, get, set, update, remove, push } = rtdb;

  // ============ Authentication ============
  async function accountsApi(body) {
    const tk = await P.getIdToken(false);
    const r = await fetch('/api/admin-accounts', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.ok === false) { const e = new Error((j && (j.message || j.error)) || 'HTTP ' + r.status); e.code = j && j.error; throw e; }
    return j;
  }
  async function auth(root) {
    root.append(page('Authentication', 'PAL 통합 로그인에 가입한 회원이에요. (계정 수정·삭제는 관리자 화면의 계정 관리와 같은 서버 기능을 써요)'));
    if (!ctx.me.perms.accounts) return root.appendChild(h('div', { class: 'warnbox', text: '계정 관리 권한이 없는 등급이에요.' }));
    const holder = h('div'); root.appendChild(holder);
    let users = [], token = null, q = '';
    let stats = null; try { stats = await accountsApi({ action: 'stats' }); } catch (e) { if (e.code === 'server_misconfigured') return holder.appendChild(h('div', { class: 'warnbox', text: '서버 환경변수(FIREBASE_*)가 설정되지 않았어요. docs/DEPLOY.md 를 확인해 주세요.' })); }
    const tbl = h('div', { class: 'scroll-x' }), more = h('button', { class: 'btn btn-sm', text: '더 불러오기' });
    const search = h('input', { type: 'search', placeholder: '이메일·이름 검색 (불러온 목록 안에서)', oninput: () => { q = search.value.trim().toLowerCase(); draw(); } });
    const draw = () => {
      const rows = users.filter((u) => !q || (u.email || '').toLowerCase().includes(q) || (u.displayName || '').toLowerCase().includes(q) || u.uid.includes(q));
      tbl.replaceChildren(rows.length ? h('table', { class: 't' }, h('thead', null, h('tr', null, ['사용자', '로그인 방식', '가입일', '마지막 로그인', '상태', ''].map((x) => h('th', { text: x })))), h('tbody', null, rows.map((u) => h('tr', null,
        h('td', null, h('div', { style: 'font-weight:600', text: u.displayName || '(이름 없음)' }), h('div', { class: 'mono', style: 'font-size:12px;color:var(--muted)', text: u.email || u.uid })),
        h('td', { text: (u.providers || []).join(', ') || '-' }), h('td', { text: u.createdAt ? fmtTime(u.createdAt) : '-' }), h('td', { text: u.lastSignInAt ? ago(u.lastSignInAt) : '-' }),
        h('td', null, u.admin ? h('span', { class: 'pill ok', text: '관리자' }) : null, ' ', u.disabled ? h('span', { class: 'pill bad', text: '비활성' }) : null, ' ', u.emailVerified === false ? h('span', { class: 'pill warn', text: '미인증' }) : null),
        h('td', null, h('button', { class: 'btn btn-sm', text: '상세', onclick: () => detail(u) })))))) : h('p', { class: 'empty', text: '표시할 회원이 없어요.' }));
      more.hidden = !token;
    };
    async function loadMore() { more.disabled = true; try { const j = await accountsApi({ action: 'list', pageSize: 100, pageToken: token || undefined }); users = users.concat(j.users || []); token = j.nextPageToken || null; draw(); } catch (e) { toast(e.message, 'err'); } more.disabled = false; }
    more.onclick = loadMore;
    function detail(u) {
      const body = h('div', { style: 'display:grid;gap:8px' }, h('div', { class: 'mono', text: 'UID ' + u.uid }), h('div', { text: '이메일: ' + (u.email || '-') }), h('div', { text: '가입: ' + (u.createdAt ? fmtTime(u.createdAt) : '-') }), h('div', { text: '마지막 로그인: ' + (u.lastSignInAt ? fmtTime(u.lastSignInAt) : '-') }));
      const act = (text, fn, danger) => ({ text, danger, onclick: async (close) => { try { await fn(); close(); toast('처리했어요'); u = null; users = []; token = null; await loadMore(); } catch (e) { toast(e.message, 'err'); } } });
      modal({ title: u.displayName || u.email || '회원', body, actions: [{ text: '닫기' },
        act(u.disabled ? '활성화' : '비활성화', () => accountsApi({ action: 'update', uid: u.uid, disabled: !u.disabled })),
        act('모든 기기 로그아웃', () => accountsApi({ action: 'revoke', uid: u.uid })),
        { text: '삭제', danger: true, onclick: async (close) => { if (!(await confirmBox('회원 삭제', `${u.email || u.uid} 계정을 삭제할까요? 되돌릴 수 없어요.`, '삭제', true))) return; try { await accountsApi({ action: 'delete', uid: u.uid }); close(); toast('삭제했어요'); users = []; token = null; loadMore(); } catch (e) { toast(e.message, 'err'); } } }] });
    }
    holder.append(
      stats ? h('div', { class: 'card', style: 'margin-bottom:16px' }, h('div', { class: 'stats' }, stat('전체 회원', n(stats.total) + (stats.capped ? '+' : '')), stat('최근 7일 가입', n(stats.week)), stat('관리자', n(stats.admins)), stat('비활성', n(stats.disabled)), stat('이메일 미인증', n(stats.unverified)))) : null,
      h('div', { class: 'toolbar' }, search), h('section', { class: 'card' }, tbl, h('div', { style: 'margin-top:10px' }, more)));
    await loadMore();
  }

  // ============ Realtime Database ============
  const rest = async (path, qs) => {
    const tk = await P.getIdToken(false);
    const r = await fetch(`${DB_URL}/${path}.json?${qs || ''}${qs ? '&' : ''}auth=${encodeURIComponent(tk)}`, { cache: 'no-store' });
    if (!r.ok) { const e = new Error(r.status === 401 || r.status === 403 ? 'permission_denied' : 'HTTP ' + r.status); throw e; }
    return r.json();
  };
  async function rtdbView(root) {
    const st = ctx.state.rtdb || (ctx.state.rtdb = { path: '' });
    root.append(page('Realtime Database', DB_URL));
    if (!ctx.me.owner) root.appendChild(h('div', { class: 'warnbox', text: '전체 탐색은 최고관리자 전용이에요. 다른 등급은 허용된 경로만 열려요.' }));
    const crumbs = h('div', { class: 'crumbs' }), panel = h('section', { class: 'card' }); root.append(crumbs, panel);
    const go = (p) => { st.path = p.replace(/^\/+|\/+$/g, ''); show(); };
    async function show() {
      const parts = st.path ? st.path.split('/') : [];
      crumbs.replaceChildren(h('button', { class: 'btn-link', text: 'pal-inte-db', onclick: () => go('') }), ...parts.flatMap((p, i) => ['/', h('button', { class: 'btn-link', text: p, onclick: () => go(parts.slice(0, i + 1).join('/')) })]));
      panel.replaceChildren(h('p', { class: 'empty', text: '불러오는 중…' }));
      try {
        const shallow = await rest(st.path, 'shallow=true');
        const isObj = shallow && typeof shallow === 'object';
        const keys = isObj ? Object.keys(shallow).sort() : [];
        const head = h('div', { class: 'toolbar' },
          h('button', { class: 'btn btn-sm', text: '+ 항목 추가', onclick: () => editor(st.path ? st.path + '/' : '', '', true) }),
          h('button', { class: 'btn btn-sm', text: isObj ? 'JSON 전체 보기·편집' : '값 편집', onclick: () => editor(st.path, shallow, false) }),
          h('button', { class: 'btn btn-sm', text: '내보내기(.json)', onclick: () => exportJson() }),
          st.path ? h('button', { class: 'btn btn-sm danger', text: '이 항목 삭제', onclick: () => del(st.path) }) : null);
        const body = isObj ? (keys.length ? h('div', { class: 'tree' }, keys.map((k) => h('div', { class: 'row', onclick: () => go((st.path ? st.path + '/' : '') + k) }, h('span', null, shallow[k] === true ? ico('folder', 15) : '·'), h('span', { class: 'k', text: k }), h('span', { class: 'v', text: shallow[k] === true ? '' : '' })))) : h('p', { class: 'empty', text: '비어 있어요.' })) : h('pre', { class: 'json', text: JSON.stringify(shallow, null, 2) });
        panel.replaceChildren(head, body);
      } catch (e) { panel.replaceChildren(h('div', { class: 'warnbox', text: e.message === 'permission_denied' ? '이 경로를 읽을 권한이 없어요. (수정된 Firebase 규칙을 콘솔에 게시했는지 확인하세요)' : '불러오지 못했어요: ' + e.message })); }
    }
    async function exportJson() {
      try { const v = await rest(st.path, ''); const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(v, null, 2)], { type: 'application/json' })), download: (st.path.replace(/\//g, '_') || 'pal-inte-db') + '.json' }); document.body.appendChild(a); a.click(); a.remove(); ctx.audit('console.rtdb.export', st.path || '/'); } catch (e) { toast(e.message, 'err'); }
    }
    async function del(path) {
      if (!(await confirmBox('삭제', `"${path}" 와 그 아래 모든 데이터를 삭제할까요? 되돌릴 수 없어요.`, '삭제', true))) return;
      try { await remove(ref(db, path)); ctx.audit('console.rtdb.delete', path); toast('삭제했어요'); go(path.split('/').slice(0, -1).join('/')); } catch (e) { toast(/permission/i.test(e.message) ? '쓰기 권한이 없어요 (Firebase 규칙)' : e.message, 'err'); }
    }
    async function editor(path, cur, isNew) {
      let text = '';
      if (!isNew) { try { text = JSON.stringify(await rest(path, ''), null, 2); } catch (e) { return toast(e.message, 'err'); } }
      const p = h('input', { type: 'text', value: path, placeholder: '경로 (예: settings/test)', style: 'width:100%' }), ta = h('textarea', { rows: 14, value: text, placeholder: '값을 JSON 으로 입력 (예: "문자" · 123 · true · {"a":1})' });
      modal({ title: isNew ? '항목 추가' : '값 편집', body: h('div', { style: 'display:grid;gap:10px' }, h('label', { class: 'fld' }, '경로', p), h('label', { class: 'fld' }, '값(JSON)', ta), h('p', { class: 'note', text: '저장하면 해당 경로의 값이 통째로 바뀌어요. 쓰기는 Firebase 규칙이 최종 판단해요.' })), actions: [{ text: '취소' }, { text: '저장', primary: true, onclick: async (close) => {
        const pp = p.value.trim().replace(/^\/+|\/+$/g, ''); if (!pp) return toast('경로를 입력해 주세요', 'err'); let v; try { v = JSON.parse(ta.value); } catch (e) { return toast('JSON 형식이 올바르지 않아요', 'err'); }
        try { await set(ref(db, pp), v); ctx.audit('console.rtdb.set', pp); close(); toast('저장했어요'); go(pp.includes('/') && typeof v !== 'object' ? pp.split('/').slice(0, -1).join('/') : pp); } catch (e) { toast(/permission/i.test(e.message) ? '쓰기 권한이 없어요 (Firebase 규칙)' : e.message, 'err'); }
      } }] });
    }
    show();
  }

  // ============ Firestore ============
  async function firestore(root) {
    root.append(page('Firestore', '연결 확인과 경로 조회만 지원하는 초안이에요. (PAL 은 현재 주로 Realtime Database 를 써요)'));
    const out = h('div'); const path = h('input', { type: 'text', placeholder: '컬렉션 또는 문서 경로 (예: users 또는 users/abc)', style: 'min-width:300px', value: (ctx.state.fs || '') });
    const run = async () => {
      const p = path.value.trim().replace(/^\/+|\/+$/g, ''); ctx.state.fs = p; if (!p) return;
      out.replaceChildren(h('p', { class: 'empty', text: '불러오는 중…' }));
      try {
        const F = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js'); const fdb = F.getFirestore(app);
        const parts = p.split('/'), docs = [];
        if (parts.length % 2 === 0) { const s = await F.getDoc(F.doc(fdb, p)); if (s.exists()) docs.push({ id: s.id, data: s.data() }); }
        else { const s = await F.getDocs(F.query(F.collection(fdb, p), F.limit(50))); s.forEach((d) => docs.push({ id: d.id, data: d.data() })); }
        out.replaceChildren(h('p', { class: 'note', text: `${docs.length}개 문서 (최대 50개)` }), docs.length ? docs.map((d) => h('details', { class: 'card', style: 'margin-bottom:8px' }, h('summary', { class: 'mono', text: d.id }), h('pre', { class: 'json', text: JSON.stringify(d.data, null, 2) }))) : h('p', { class: 'empty', text: '문서가 없어요.' }));
      } catch (e) { out.replaceChildren(h('div', { class: 'warnbox', text: /permission|insufficient/i.test(String(e.message)) ? '권한이 없어요. Firestore 보안 규칙에서 관리자 읽기를 허용해야 해요.' : /not.*found|NOT_FOUND|offline|unavailable/i.test(String(e.message)) ? 'Firestore 데이터베이스가 만들어지지 않았거나 연결할 수 없어요. Firebase 콘솔 > Firestore 에서 생성하세요.' : '불러오지 못했어요: ' + e.message })); }
    };
    root.append(h('div', { class: 'toolbar' }, path, h('button', { class: 'btn btn-primary btn-sm', text: '조회', onclick: run })), out);
    if (ctx.state.fs) run();
  }

  // ============ Storage ============
  async function storage(root) {
    const st = ctx.state.storage || (ctx.state.storage = { path: '' });
    root.append(page('Storage', 'Firebase Storage 파일 목록이에요 (읽기 전용).'));
    const crumbs = h('div', { class: 'crumbs' }), out = h('section', { class: 'card' }); root.append(crumbs, out);
    const S = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js'); const sto = S.getStorage(app);
    const show = async () => {
      const parts = st.path ? st.path.split('/') : [];
      crumbs.replaceChildren(h('button', { class: 'btn-link', text: sto.app.options.storageBucket || '/', onclick: () => { st.path = ''; show(); } }), ...parts.flatMap((p, i) => ['/', h('button', { class: 'btn-link', text: p, onclick: () => { st.path = parts.slice(0, i + 1).join('/'); show(); } })]));
      out.replaceChildren(h('p', { class: 'empty', text: '불러오는 중…' }));
      try {
        const l = await S.list(S.ref(sto, st.path), { maxResults: 200 });
        const files = await Promise.all(l.items.map(async (it) => { try { const m = await S.getMetadata(it); return { name: it.name, size: m.size, type: m.contentType, updated: m.updated, url: await S.getDownloadURL(it) }; } catch (e) { return { name: it.name, size: 0 }; } }));
        out.replaceChildren(l.prefixes.length + files.length ? h('table', { class: 't' }, h('thead', null, h('tr', null, ['이름', '크기', '형식', '수정'].map((x) => h('th', { text: x })))), h('tbody', null,
          l.prefixes.map((p) => h('tr', null, h('td', null, h('button', { class: 'btn-link', onclick: () => { st.path = p.fullPath; show(); } }, ico('folder', 15), ' ' + p.name)), h('td'), h('td'), h('td'))),
          files.map((f) => h('tr', null, h('td', null, f.url ? h('a', { href: f.url, target: '_blank', rel: 'noopener', text: f.name }) : f.name), h('td', { text: bytes(f.size || 0) }), h('td', { text: f.type || '' }), h('td', { text: f.updated ? fmtTime(f.updated) : '' }))))) : h('p', { class: 'empty', text: '비어 있어요.' }));
      } catch (e) { out.replaceChildren(h('div', { class: 'warnbox', text: /unauthorized|permission/i.test(String(e.code || e.message)) ? '권한이 없어요. Storage 보안 규칙에서 관리자 읽기를 허용해야 해요.' : '불러오지 못했어요: ' + (e.code || e.message) })); }
    };
    show();
  }

  return { auth, rtdb: rtdbView, firestore, storage };
}
