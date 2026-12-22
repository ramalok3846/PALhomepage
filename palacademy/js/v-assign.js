/* PAL 아카데미 — PAL 과제 (수학 문제은행 → 학원 학생)
 *  · 선생님이 PALMath 문제은행에서 조건(학교급·학년·학기·단원·난이도·유형)으로 문제를 골라 과제를 내면,
 *  · PAL 학습에 연결한 학생이 /palmath/assign/ 에서 풀고, 점수가 이 화면의 표에 들어와요.
 *  · 데이터: palacademy/plink/assign/{학원}/{과제}, palacademy/plink/results/{학원}/{과제}/{학생} (database.rules.all.json)
 *  · 문제는 시드로 다시 만들어 쓰니(문제은행과 같은 방식) 과제에는 문제 본문이 아니라 "어떤 문제인지"만 저장해요. */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, modal, confirmBox, fld, db, S } = AC, K = g.AssignCore;
  const base = (p) => `palacademy/plink/${p}`;
  const LV = { elementary: '초등학교', middle: '중학교', high: '고등학교' }, GR = { elementary: 6, middle: 3, high: 3 };
  const TN = ['', '기본', '표준', '심화', '최상', '킬러'], KN = { choice: '객관식', short: '단답형', multi: '정답 多', essay: '서술형' };
  const shards = {};
  const loadShard = (lv, gr) => { const k = lv + '-' + gr; return shards[k] || (shards[k] = fetch(`/palmath/data/bank-${k}.ndjson`).then(async (r) => { if (!r.ok) throw new Error('bank'); return K.parseShard(await r.text()); })); };
  const when = (t) => (t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-');

  async function create() {
    let shares = {}; try { shares = (await db().get(base(`shares/${S.aid}`))) || {}; } catch (e) { return toast('연결 정보를 불러오지 못했어요. 규칙 게시 여부를 확인해 주세요', 'err'); }
    const linked = Object.keys(shares); if (!linked.length) return toast('PAL 학습에 연결한 학생이 아직 없어요. 학생 창의 "PAL 학습" 탭에서 연결 링크를 보내 주세요', 'err');
    const f = {
      title: el('input', { type: 'text', maxlength: 60, placeholder: '예: 일차방정식 숙제 1회' }), due: el('input', { type: 'date' }),
      cls: el('select', {}, [el('option', { value: '' }, `연결한 학생 모두 (${linked.length}명)`)].concat(AC.classList().map((c) => el('option', { value: c.id }, c.name)))),
      level: el('select', {}, Object.keys(LV).map((k) => el('option', { value: k, selected: k === 'middle' }, LV[k]))), grade: el('select', {}), sem: el('select', {}, [['', '학기 전체'], ['1', '1학기'], ['2', '2학기']].map(([v, t]) => el('option', { value: v }, t))),
      ch: el('select', {}), tier: el('select', {}, [['', '난이도 전체']].concat([1, 2, 3, 4, 5].map((n) => [String(n), TN[n]])).map(([v, t]) => el('option', { value: v }, t))),
      kind: el('select', {}, [['', '유형 전체'], ['choice', '객관식'], ['short', '단답형'], ['multi', '정답 多']].map(([v, t]) => el('option', { value: v }, t))),
      n: el('select', {}, [5, 10, 15, 20, 30].map((n) => el('option', { value: n, selected: n === 10 }, n + '문제'))), info: el('p', { class: 'faint' }, '')
    };
    let shard = null;
    const fill = () => { f.grade.replaceChildren(...Array.from({ length: GR[f.level.value] }, (_, i) => el('option', { value: i + 1 }, (i + 1) + '학년'))); };
    const chapters = () => { if (!shard) return; const set = new Map(); shard.entries.forEach((e) => { const x = shard.infos[e[0]]; if (x && (!f.sem.value || String(x[2]) === f.sem.value) && !set.has(x[4])) set.set(x[4], 1); }); f.ch.replaceChildren(el('option', { value: '' }, '단원 전체'), ...Array.from(set.keys()).map((c) => el('option', { value: c }, c))); };
    const count = () => { if (!shard) return; const n = K.count(shard, { semester: f.sem.value, chapter: f.ch.value, tier: f.tier.value, kind: f.kind.value, verified: true }); f.info.textContent = `조건에 맞는 검증된 문제 ${n.toLocaleString()}개`; };
    const load = async () => { f.info.textContent = '문제은행을 불러오는 중…'; try { shard = await loadShard(f.level.value, f.grade.value); chapters(); count(); } catch (e) { shard = null; f.info.textContent = '문제은행을 불러오지 못했어요'; } };
    fill(); f.level.onchange = () => { fill(); load(); }; f.grade.onchange = load; f.sem.onchange = () => { chapters(); count(); }; [f.ch, f.tier, f.kind].forEach((x) => { x.onchange = count; }); load();
    let made = null;
    await modal('PAL 과제 내기', el('div', {}, el('div', { class: 'grid g2' }, fld('과제 이름', f.title), fld('기한(선택)', f.due), fld('받는 학생', f.cls), fld('문제 수', f.n)),
      el('h4', {}, '문제 고르기 (PALMath 문제은행)'), el('div', { class: 'grid g2' }, fld('학교급', f.level), fld('학년', f.grade), fld('학기', f.sem), fld('단원', f.ch), fld('난이도', f.tier), fld('유형', f.kind)), f.info,
      el('p', { class: 'faint' }, '문제는 같은 틀이 겹치지 않게 무작위로 골라요. 학생이 풀면 점수가 이 학원 화면에 들어와요. 과제는 PAL 학습에 연결한 학생에게만 가요.')),
    [{ label: '취소' }, { label: '과제 내기', primary: true, onclick: async () => {
      if (f.title.value.trim().length < 2) { toast('과제 이름을 입력해 주세요', 'err'); return false; }
      if (!shard) { toast('문제은행을 아직 못 불러왔어요', 'err'); return false; }
      const picked = K.pick(shard, { semester: f.sem.value, chapter: f.ch.value, tier: f.tier.value, kind: f.kind.value, verified: true }, Number(f.n.value));
      if (!picked.length) { toast('조건에 맞는 문제가 없어요. 조건을 넓혀 주세요', 'err'); return false; }
      const sids = {}; linked.forEach((sid) => { const s = S.students[sid]; if (!s || s.status === 'left' || s.status === 'expelled') return; if (!f.cls.value || (s.classes && s.classes[f.cls.value])) sids[sid] = true; });
      if (!Object.keys(sids).length) { toast('받는 학생이 없어요(그 반에 연결한 학생이 없어요)', 'err'); return false; }
      const rec = { title: f.title.value.trim(), createdAt: Date.now(), by: S.user.uid, due: f.due.value ? new Date(f.due.value + 'T23:59:59').getTime() : null, subject: 'math', n: picked.length, items: JSON.stringify(picked.map(K.pack)), target: { cid: f.cls.value || null, sids } };
      try { made = await db().push(base(`assign/${S.aid}`), rec); } catch (e) { toast('과제를 내지 못했어요. 규칙 게시 여부를 확인해 주세요', 'err'); return false; }
      toast(`${picked.length}문제 과제를 ${Object.keys(sids).length}명에게 냈어요`);
    } }]);
    return made;
  }

  AC.route('assign', async (main, [aid]) => {
    mount(main, el('div', { class: 'faint' }, '불러오는 중…'));
    if (aid) return detail(main, aid);
    let list = {}, shares = {}, results = {};
    try { list = (await db().get(base(`assign/${S.aid}`))) || {}; shares = (await db().get(base(`shares/${S.aid}`))) || {}; results = (await db().get(base(`results/${S.aid}`))) || {}; } catch (e) { return mount(main, el('div', { class: 'card empty' }, 'PAL 과제를 불러오지 못했어요. Firebase 규칙을 게시했는지 확인해 주세요.')); }
    const rows = Object.keys(list).map((id) => Object.assign({ id }, list[id])).sort((a, b) => b.createdAt - a.createdAt);
    mount(main, el('div', { class: 'phead' }, el('div', {}, el('h1', {}, 'PAL 과제'), el('span', { class: 'muted' }, `PAL 학습에 연결한 학생 ${Object.keys(shares).length}명`)), el('button', { class: 'btn btn-primary', onclick: async () => { const id = await create(); if (id) AC.go(`#/assign/${id}`); } }, '과제 내기')),
      el('p', { class: 'muted' }, '수학 문제은행에서 문제를 골라 연결한 학생에게 과제를 내요. 영어·과학 과제는 아직 없어요.'),
      rows.length ? el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['과제', '문제 수', '기한', '받는 학생', '제출', '평균', ''].map((h) => el('th', {}, h)))),
        el('tbody', {}, rows.map((a) => { const t = Object.keys((a.target && a.target.sids) || {}), r = results[a.id] || {}, subm = t.filter((s) => r[s]), avg = subm.length ? Math.round(subm.reduce((x, s) => x + (r[s].total ? r[s].correct / r[s].total : 0), 0) / subm.length * 100) : null;
          return el('tr', { class: 'click', onclick: () => AC.go(`#/assign/${a.id}`) }, el('td', {}, a.title), el('td', {}, String(a.n || '-')), el('td', {}, a.due ? new Date(a.due).toLocaleDateString('ko-KR') : '-'), el('td', {}, t.length + '명'), el('td', {}, `${subm.length}/${t.length}`), el('td', {}, avg === null ? '-' : avg + '%'), el('td', {}, '→')); })))) : el('div', { class: 'card empty' }, '아직 낸 과제가 없어요.'));
  });

  async function detail(main, id) {
    let a = null, res = {}; try { a = await db().get(base(`assign/${S.aid}/${id}`)); res = (await db().get(base(`results/${S.aid}/${id}`))) || {}; } catch (e) { a = null; }
    if (!a) return mount(main, el('div', { class: 'card empty' }, '과제를 찾을 수 없어요. ', el('a', { href: '#/assign' }, '과제 목록')));
    const sids = Object.keys((a.target && a.target.sids) || {}).sort((x, y) => ((S.students[x] || {}).name || '').localeCompare(((S.students[y] || {}).name || ''), 'ko'));
    const url = `${location.origin}/palmath/assign/?a=${S.aid}&i=${id}`;
    mount(main, el('div', { class: 'phead' }, el('div', {}, el('h1', {}, a.title), el('span', { class: 'muted' }, `${a.n || ''}문제 · 수학 · ${a.due ? '기한 ' + new Date(a.due).toLocaleDateString('ko-KR') : '기한 없음'} · ${sids.length}명에게`)),
      el('div', { class: 'row', style: 'gap:8px' }, el('a', { class: 'btn btn-ghost btn-sm', href: url + '&preview=1', target: '_blank', rel: 'noopener' }, '미리보기(정답 보기)'), el('a', { class: 'btn btn-ghost btn-sm', href: '#/assign' }, '목록'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { if (!(await confirmBox('과제 지우기', '과제와 제출 결과를 모두 지울까요?', '지우기', true))) return; try { for (const s of Object.keys(res)) await db().remove(base(`results/${S.aid}/${id}/${s}`)); await db().remove(base(`assign/${S.aid}/${id}`)); toast('지웠어요'); AC.go('#/assign'); } catch (e) { toast('지우지 못했어요', 'err'); } } }, '과제 지우기'))),
      el('div', { class: 'card tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, ['학생', '제출', '점수', '정답률', '제출 시각', ''].map((h) => el('th', {}, h)))),
        el('tbody', {}, sids.map((sid) => { const r = res[sid], s = S.students[sid] || { name: '(삭제된 학생)' }; return el('tr', {}, el('td', {}, el('a', { href: `#/student/${sid}/pal` }, s.name)), el('td', {}, r ? el('span', { class: 'pill' }, '제출') : el('span', { class: 'faint' }, a.due && a.due < Date.now() ? '기한 지남' : '아직')), el('td', {}, r ? `${r.correct} / ${r.total}` : '-'), el('td', {}, r && r.total ? Math.round((r.correct / r.total) * 100) + '%' : '-'), el('td', { class: 'faint' }, r ? when(r.at) : '-'),
          el('td', {}, r ? el('button', { class: 'btn btn-ghost btn-xs', title: '결과를 지우면 학생이 다시 풀 수 있어요', onclick: async () => { if (!(await confirmBox('다시 풀게 하기', `${s.name} 학생의 결과를 지우고 다시 풀 수 있게 할까요?`))) return; try { await db().remove(base(`results/${S.aid}/${id}/${sid}`)); toast('지웠어요'); detail(main, id); } catch (e) { toast('지우지 못했어요', 'err'); } } }, '다시 풀게') : null)); })))),
      el('div', { class: 'card sec' }, el('b', {}, '학생에게 보내는 주소'), el('p', { class: 'muted', style: 'margin:4px 0' }, '학생은 PAL 학습에 연결한 뒤 /palacademy/link/ 의 "내 과제"에서 풀거나, 이 주소로 바로 들어와요.'), el('input', { type: 'text', readonly: true, value: url, onclick: (e) => e.target.select() })));
  }
})(typeof window !== 'undefined' ? window : globalThis);
