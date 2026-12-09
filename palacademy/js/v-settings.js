/* PAL 아카데미 — 설정: 학원 정보 · 선생님(초대 코드) · 포인트 항목 · 백업 · 학원 삭제 */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, fld, busy, db, P, F, S, ROLES } = AC;
  const isOwner = () => S.role === 'owner';
  const CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newCode = () => { const a = new Uint32Array(8); g.crypto.getRandomValues(a); return Array.from(a, (v) => CODE_CH[v % CODE_CH.length]).join(''); };
  const fmtCode = (c) => c.slice(0, 4) + '-' + c.slice(4);

  async function info(box) {
    const a = S.academy, own = isOwner();
    const KIND = Object.assign({}, AC.KINDS || {}); if (a.kind && !KIND[a.kind]) KIND[a.kind] = '학원';
    const f = { name: el('input', { type: 'text', maxlength: 60, value: a.name || '' }), intro: el('textarea', { maxlength: 300, rows: 3 }), kind: el('select', {}, Object.entries(KIND).map(([k, v]) => el('option', { value: k, selected: k === a.kind }, v))), phone: el('input', { type: 'tel', maxlength: 20, value: a.phone || '' }), address: el('input', { type: 'text', maxlength: 120, value: a.address || '' }) };
    f.intro.value = a.intro || '';
    const subj = AC.chips(AC.SUBJECTS, AC.subjects(), '과목'), grd = AC.chips(AC.GRADES, AC.grades(), '대상');
    if (!own) { Object.values(f).forEach((x) => { x.disabled = true; }); subj.disabled = true; grd.disabled = true; }
    mount(box, el('div', { class: 'card sec' }, el('h2', {}, '학원 정보'),
      el('div', { class: 'grid g2' }, fld('학원 이름', f.name), fld('형태', f.kind)), fld('학원 소개', f.intro, '자동 작성할 때 참고해요.'),
      el('div', { class: 'grid g2' }, fld('과목', subj.node), fld('대상', grd.node)),
      el('div', { class: 'grid g2' }, fld('전화번호', f.phone, '시간표 아래에 들어가요'), fld('주소', f.address)),
      own ? el('div', { class: 'row', style: 'margin-top:12px' }, el('button', { class: 'btn btn-primary', onclick: (e) => busy(e.currentTarget, async () => {
        const name = f.name.value.trim(); if (name.length < 2) return toast('학원 이름을 2자 이상 입력해 주세요', 'err');
        if (!subj.get().length) return toast('과목을 하나 이상 골라 주세요', 'err');
        const patch = { name, intro: f.intro.value.trim(), subjects: subj.get(), grades: grd.get(), kind: f.kind.value, phone: f.phone.value.trim(), address: f.address.value.trim() };
        await db().update(`palacademy/academies/${S.aid}`, patch); Object.assign(S.academy, patch); toast('저장했어요', 'ok');
        const nm = document.querySelector('.ac-name b'); if (nm) nm.textContent = name;
      }) }, '저장')) : el('p', { class: 'faint' }, '학원 정보는 원장만 바꿀 수 있어요.')));
  }

  async function members(box) {
    const [mem, inv] = await Promise.all([db().get(`palacademy/members/${S.aid}`), isOwner() ? db().get(P('inviteList')) : null]);
    const ms = AC.list(mem).sort((a, b) => ['owner', 'manager', 'teacher'].indexOf(a.role) - ['owner', 'manager', 'teacher'].indexOf(b.role) || (a.at || 0) - (b.at || 0));
    const invs = AC.list(inv).filter((x) => x.exp > Date.now()).sort((a, b) => b.at - a.at);
    const role = el('select', {}, el('option', { value: 'teacher' }, '선생님 — 반·학생·성적·문제'), el('option', { value: 'manager' }, '실장 — 선생님 권한 + 수납'));
    mount(box,
      el('div', { class: 'card sec' }, el('h2', {}, '함께 쓰는 사람'),
        el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, el('th', {}, '이름'), el('th', {}, '이메일'), el('th', {}, '역할'), el('th', {}, '참여일'), el('th', {}, ''))),
          el('tbody', {}, ms.map((m) => el('tr', {}, el('td', {}, el('b', {}, m.name || '(이름 없음)'), m.id === S.user.uid ? el('span', { class: 'pill' }, '나') : null), el('td', { class: 'muted' }, m.email || ''),
            el('td', {}, isOwner() && m.role !== 'owner' ? el('select', { 'aria-label': '역할', onchange: async (e) => { try { await db().update(`palacademy/members/${S.aid}/${m.id}`, { role: e.target.value }); } catch (err) { toast(err.message, 'err'); } } }, ['manager', 'teacher'].map((r) => el('option', { value: r, selected: r === m.role }, ROLES[r]))) : el('span', { class: 'pill' }, ROLES[m.role] || m.role)),
            el('td', { class: 'faint' }, AC.fmtDate(m.at)),
            el('td', {}, isOwner() && m.role !== 'owner' ? el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { if (await confirmBox('내보내기', `${m.name || m.email}님을 학원에서 내보낼까요?`, '내보내기', true)) { await db().remove(`palacademy/members/${S.aid}/${m.id}`); members(box); } } }, '내보내기')
              : !isOwner() && m.id === S.user.uid ? el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { if (await confirmBox('학원 나가기', `${S.academy.name}에서 나갈까요?`, '나가기', true)) { await db().remove(`palacademy/members/${S.aid}/${S.user.uid}`); await db().remove(`palacademy/myAcademies/${S.user.uid}/${S.aid}`); localStorage.removeItem('palacademy:aid'); location.hash = ''; location.reload(); } } }, '나가기') : null))))))),
      isOwner() ? el('div', { class: 'card sec' }, el('h2', {}, '선생님 초대'), el('p', { class: 'muted' }, '초대 코드는 7일 동안 쓸 수 있어요.'),
        el('div', { class: 'row' }, role, el('button', { class: 'btn btn-primary', onclick: (e) => busy(e.currentTarget, async () => {
          const code = newCode(), now = Date.now(), exp = now + 7 * 864e5;
          await db().set(`palacademy/invites/${code}`, { aid: S.aid, role: role.value, by: S.user.uid, at: now, exp });
          await db().set(P('inviteList/' + code), { role: role.value, at: now, exp });
          await members(box);
          modal('초대 코드', el('div', { class: 'center' }, el('div', { class: 'code-big' }, fmtCode(code)), el('p', { class: 'muted' }, `${ROLES[role.value]} 초대 · ${new Date(exp).toLocaleDateString('ko-KR')}까지`), el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { navigator.clipboard && navigator.clipboard.writeText(`PAL 아카데미 "${S.academy.name}" 초대 코드: ${fmtCode(code)}\n${location.origin}/palacademy/ 에 로그인한 뒤 "초대 코드로 참여"에 넣어 주세요.`).then(() => toast('안내 문구를 복사했어요', 'ok')); } }, '안내 문구 복사')));
        }) }, '초대 코드 만들기')),
        invs.length ? el('div', { style: 'margin-top:12px' }, invs.map((x) => el('div', { class: 'list-row' }, el('b', { class: 'mono' }, fmtCode(x.id)), el('span', { class: 'pill' }, ROLES[x.role]), el('span', { class: 'grow faint' }, new Date(x.exp).toLocaleDateString('ko-KR') + '까지'),
          el('button', { class: 'btn btn-ghost btn-xs', onclick: async () => { await db().remove(`palacademy/invites/${x.id}`); await db().remove(P('inviteList/' + x.id)); members(box); } }, '취소')))) : null) : null);
  }

  async function skills(box) {
    const ks = AC.list(S.skills).sort((a, b) => (b.kind === 'pos') - (a.kind === 'pos') || Math.abs(a.pts) - Math.abs(b.pts) || String(a.name).localeCompare(b.name, 'ko'));
    const form = async (k) => {
      k = k || { name: '', pts: 1, kind: 'pos', ico: '' };
      const f = { name: el('input', { type: 'text', maxlength: 20, value: k.name }), pts: el('input', { type: 'number', min: 1, max: 20, value: Math.abs(k.pts) || 1 }), kind: el('select', {}, el('option', { value: 'pos', selected: k.kind !== 'neg' }, '칭찬 (+)'), el('option', { value: 'neg', selected: k.kind === 'neg' }, '고칠 점 (−)')) };
      const btns = [{ label: '취소' }, { label: '저장', primary: true, onclick: async () => {
        const name = f.name.value.trim(); if (!name) { toast('이름을 넣어 주세요', 'err'); return false; }
        const pts = Math.max(1, Math.min(20, Math.round(Number(f.pts.value) || 1))) * (f.kind.value === 'neg' ? -1 : 1);
        const v = { name, pts, kind: f.kind.value, ico: '' }; const id = k.id || 'k' + AC.rid(6);
        await db().set(P('skills/' + id), v); S.skills[id] = v;
      } }];
      if (k.id) btns.unshift({ label: '삭제', danger: true, onclick: async () => { await db().remove(P('skills/' + k.id)); delete S.skills[k.id]; } });
      await modal(k.id ? '포인트 항목 고치기' : '포인트 항목 추가', el('div', { class: 'grid g2' }, fld('이름', f.name), fld('종류', f.kind), fld('점수', f.pts)), btns);
      skills(box);
    };
    const chip = (k) => el('button', { class: 'skill ' + (k.kind === 'neg' ? 'neg' : 'pos'), onclick: () => form(k) }, el('b', {}, k.name), el('span', { class: 'pts' }, (k.pts > 0 ? '+' : '') + k.pts));
    mount(box, el('div', { class: 'card sec' }, el('div', { class: 'row between' }, el('h2', {}, '포인트 항목'), el('button', { class: 'btn btn-primary btn-sm', onclick: () => form() }, '+ 항목 추가')),
      null,
      el('h3', {}, '칭찬'), el('div', { class: 'skills' }, ks.filter((k) => k.kind !== 'neg').map(chip)),
      el('h3', {}, '고칠 점'), el('div', { class: 'skills' }, ks.filter((k) => k.kind === 'neg').map(chip)),
      el('div', { class: 'row', style: 'margin-top:14px' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { if (!(await confirmBox('기본 항목으로', '포인트 항목을 기본값(문제 풀이 +1, 지각 −1 …)으로 되돌릴까요? 이미 준 포인트 기록은 그대로예요.', '되돌리기', true))) return; const seed = {}; AC.DEFAULT_SKILLS.forEach(([name, pts, kind, ico], i) => { seed['k' + AC.pad(i)] = { name, pts, kind, ico }; }); await db().set(P('skills'), seed); S.skills = seed; skills(box); } }, '기본 항목으로 되돌리기'))));
  }

  async function data(box) {
    mount(box,
      el('div', { class: 'card sec' }, el('h2', {}, '백업'), el('p', { class: 'muted' }, '학원의 반·학생·포인트·성적·진도·문제지·시간표·PPT 데이터를 JSON 파일 하나로 내려받아요.' + (AC.canFin() ? ' 수납 기록도 함께 들어가요.' : '')),
        el('button', { class: 'btn btn-ghost', onclick: (e) => busy(e.currentTarget, async () => {
          const out = { app: 'palacademy', at: new Date().toISOString(), academy: S.academy, data: await db().get(P()) };
          if (AC.canFin()) out.fin = await db().get(F());
          AC.download(`${S.academy.name}-백업-${AC.ymd(new Date())}.json`, JSON.stringify(out, null, 1), 'application/json');
        }) }, 'JSON 백업 내려받기')),
      el('div', { class: 'card sec' }, el('h2', {}, 'PAL Math 연결'), el('p', { class: 'muted' }, 'PAL Math의 "단체(학원)" 기능에서는 학생이 직접 개념 학습·문제 풀이를 하고, 선생님이 숙제·시험지·OMR 채점을 관리해요. PAL 아카데미는 학원 운영(반·시간표·포인트·성적·문제지·수납)을 맡아요.'), el('a', { class: 'btn btn-ghost btn-sm', href: '/palmath/' }, 'PAL Math 열기')),
      isOwner() ? el('div', { class: 'card sec danger-zone' }, el('h2', {}, '학원 삭제'), el('p', { class: 'muted' }, '학원과 모든 데이터(학생·성적·수납 기록 포함)를 지워요. 되돌릴 수 없으니 먼저 백업해 주세요.'),
        el('button', { class: 'btn btn-danger', onclick: async () => {
          const typed = await AC.prompt1('학원 삭제', `정말 지우려면 학원 이름 "${S.academy.name}"을 그대로 입력해 주세요.`, '', S.academy.name);
          if (typed === null) return; if (typed !== S.academy.name) return toast('이름이 달라요', 'err');
          try {
            const aid = S.aid, inv = await db().get(P('inviteList'));
            for (const c of Object.keys(inv || {})) await db().remove(`palacademy/invites/${c}`).catch(() => {});
            await db().remove(P()); await db().remove(F());
            const mem = await db().get(`palacademy/members/${aid}`); const others = {}; Object.keys(mem || {}).filter((u) => u !== S.user.uid).forEach((u) => { others[u] = null; });
            if (Object.keys(others).length) await db().update(`palacademy/members/${aid}`, others);
            await db().remove(`palacademy/members/${aid}/${S.user.uid}`);
            await db().remove(`palacademy/academies/${aid}`);
            await db().remove(`palacademy/myAcademies/${S.user.uid}/${aid}`);
            localStorage.removeItem('palacademy:aid'); location.hash = ''; location.reload();
          } catch (e) { toast('삭제하지 못했어요: ' + e.message, 'err'); }
        } }, '학원 삭제')) : null);
  }

  AC.route('settings', async (main, [tab]) => {
    tab = ['info', 'members', 'skills', 'data'].includes(tab) ? tab : 'info';
    const box = el('div');
    mount(main, AC.head('SETTINGS', '설정'), AC.tabs([['info', '학원 정보'], ['members', '선생님·초대'], ['skills', '포인트 항목'], ['data', '백업·삭제']], tab, (k) => AC.go('#/settings/' + k)), box);
    await ({ info, members, skills, data })[tab](box);
  });
})(window);
