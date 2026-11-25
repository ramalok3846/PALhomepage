// API 키 · Firebase 키 · 활동 로그 · 설정 화면
import { h, n, ago, fmtTime, page, modal, confirmBox, toast, copy, $$ } from './util.js';

const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const rand = (len) => [...crypto.getRandomValues(new Uint8Array(len))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const SCOPES = [
  { id: 'ai', label: 'AI 호출', desc: '빨드 AI 등 AI 기능 (AI 연결은 나중에 붙여요)' },
  { id: 'data.read', label: '데이터 읽기', desc: 'PAL 데이터를 읽기 전용으로 가져가요' },
  { id: 'data.write', label: '데이터 쓰기', desc: 'PAL 데이터를 만들거나 바꿔요' },
  { id: 'analytics.read', label: '통계 읽기', desc: '접속 통계를 읽어요' },
];

export function keysModule(ctx) {
  const { db, rtdb, app } = ctx;
  const { ref, get, set, update, remove } = rtdb;
  const canKeys = () => ctx.me.perms.apikeys;

  async function keys(root, apps) {
    const st = ctx.state.keys || (ctx.state.keys = { tab: 'pal' });
    root.append(page('키 관리', 'PAL API 키와 Firebase 키를 발급·관리해요.'));
    if (!canKeys()) root.appendChild(h('div', { class: 'warnbox', text: '키를 만들거나 폐기하려면 "PAL 콘솔 키 발급·관리" 권한이 필요해요. (보기만 가능)' }));
    const seg = h('div', { class: 'seg', role: 'group', style: 'margin-bottom:14px' }, [['pal', 'PAL API 키'], ['fb', 'Firebase 키']].map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(st.tab === id), text: t, onclick: () => { st.tab = id; ctx.rerender(); } })));
    root.appendChild(seg);
    return st.tab === 'pal' ? palKeys(root, apps) : fbKeys(root, apps);
  }

  // ---- PAL API 키: 브라우저에서 만들고 해시(SHA-256)만 저장해요. 원문은 만들 때 딱 한 번만 보여요. ----
  async function palKeys(root, apps) {
    let all = {}; try { all = (await get(ref(db, 'apiKeys'))).val() || {}; } catch (e) { return root.appendChild(h('div', { class: 'warnbox', text: '불러오지 못했어요 (Firebase 규칙을 콘솔에 게시했는지 확인): ' + e.message })); }
    root.append(h('div', { class: 'toolbar' }, h('button', { class: 'btn btn-primary btn-sm', text: '+ API 키 발급', disabled: !canKeys(), onclick: () => create(apps) })),
      h('p', { class: 'note', text: '서버(API)에서 키를 확인할 때는 받은 키를 SHA-256 으로 해시해 apiKeys/{id}/hash 와 비교하고, 폐기(revoked)·범위(scopes)·앱(apps)을 함께 검사해요. (AI 연결 시 이 방식으로 붙여요)' }));
    const rows = Object.entries(all).map(([id, k]) => ({ id, ...k })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    root.appendChild(h('section', { class: 'card' }, rows.length ? h('div', { class: 'scroll-x' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['이름', '키', '범위', '앱', '만든 사람', '상태', ''].map((x) => h('th', { text: x })))), h('tbody', null, rows.map((k) => h('tr', null,
      h('td', { text: k.name || '(이름 없음)' }), h('td', { class: 'mono', text: (k.prefix || '') + '…' }), h('td', { text: (k.scopes || []).join(', ') || '-' }), h('td', { text: !k.apps || k.apps.includes('*') ? '모든 앱' : k.apps.join(', ') }),
      h('td', null, h('div', { text: k.createdBy || '' }), h('div', { style: 'font-size:12px;color:var(--faint)', text: k.createdAt ? fmtTime(k.createdAt) : '' })),
      h('td', null, k.revoked ? h('span', { class: 'pill bad', text: '폐기됨' }) : h('span', { class: 'pill ok', text: '사용 중' })),
      h('td', null, h('div', { style: 'display:flex;gap:6px' },
        k.revoked ? null : h('button', { class: 'btn btn-sm', text: '폐기', disabled: !canKeys(), onclick: async () => { if (!(await confirmBox('키 폐기', `"${k.name}" 키를 폐기할까요? 이 키를 쓰는 연동이 즉시 막혀요.`, '폐기', true))) return; try { await update(ref(db, 'apiKeys/' + k.id), { revoked: true, revokedAt: Date.now(), revokedBy: ctx.myEmail() }); ctx.audit('console.key.revoke', k.name); toast('폐기했어요'); ctx.rerender(); } catch (e) { toast(e.message, 'err'); } } }),
        h('button', { class: 'btn btn-sm', text: '삭제', disabled: !canKeys(), onclick: async () => { if (!(await confirmBox('키 삭제', `"${k.name}" 기록을 삭제할까요?`, '삭제', true))) return; try { await remove(ref(db, 'apiKeys/' + k.id)); ctx.audit('console.key.delete', k.name); ctx.rerender(); } catch (e) { toast(e.message, 'err'); } } })))))))) : h('p', { class: 'empty', text: '발급한 키가 없어요.' })));
  }
  function create(apps) {
    const name = h('input', { type: 'text', placeholder: '예: 빨드 AI 서버', maxlength: 60 });
    const sc = SCOPES.map((s) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', value: s.id, checked: s.id === 'ai' }), h('span', null, h('b', { text: s.label }), ' — ' + s.desc)));
    const ap = [h('label', { class: 'chk' }, h('input', { type: 'checkbox', value: '*', checked: true }), '모든 앱')].concat(apps.map((a) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', value: a.id }), a.name)));
    const body = h('div', { style: 'display:grid;gap:10px' }, h('label', { class: 'fld' }, '이름', name), h('div', { class: 'fld' }, '허용 범위', sc), h('div', { class: 'fld' }, '사용할 수 있는 앱', h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:4px' }, ap)));
    modal({ title: 'PAL API 키 발급', body, actions: [{ text: '취소' }, { text: '발급', primary: true, onclick: async (close) => {
      if (!name.value.trim()) return toast('이름을 입력해 주세요', 'err');
      const scopes = sc.map((l) => l.querySelector('input')).filter((i) => i.checked).map((i) => i.value); if (!scopes.length) return toast('범위를 하나 이상 골라 주세요', 'err');
      let appsSel = ap.map((l) => l.querySelector('input')).filter((i) => i.checked).map((i) => i.value); if (!appsSel.length) return toast('앱을 하나 이상 골라 주세요', 'err'); if (appsSel.includes('*')) appsSel = ['*'];
      const secret = 'pal_live_' + rand(24), id = 'k' + Date.now().toString(36) + rand(3);
      try {
        await set(ref(db, 'apiKeys/' + id), { name: name.value.trim().slice(0, 60), prefix: secret.slice(0, 13), hash: await sha256(secret), scopes, apps: appsSel, createdAt: Date.now(), createdBy: ctx.myEmail(), revoked: false });
        ctx.audit('console.key.create', name.value.trim()); close();
        modal({ title: '키가 발급됐어요', body: h('div', { style: 'display:grid;gap:10px' }, h('div', { class: 'warnbox', text: '이 키는 지금 한 번만 보여요. 안전한 곳에 복사해 두세요. 잃어버리면 새로 발급해야 해요.' }), h('div', { class: 'keybox', text: secret })), actions: [{ text: '복사', onclick: () => copy(secret) }, { text: '완료', primary: true, onclick: (c) => { c(); ctx.rerender(); } }] });
      } catch (e) { toast(/permission/i.test(e.message) ? '권한이 없거나 Firebase 규칙이 아직 게시되지 않았어요.' : e.message, 'err'); }
    } }] });
  }

  // ---- Firebase 키: 이 프로젝트의 웹 앱 구성(공개값)을 보여 주고, 앱별 구성 기록을 보관해요. 서비스 계정(비밀) 키는 저장하지 않아요. ----
  async function fbKeys(root, apps) {
    const cfg = app.options || {};
    root.append(h('section', { class: 'card', style: 'margin-bottom:16px' }, h('h3', { text: '이 프로젝트의 웹 앱 구성 (공개 값)' }),
      h('p', { class: 'note', text: '웹 클라이언트 구성은 공개돼도 안전해요(접근은 보안 규칙이 막아요). 앱·서비스에 붙일 때 그대로 복사해 쓰세요.' }),
      h('pre', { class: 'json', text: 'const firebaseConfig = ' + JSON.stringify(cfg, null, 2) + ';' }), h('div', { style: 'margin-top:8px;display:flex;gap:8px;flex-wrap:wrap' }, h('button', { class: 'btn btn-sm', text: '구성 복사', onclick: () => copy('const firebaseConfig = ' + JSON.stringify(cfg, null, 2) + ';') }),
        h('a', { class: 'btn btn-sm', target: '_blank', rel: 'noopener', href: `https://console.firebase.google.com/project/${cfg.projectId}/settings/general`, text: 'Firebase 콘솔 > 프로젝트 설정' }),
        h('a', { class: 'btn btn-sm', target: '_blank', rel: 'noopener', href: `https://console.firebase.google.com/project/${cfg.projectId}/settings/serviceaccounts/adminsdk`, text: '서비스 계정 키 발급 (Firebase 콘솔)' }))),
      h('div', { class: 'warnbox', text: '서비스 계정 비공개 키(JSON)는 이 콘솔에 저장하지 않아요. Firebase 콘솔에서 발급해 Vercel·Cloudflare 환경변수(FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY)에만 넣으세요.' }));
    let all = {}; try { all = (await get(ref(db, 'consoleKeys'))).val() || {}; } catch (e) { return root.appendChild(h('div', { class: 'warnbox', text: '불러오지 못했어요: ' + e.message })); }
    root.append(h('div', { class: 'toolbar' }, h('button', { class: 'btn btn-primary btn-sm', text: '+ 앱별 Firebase 구성 등록', disabled: !canKeys(), onclick: () => addFb(apps) })));
    const rows = Object.entries(all).map(([id, k]) => ({ id, ...k })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    root.appendChild(h('section', { class: 'card' }, rows.length ? rows.map((k) => h('details', { style: 'margin-bottom:8px' }, h('summary', null, h('b', { text: k.name }), ' · ', h('span', { class: 'pill', text: k.app === '*' ? '모든 앱' : k.app }), ' ', h('span', { style: 'color:var(--faint);font-size:12px', text: (k.projectId || '') + ' · ' + ago(k.createdAt) })), h('pre', { class: 'json', text: k.config || '' }), h('div', { style: 'margin-top:6px;display:flex;gap:6px' }, h('button', { class: 'btn btn-sm', text: '복사', onclick: () => copy(k.config || '') }), h('button', { class: 'btn btn-sm', text: '삭제', disabled: !canKeys(), onclick: async () => { if (!(await confirmBox('삭제', `"${k.name}" 구성 기록을 삭제할까요?`, '삭제', true))) return; await remove(ref(db, 'consoleKeys/' + k.id)); ctx.audit('console.fbkey.delete', k.name); ctx.rerender(); } })))) : h('p', { class: 'empty', text: '등록한 구성이 없어요. 앱마다 다른 Firebase 프로젝트를 쓴다면 여기에 정리해 두세요.' })));
  }
  function addFb(apps) {
    const name = h('input', { type: 'text', placeholder: '이름 (예: 도락실 베타)' }), sel = h('select', null, h('option', { value: '*', text: '모든 앱' }), apps.map((a) => h('option', { value: a.id, text: a.name }))), ta = h('textarea', { rows: 9, placeholder: '{ "apiKey": "...", "authDomain": "...", "projectId": "...", "appId": "..." }' });
    modal({ title: 'Firebase 구성 등록', body: h('div', { style: 'display:grid;gap:10px' }, h('label', { class: 'fld' }, '이름', name), h('label', { class: 'fld' }, '앱', sel), h('label', { class: 'fld' }, '웹 앱 구성(JSON)', ta), h('p', { class: 'note', text: '공개 구성만 넣으세요. private_key 가 들어 있으면 저장되지 않아요.' })), actions: [{ text: '취소' }, { text: '등록', primary: true, onclick: async (close) => {
      if (!name.value.trim()) return toast('이름을 입력해 주세요', 'err');
      if (/private_key|BEGIN [A-Z ]*PRIVATE KEY|client_secret/i.test(ta.value)) return toast('비밀 키가 들어 있어요. 공개 구성만 등록할 수 있어요.', 'err');
      let o; try { o = JSON.parse(ta.value); } catch (e) { return toast('JSON 형식이 올바르지 않아요', 'err'); } if (!o.apiKey || !o.projectId) return toast('apiKey 와 projectId 가 필요해요', 'err');
      try { const id = 'f' + Date.now().toString(36); await set(ref(db, 'consoleKeys/' + id), { name: name.value.trim().slice(0, 60), app: sel.value, projectId: String(o.projectId).slice(0, 80), config: JSON.stringify(o, null, 2).slice(0, 4000), createdAt: Date.now(), createdBy: ctx.myEmail() }); ctx.audit('console.fbkey.create', name.value.trim()); close(); toast('등록했어요'); ctx.rerender(); } catch (e) { toast(e.message, 'err'); }
    } }] });
  }

  // ---- 활동 로그 (auditLog: 관리자 화면과 같은 기록) ----
  async function audit(root) {
    root.append(page('활동 로그', '관리자 화면·콘솔에서 일어난 작업 기록이에요 (최근 100건).'));
    if (!ctx.me.perms.roles) return root.appendChild(h('div', { class: 'warnbox', text: '활동 로그는 "관리자 등급 관리" 권한(최고관리자)만 볼 수 있어요.' }));
    try {
      const { query, orderByChild, limitToLast } = rtdb; const rows = []; (await get(query(ref(db, 'auditLog'), orderByChild('ts'), limitToLast(100)))).forEach((s) => { rows.unshift(s.val()); });
      root.appendChild(h('section', { class: 'card' }, rows.length ? h('div', { class: 'scroll-x' }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['시각', '사람', '작업', '대상', '내용'].map((x) => h('th', { text: x })))), h('tbody', null, rows.map((r) => h('tr', null, h('td', { text: fmtTime(r.ts) }), h('td', { text: r.by || '' }), h('td', null, h('span', { class: 'pill', text: r.action })), h('td', { text: r.target || '' }), h('td', { text: r.detail || '' })))))) : h('p', { class: 'empty', text: '기록이 없어요.' })));
    } catch (e) { root.appendChild(h('div', { class: 'warnbox', text: '불러오지 못했어요: ' + e.message })); }
  }

  // ---- 설정 ----
  function settings(root) {
    root.append(page('설정', 'PAL 콘솔 정보와 배포 후 할 일이에요.'),
      h('div', { class: 'grid g2' },
        h('section', { class: 'card' }, h('h3', { text: '내 계정' }), h('p', { text: ctx.myEmail() }), h('p', { class: 'note' }, '등급: ', h('b', { text: ctx.me.label }), ' · 권한: ' + (Object.entries(ctx.me.perms).filter(([, v]) => v).map(([k]) => k).join(', ') || '없음'))),
        h('section', { class: 'card' }, h('h3', { text: '연결된 프로젝트' }), h('p', { class: 'mono', text: (app.options || {}).projectId }), h('p', { class: 'note', text: (app.options || {}).databaseURL })),
        h('section', { class: 'card' }, h('h3', { text: '배포 후 확인' }), h('ol', { class: 'note', style: 'padding-left:18px;display:grid;gap:4px' }, h('li', { text: 'Firebase 콘솔 > Realtime Database > 규칙에 database.rules.all.json 을 다시 게시' }), h('li', { text: 'Authentication > 승인된 도메인에 콘솔을 여는 주소 등록' }), h('li', { text: '회원·키 기능은 서버 환경변수(FIREBASE_*)가 필요' }))),
        h('section', { class: 'card' }, h('h3', { text: '개인정보' }), h('p', { class: 'note', text: '접속 기록에는 이름·이메일·IP·쿼리스트링을 남기지 않아요. 방문 ID는 탭을 닫으면 사라지고, 로그인한 경우에만 uid 가 함께 기록돼요. 개인정보처리방침에 접속 통계 수집 내용이 들어 있는지 확인하세요.' }))));
  }
  return { keys, audit, settings };
}
