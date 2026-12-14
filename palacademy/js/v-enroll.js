/* PAL 아카데미 — 신규 학생 등록(입학 상담 카드) · 학생 정보 고치기
 *   #/enroll          새 학생   ·   #/enroll/{sid}   고치기
 *   students/{sid}.intake = {gender, birth, address, rel, phone2, sibling, scores:[{subject, exam, score, grade}], mock,
 *     levelDate, levelScore, levelResult, wantClasses:[cid], wantClassText, wantSubjects, wantDays, wantTime, goal, worry,
 *     source, prevAcademy, commute, pickup, health, firstDay}
 */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, fld, db, P, S, STATUS } = AC;
  const SOURCES = ['지인 · 학부모 소개', '재원생 형제', '블로그 · 검색', '인스타그램', '전단지', '현수막 · 간판', '학교 앞 홍보', '설명회', '기타'];
  const DAYS7 = ['월', '화', '수', '목', '금', '토', '일'];
  const GRADES = ['초1', '초2', '초3', '초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2', '고3', 'N수'];

  AC.route('enroll', async (main, [sid]) => {
    if (!AC.need('students')) return mount(main, el('div', { class: 'card empty' }, '학생 관리 권한이 없어요.'));
    const old = sid && S.students[sid] ? Object.assign({ id: sid }, S.students[sid]) : null;
    if (sid && !old) return mount(main, el('div', { class: 'card empty' }, '없는 학생이에요.'));
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    const s = old || { status: 'trial', classes: {}, joinedAt: AC.ymd(new Date()), name: q.get('name') || '', grade: q.get('grade') || '', school: q.get('school') || '', parentPhone: q.get('pp') || '' };
    const it = Object.assign({ scores: [] }, s.intake || {});
    const inp = (v, o) => el('input', Object.assign({ type: 'text', value: v || '' }, o || {}));
    const sel = (opts, v) => el('select', {}, opts.map((o) => (Array.isArray(o) ? el('option', { value: o[0], selected: o[0] === v }, o[1]) : el('option', { value: o, selected: o === v }, o || '선택 안 함'))));
    const f = {
      name: inp(s.name, { maxlength: 30, placeholder: '홍길동' }), gender: sel(['', '남', '여'], it.gender), birth: el('input', { type: 'date', value: it.birth || '' }),
      school: inp(s.school, { maxlength: 30, placeholder: '○○중' }), grade: inp(s.grade, { maxlength: 10, list: 'dl-eg', placeholder: '중2' }), phone: inp(s.phone, { type: 'tel', maxlength: 20 }), address: inp(it.address, { maxlength: 120, placeholder: '동 · 아파트 정도' }),
      parent: inp(s.parent, { maxlength: 30, placeholder: '김○○' }), rel: sel(['어머니', '아버지', '할머니', '할아버지', '기타'], it.rel || '어머니'), parentPhone: inp(s.parentPhone, { type: 'tel', maxlength: 20 }), phone2: inp(it.phone2, { type: 'tel', maxlength: 20, placeholder: '다른 보호자 연락처' }), sibling: inp(it.sibling, { maxlength: 60, placeholder: '예: 형 김○○ (고1, 재원)' }),
      mock: inp(it.mock, { maxlength: 60, placeholder: '예: 6월 모의 수학 3등급' }),
      levelDate: el('input', { type: 'date', value: it.levelDate || '' }), levelScore: el('input', { type: 'number', min: 0, max: 1000, value: it.levelScore || '', placeholder: '점수' }), levelResult: inp(it.levelResult, { maxlength: 120, placeholder: '예: 연산 강함, 서술형 약함 → 중2 기본반 추천' }),
      wantClassText: inp(it.wantClassText, { maxlength: 60, placeholder: '목록에 없으면 직접 (예: 고1 내신반)' }), wantTime: inp(it.wantTime, { maxlength: 40, placeholder: '예: 학원 끝나고 7시 이후' }),
      goal: inp(it.goal, { maxlength: 100, placeholder: '예: 기말 수학 90점 · 과학고 진학' }), worry: el('textarea', { rows: 3, maxlength: 600, placeholder: '학생 · 학부모가 말한 고민, 공부 습관 등' }),
      source: sel([''].concat(SOURCES), it.source), prevAcademy: inp(it.prevAcademy, { maxlength: 60, placeholder: '다녔던 학원 · 기간 · 그만둔 이유' }),
      commute: sel(['', '걸어서', '학원 차량', '부모님 차', '대중교통'], it.commute), pickup: inp(it.pickup, { maxlength: 60, placeholder: '차량 타는 곳' }), health: inp(it.health, { maxlength: 120, placeholder: '알레르기 · 건강 · 주의할 점' }),
      status: sel(Object.entries(STATUS).map(([k, v]) => [k, v]), s.status || 'trial'), joinedAt: el('input', { type: 'date', value: s.joinedAt || AC.ymd(new Date()) }), firstDay: el('input', { type: 'date', value: it.firstDay || '' }),
      expelReason: el('textarea', { rows: 2, maxlength: 300, placeholder: '예: 수업 태도 · 교우 관계 문제로 학원에서 내보냄' }, s.expelledReason || ''),
      memo: el('textarea', { rows: 2, maxlength: 500 }), consult: el('input', { type: 'checkbox', checked: !old }),
    };
    const expelWrap = fld('퇴학 사유', f.expelReason, '퇴원과 달리 징계로 내보낸 경우예요. 사유를 적어 두면 나중에 참고할 수 있어요.');
    expelWrap.style.display = f.status.value === 'expelled' ? '' : 'none';
    f.status.addEventListener('change', () => { expelWrap.style.display = f.status.value === 'expelled' ? '' : 'none'; });
    f.worry.value = it.worry || ''; f.memo.value = s.memo || '';
    // 현재 성적 표
    const subs = AC.subjects();
    let scoreRows = (it.scores && it.scores.length ? it.scores : subs.map((x) => ({ subject: x }))).map((x) => Object.assign({}, x));
    const scoreBox = el('div');
    const drawScores = () => mount(scoreBox, el('table', { class: 'tbl en-sc' }, el('thead', {}, el('tr', {}, ['과목', '시험 (예: 2학기 중간)', '점수', '등급 · 석차', ''].map((h) => el('th', {}, h)))),
      el('tbody', {}, scoreRows.map((r, i) => el('tr', {}, ['subject', 'exam', 'score', 'grade'].map((k) => el('td', {}, el('input', { type: 'text', value: r[k] || '', maxlength: 40, 'aria-label': k, placeholder: k === 'score' ? '85' : k === 'grade' ? '2등급' : '', oninput: (e) => { r[k] = e.target.value; } }))),
        el('td', {}, el('button', { type: 'button', class: 'btn btn-ghost btn-xs', 'aria-label': '줄 지우기', onclick: () => { scoreRows.splice(i, 1); drawScores(); } }, '✕')))))),
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { scoreRows.push({}); drawScores(); } }, '+ 과목 추가'));
    drawScores();
    // 희망 반 (정원 · 시간 보이게)
    const counts = {}; AC.list(S.students).filter((x) => x.status !== 'left' && x.status !== 'expelled').forEach((x) => Object.keys(x.classes || {}).forEach((c) => { counts[c] = (counts[c] || 0) + 1; }));
    const want = new Set(it.wantClasses || []), assign = new Set(Object.keys(s.classes || {}));
    const classBox = el('div', { class: 'en-cls' });
    const drawCls = () => mount(classBox, AC.classList().length ? AC.classList().map((c) => { const n = counts[c.id] || 0, full = c.cap && n >= c.cap;
      return el('div', { class: 'en-c' + (want.has(c.id) ? ' want' : '') + (assign.has(c.id) ? ' on' : '') },
        el('span', { class: 'dot', style: { background: c.color } }), el('div', { class: 'grow' }, el('b', {}, c.name), el('div', { class: 'faint' }, [c.subject, c.level, AC.schedText(c.sched), c.teacher].filter(Boolean).join(' · '))),
        el('span', { class: 'pill' + (full ? ' st-left' : '') }, c.cap ? `${n}/${c.cap}명${full ? ' 만석' : ''}` : `${n}명`),
        el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: want.has(c.id), onchange: (e) => { if (e.target.checked) { want.add(c.id); if (!old) assign.add(c.id); } else want.delete(c.id); drawCls(); } }), '희망'),
        el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: assign.has(c.id), onchange: (e) => { if (e.target.checked) assign.add(c.id); else assign.delete(c.id); drawCls(); } }), '배정'));
    }) : el('p', { class: 'faint' }, '반이 아직 없어요. 희망 반을 직접 적어 주세요.'));
    drawCls();
    const wSub = AC.chips(Array.from(new Set(subs.concat(AC.SUBJECTS))), it.wantSubjects || [], '희망 과목'), wDay = AC.chips(DAYS7, it.wantDays || [], '희망 요일');
    // 얼굴 사진
    let faceFile = null;
    const facePrev = el('div', { class: 'en-face' }, AC.faces && old && AC.faces[old.id] ? el('img', { src: AC.faces[old.id], alt: '' }) : el('span', {}, '📷'));
    const pickFace = async () => { const file = await AC.pickFile('image/*'); if (!file) return; try { const d = await AC.imgData(file, 160, 160, 0.85); faceFile = file; mount(facePrev, el('img', { src: d, alt: '' })); } catch (e) { toast(e.message, 'err'); } };

    const collect = () => {
      const intake = { gender: f.gender.value, birth: f.birth.value, address: f.address.value.trim(), rel: f.rel.value, phone2: f.phone2.value.trim(), sibling: f.sibling.value.trim(),
        scores: scoreRows.filter((r) => r.subject && (r.score || r.grade || r.exam)).map((r) => ({ subject: String(r.subject).trim(), exam: String(r.exam || '').trim(), score: String(r.score || '').trim(), grade: String(r.grade || '').trim() })),
        mock: f.mock.value.trim(), levelDate: f.levelDate.value, levelScore: f.levelScore.value, levelResult: f.levelResult.value.trim(),
        wantClasses: [...want], wantClassText: f.wantClassText.value.trim(), wantSubjects: wSub.get(), wantDays: wDay.get(), wantTime: f.wantTime.value.trim(), goal: f.goal.value.trim(), worry: f.worry.value.trim(),
        source: f.source.value, prevAcademy: f.prevAcademy.value.trim(), commute: f.commute.value, pickup: f.pickup.value.trim(), health: f.health.value.trim(), firstDay: f.firstDay.value };
      Object.keys(intake).forEach((k) => { if (intake[k] === '' || (Array.isArray(intake[k]) && !intake[k].length)) delete intake[k]; });
      const classes = {}; assign.forEach((c) => { classes[c] = true; });
      const rec = { name: f.name.value.trim(), school: f.school.value.trim(), grade: f.grade.value.trim(), phone: f.phone.value.trim(), parent: f.parent.value.trim(), parentPhone: f.parentPhone.value.trim(), status: f.status.value, joinedAt: f.joinedAt.value, memo: f.memo.value.trim(), classes, intake };
      if (f.status.value === 'expelled') Object.assign(rec, { expelledReason: f.expelReason.value.trim().slice(0, 300), expelledAt: (s.status === 'expelled' && s.expelledAt) || Date.now(), expelledBy: S.user.displayName || S.user.email || '' });
      return rec;
    };
    const save = async (btn) => {
      const rec = collect(); if (!rec.name) { toast('이름을 넣어 주세요', 'err'); f.name.focus(); return; }
      btn.disabled = true;
      try {
        let id = old && old.id;
        if (id) { await db().update(P('students/' + id), Object.assign({}, rec, { classes: Object.keys(rec.classes).length ? rec.classes : null })); S.students[id] = Object.assign({}, S.students[id], rec); }
        else { id = AC.rid(8); Object.assign(rec, { createdAt: Date.now(), pt: 0 }); await db().set(P('students/' + id), rec); S.students[id] = rec; }
        if (faceFile) await AC.saveFace(id, faceFile).catch((e) => toast('사진: ' + e.message, 'err'));
        if (!old && f.consult.checked) {
          const it2 = rec.intake, lines = [];
          if (it2.scores) lines.push('현재 성적: ' + it2.scores.map((x) => `${x.subject} ${x.exam ? x.exam + ' ' : ''}${x.score}${x.grade ? ' (' + x.grade + ')' : ''}`).join(', '));
          if (it2.levelScore || it2.levelResult) lines.push(`레벨 테스트: ${it2.levelScore ? it2.levelScore + '점 ' : ''}${it2.levelResult || ''}`);
          const wc = (it2.wantClasses || []).map(AC.className).filter(Boolean).concat(it2.wantClassText ? [it2.wantClassText] : []);
          if (wc.length) lines.push('희망 반: ' + wc.join(', '));
          if (it2.wantDays || it2.wantTime) lines.push('희망 시간: ' + [(it2.wantDays || []).join(''), it2.wantTime].filter(Boolean).join(' '));
          if (it2.goal) lines.push('목표: ' + it2.goal); if (it2.worry) lines.push('고민: ' + it2.worry); if (it2.source) lines.push('알게 된 경로: ' + it2.source);
          if (lines.length) await db().push(P('consult/' + id), { at: Date.now(), kind: '입학 상담', text: lines.join('\n'), by: S.user.displayName || S.user.email || '' });
        }
        toast(old ? '저장했어요' : `${rec.name} 학생을 등록했어요`, 'ok'); AC.go('#/student/' + id);
      } catch (e) { toast('저장하지 못했어요: ' + (e.message || e), 'err'); btn.disabled = false; }
    };
    const print = () => {
      const r = collect(), it2 = r.intake, E = AC.esc, v = (x) => E(x || '');
      const row = (k, x) => `<tr><th>${k}</th><td>${v(x)}</td></tr>`;
      const sc = (it2.scores && it2.scores.length ? it2.scores : AC.subjects().map((x) => ({ subject: x }))).map((x) => `<tr><td>${v(x.subject)}</td><td>${v(x.exam)}</td><td>${v(x.score)}</td><td>${v(x.grade)}</td></tr>`).join('');
      AC.printHtml(`${r.name || '신규 학생'} 등록 신청서`, `<h1>${E(S.academy.name)} 학생 등록 신청서</h1><p class="m">작성일 ${AC.ymd(new Date())}</p>
        <h2>학생</h2><table class="f">${row('이름', r.name)}${row('성별 · 생년월일', [it2.gender, it2.birth].filter(Boolean).join(' · '))}${row('학교 · 학년', [r.school, r.grade].filter(Boolean).join(' '))}${row('연락처', r.phone)}${row('주소', it2.address)}</table>
        <h2>보호자</h2><table class="f">${row('보호자', [r.parent, it2.rel].filter(Boolean).join(' · '))}${row('연락처', r.parentPhone)}${row('보조 연락처', it2.phone2)}${row('형제 · 자매', it2.sibling)}</table>
        <h2>현재 성적</h2><table class="g"><tr><th>과목</th><th>시험</th><th>점수</th><th>등급 · 석차</th></tr>${sc}</table><table class="f">${row('모의고사', it2.mock)}${row('레벨 테스트', [it2.levelDate, it2.levelScore ? it2.levelScore + '점' : '', it2.levelResult].filter(Boolean).join(' · '))}</table>
        <h2>희망 사항</h2><table class="f">${row('희망 반', (it2.wantClasses || []).map(AC.className).concat(it2.wantClassText ? [it2.wantClassText] : []).join(', '))}${row('희망 과목', (it2.wantSubjects || []).join(', '))}${row('희망 요일 · 시간', [(it2.wantDays || []).join(''), it2.wantTime].filter(Boolean).join(' '))}${row('목표', it2.goal)}${row('고민 · 요청', it2.worry)}</table>
        <h2>기타</h2><table class="f">${row('알게 된 경로', it2.source)}${row('이전 학원', it2.prevAcademy)}${row('등하원', [it2.commute, it2.pickup].filter(Boolean).join(' · '))}${row('건강 · 특이사항', it2.health)}${row('첫 수업일', it2.firstDay)}</table>
        <p class="sign">위와 같이 등록을 신청합니다. &nbsp; 보호자 ______________ (서명)</p>`,
      '@page{size:A4;margin:14mm}h1{font-size:20px;margin:0 0 4px}.m{color:#777;margin:0 0 10px}h2{font-size:13px;margin:12px 0 4px;border-bottom:2px solid #333;padding-bottom:2px}table{width:100%;border-collapse:collapse;margin-bottom:4px}th,td{border:1px solid #bbb;padding:5px 7px;font-size:12px;text-align:left;height:18px}.f th{width:120px;background:#f4f4f4}.g th{background:#f4f4f4}.sign{margin-top:26px;text-align:right}');
    };
    const sec = (n, t, ...kids) => el('section', { class: 'card en-sec' }, el('h2', {}, el('span', { class: 'en-n' }, n), t), kids);
    mount(main,
      AC.head(el('a', { href: old ? '#/student/' + old.id : '#/students' }, old ? old.name : '학생'), old ? '학생 정보 고치기' : '신규 학생 등록',
        el('button', { class: 'btn btn-ghost', onclick: print }, '신청서 인쇄'), el('button', { class: 'btn btn-primary', onclick: (e) => save(e.currentTarget) }, old ? '저장' : '등록하기')),
      el('datalist', { id: 'dl-eg' }, GRADES.map((x) => el('option', { value: x }))),
      el('div', { class: 'en-wrap' },
        sec(1, '학생 기본 정보',
          el('div', { class: 'en-top' }, el('button', { type: 'button', class: 'en-facebtn', onclick: pickFace, title: '얼굴 사진' }, facePrev, el('small', {}, '사진 올리기')),
            el('div', { class: 'grid g3 grow' }, fld('이름 *', f.name), fld('성별', f.gender), fld('생년월일', f.birth), fld('학교', f.school), fld('학년', f.grade), fld('학생 연락처', f.phone))),
          fld('주소', f.address)),
        sec(2, '보호자', el('div', { class: 'grid g3' }, fld('보호자 이름', f.parent), fld('관계', f.rel), fld('연락처', f.parentPhone), fld('보조 연락처', f.phone2), fld('형제 · 자매', f.sibling))),
        sec(3, '현재 성적', el('p', { class: 'faint' }, '최근 학교 시험 점수 · 등급을 적어요. 학생 창의 "등록 정보"에 남아요.'), scoreBox, fld('모의고사', f.mock)),
        sec(4, '레벨 테스트', el('div', { class: 'grid g3' }, fld('날짜', f.levelDate), fld('점수', f.levelScore), fld('결과 · 추천', f.levelResult))),
        sec(5, '희망 반 · 수업', el('p', { class: 'faint' }, '"희망"은 학생이 원하는 반, "배정"은 실제로 넣을 반이에요. 정원과 수업 시간을 보고 골라요.'), classBox, fld('희망 반 (직접)', f.wantClassText),
          el('div', { class: 'grid g2' }, fld('희망 과목', wSub.node), fld('희망 요일', wDay.node)), el('div', { class: 'grid g2' }, fld('희망 시간', f.wantTime), fld('목표', f.goal)), fld('고민 · 요청 사항', f.worry)),
        sec(6, '기타', el('div', { class: 'grid g3' }, fld('알게 된 경로', f.source), fld('이전 학원', f.prevAcademy), fld('등하원', f.commute), fld('차량 타는 곳', f.pickup), fld('건강 · 특이사항', f.health))),
        sec(7, '등록', el('div', { class: 'grid g3' }, fld('상태', f.status, '처음엔 "체험"으로 두고 정식 등록 때 "재원"으로 바꿔요.'), fld('등록일', f.joinedAt), fld('첫 수업일', f.firstDay)), expelWrap, fld('메모', f.memo),
          old ? null : el('label', { class: 'row' }, f.consult, ' 적은 내용을 "입학 상담" 기록으로도 남기기'),
          el('div', { class: 'row', style: 'margin-top:12px' }, el('button', { class: 'btn btn-primary', onclick: (e) => save(e.currentTarget) }, old ? '저장' : '등록하기'), el('a', { class: 'btn btn-ghost', href: old ? '#/student/' + old.id : '#/students' }, '취소')))));
    if (!old) f.name.focus();
  });
})(window);
