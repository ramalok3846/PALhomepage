/* PAL 아카데미 — 직원 · 업무: 직급(원장·실장·선생님·직원) · 권한 · 초대 · 업무 지시 · 직원 공지 · 활동 기록
 *   members/{aid}/{uid}        {role, perm?: {키: bool}}      — 원장이 모두, 실장은 선생님·직원만 고쳐요 (DB 규칙도 같아요)
 *   data/{aid}/staff/{uid}     {phone, memo, color}          — 연락처 · 메모
 *   data/{aid}/tasks/{id}      {title, note, to, due, done, by, at, doneAt}
 *   data/{aid}/notices/{id}    {title, body, by, at, pin, reads/{uid}}
 *   data/{aid}/staffLog/{id}   {at, by, text}
 */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, fld, busy, db, P, S, ROLES, RANK, ROLE_DESC, PERMS, ROLE_PERMS, permOf } = AC;
  const MP = (uid) => `palacademy/members/${S.aid}${uid ? '/' + uid : ''}`;
  const CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newCode = () => { const a = new Uint32Array(8); g.crypto.getRandomValues(a); return Array.from(a, (v) => CODE_CH[v % CODE_CH.length]).join(''); };
  const fmtCode = (c) => c.slice(0, 4) + '-' + c.slice(4);
  const isOwner = () => S.role === 'owner';
  const myName = () => S.user.displayName || S.user.email || '';
  const nameOf = (m) => (m && (m.name || m.email)) || '(이름 없음)';
  const rankIdx = (r) => { const i = RANK.indexOf(r); return i < 0 ? 9 : i; };

  /* 내가 이 사람을 관리할 수 있나: 원장은 모두, 실장(직원 관리 권한)은 선생님·직원 */
  const canManage = (m) => m && m.id !== S.user.uid && m.role !== 'owner' && (isOwner() || (S.role === 'manager' && AC.can('staff') && (m.role === 'teacher' || m.role === 'staff')));
  const rolesICanGive = () => (isOwner() ? ['manager', 'teacher', 'staff'] : ['teacher', 'staff']);
  // 내가 켜고 끌 수 있는 권한
  const canGrant = (k) => isOwner() || (k !== 'staff' && k !== 'settings' && (k !== 'fin' || AC.can('fin')));

  async function log(text) { try { await db().push(P('staffLog'), { at: Date.now(), by: myName(), text }); } catch (e) { /* 기록 실패는 무시 */ } }

  async function load() {
    const [mem, prof, inv] = await Promise.all([db().get(MP()), db().get(P('staff')).catch(() => null), AC.can('staff') ? db().get(P('inviteList')).catch(() => null) : null]);
    const ms = AC.list(mem).map((m) => Object.assign({}, (prof || {})[m.id] || {}, m)).sort((a, b) => rankIdx(a.role) - rankIdx(b.role) || (a.at || 0) - (b.at || 0));
    return { ms, invs: AC.list(inv).filter((x) => x.exp > Date.now()).sort((a, b) => b.at - a.at) };
  }
  const classesOf = (m) => AC.classList().filter((c) => c.teacher && (c.teacher === m.name || c.teacher === m.email));
  const permChips = (m) => el('div', { class: 'st-perms' }, m.role === 'owner' ? el('span', { class: 'st-pm on' }, '모든 권한') : PERMS.filter(([k]) => permOf(m.role, m.perm, k)).map(([k, t]) => el('span', { class: 'st-pm' + (m.perm && typeof m.perm[k] === 'boolean' ? ' custom' : ''), title: m.perm && typeof m.perm[k] === 'boolean' ? '원장이 따로 준 권한' : '직급 기본 권한' }, t)));
  const ava = (m) => el('span', { class: 'ava st-ava r-' + m.role }, AC.avaOf({ name: m.name || m.email || '?' }));

  /* ---------- 사람 한 명: 직급 · 권한 · 담당 반 · 연락처 ---------- */
  async function memberForm(m, onDone) {
    const mine = m.id === S.user.uid, mg = canManage(m);
    const role = el('select', { disabled: !mg }, (mg ? rolesICanGive() : [m.role]).map((r) => el('option', { value: r, selected: r === m.role }, `${ROLES[r]} — ${ROLE_DESC[r]}`)));
    const perm = Object.assign({}, m.perm || {});
    const boxes = {};
    const permGrid = el('div', { class: 'st-pgrid' });
    const drawPerms = () => mount(permGrid, PERMS.map(([k, t, d]) => {
      const r = role.value, def = (ROLE_PERMS[r] || []).includes(k), on = r === 'owner' || (typeof perm[k] === 'boolean' ? perm[k] : def);
      const cb = boxes[k] = el('input', { type: 'checkbox', checked: on, disabled: !mg || r === 'owner' || !canGrant(k), onchange: () => { if (cb.checked === def) delete perm[k]; else perm[k] = cb.checked; drawPerms(); } });
      return el('label', { class: 'st-prow' + (typeof perm[k] === 'boolean' ? ' custom' : '') }, cb, el('span', { class: 'grow' }, el('b', {}, t), el('small', { class: 'faint' }, ' ' + d)), typeof perm[k] === 'boolean' ? el('span', { class: 'pill' }, perm[k] ? '추가' : '뺌') : el('span', { class: 'faint' }, def ? '기본' : ''));
    }));
    role.onchange = () => { Object.keys(perm).forEach((k) => delete perm[k]); drawPerms(); };
    drawPerms();
    const canEditProf = mg || mine;
    const phone = el('input', { type: 'tel', maxlength: 20, value: m.phone || '', disabled: !canEditProf });
    const memo = el('textarea', { rows: 2, maxlength: 300, disabled: !mg, placeholder: '근무 요일 · 담당 업무 등' }); memo.value = m.memo || '';
    const cls = AC.classList(); const tName = m.name || m.email || '';
    const pickCls = AC.chips(cls.map((c) => c.name), classesOf(m).map((c) => c.name), '담당 반'); if (!(mg && AC.can('classes'))) pickCls.disabled = true;
    const btns = [{ label: '닫기' }];
    if (canEditProf) btns.push({ label: '저장', primary: true, onclick: async () => {
      try {
        const patch = {};
        if (mg) {
          if (role.value !== m.role) patch.role = role.value;
          const clean = {}; PERMS.forEach(([k]) => { if (typeof perm[k] === 'boolean' && canGrant(k)) clean[k] = perm[k]; });
          const before = JSON.stringify(m.perm || {}), after = JSON.stringify(clean);
          if (before !== after || patch.role) {
            if (Object.keys(clean).length) await db().set(MP(m.id + '/perm'), clean); else await db().remove(MP(m.id + '/perm'));
            if (patch.role) await db().set(MP(m.id + '/role'), patch.role);
            const diff = PERMS.filter(([k]) => permOf(m.role, m.perm, k) !== permOf(role.value, clean, k)).map(([k, t]) => (permOf(role.value, clean, k) ? '+' : '−') + t);
            await log(`${nameOf(m)}: ${patch.role ? `직급 ${ROLES[m.role]} → ${ROLES[patch.role]}` : '권한 변경'}${diff.length ? ' (' + diff.join(', ') + ')' : ''}`);
          }
          if (AC.can('classes')) {
            const want = new Set(pickCls.get());
            for (const c of cls) {
              const has = c.teacher && (c.teacher === m.name || c.teacher === m.email);
              if (want.has(c.name) && !has) { await db().set(P(`classes/${c.id}/teacher`), tName); S.classes[c.id].teacher = tName; }
              else if (!want.has(c.name) && has) { await db().set(P(`classes/${c.id}/teacher`), ''); S.classes[c.id].teacher = ''; }
            }
          }
        }
        await db().update(P('staff/' + m.id), mg ? { phone: phone.value.trim(), memo: memo.value.trim() } : { phone: phone.value.trim() });
        if (mine && patch.role) S.role = patch.role;
        toast('저장했어요', 'ok');
      } catch (e) { toast('저장하지 못했어요: ' + (e.message || e) + ' (데이터베이스 규칙을 다시 게시했는지 확인해 주세요)', 'err'); return false; }
    } });
    if (mg) btns.unshift({ label: '내보내기', danger: true, onclick: async () => {
      if (!(await confirmBox('내보내기', `${nameOf(m)}님을 학원에서 내보낼까요?`, '내보내기', true))) return false;
      await db().remove(MP(m.id)); await log(`${nameOf(m)} 님을 내보냄`);
    } });
    if (mine && !isOwner()) btns.unshift({ label: '학원 나가기', danger: true, onclick: async () => {
      if (!(await confirmBox('학원 나가기', `${S.academy.name}에서 나갈까요?`, '나가기', true))) return false;
      await log(`${nameOf(m)} 님이 나감`);
      await db().remove(MP(S.user.uid)); await db().remove(`palacademy/myAcademies/${S.user.uid}/${S.aid}`); localStorage.removeItem('palacademy:aid'); location.hash = ''; location.reload();
    } });
    await modal(`${nameOf(m)} · ${ROLES[m.role] || m.role}`, el('div', {},
      el('p', { class: 'muted' }, [m.email, m.at ? AC.fmtDate(m.at) + ' 참여' : ''].filter(Boolean).join(' · ')),
      el('div', { class: 'grid g2' }, fld('직급', role, m.role === 'owner' ? '원장은 바꿀 수 없어요' : !mg ? '원장(또는 실장)만 바꿀 수 있어요' : ''), fld('연락처', phone)),
      fld('권한', permGrid, m.role === 'owner' ? '원장은 늘 모든 권한이에요.' : '체크를 바꾸면 직급 기본값과 다르게 따로 줘요. 직급을 바꾸면 기본값으로 돌아가요.'),
      cls.length ? fld('담당 반', pickCls.node, '반 정보의 "담당 선생님"이 이 사람으로 바뀌어요.') : null,
      fld('메모', memo)), btns, { wide: true });
    onDone && onDone();
  }

  /* ---------- 탭: 직원 (조직도) ---------- */
  async function team(box) {
    const { ms } = await load();
    const tasks = AC.list(await db().get(P('tasks')).catch(() => null)).filter((t) => !t.done);
    const redraw = () => team(box);
    const card = (m) => {
      const cs = classesOf(m), open = tasks.filter((t) => t.to === m.id).length;
      return el('button', { class: 'card st-card', onclick: () => memberForm(m, redraw) },
        el('div', { class: 'row' }, ava(m), el('div', { class: 'grow' }, el('b', {}, m.name || '(이름 없음)'), m.id === S.user.uid ? el('span', { class: 'pill' }, '나') : null, el('div', { class: 'faint' }, m.email || '')), el('span', { class: 'pill r-' + m.role }, ROLES[m.role] || m.role)),
        m.phone ? el('div', { class: 'muted' }, '☎ ' + m.phone) : null,
        cs.length ? el('div', { class: 'st-cls' }, cs.map((c) => el('span', { class: 'tag', style: { borderColor: c.color || '#2F5F9E' } }, c.name))) : null,
        permChips(m),
        open ? el('div', { class: 'faint' }, `할 일 ${open}개`) : null,
        m.memo ? el('div', { class: 'faint st-memo' }, m.memo) : null);
    };
    const cnt = (r) => ms.filter((m) => m.role === r).length;
    mount(box,
      el('div', { class: 'grid g4 sec' }, RANK.map((r) => AC.stat(cnt(r), ROLES[r]))),
      RANK.filter((r) => cnt(r)).map((r) => el('div', { class: 'sec' }, el('h2', { class: 'st-h' }, ROLES[r], el('small', { class: 'faint' }, ' ' + ROLE_DESC[r])), el('div', { class: 'st-grid' }, ms.filter((m) => m.role === r).map(card)))),
      AC.can('staff') ? null : el('p', { class: 'faint' }, '직급과 권한은 원장님(또는 실장님)이 정해요. 내 카드를 눌러 연락처를 고칠 수 있어요.'));
  }

  /* ---------- 탭: 권한표 ---------- */
  async function perms(box) {
    const { ms } = await load();
    const redraw = () => perms(box);
    const toggle = async (m, k, v) => {
      const def = (ROLE_PERMS[m.role] || []).includes(k);
      try {
        if (v === def) await db().remove(MP(`${m.id}/perm/${k}`)); else await db().set(MP(`${m.id}/perm/${k}`), v);
        await log(`${nameOf(m)}: ${v ? '+' : '−'}${PERMS.find((x) => x[0] === k)[1]}`);
      } catch (e) { toast('바꾸지 못했어요: ' + (e.message || e), 'err'); }
      redraw();
    };
    mount(box, el('div', { class: 'card sec' },
      el('div', { class: 'row between' }, el('h2', {}, '권한표'), el('span', { class: 'faint' }, '굵은 체크 = 따로 준 권한 · 흐린 체크 = 직급 기본')),
      el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl st-ptbl' },
        el('thead', {}, el('tr', {}, el('th', {}, '이름'), el('th', {}, '직급'), PERMS.map(([k, t, d]) => el('th', { title: d }, t)))),
        el('tbody', {}, ms.map((m) => el('tr', {}, el('td', {}, el('b', {}, m.name || m.email || '')), el('td', {}, el('span', { class: 'pill r-' + m.role }, ROLES[m.role] || m.role)),
          PERMS.map(([k]) => {
            const on = permOf(m.role, m.perm, k), custom = m.perm && typeof m.perm[k] === 'boolean';
            const ok = canManage(m) && canGrant(k);
            return el('td', { class: 'st-pc' + (custom ? ' custom' : '') }, el('input', { type: 'checkbox', checked: on, disabled: !ok, 'aria-label': `${nameOf(m)} ${k}`, onchange: (e) => toggle(m, k, e.target.checked) }));
          }))))) ),
      el('h3', {}, '직급 기본 권한'),
      el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' }, el('tbody', {}, RANK.map((r) => el('tr', {}, el('th', {}, ROLES[r]), el('td', {}, r === 'owner' ? '모든 권한' : PERMS.filter(([k]) => ROLE_PERMS[r].includes(k)).map((p) => p[1]).join(' · '))))))),
      el('p', { class: 'faint' }, '수납 권한은 데이터베이스에서도 막혀서, 권한이 없으면 수납 기록을 아예 읽을 수 없어요. 원장은 모두, 실장은 선생님·직원의 권한만 바꿀 수 있어요.')));
  }

  /* ---------- 탭: 초대 ---------- */
  async function invite(box) {
    if (!AC.can('staff')) return mount(box, el('div', { class: 'card empty' }, '초대는 원장님이나 직원 관리 권한이 있는 실장님이 할 수 있어요.'));
    const { invs } = await load();
    const role = el('select', {}, rolesICanGive().map((r) => el('option', { value: r }, `${ROLES[r]} — ${ROLE_DESC[r]}`)));
    mount(box, el('div', { class: 'card sec' }, el('h2', {}, '직원 초대'), el('p', { class: 'muted' }, '초대 코드를 받은 사람이 PAL 아카데미에서 "초대 코드로 참여"에 넣으면 그 직급으로 들어와요. 7일 동안 쓸 수 있어요.'),
      el('div', { class: 'row' }, role, el('button', { class: 'btn btn-primary', onclick: (e) => busy(e.currentTarget, async () => {
        const code = newCode(), now = Date.now(), exp = now + 7 * 864e5;
        try {
          await db().set(`palacademy/invites/${code}`, { aid: S.aid, role: role.value, by: S.user.uid, at: now, exp });
          await db().set(P('inviteList/' + code), { role: role.value, at: now, exp, by: myName() });
        } catch (err) { return toast('초대 코드를 만들지 못했어요: ' + (err.message || err) + ' (데이터베이스 규칙을 다시 게시했는지 확인해 주세요)', 'err'); }
        await log(`${ROLES[role.value]} 초대 코드 만듦`);
        await invite(box);
        modal('초대 코드', el('div', { class: 'center' }, el('div', { class: 'code-big' }, fmtCode(code)), el('p', { class: 'muted' }, `${ROLES[role.value]} 초대 · ${new Date(exp).toLocaleDateString('ko-KR')}까지`),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { navigator.clipboard && navigator.clipboard.writeText(`PAL 아카데미 "${S.academy.name}" ${ROLES[role.value]} 초대 코드: ${fmtCode(code)}\n${location.origin}/palacademy/`); toast('복사했어요', 'ok'); } }, '안내 문구 복사')));
      }) }, '초대 코드 만들기')),
      invs.length ? el('div', { style: 'margin-top:12px' }, invs.map((x) => el('div', { class: 'list-row' }, el('b', { class: 'mono' }, fmtCode(x.id)), el('span', { class: 'pill r-' + x.role }, ROLES[x.role]), el('span', { class: 'grow faint' }, new Date(x.exp).toLocaleDateString('ko-KR') + '까지' + (x.by ? ' · ' + x.by : '')),
        el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { try { await db().remove(`palacademy/invites/${x.id}`); } catch (e) { /* 이미 없음 */ } await db().remove(P('inviteList/' + x.id)); invite(box); } }, '취소')))) : el('p', { class: 'faint' }, '쓸 수 있는 초대 코드가 없어요.')));
  }

  /* ---------- 탭: 업무 (할 일 지시) ---------- */
  const today = () => AC.ymd(new Date());
  async function taskForm(t, ms, onDone) {
    t = t || { to: S.user.uid, due: '' };
    const boss = AC.can('staff');
    const f = {
      title: el('input', { type: 'text', maxlength: 80, value: t.title || '', placeholder: '예: 중3 기말 대비 프린트 인쇄 · 신규 상담 전화' }),
      to: el('select', { disabled: !boss && t.id && t.by !== S.user.uid }, (boss ? ms : ms.filter((m) => m.id === S.user.uid)).map((m) => el('option', { value: m.id, selected: m.id === t.to }, `${nameOf(m)} (${ROLES[m.role] || m.role})`)).concat(boss ? [el('option', { value: 'all', selected: t.to === 'all' }, '모두')] : [])),
      due: el('input', { type: 'date', value: t.due || '' }),
      note: el('textarea', { rows: 3, maxlength: 500 }),
    };
    f.note.value = t.note || '';
    const btns = [{ label: '취소' }, { label: '저장', primary: true, onclick: async () => {
      const title = f.title.value.trim(); if (!title) { toast('할 일을 적어 주세요', 'err'); return false; }
      const v = { title, to: f.to.value, due: f.due.value, note: f.note.value.trim() };
      if (t.id) await db().update(P('tasks/' + t.id), v);
      else { await db().push(P('tasks'), Object.assign(v, { done: false, by: S.user.uid, byName: myName(), at: Date.now() })); if (v.to !== S.user.uid) await log(`업무 지시: ${title} → ${v.to === 'all' ? '모두' : nameOf(ms.find((m) => m.id === v.to))}`); }
    } }];
    if (t.id && (boss || t.by === S.user.uid)) btns.unshift({ label: '삭제', danger: true, onclick: async () => { await db().remove(P('tasks/' + t.id)); } });
    await modal(t.id ? '할 일 고치기' : '할 일 추가', el('div', {}, fld('할 일', f.title), el('div', { class: 'grid g2' }, fld('맡는 사람', f.to), fld('마감', f.due)), fld('메모', f.note)), btns);
    onDone && onDone();
  }
  async function tasks(box, opt) {
    opt = opt || { f: 'mine' };
    const [{ ms }, raw] = await Promise.all([load(), db().get(P('tasks')).catch(() => null)]);
    const all = AC.list(raw).sort((a, b) => (a.done - b.done) || String(a.due || '9999').localeCompare(String(b.due || '9999')) || (b.at || 0) - (a.at || 0));
    const mineF = (t) => t.to === S.user.uid || t.to === 'all';
    const shown = all.filter((t) => (opt.f === 'mine' ? mineF(t) && !t.done : opt.f === 'given' ? t.by === S.user.uid && !t.done : opt.f === 'open' ? !t.done : t.done));
    const redraw = () => tasks(box, opt);
    const row = (t) => {
      const late = !t.done && t.due && t.due < today(), to = t.to === 'all' ? '모두' : nameOf(ms.find((m) => m.id === t.to));
      const canDo = mineF(t) || t.by === S.user.uid || AC.can('staff');
      return el('div', { class: 'list-row st-task' + (t.done ? ' done' : '') },
        el('input', { type: 'checkbox', checked: !!t.done, disabled: !canDo, 'aria-label': '완료', onchange: async (e) => { await db().update(P('tasks/' + t.id), e.target.checked ? { done: true, doneAt: Date.now(), doneBy: myName() } : { done: false, doneAt: null, doneBy: null }); redraw(); } }),
        el('button', { class: 'grow st-tt', onclick: () => taskForm(t, ms, redraw) }, el('b', {}, t.title), t.note ? el('div', { class: 'faint' }, t.note) : null,
          el('div', { class: 'faint' }, [to, t.byName && t.by !== t.to ? t.byName + ' 지시' : '', t.done && t.doneBy ? `${t.doneBy} 완료 ${AC.fmtDate(t.doneAt)}` : ''].filter(Boolean).join(' · '))),
        t.due ? el('span', { class: 'pill' + (late ? ' st-late' : '') }, late ? '지남 ' + t.due.slice(5) : t.due === today() ? '오늘' : t.due.slice(5)) : null);
    };
    const F = [['mine', `내 할 일 ${all.filter((t) => mineF(t) && !t.done).length}`], ['given', '내가 맡긴 일'], ['open', '전체 진행 중'], ['done', '끝난 일']];
    mount(box, el('div', { class: 'card sec' },
      el('div', { class: 'row between' }, AC.tabs(F, opt.f, (k) => tasks(box, { f: k })), el('button', { class: 'btn btn-primary btn-sm', onclick: () => taskForm(null, ms, redraw) }, '+ 할 일')),
      shown.length ? shown.map(row) : el('p', { class: 'muted' }, opt.f === 'mine' ? '맡은 일이 없어요.' : '없어요.')));
  }

  /* ---------- 탭: 직원 공지 ---------- */
  async function notices(box) {
    const [{ ms }, raw] = await Promise.all([load(), db().get(P('notices')).catch(() => null)]);
    const list = AC.list(raw).sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (b.at || 0) - (a.at || 0));
    const boss = AC.can('staff');
    const form = async (n) => {
      n = n || {};
      const t = el('input', { type: 'text', maxlength: 80, value: n.title || '' }), b = el('textarea', { rows: 6, maxlength: 2000 }), pin = el('input', { type: 'checkbox', checked: !!n.pin });
      b.value = n.body || '';
      const btns = [{ label: '취소' }, { label: n.id ? '저장' : '올리기', primary: true, onclick: async () => {
        if (!t.value.trim()) { toast('제목을 넣어 주세요', 'err'); return false; }
        const v = { title: t.value.trim(), body: b.value.trim(), pin: pin.checked };
        if (n.id) await db().update(P('notices/' + n.id), v); else { await db().push(P('notices'), Object.assign(v, { by: myName(), byUid: S.user.uid, at: Date.now(), reads: { [S.user.uid]: true } })); await log('직원 공지: ' + v.title); }
      } }];
      if (n.id) btns.unshift({ label: '삭제', danger: true, onclick: async () => { await db().remove(P('notices/' + n.id)); } });
      await modal(n.id ? '공지 고치기' : '직원 공지 쓰기', el('div', {}, fld('제목', t), fld('내용', b), el('label', { class: 'row' }, pin, ' 위에 고정')), btns);
      notices(box);
    };
    const open = async (n) => {
      if (!(n.reads || {})[S.user.uid]) { db().set(P(`notices/${n.id}/reads/${S.user.uid}`), true).catch(() => {}); n.reads = Object.assign({}, n.reads, { [S.user.uid]: true }); }
      const read = ms.filter((m) => (n.reads || {})[m.id]).map(nameOf), unread = ms.filter((m) => !(n.reads || {})[m.id]).map(nameOf);
      await modal(n.title, el('div', {}, el('p', { class: 'faint' }, `${n.by || ''} · ${AC.fmtDT ? AC.fmtDT(n.at) : AC.fmtDate(n.at)}`), el('div', { class: 'st-body' }, n.body || ''),
        el('p', { class: 'faint', style: 'margin-top:12px' }, `읽음 ${read.length}명` + (unread.length ? ` · 안 읽음: ${unread.join(', ')}` : ''))),
        boss || n.byUid === S.user.uid ? [{ label: '고치기', onclick: () => { setTimeout(() => form(n)); } }, { label: '닫기', primary: true }] : undefined);
      notices(box);
    };
    mount(box, el('div', { class: 'card sec' },
      el('div', { class: 'row between' }, el('h2', {}, '직원 공지'), boss ? el('button', { class: 'btn btn-primary btn-sm', onclick: () => form() }, '+ 공지 쓰기') : null),
      list.length ? list.map((n) => { const unread = !(n.reads || {})[S.user.uid]; return el('button', { class: 'list-row btn-row st-nt' + (unread ? ' unread' : ''), onclick: () => open(n) }, n.pin ? el('span', { class: 'pill' }, '고정') : null, el('b', { class: 'grow' }, n.title), unread ? el('span', { class: 'st-new' }, 'N') : null, el('span', { class: 'faint' }, `${n.by || ''} · ${AC.fmtDate(n.at)} · 읽음 ${Object.keys(n.reads || {}).length}/${ms.length}`)); })
        : el('p', { class: 'muted' }, boss ? '직원에게 알릴 내용을 올려 보세요. (학부모에게는 보이지 않아요)' : '공지가 없어요.')));
  }

  /* ---------- 탭: 활동 기록 ---------- */
  async function history(box) {
    const raw = await db().get(P('staffLog')).catch(() => null);
    const list = AC.list(raw).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 200);
    mount(box, el('div', { class: 'card sec' }, el('h2', {}, '활동 기록'), el('p', { class: 'faint' }, '직급 · 권한 변경, 초대, 업무 지시, 공지가 남아요. (최근 200개)'),
      list.length ? el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' }, el('tbody', {}, list.map((x) => el('tr', {}, el('td', { class: 'faint', style: 'white-space:nowrap' }, AC.fmtDT ? AC.fmtDT(x.at) : AC.fmtDate(x.at)), el('td', {}, el('b', {}, x.by || '')), el('td', {}, x.text)))))) : el('p', { class: 'muted' }, '기록이 없어요.')));
  }

  /* 홈 카드용: 내 할 일 · 안 읽은 공지 */
  AC.staffSummary = async () => {
    const [t, n] = await Promise.all([db().get(P('tasks')).catch(() => null), db().get(P('notices')).catch(() => null)]);
    const mine = AC.list(t).filter((x) => !x.done && (x.to === S.user.uid || x.to === 'all')).sort((a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')));
    const ns = AC.list(n).sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (b.at || 0) - (a.at || 0));
    return { mine, notices: ns, unread: ns.filter((x) => !(x.reads || {})[S.user.uid]) };
  };

  const TABS = [['team', '직원'], ['tasks', '업무'], ['notice', '직원 공지'], ['perm', '권한표'], ['invite', '초대'], ['log', '활동 기록']];
  AC.route('staff', async (main, [tab]) => {
    const tabs = TABS.filter(([k]) => (k !== 'invite' && k !== 'log') || AC.can('staff'));
    tab = tabs.some((x) => x[0] === tab) ? tab : 'team';
    const box = el('div', {}, el('div', { class: 'faint' }, '불러오는 중…'));
    mount(main, AC.head('STAFF', '직원 · 업무', el('span', { class: 'pill r-' + S.role }, '내 직급: ' + (ROLES[S.role] || ''))), AC.tabs(tabs, tab, (k) => AC.go('#/staff/' + k)), box);
    await ({ team, tasks, notice: notices, perm: perms, invite, log: history })[tab](box);
  });
})(window);
