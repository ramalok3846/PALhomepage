// 관리 콘솔: 개요(대시보드) · 상담함 · 활동 기록
// 관리자 화면(admin-home.js)이 탭을 열 때 불러와요.
export function init(ctx) {
  const { h, $, toast, askConfirm, P, fmtTime, rtdb, go, getMe, audit, Roles } = ctx;
  const { db, ref, get, set, update } = rtdb;
  const denied = (e) => /permission/i.test(String(e && (e.code || e.message)));
  const guard = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { console.error(e); toast(denied(e) ? '권한이 없거나 Firebase 규칙이 아직 배포되지 않았어요.' : (e.message || String(e)), 'err'); } finally { btn.disabled = false; } };
  const myEmail = () => (P.currentUser() && P.currentUser().email) || '';
  const ago = (ts) => {
    if (!ts) return '';
    const s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 60) return '방금'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전'; if (s < 86400 * 30) return Math.floor(s / 86400) + '일 전';
    return new Date(ts).toLocaleDateString('ko-KR');
  };

  const ACTIONS = {
    'site.publish': '홈페이지 게시', 'site.golive': '공개 화면 변경', 'site.restoreSections': '공식 기본 질문·특징 게시', 'site.hide': '홈페이지 숨김', 'site.show': '홈페이지 공개', 'site.restore': '이전 버전 불러오기',
    'page.create': '시안 만들기', 'page.delete': '시안 삭제', 'security.save': '보안 설정 변경', 'mail.settings': 'PAL Mail 설정 변경', 'drive.settings': 'PAL Drive 설정 변경', 'drive.user': 'PAL Drive 사용자 제한', 'drive.view': 'PAL Drive 사용자 목록 열람', 'drive.delete': 'PAL Drive 파일 삭제', 'drive.link': 'PAL Drive 공유 링크 끊기', 'ads.web': '웹 광고 켜기/끄기', 'ads.bbald': '빨드 AI 광고 켜기/끄기', 'legal.save': '약관·정책 게시', 'notice.save': '통합 공지 저장', 'legal.reset': '약관·정책 기본 내용으로 되돌림', 'security.revokeAll': '전체 회원 로그아웃',
    'billing.plan.save': '요금제 저장', 'billing.plan.delete': '요금제 삭제', 'billing.coupon.create': '쿠폰 발급', 'billing.coupon.delete': '쿠폰 삭제', 'billing.coupon.toggle': '쿠폰 상태 변경',
    'billing.grant': '크레딧 지급·회수', 'billing.setPlan': '요금제 적용', 'billing.testpay': '테스트 결제', 'consult.reply': '상담 답변', 'consult.status': '상담 상태 변경',
    'account.update': '계정 수정', 'account.delete': '계정 삭제', 'billing.bulkGrant': '일괄 지급', 'billing.event': '기념일 이벤트', 'billing.benefitConfig': '생일·기념일 혜택 설정', 'billing.creditConfig': '크레딧 유효기간 설정', 'notice.delete': '공지 삭제', 'account.revoke': '계정 로그아웃', 'admin.grant': '관리자 지정', 'admin.revoke': '관리자 해제', 'admin.role': '관리자 등급 변경'
  };

  // ================= 개요 =================
  async function memberStats() {
    try {
      const token = await P.getIdToken(false);
      const r = await fetch('/api/admin-accounts', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ action: 'stats' }) });
      const j = await r.json().catch(() => null);
      if (r.ok && j && j.ok) return j;
      if (j && j.error === 'server_misconfigured') return { error: '서버 설정 필요 (Vercel 환경변수)' };
      if (j && j.error === 'forbidden') return { error: '권한 없음' };
      return { error: '불러오지 못했어요' };
    } catch (e) { return { error: '불러오지 못했어요' }; }
  }
  const stat = (label, value, sub, tone) => h('div', { class: 'ov-stat' + (tone ? ' ' + tone : '') }, h('small', { text: label }), h('b', { text: String(value) }), sub ? h('em', { text: sub }) : null);
  const card = (title, go_, goLabel, kids) => h('section', { class: 'bl-card ov-card' }, h('div', { class: 'ov-head' }, h('h3', { text: title }), go_ ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: goLabel || '관리', onclick: () => go(go_) }) : null), kids);

  async function overview() {
    const root = $('#ov-root');
    root.textContent = '';
    root.appendChild(h('p', { class: 'ac-note', text: '불러오는 중…' }));
    const me = getMe();
    const safe = async (fn, d) => { try { return await fn(); } catch (e) { return d; } };
    const [home, state, live, pages, consults, plans, coupons, sec, logs, ms] = await Promise.all([
      safe(async () => (await get(ref(db, 'settings/home'))).val(), null), safe(async () => (await get(ref(db, 'settings/homeState'))).val(), null),
      safe(async () => (await get(ref(db, 'settings/homeLive'))).val(), null), safe(async () => (await get(ref(db, 'homePages'))).val(), null),
      me.perms.consult ? safe(async () => (await get(ref(db, 'consults'))).val(), undefined) : undefined,
      safe(async () => (await get(ref(db, 'plans'))).val(), null), me.perms.billing ? safe(async () => (await get(ref(db, 'coupons'))).val(), undefined) : undefined,
      safe(async () => (await get(ref(db, 'settings/security'))).val(), null), me.perms.roles ? safe(async () => (await get(ref(db, 'auditLog'))).val(), undefined) : undefined,
      me.perms.accounts ? memberStats() : undefined
    ]);
    root.textContent = '';
    const hidden = !!(state && state.hidden);
    const liveName = live && live.name ? live.name : (home ? '직접 편집한 화면' : '아직 게시 전');
    const pageCount = pages ? Object.keys(pages).length : 0;
    const kind = home && home.kind === 'code' ? '코드 페이지' : '구성형';
    const grid = h('div', { class: 'ov-grid' });

    grid.appendChild(card('홈페이지', 'site', '편집', [
      h('div', { class: 'ov-stats' }, stat('공개 상태', hidden ? '숨김 중' : (home ? '공개 중' : '게시 전'), hidden ? (state.message || '점검 화면 표시 중') : kind, hidden ? 'warn' : 'ok'), stat('공개 화면', liveName, home && home.updatedAt ? fmtTime(home.updatedAt) : ''), stat('시안', pageCount + '개', '방문자에게 보이지 않아요'))
    ]));

    if (ms) {
      grid.appendChild(card('회원', 'accounts', '계정 관리', ms.error ? h('p', { class: 'ac-note', text: ms.error }) : h('div', { class: 'ov-stats' }, stat('전체 회원', ms.total.toLocaleString('ko-KR') + (ms.capped ? '+' : '') + '명'), stat('최근 7일 가입', ms.week + '명', '', ms.week ? 'ok' : ''), stat('관리자', ms.admins + '명'), stat('비활성', ms.disabled + '명', ms.unverified ? `이메일 미인증 ${ms.unverified}명` : '', ms.disabled ? 'warn' : ''))));
    }

    if (consults !== undefined) {
      const arr = Object.values(consults || {});
      const n = arr.filter((c) => c.status === 'new').length, o = arr.filter((c) => c.status === 'open').length;
      grid.appendChild(card('상담', 'consult', '상담함', h('div', { class: 'ov-stats' }, stat('새 문의', n + '건', n ? '답변을 기다리고 있어요' : '', n ? 'warn' : 'ok'), stat('처리 중', o + '건'), stat('전체', arr.length + '건'))));
    }

    if (coupons !== undefined || plans) {
      const cs = Object.values(coupons || {});
      grid.appendChild(card('요금 · 쿠폰', me.perms.billing ? 'billing' : null, '관리', h('div', { class: 'ov-stats' }, stat('요금제', Object.keys(plans || {}).length + '개'), coupons !== undefined ? stat('활성 쿠폰', cs.filter((c) => c.active !== false).length + '개', `총 사용 ${cs.reduce((a, c) => a + (Number(c.used) || 0), 0)}회`) : null)));
    }

    const idle = (sec && sec.session && sec.session.idle) || {}, adm = (sec && sec.session && sec.session.admin) || {};
    const fm = (m) => (m % 60 === 0 ? m / 60 + '시간' : m + '분');
    grid.appendChild(card('보안', me.perms.security ? 'security' : null, '설정', h('div', { class: 'ov-stats' },
      stat('회원 자동 로그아웃', idle.enabled === false ? '꺼짐' : fm(Number(idle.minutes) || 60), '', idle.enabled === false ? 'warn' : 'ok'),
      stat('관리자 자동 로그아웃', adm.enabled === false ? '꺼짐' : fm(Number(adm.minutes) || 60), '', adm.enabled === false ? 'warn' : 'ok'),
      stat('회원 로그인', sec && sec.login && sec.login.enabled === false ? '막힘' : '허용', '', sec && sec.login && sec.login.enabled === false ? 'warn' : 'ok'))));

    root.appendChild(grid);
    if (logs !== undefined) {
      const rows = Object.keys(logs || {}).sort().reverse().slice(0, 8).map((k) => logs[k]);
      root.appendChild(card('최근 활동', 'audit', '전체 보기', rows.length ? h('div', { class: 'au-list' }, rows.map(auRow)) : h('p', { class: 'ac-note', text: '아직 기록이 없어요.' })));
    }
    // 내 권한 안내
    root.appendChild(h('p', { class: 'ac-note', text: `내 등급: ${me.label}${Roles ? '' : ''} · 권한이 없는 영역은 보이지 않아요. 등급은 최고관리자가 계정 설정에서 바꿔요.` }));
  }

  // ================= 활동 기록 =================
  function auRow(l) {
    return h('div', { class: 'au-row' },
      h('div', { class: 'au-main' }, h('b', { text: ACTIONS[l.action] || l.action }), l.target && l.target !== '*' ? h('code', { text: l.target }) : null, l.detail ? h('span', { text: l.detail }) : null),
      h('div', { class: 'au-meta' }, h('span', { text: l.by || '' }), h('small', { text: `${ago(l.ts)} · ${l.ts ? new Date(l.ts).toLocaleString('ko-KR') : ''}` })));
  }
  async function auditView() {
    const root = $('#au-root');
    root.textContent = '';
    root.appendChild(h('p', { class: 'ac-note', text: '불러오는 중…' }));
    let logs = {};
    try { logs = (await get(ref(db, 'auditLog'))).val() || {}; } catch (e) { root.textContent = ''; root.appendChild(h('p', { class: 'ac-note', text: denied(e) ? '활동 기록을 볼 권한이 없거나 Firebase 규칙이 아직 배포되지 않았어요. (최고관리자만 볼 수 있어요)' : '불러오지 못했어요.' })); return; }
    const all = Object.keys(logs).sort().reverse().map((k) => ({ k, ...logs[k] }));
    const q = h('input', { type: 'search', placeholder: '검색 (작업·대상·사람·내용)', 'aria-label': '활동 기록 검색' });
    const kindSel = h('select', { 'aria-label': '종류' }, h('option', { value: '', text: '전체 종류' }), ...['site', 'page', 'account', 'admin', 'billing', 'security', 'legal', 'notice', 'consult'].map((k) => h('option', { value: k, text: { site: '홈페이지', page: '시안', account: '계정', admin: '관리자·등급', billing: '요금·쿠폰', security: '보안', consult: '상담' }[k] })));
    const list = h('div', { class: 'au-list' });
    const prune = h('button', { type: 'button', class: 'btn danger btn-sm', text: '90일 지난 기록 정리' });
    prune.addEventListener('click', () => guard(prune, async () => {
      const cut = Date.now() - 90 * 86400000, old = all.filter((l) => (l.ts || 0) < cut);
      if (!old.length) { toast('정리할 오래된 기록이 없어요.'); return; }
      if (!(await askConfirm({ title: '오래된 기록을 지울까요?', message: `90일이 지난 기록 ${old.length}건이 영구 삭제돼요.`, okText: '삭제', danger: true }))) return;
      const upd = {}; old.forEach((l) => (upd[l.k] = null)); await update(ref(db, 'auditLog'), upd); toast('정리했어요.'); auditView();
    }));
    const paint = () => {
      const t = q.value.trim().toLowerCase(), k = kindSel.value;
      const rows = all.filter((l) => (!k || String(l.action).startsWith(k + '.')) && (!t || [ACTIONS[l.action], l.action, l.target, l.by, l.detail].join(' ').toLowerCase().includes(t))).slice(0, 200);
      list.textContent = '';
      if (!rows.length) list.appendChild(h('p', { class: 'ac-note', text: all.length ? '조건에 맞는 기록이 없어요.' : '아직 기록이 없어요. 게시·설정 변경·계정 관리 같은 중요한 작업이 여기에 남아요.' }));
      rows.forEach((l) => list.appendChild(auRow(l)));
      cnt.textContent = `${rows.length}건 표시 · 전체 ${all.length}건`;
    };
    const cnt = h('small', { class: 'ac-note' });
    q.addEventListener('input', paint); kindSel.addEventListener('change', paint);
    root.textContent = '';
    root.appendChild(h('section', { class: 'bl-card' }, h('div', { class: 'bl-inline' }, q, kindSel, prune), cnt, list));
    paint();
  }

  // ================= 상담함 =================
  let consults = {}, sel = '', filter = 'all', timer = 0;
  const STATUS = { new: '새 문의', open: '처리 중', done: '완료' };
  async function consultView(opts) {
    const root = $('#cs-root');
    if (!(opts && opts.keep)) { root.textContent = ''; root.appendChild(h('p', { class: 'ac-note', text: '불러오는 중…' })); }
    try { consults = (await get(ref(db, 'consults'))).val() || {}; } catch (e) { root.textContent = ''; root.appendChild(h('p', { class: 'ac-note', text: denied(e) ? '상담함을 볼 권한이 없거나 Firebase 규칙이 아직 배포되지 않았어요.' : '불러오지 못했어요.' })); return; }
    renderConsults();
    clearInterval(timer); timer = setInterval(() => { if (!$('#consult-view').hidden) consultView({ keep: true }); else clearInterval(timer); }, 30000);
  }
  function renderConsults() {
    const root = $('#cs-root');
    const keep = root.querySelector('textarea') ? root.querySelector('textarea').value : '';
    const ids = Object.keys(consults).sort().reverse();
    const counts = { all: ids.length, new: 0, open: 0, done: 0 };
    ids.forEach((id) => { counts[consults[id].status] = (counts[consults[id].status] || 0) + 1; });
    const chips = h('div', { class: 'sc-chips' }, ['all', 'new', 'open', 'done'].map((f) => { const b = h('button', { type: 'button', class: 'sc-chip' + (filter === f ? ' on' : ''), text: `${f === 'all' ? '전체' : STATUS[f]} ${counts[f] || 0}` }); b.addEventListener('click', () => { filter = f; renderConsults(); }); return b; }));
    const list = h('div', { class: 'cs-list' });
    const shown = ids.filter((id) => filter === 'all' || consults[id].status === filter);
    if (!shown.length) list.appendChild(h('p', { class: 'ac-note', text: ids.length ? '이 상태의 문의가 없어요.' : '아직 들어온 문의가 없어요. 홈페이지의 상담 창으로 들어와요.' }));
    shown.forEach((id) => {
      const c = consults[id];
      const row = h('button', { type: 'button', class: 'cs-item' + (id === sel ? ' on' : '') + (c.status === 'new' ? ' is-new' : ''), onclick: () => { sel = id; renderConsults(); } },
        h('div', { class: 'cs-top' }, h('b', { text: c.name || '(이름 없음)' }), h('span', { class: 'tag' + (c.status === 'new' ? ' live' : ''), text: STATUS[c.status] || c.status }), h('small', { text: ago(c.ts) })),
        h('p', { text: String(c.text || '').slice(0, 90) }));
      list.appendChild(row);
    });
    const detail = h('div', { class: 'cs-detail' });
    const c = consults[sel];
    if (!c) detail.appendChild(h('p', { class: 'ac-note', text: '왼쪽에서 문의를 선택하세요.' }));
    else {
      const reply = h('textarea', { rows: 5, maxlength: 2000, placeholder: '답변을 적어 주세요. 방문자의 상담 창에 표시돼요.', 'aria-label': '답변' });
      reply.value = keep || (c.reply && c.reply.text) || '';
      const send = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: c.reply ? '답변 수정' : '답변 보내기' });
      send.addEventListener('click', () => guard(send, async () => {
        const text = reply.value.trim(); if (text.length < 2) { toast('답변을 입력해 주세요.', 'err'); return; }
        await update(ref(db, 'consults/' + sel), { reply: { text, ts: Date.now(), by: myEmail() }, status: 'open' });
        audit('consult.reply', sel, text.slice(0, 80)); toast('답변을 보냈어요. 방문자 상담 창에 표시돼요.'); await consultView({ keep: true });
      }));
      const mk = (st, label) => { const b = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: label, disabled: c.status === st }); b.addEventListener('click', () => guard(b, async () => { await update(ref(db, 'consults/' + sel), { status: st }); audit('consult.status', sel, STATUS[st]); await consultView({ keep: true }); })); return b; };
      const del = h('button', { type: 'button', class: 'btn danger btn-sm', text: '삭제' });
      del.addEventListener('click', () => guard(del, async () => {
        if (!(await askConfirm({ title: '이 문의를 삭제할까요?', message: '문의와 답변이 영구 삭제돼요. (개인정보 삭제 요청 처리 시 사용)', okText: '삭제', danger: true }))) return;
        await set(ref(db, 'consults/' + sel), null); audit('consult.status', sel, '삭제'); sel = ''; await consultView({ keep: true });
      }));
      detail.append(h('div', { class: 'cs-who' }, h('b', { text: c.name || '(이름 없음)' }), c.email ? h('a', { href: 'mailto:' + c.email, text: c.email }) : h('small', { text: '이메일 없음 — 방문자 상담 창에서만 답변을 볼 수 있어요' }), h('small', { text: c.ts ? new Date(c.ts).toLocaleString('ko-KR') : '' })),
        h('div', { class: 'cs-text', text: c.text }), reply, h('div', { class: 'bl-btns' }, del, mk('open', '처리 중으로'), mk('done', '완료 처리'), send));
    }
    root.textContent = '';
    root.append(h('div', { class: 'cs-wrap' }, h('div', { class: 'cs-left' }, chips, list), detail));
  }

  return { overview: { show: overview }, consult: { show: consultView }, audit: { show: auditView } };
}
