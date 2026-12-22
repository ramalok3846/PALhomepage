/* PAL 아카데미 — 설정: 학원 정보 · 포인트 항목 · 백업 · 학원 삭제 (직원·초대·권한은 v-staff.js) */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, fld, busy, db, P, F, S } = AC;
  const isOwner = () => S.role === 'owner';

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

  async function skills(box) {
    const ks = AC.list(S.skills).sort((a, b) => (b.kind === 'pos') - (a.kind === 'pos') || Math.abs(a.pts) - Math.abs(b.pts) || String(a.name).localeCompare(b.name, 'ko'));
    const form = async (k) => {
      if (!AC.need('settings')) return;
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
      el('div', { class: 'row', style: 'margin-top:14px' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { if (!AC.need('settings')) return; if (!(await confirmBox('기본 항목으로', '포인트 항목을 기본값(문제 풀이 +1, 지각 −1 …)으로 되돌릴까요? 이미 준 포인트 기록은 그대로예요.', '되돌리기', true))) return; const seed = {}; AC.DEFAULT_SKILLS.forEach(([name, pts, kind, ico], i) => { seed['k' + AC.pad(i)] = { name, pts, kind, ico }; }); await db().set(P('skills'), seed); S.skills = seed; skills(box); } }, '기본 항목으로 되돌리기'))));
  }

  async function data(box) {
    mount(box,
      el('div', { class: 'card sec' }, el('h2', {}, '백업'), el('p', { class: 'muted' }, '학원의 반·학생·포인트·성적·진도·문제지·시간표·PPT 데이터를 JSON 파일 하나로 내려받아요.' + (AC.canFin() ? ' 수납 기록도 함께 들어가요.' : '')),
        el('button', { class: 'btn btn-ghost', onclick: (e) => AC.need('settings') && busy(e.currentTarget, async () => {
          const out = { app: 'palacademy', at: new Date().toISOString(), academy: S.academy, data: await db().get(P()) };
          if (AC.canFin()) out.fin = await db().get(F());
          AC.download(`${S.academy.name}-백업-${AC.ymd(new Date())}.json`, JSON.stringify(out, null, 1), 'application/json');
        }) }, 'JSON 백업 내려받기')),
      el('div', { class: 'card sec' }, el('h2', {}, 'PAL Math 연결'), el('p', { class: 'muted' }, 'PAL Math의 "단체(학원)" 기능에서는 학생이 직접 개념 학습·문제 풀이를 하고, 선생님이 숙제·시험지·OMR 채점을 관리해요. PAL 아카데미는 학원 운영(반·시간표·포인트·성적·문제지·수납)을 맡아요.'), el('a', { class: 'btn btn-ghost btn-sm', href: '/palmath/' }, 'PAL Math 열기')),
      el('div', { class: 'card sec' }, el('h2', {}, 'PAL 과목 서비스 연결'), el('p', { class: 'muted' }, '수학·영어·과학 문제은행의 "단체" 기능은 모두 PAL 아카데미로 이어져요. 같은 PAL 계정으로 바로 열려요. 학생 숙제용 문제는 각 문제은행에서 고르고, 교재는 PAL Edu Book 에서 글로 정리해 문제 기부로 보낼 수 있어요.'),
        el('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' }, [['/palmath/bank/', '수학 문제은행'], ['/palenglish/', '영어'], ['/palscience/', '과학'], ['/paledubook/', 'PAL Edu Book'], ['/paledu/donate/', '문제 기부']].map(([h, t]) => el('a', { class: 'btn btn-ghost btn-sm', href: h }, t)))),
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
    if (tab === 'members') return AC.go('#/staff/team');
    tab = ['info', 'skills', 'attend', 'data'].includes(tab) ? tab : 'info';
    const box = el('div');
    mount(main, AC.head('SETTINGS', '설정'), AC.tabs([['info', '학원 정보'], ['skills', '포인트 항목'], ['attend', '출결 · 전화 · 화면 색'], ['data', '백업·삭제']], tab, (k) => AC.go('#/settings/' + k)), el('p', { class: 'faint' }, '함께 쓰는 사람 · 초대 · 권한은 ', el('a', { href: '#/staff/team' }, '직원 · 업무'), ' 메뉴로 옮겼어요.'), box);
    await ({ info, skills, attend: (b) => AC.attendSettings(b), data })[tab](box);
  });
})(window);
