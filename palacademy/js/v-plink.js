/* PAL 아카데미 — PAL 학습 현황 (수학·영어·과학 연동)
 *  · 학생이 /palacademy/link/ 에서 동의하면 연결되고, 그 학생이 수학·영어·과학 서비스를 쓸 때마다 학습 요약이 이 학원에 쌓여요.
 *  · 학생 창의 "PAL 학습" 탭 = 연결 링크 만들기 · 연결 상태 · 과목별 요약 / "PAL 학습 현황" 화면 = 학생 전체 표
 *  · 데이터: palacademy/plink/{codes|shares|summary|mine} (database.rules.all.json) */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, confirmBox, db, S } = AC;
  const SUB = { math: '수학', english: '영어', science: '과학' }, LV = { elementary: '초', middle: '중', high: '고' };
  const ago = (t) => { if (!t) return '-'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? '방금' : m < 60 ? m + '분 전' : m < 1440 ? Math.round(m / 60) + '시간 전' : Math.round(m / 1440) + '일 전'; };
  const pct = (s) => (s && s.solved ? Math.round((s.correct / s.solved) * 100) : null);
  const base = () => `palacademy/plink`;
  const chLabel = (r) => `${LV[r.lv] || ''}${r.gr || ''} ${r.ch}`;

  async function makeCode(s) {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code = ''; for (let i = 0; i < 8; i++) code += A[Math.floor(Math.random() * A.length)];
    await db().set(`${base()}/codes/${code}`, { aid: S.aid, sid: s.id, name: s.name, aname: S.academy.name, exp: Date.now() + 7 * 86400000, by: S.user.uid });
    return code;
  }
  const linkUrl = (code) => `${location.origin}/palacademy/link/?code=${code}`;
  const copy = (t) => (navigator.clipboard ? navigator.clipboard.writeText(t).then(() => toast('복사했어요'), () => toast('복사하지 못했어요. 직접 선택해 복사해 주세요', 'err')) : toast('복사하지 못했어요. 직접 선택해 복사해 주세요', 'err'));

  function subjectCard(k, sm) {
    if (!sm) return el('div', { class: 'card' }, el('h3', {}, SUB[k]), el('p', { class: 'muted' }, '아직 받은 학습 요약이 없어요(공유를 끄거나, 그 과목을 아직 안 썼을 수 있어요).'));
    const week = (sm.week || []).reduce((a, x) => a + (x[0] || 0), 0), p = pct(sm);
    return el('div', { class: 'card' }, el('div', { class: 'row between' }, el('h3', { style: 'margin:0' }, SUB[k]), el('span', { class: 'faint' }, '갱신 ' + ago(sm.at))),
      el('div', { class: 'grid g4', style: 'margin-top:8px' }, AC.stat(String(sm.solved || 0), '푼 문제'), AC.stat(p === null ? '-' : p + '%', '정답률', p !== null && p < 60 ? 'bad' : p >= 85 ? 'good' : ''), AC.stat(String((sm.streak && sm.streak.cur) || 0) + '일', '연속 학습'), AC.stat(String(week), '지난 7일 푼 수')),
      el('p', { class: 'muted', style: 'margin:6px 0 0' }, `XP ${sm.xp || 0} · 오답노트 ${sm.wrong || 0}개 · 최고 연속 ${(sm.streak && sm.streak.best) || 0}일`),
      (sm.weak || []).length ? el('div', { style: 'margin-top:8px' }, el('b', {}, '약한 단원'), el('ul', { style: 'margin:4px 0 0 18px' }, sm.weak.map((r) => el('li', {}, `${chLabel(r)} — 정답률 ${r.rate}% (${r.n}문제)`)))) : null,
      (sm.recent || []).length ? el('div', { style: 'margin-top:8px' }, el('b', {}, '최근 학습 단원'), el('ul', { style: 'margin:4px 0 0 18px' }, sm.recent.map((r) => el('li', {}, `${chLabel(r)} — ${r.rate}% (${r.n}문제, ${ago(r.at)})`)))) : null);
  }

  /** 학생 창의 "PAL 학습" 탭 */
  AC.plinkTab = async (pane, s) => {
    mount(pane, el('div', { class: 'faint' }, '불러오는 중…'));
    let share = null, sums = null;
    try { share = await db().get(`${base()}/shares/${S.aid}/${s.id}`); if (share) sums = (await db().get(`${base()}/summary/${S.aid}/${s.id}`)) || {}; } catch (e) { return mount(pane, el('div', { class: 'card empty' }, 'PAL 학습 연결 정보를 불러오지 못했어요. Firebase 규칙을 게시했는지 확인해 주세요.')); }
    if (!share) {
      const box = el('div', {});
      return mount(pane, el('div', { class: 'card' }, el('h3', {}, 'PAL 학습 현황 연결'),
        el('p', { class: 'muted' }, `${s.name} 학생이 자기 PAL 계정으로 연결(동의)하면, 수학·영어·과학 학습 요약(푼 문제 수·정답률·약한 단원 등)이 여기에 보여요. 문제 내용·답·개인정보는 오지 않고, 학생이 언제든 끊을 수 있어요.`),
        el('button', { class: 'btn btn-primary', onclick: async () => {
          try { const code = await makeCode(s), url = linkUrl(code); box.replaceChildren(el('p', {}, '학생(또는 보호자)에게 이 링크를 보내 주세요. 7일 동안 쓸 수 있어요.'), el('input', { type: 'text', readonly: true, value: url, onclick: (e) => e.target.select() }), el('div', { class: 'row', style: 'margin-top:8px' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => copy(url) }, '링크 복사'))); } catch (e) { toast('링크를 만들지 못했어요. 규칙 게시 여부를 확인해 주세요', 'err'); }
        } }, '연결 링크 만들기'), box));
    }
    const cards = Object.keys(SUB).map((k) => ((share.scopes && share.scopes[k] === false) ? el('div', { class: 'card' }, el('h3', {}, SUB[k]), el('p', { class: 'muted' }, '학생이 이 과목은 공유하지 않았어요.')) : subjectCard(k, sums[k])));
    mount(pane, el('div', { class: 'card' }, el('div', { class: 'row between' }, el('div', {}, el('b', {}, 'PAL 계정 연결됨'), el('span', { class: 'muted' }, ` · ${share.name} · ${AC.fmtDate ? AC.fmtDate(share.at) : new Date(share.at).toLocaleDateString('ko-KR')}`)),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { if (!(await confirmBox('연결 끊기', '연결을 끊고 받은 학습 요약을 지울까요? (학생이 다시 연결할 수 있어요)'))) return; try { for (const k of Object.keys(SUB)) await db().remove(`${base()}/summary/${S.aid}/${s.id}/${k}`); await db().remove(`${base()}/shares/${S.aid}/${s.id}`); toast('연결을 끊었어요'); AC.plinkTab(pane, s); } catch (e) { toast('연결을 끊지 못했어요', 'err'); } } }, '연결 끊기'))),
      el('div', { class: 'grid g2 sec' }, cards));
  };

  /** "PAL 학습 현황" 화면 — 학생 전체 */
  AC.route('plink', async (main) => {
    mount(main, el('div', { class: 'faint' }, '불러오는 중…'));
    let shares = {}, sums = {};
    try { shares = (await db().get(`${base()}/shares/${S.aid}`)) || {}; sums = (await db().get(`${base()}/summary/${S.aid}`)) || {}; } catch (e) { return mount(main, el('div', { class: 'card empty' }, 'PAL 학습 현황을 불러오지 못했어요. Firebase 규칙을 게시했는지 확인해 주세요.')); }
    const list = Object.keys(S.students || {}).map((id) => Object.assign({ id }, S.students[id])).filter((s) => s.status !== 'left' && s.status !== 'expelled').sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
    const linked = list.filter((s) => shares[s.id]), rate = (s, k) => { const p = pct((sums[s.id] || {})[k]); return p === null ? '-' : p + '%'; };
    const week = (s) => ['math', 'english', 'science'].reduce((a, k) => a + (((sums[s.id] || {})[k] && sums[s.id][k].week) || []).reduce((x, y) => x + (y[0] || 0), 0), 0);
    const lastAt = (s) => Math.max(0, ...Object.values(sums[s.id] || {}).map((x) => x.at || 0));
    mount(main, el('div', { class: 'phead' }, el('div', {}, el('h1', {}, 'PAL 학습 현황'), el('span', { class: 'muted' }, `재원 학생 ${list.length}명 중 ${linked.length}명이 연결했어요`))),
      el('p', { class: 'muted' }, '학생이 자기 PAL 계정으로 연결(동의)하면 수학·영어·과학 학습 요약이 여기에 쌓여요. 연결은 학생 창의 "PAL 학습" 탭에서 링크를 만들어 보내요.'),
      el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['학생', '반', '연결', '수학', '영어', '과학', '지난 7일 푼 수', '갱신'].map((h) => el('th', {}, h)))),
        el('tbody', {}, list.map((s) => el('tr', { class: 'click', onclick: () => AC.go(`#/student/${s.id}/pal`) }, el('td', {}, s.name), el('td', {}, Object.keys(s.classes || {}).map((c) => AC.className(c)).join(', ') || '-'), el('td', {}, shares[s.id] ? el('span', { class: 'pill' }, '연결됨') : el('span', { class: 'faint' }, '안 됨')),
          el('td', {}, shares[s.id] ? rate(s, 'math') : '-'), el('td', {}, shares[s.id] ? rate(s, 'english') : '-'), el('td', {}, shares[s.id] ? rate(s, 'science') : '-'), el('td', {}, shares[s.id] ? String(week(s)) : '-'), el('td', { class: 'faint' }, shares[s.id] ? ago(lastAt(s)) : '-')))))),
      list.length ? null : el('div', { class: 'card empty' }, '재원 학생이 없어요.'));
  });
})(typeof window !== 'undefined' ? window : globalThis);
