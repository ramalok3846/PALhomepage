// 관리자 > 통합 공지: PAL·LAGO 통합 안내(큰 팝업 · 상단 배너 · 공지 카드 · 카운트다운)를 자세히 편집해요.
// 저장 위치: settings/integration (공개 읽기) — 홈페이지(PC·모바일)의 js/integration-notice.js 가 읽어서 보여줘요.
// 시간은 모두 "한국 시간(KST)"으로 적어요. (보는 사람의 기기 시간대와 상관없이 같은 순간에 끝나요)
export function init(ctx) {
  const { h, $, toast, askConfirm, P, rtdb, audit } = ctx;
  const { db, ref, get, set } = rtdb;
  const root = $('#int-root');
  const PI = window.PalIntegration;
  let cfg = null, meta = {}, saved = '', pvTimer = 0, saveBtn = null, pvBanner = null, pvNotice = null;
  let curId = 'integration', ids = [], rawMap = {}; // ids: 공지 주소 목록, rawMap: 저장된 원본
  const pathOf = (id) => (id === 'integration' ? 'settings/integration' : `settings/notices/${id}`);
  const pageOf = (id) => (id === 'integration' ? '/integration' : `/notice?id=${id}`);
  const guard = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { console.error(e); toast(e.message || String(e), 'err'); } finally { btn.disabled = false; } };
  const email = () => (P.currentUser() && P.currentUser().email) || '';
  const plain = () => JSON.stringify(cfg);
  const norm = (c) => PI.normalize(c, curId);

  async function load(id) {
    if (typeof id === 'string') curId = id;
    let rawInt = null, rawNot = null;
    try { rawInt = (await get(ref(db, 'settings/integration'))).val(); rawNot = (await get(ref(db, 'settings/notices'))).val(); }
    catch (e) { if (/permission/i.test(String(e && (e.code || e.message)))) toast('공지를 읽을 수 없어요. Firebase 규칙이 아직 게시되지 않았을 수 있어요.', 'err'); }
    const list = PI.compose(rawInt, rawNot);
    rawMap = Object.fromEntries(list.map((x) => [x.id, x.raw || {}]));
    ids = list.map((x) => ({ id: x.id, name: x.cfg.name || x.cfg.title, cfg: x.cfg, exists: !!x.raw }));
    if (!ids.some((x) => x.id === curId)) curId = 'integration';
    const it = list.find((x) => x.id === curId), raw = it && it.raw;
    meta = raw ? { updatedAt: raw.updatedAt, by: raw.by, exists: true } : { exists: false };
    cfg = PI.normalize(raw, curId);
    saved = plain();
    render();
  }
  const slug = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);

  const dirty = () => { if (saveBtn) { const d = plain() !== saved; saveBtn.disabled = !d; saveBtn.textContent = d ? '저장하고 공개하기' : '저장됨'; } schedulePreview(); };
  function schedulePreview() { clearTimeout(pvTimer); pvTimer = setTimeout(paintPreview, 150); }
  function paintPreview() {
    if (!pvBanner || !pvNotice) return;
    pvBanner.textContent = ''; pvNotice.textContent = '';
    const n = norm(cfg);
    if (n.banner.enabled) pvBanner.appendChild(PI.build.banner(n, { preview: true })); else pvBanner.appendChild(h('p', { class: 'ac-note', text: '배너를 사용하지 않아요.' }));
    if (n.notice.enabled) pvNotice.appendChild(PI.build.notice(n)); else pvNotice.appendChild(h('p', { class: 'ac-note', text: '공지 카드를 사용하지 않아요.' }));
  }

  // ---- 작은 입력 도구 ----
  const field = (label, get_, set_, o = {}) => {
    const inp = o.area ? h('textarea', { rows: o.rows || 6, maxlength: o.max || 500 }) : h('input', { type: o.type || 'text', maxlength: o.max || 200, placeholder: o.ph || '' });
    if (o.step) inp.step = o.step;
    inp.value = get_() == null ? '' : get_();
    inp.addEventListener('input', () => { set_(inp.value); dirty(); });
    return h('label', { class: 'int-f' + (o.wide ? ' wide' : '') }, h('span', { text: label }), inp, o.hint ? h('small', { text: o.hint }) : null);
  };
  const sw = (text, get_, set_, hint) => {
    const cb = h('input', { type: 'checkbox' }); cb.checked = !!get_();
    cb.addEventListener('change', () => { set_(cb.checked); dirty(); });
    return h('label', { class: 'sw sc-sw' }, cb, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text }), hint ? h('small', { text: hint }) : null));
  };
  const select = (label, opts, get_, set_, hint) => {
    const s = h('select', { 'aria-label': label }); opts.forEach(([v, t]) => s.appendChild(h('option', { value: v, text: t }))); s.value = String(get_());
    s.addEventListener('change', () => { set_(s.value); dirty(); });
    return h('label', { class: 'int-f' }, h('span', { text: label }), s, hint ? h('small', { text: hint }) : null);
  };

  // ---- 일정 목록 ----
  function milestoneRows() {
    const box = h('div', { class: 'int-ms' });
    const draw = () => {
      box.textContent = '';
      cfg.milestones.forEach((m, i) => {
        const at = h('input', { type: 'datetime-local', step: '1', 'aria-label': `일정 ${i + 1} 날짜·시간 (한국 시간)` }); at.value = (m.at || '').slice(0, 19);
        const human = h('small', { class: 'int-human' });
        const upd = () => { const ms = PI.parseAt(m.at); human.textContent = isNaN(ms) ? '날짜·시간을 정해 주세요' : '→ 한국 시간 ' + PI.kst(ms); };
        at.addEventListener('input', () => { m.at = at.value.length === 16 ? at.value + ':00' : at.value; upd(); dirty(); });
        upd();
        const lab = h('input', { type: 'text', maxlength: 120, placeholder: '예: 통합 · 약관 개정 · 정식 운영 시작', 'aria-label': `일정 ${i + 1} 이름` }); lab.value = m.label || '';
        lab.addEventListener('input', () => { m.label = lab.value; dirty(); });
        const note = h('input', { type: 'text', maxlength: 200, placeholder: '설명 (선택)', 'aria-label': `일정 ${i + 1} 설명` }); note.value = m.note || '';
        note.addEventListener('input', () => { m.note = note.value; dirty(); });
        const del = h('button', { type: 'button', class: 'btn danger btn-sm', text: '삭제' });
        del.addEventListener('click', () => { cfg.milestones.splice(i, 1); dirty(); render(); });
        box.appendChild(h('div', { class: 'int-msrow' }, h('b', { class: 'int-n', text: String(i + 1) }), h('div', { class: 'int-msf' }, at, human), h('div', { class: 'int-msf' }, lab, note), del));
      });
      const add = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '+ 일정 추가', disabled: cfg.milestones.length >= 8 });
      add.addEventListener('click', () => {
        const last = cfg.milestones.length ? PI.parseAt(cfg.milestones[cfg.milestones.length - 1].at) : Date.now() + 7 * 86400e3;
        cfg.milestones.push({ label: '', at: PI.toInput((isNaN(last) ? Date.now() : last) + 86400e3), note: '' }); dirty(); render();
      });
      box.appendChild(add);
    };
    draw(); return box;
  }

  // 행 목록 편집기 (진행 현황 · 달라지는 점 · 자주 묻는 질문)
  function rows(arr, specs, addLabel, blank, max) {
    const box = h('div', { class: 'int-ms' });
    const draw = () => {
      box.textContent = '';
      arr.forEach((it, i) => {
        const cells = specs.map((sp) => {
          if (sp.check) { const cb = h('input', { type: 'checkbox', 'aria-label': sp.label }); cb.checked = !!it[sp.key]; cb.addEventListener('change', () => { it[sp.key] = cb.checked; dirty(); }); return h('label', { class: 'int-chk' }, cb, h('span', { text: sp.label })); }
          const inp = sp.rows ? h('textarea', { rows: sp.rows, maxlength: sp.max || 400, 'aria-label': sp.label, placeholder: sp.label }) : h('input', { type: 'text', maxlength: sp.max || 200, 'aria-label': sp.label, placeholder: sp.label });
          inp.value = it[sp.key] || ''; inp.addEventListener('input', () => { it[sp.key] = inp.value; dirty(); }); return inp;
        });
        const del = h('button', { type: 'button', class: 'btn danger btn-sm', text: '삭제' }); del.addEventListener('click', () => { arr.splice(i, 1); dirty(); draw(); });
        const up = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '위로', disabled: i === 0 }); up.addEventListener('click', () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; dirty(); draw(); });
        box.appendChild(h('div', { class: 'int-row' }, h('b', { class: 'int-n', text: String(i + 1) }), h('div', { class: 'int-msf' }, cells), h('div', { class: 'int-acts' }, up, del)));
      });
      const add = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: addLabel, disabled: arr.length >= max }); add.addEventListener('click', () => { arr.push({ ...blank }); dirty(); draw(); });
      box.appendChild(add);
    };
    draw(); return box;
  }

  // ---- 로고 올리기: 가로·세로 256px 이하로 줄여서 저장 ----
  function logoUpload(urlInput) {
    const f = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', 'aria-label': '로고 이미지 올리기' });
    f.addEventListener('change', () => {
      const file = f.files && f.files[0]; if (!file) return;
      if (file.size > 3 * 1024 * 1024) { toast('이미지는 3MB 이하만 올릴 수 있어요.', 'err'); return; }
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, 256 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        let out = c.toDataURL('image/png');
        if (out.length > 110000) out = c.toDataURL('image/webp', 0.9);
        if (out.length > 110000) out = c.toDataURL('image/webp', 0.7);
        if (out.length > 110000) { toast('이미지가 너무 커요. 더 작은 로고를 올려 주세요.', 'err'); return; }
        cfg.logo.src = out; urlInput.value = '(올린 이미지 사용 중)'; dirty(); toast('로고를 넣었어요. 저장하면 공개돼요.');
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast('이미지를 읽지 못했어요.', 'err'); };
      img.src = url;
    });
    return f;
  }

  function render() {
    root.textContent = '';
    const now = Date.now(), st = PI.state(norm(cfg)), vis = PI.visible(norm(cfg), now);
    const status = !cfg.enabled ? `사용 안 함 (홈페이지의 배너·팝업·공지 카드가 사라져요. 전용 페이지 ${pageOf(curId)} 는 주소로 열려요)` : vis ? '공개 중' : '지금은 표시 기간이 아니에요 (기간 밖이거나 완료 후 숨김 시간이 지났어요)';
    // 공지 목록: 공지마다 팝업·배너·공지 카드·전용 페이지·일정이 따로예요
    const chipsRow = h('div', { class: 'sc-chips int-list' });
    ids.forEach((x) => {
      const n = x.cfg, on = PI.visible(n);
      const b = h('button', { type: 'button', class: 'sc-chip int-notice-chip' + (x.id === curId ? ' on' : ''), text: `${x.name || x.id}${x.draft ? ' (저장 전)' : on ? '' : ' · 숨김'}` });
      b.addEventListener('click', () => guard(b, async () => { if (x.id === curId) return; if (plain() !== saved && !(await askConfirm({ title: '고친 내용을 버릴까요?', message: '저장하지 않은 변경이 사라져요.' }))) return; if (x.draft) { cfg = norm(null); } else await load(x.id); }));
      chipsRow.appendChild(b);
    });
    const newName = h('input', { type: 'text', maxlength: 60, placeholder: '새 공지 이름 (예: 점검 안내)', 'aria-label': '새 공지 이름' });
    const newId = h('input', { type: 'text', maxlength: 31, placeholder: '주소 (영문 소문자·숫자·-)', 'aria-label': '새 공지 주소' });
    newName.addEventListener('input', () => { if (!newId.dataset.touched) newId.value = slug(newName.value); });
    newId.addEventListener('input', () => { newId.dataset.touched = '1'; });
    const mk = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '+ 새 공지 만들기' });
    mk.addEventListener('click', () => guard(mk, async () => {
      const id = slug(newId.value), name = newName.value.trim();
      if (!name) throw new Error('공지 이름을 적어 주세요.');
      if (!PI.validId(id)) throw new Error('공지 주소는 영문 소문자·숫자·-로 2~31자예요. (예: maintenance-1130)');
      if (ids.some((x) => x.id === id)) throw new Error('같은 주소의 공지가 이미 있어요.');
      if (plain() !== saved && !(await askConfirm({ title: '고친 내용을 버릴까요?', message: '저장하지 않은 변경이 사라져요.' }))) return;
      curId = id; cfg = PI.normalize({ name, title: name }, id); cfg.createdAt = Date.now();
      ids.push({ id, name, cfg, draft: true }); meta = { exists: false }; saved = ''; render(); toast('새 공지를 만들었어요. 내용을 채우고 "저장하고 공개하기"를 눌러야 적용돼요.');
    }));
    const listCard = h('section', { class: 'bl-card' }, h('h3', { text: '공지 목록' }),
      h('p', { class: 'ac-note', text: '공지마다 팝업·배너·공지 카드·전용 페이지·일정이 따로예요. 서로 섞이지 않고, 홈페이지에서는 각각 따로 떠요. 아래에서 고를 공지를 선택하세요.' }), chipsRow,
      h('div', { class: 'int-grid' }, h('label', { class: 'int-f' }, h('span', { text: '새 공지 이름' }), newName), h('label', { class: 'int-f' }, h('span', { text: '전용 페이지 주소' }), newId, h('small', { text: '만들면 /notice?id=주소 로 열려요.' }))), h('div', { class: 'sc-save' }, mk));

    const top = h('section', { class: 'bl-card' }, h('h3', { text: `표시 상태 — ${cfg.name || curId}` }),
      h('p', { class: 'ac-note int-status', text: `${status}${st.target ? ' · 다음 일정 ' + PI.kst(st.target.at) : ''}${meta.updatedAt ? ' · 마지막 저장 ' + new Date(meta.updatedAt).toLocaleString('ko-KR') + (meta.by ? ' · ' + meta.by : '') : meta.exists ? '' : ' · 아직 저장한 적이 없어요 (지금은 기본 문구로 보여요)'}` }),
      sw('이 공지 사용', () => cfg.enabled, (v) => (cfg.enabled = v), '끄면 이 공지의 팝업·배너·공지 카드가 모두 사라져요. 다른 공지는 그대로예요.'),
      h('div', { class: 'int-grid' }, field('관리용 이름 (이 화면에서만 보여요)', () => cfg.name, (v) => (cfg.name = v), { max: 60 }), field('작은 라벨 (배너·팝업 위에 표시, 예: 점검 안내)', () => cfg.kicker, (v) => (cfg.kicker = v), { max: 20 }), field('카운트다운 위 문구', () => cfg.cdLabel, (v) => (cfg.cdLabel = v), { max: 40 }), field('전용 페이지 오른쪽 이름 (비우면 PAL만)', () => cfg.brand, (v) => (cfg.brand = v), { max: 30 })),
      h('div', { class: 'int-grid' },
        field('표시 시작 (선택, 한국 시간)', () => (cfg.showFrom || '').slice(0, 19), (v) => (cfg.showFrom = v), { type: 'datetime-local', step: '1', hint: '비워 두면 바로 보여요.' }),
        field('표시 종료 (선택, 한국 시간)', () => (cfg.showUntil || '').slice(0, 19), (v) => (cfg.showUntil = v), { type: 'datetime-local', step: '1', hint: '비워 두면 일정이 끝나고 아래 "숨김" 기간이 지날 때까지 보여요.' })));

    const sched = h('section', { class: 'bl-card' }, h('h3', { text: '일정 · 카운트다운' }),
      h('p', { class: 'ac-note', text: '시간은 모두 한국 시간(KST)이에요. 일정은 여러 개 넣을 수 있고, 카운트다운은 가장 가까운 다음 일정까지 줄어들어요. 일정 하나만 바꾸고 싶으면 1번 일정의 날짜·시간(초까지)을 고치세요. 다른 행사는 일정에 섞지 말고 위 "공지 목록"에서 새 공지로 따로 만드세요.' }),
      milestoneRows(),
      sw('카운트다운 표시', () => cfg.countdown.enabled, (v) => (cfg.countdown.enabled = v), '팝업·배너·공지에 남은 시간이 1초마다 줄어들어요.'),
      h('div', { class: 'int-grid' },
        select('카운트다운 대상', [['next', '다음 일정 자동'], ...cfg.milestones.map((m, i) => [String(i), `${i + 1}번 일정만`])], () => cfg.countdown.target, (v) => (cfg.countdown.target = v)),
        field('완료 후 숨김 (일)', () => cfg.countdown.hideAfterDays, (v) => (cfg.countdown.hideAfterDays = Math.max(0, Math.min(365, Number(v) || 0))), { type: 'number', hint: '마지막 일정이 지난 뒤 이 기간이 지나면 자동으로 사라져요. 0이면 계속 보여요.' }),
        field('일정이 끝난 뒤 문구', () => cfg.countdown.doneText, (v) => (cfg.countdown.doneText = v), { wide: true, max: 300 })));

    const content = h('section', { class: 'bl-card' }, h('h3', { text: '내용' }),
      h('div', { class: 'int-grid' },
        field('제목', () => cfg.title, (v) => (cfg.title = v), { max: 120 }), field('부제 (제목 아래 한 줄)', () => cfg.subtitle, (v) => (cfg.subtitle = v), { max: 200 }),
        field('본문', () => cfg.body, (v) => (cfg.body = v), { area: true, rows: 9, max: 4000, wide: true, hint: '글 안에 {{일정}} (또는 {{통합일}}) 을 쓰면 첫 번째 일정의 날짜·시간(한국 시간)으로 자동 바뀌어요. 간단 서식: "- 항목" 목록, "**굵게**", "## 소제목", "[글자](https://주소)", 빈 줄로 문단 나눔. HTML은 쓸 수 없어요.' }),
        field('주 버튼 글자', () => cfg.link.label, (v) => (cfg.link.label = v), { max: 40 }), field('주 버튼 주소 (사이트 안 주소 또는 https://…)', () => cfg.link.url, (v) => (cfg.link.url = v), { max: 500, hint: `기본은 이 공지의 전용 페이지(${pageOf(curId)})예요.` }),
        field('보조 링크 글자 (공지 카드·안내 페이지)', () => cfg.link2.label, (v) => (cfg.link2.label = v), { max: 40 }), field('보조 링크 주소', () => cfg.link2.url, (v) => (cfg.link2.url = v), { max: 500 })));

    // 디자인: 차분한 단색 몇 가지 + 직접 고르기
    const chips = h('div', { class: 'sc-chips' });
    const paintChips = () => {
      chips.textContent = '';
      Object.entries(PI.PRESETS).concat([['custom', { name: '직접 고르기', c1: cfg.theme.c1 }]]).forEach(([id, p]) => {
        const b = h('button', { type: 'button', class: 'sc-chip int-chip' + (cfg.theme.preset === id ? ' on' : ''), text: p.name });
        b.style.background = id === 'custom' ? cfg.theme.c1 : p.c1; b.style.color = '#fff';
        b.addEventListener('click', () => { cfg.theme.preset = id; if (id !== 'custom') { cfg.theme.c1 = p.c1; cfg.theme.c2 = p.c1; } paintChips(); colorBox.hidden = id !== 'custom'; dirty(); });
        chips.appendChild(b);
      });
    };
    const c1 = h('input', { type: 'color', 'aria-label': '강조 색' }); c1.value = cfg.theme.c1;
    c1.addEventListener('input', () => { cfg.theme.c1 = c1.value; cfg.theme.c2 = c1.value; paintChips(); dirty(); });
    const colorBox = h('div', { class: 'int-grid' }, h('label', { class: 'int-f' }, h('span', { text: '강조 색 (배너 바탕·버튼·선)' }), c1)); colorBox.hidden = cfg.theme.preset !== 'custom';
    paintChips();
    const urlInp = h('input', { type: 'text', maxlength: 500, placeholder: '/css/pal-logo.png 또는 https://…', 'aria-label': '로고 주소' });
    urlInp.value = cfg.logo.src.startsWith('data:') ? '(올린 이미지 사용 중)' : cfg.logo.src;
    urlInp.addEventListener('input', () => { cfg.logo.src = urlInp.value.trim(); dirty(); });
    const rmLogo = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '로고 빼기' }); rmLogo.addEventListener('click', () => { cfg.logo.src = ''; urlInp.value = ''; dirty(); });
    const design = h('section', { class: 'bl-card' }, h('h3', { text: '색상 · 로고' }),
      h('p', { class: 'ac-note', text: '배너 바탕, 버튼, 공지 카드의 선에 같은 색이 쓰여요. 화려한 색보다 차분한 단색을 권해요.' }), chips, colorBox,
      select('배너·버튼 글자 색', [['light', '밝은 글자 (진한 색 바탕에)'], ['dark', '어두운 글자 (연한 색 바탕에)']], () => cfg.theme.fg, (v) => (cfg.theme.fg = v)),
      h('h4', { class: 'int-h4', text: 'PAL 로고 (나중에 넣어도 돼요)' }),
      h('p', { class: 'ac-note', text: '비워 두면 로고 없이 보여요. 파일을 올리면 256px 이하로 줄여서 저장해요(투명 PNG 권장). 주소로 넣을 땐 사이트 안 경로(/css/…) 또는 https 주소만 쓸 수 있어요.' }),
      h('div', { class: 'int-grid' }, h('label', { class: 'int-f wide' }, h('span', { text: '로고 이미지 주소' }), urlInp), h('label', { class: 'int-f' }, h('span', { text: '이미지 파일 올리기' }), logoUpload(urlInp)), field('로고 설명 (대체 글자)', () => cfg.logo.alt, (v) => (cfg.logo.alt = v), { max: 60 })),
      h('div', { class: 'sc-save' }, rmLogo), sw('로고 표시', () => cfg.logo.show, (v) => (cfg.logo.show = v)));

    const pageCard = h('section', { class: 'bl-card' }, h('h3', { text: `전용 페이지 (${pageOf(curId)})` }),
      h('p', { class: 'ac-note', text: '배너·팝업의 "자세히 보기"가 이 페이지로 이동해요. 진행 현황, 일정, 달라지는 점, 자주 묻는 질문이 아래 내용으로 채워져요. 이 페이지는 "표시 상태"와 상관없이 주소로 들어오면 항상 열려요.' }),
      h('p', { class: 'ac-note', text: '주소 파라미터 (통합 안내): ?tab=faq (구역으로 바로 이동: overview·schedule·changes·faq·contact) · ?from=lago 또는 ?from=pal (출발 서비스에 맞는 안내 문구) · ?q=로그인 (질문 검색) · ?faq=3 (3번째 질문 펼침)' }),
      h('p', null, h('a', { href: pageOf(curId), target: '_blank', rel: 'noopener', text: '페이지 열어 보기 (새 창)' })),
      h('h4', { class: 'int-h4', text: '진행 현황' }),
      rows(cfg.progress, [{ key: 'label', label: '항목 (예: 계정·로그인 정보 통합)', max: 120 }, { key: 'note', label: '설명 (선택)', max: 200 }, { key: 'done', label: '완료', check: true }], '+ 항목 추가', { label: '', note: '', done: false }, 12),
      h('h4', { class: 'int-h4', text: '안내 사항 (달라지는 점)' }),
      rows(cfg.changes, [{ key: 'title', label: '제목 (예: 로그인)', max: 60 }, { key: 'desc', label: '설명', rows: 3, max: 400 }], '+ 항목 추가', { title: '', desc: '' }, 8),
      h('h4', { class: 'int-h4', text: '자주 묻는 질문 (전용 페이지용)' }),
      rows(cfg.faq, [{ key: 'q', label: '질문', max: 200 }, { key: 'a', label: '답변', rows: 3, max: 1500 }], '+ 질문 추가', { q: '', a: '' }, 30));

    const popup = h('section', { class: 'bl-card' }, h('h3', { text: '팝업' }),
      sw('팝업 사용', () => cfg.popup.enabled, (v) => (cfg.popup.enabled = v), '홈페이지에 들어오면 화면 가운데에 떠요.'),
      h('div', { class: 'int-grid' },
        select('다시 보이는 방식', Object.entries(PI.FREQ), () => cfg.popup.frequency, (v) => (cfg.popup.frequency = v), '"한 번 닫으면 다시 안 보임"은 아래 "다시 보여주기"를 누르기 전까지 유지돼요.'),
        field('나타나기까지 (초)', () => cfg.popup.delay, (v) => (cfg.popup.delay = Math.max(0, Math.min(30, Number(v) || 0))), { type: 'number', step: '0.5' }),
        field('확인 버튼 글자', () => cfg.popup.confirmLabel, (v) => (cfg.popup.confirmLabel = v), { max: 30 })),
      sw('이동 버튼(위 "버튼 글자") 함께 표시', () => cfg.popup.showLink, (v) => (cfg.popup.showLink = v)),
      sw('닫기(✕·Esc·바깥 누르기) 허용', () => cfg.popup.closable, (v) => (cfg.popup.closable = v), '끄면 아래 확인 버튼으로만 닫아요.'),
      sw('"오늘 하루 보지 않기" 표시 (빈도가 "열 때마다"면 숨겨요)', () => cfg.popup.showHideToday, (v) => (cfg.popup.showHideToday = v)));
    const prevPop = h('button', { type: 'button', class: 'btn btn-ghost', text: '팝업 미리보기' });
    prevPop.addEventListener('click', () => { PI.build.popup(norm(cfg), { preview: true }).open(); });
    const again = h('button', { type: 'button', class: 'btn btn-ghost', text: '모두에게 팝업 다시 보여주기' });
    again.addEventListener('click', () => guard(again, async () => {
      if (!(await askConfirm({ title: '팝업을 다시 보여줄까요?', message: '이미 닫은 방문자에게도 다시 팝업이 떠요. (저장되는 즉시 적용돼요)' }))) return;
      cfg.version = (Number(cfg.version) || 1) + 1; dirty(); toast('버전을 올렸어요. "저장하고 공개하기"를 눌러야 적용돼요.');
    }));
    popup.appendChild(h('div', { class: 'sc-save' }, prevPop, again));

    pvBanner = h('div', { class: 'int-pv' }); pvNotice = h('div', { class: 'int-pv' });
    const banner = h('section', { class: 'bl-card' }, h('h3', { text: '상단 배너' }),
      sw('배너 사용', () => cfg.banner.enabled, (v) => (cfg.banner.enabled = v), '홈페이지 맨 위에 얇은 띠로 떠요. (기존 홈 편집의 "공지 배너"와는 별개라, 중복이 싫으면 사이트 설정에서 기존 배너를 끄세요.)'),
      select('배너 모양', [['line', '얇은 한 줄 (기본)'], ['marquee', '큰 배너 — 글씨가 왼쪽으로 계속 흘러가요']], () => cfg.banner.style, (v) => (cfg.banner.style = v), '큰 배너는 마우스를 올리거나 일시정지를 누르면 멈추고, 기기의 "동작 줄이기" 설정에서는 흐르지 않아요.'),
      field('배너 문구 (짧게)', () => cfg.banner.text, (v) => (cfg.banner.text = v), { max: 200, wide: true, hint: '큰 배너에서는 | 로 나누면 문구가 차례로 이어져 흘러가요. 예) 첫 문구|둘째 문구' }),
      field('흐르는 속도 (큰 배너, 초당 픽셀)', () => cfg.banner.speed, (v) => (cfg.banner.speed = Number(v) || 70), { type: 'number', hint: '20(느림) ~ 200(빠름), 기본 70' }),
      sw('남은 시간 표시', () => cfg.banner.showCountdown, (v) => (cfg.banner.showCountdown = v)), sw('이동 버튼 표시', () => cfg.banner.showLink, (v) => (cfg.banner.showLink = v)), sw('방문자가 배너 닫기 허용', () => cfg.banner.dismissible, (v) => (cfg.banner.dismissible = v)),
      h('h4', { class: 'int-h4', text: '미리보기' }), pvBanner);
    const notice = h('section', { class: 'bl-card' }, h('h3', { text: '공지 카드' }),
      sw('공지 카드 사용', () => cfg.notice.enabled, (v) => (cfg.notice.enabled = v), '홈페이지 첫 화면 아래에 내용·일정·카운트다운이 담긴 카드로 보여요.'),
      sw('일정 목록 표시', () => cfg.notice.showTimeline, (v) => (cfg.notice.showTimeline = v)),
      h('h4', { class: 'int-h4', text: '미리보기' }), pvNotice);

    saveBtn = h('button', { type: 'button', class: 'btn btn-primary', text: '저장됨', disabled: true });
    saveBtn.addEventListener('click', () => guard(saveBtn, async () => {
      const n = norm(cfg);
      if (!n.title.trim()) throw new Error('제목을 입력해 주세요.');
      if (n.countdown.enabled && !n.milestones.length) throw new Error('카운트다운을 쓰려면 일정을 하나 이상 넣어 주세요.');
      if (cfg.milestones.some((m) => isNaN(PI.parseAt(m.at)))) throw new Error('날짜·시간이 비어 있는 일정이 있어요.');
      if (n.link.label && !n.link.url) throw new Error('버튼 주소는 /로 시작하는 사이트 안 주소 또는 https:// 주소여야 해요.');
      if (cfg.logo.src && !n.logo.src) throw new Error('로고 주소는 /로 시작하는 경로 또는 https:// 주소만 쓸 수 있어요.');
      if (n.link.label && cfg.link.url && !n.link.url) throw new Error('주 버튼 주소가 올바르지 않아요.');
      if (!(await askConfirm({ title: `"${n.name || n.title}" 공지를 공개할까요?`, message: n.enabled ? '저장하면 홈페이지(PC·모바일)에 바로 반영돼요. 다른 공지에는 영향이 없어요.' : '"사용 안 함"으로 저장하면 이 공지가 홈페이지에서 사라져요.' }))) return;
      const rec = { ...n, updatedAt: Date.now(), by: email() }; delete rec.id;
      if (curId !== 'integration') rec.createdAt = Number(cfg.createdAt) || Number((rawMap[curId] || {}).createdAt) || Date.now();
      await set(ref(db, pathOf(curId)), rec);
      if (audit) audit('notice.save', pathOf(curId), `${n.name || n.title} · ${n.enabled ? '사용' : '끔'} · ${n.milestones.length}개 일정`);
      await load(curId); toast('저장했어요. 홈페이지에 바로 반영돼요.');
    }));
    const reset = h('button', { type: 'button', class: 'btn btn-ghost', text: '기본 문구로 되돌리기' });
    reset.addEventListener('click', async () => { if (!(await askConfirm({ title: '기본 문구로 되돌릴까요?', message: '편집 중인 내용이 이 공지의 기본 문구로 바뀌어요. (저장 전까지 공개 화면은 그대로예요)' }))) return; cfg = norm(null); dirty(); render(); saveBtn.disabled = false; saveBtn.textContent = '저장하고 공개하기'; });
    const reload = h('button', { type: 'button', class: 'btn btn-ghost', text: '저장된 내용 다시 불러오기' }); reload.addEventListener('click', async () => { if (plain() !== saved && !(await askConfirm({ title: '고친 내용을 버릴까요?', message: '저장하지 않은 변경이 사라져요.' }))) return; load(); });
    const del = curId === 'integration' ? null : h('button', { type: 'button', class: 'btn danger', text: PI.BUILTIN.includes(curId) ? '저장된 내용 지우고 기본으로' : '이 공지 삭제' });
    if (del) del.addEventListener('click', () => guard(del, async () => {
      if (!(await askConfirm({ title: PI.BUILTIN.includes(curId) ? '저장된 내용을 지울까요?' : '이 공지를 삭제할까요?', message: PI.BUILTIN.includes(curId) ? '기본 문구로 돌아가요. 아예 숨기려면 "이 공지 사용"을 끄고 저장하세요.' : '홈페이지의 팝업·배너·공지 카드와 전용 페이지가 모두 사라져요. 되돌릴 수 없어요.' }))) return;
      await set(ref(db, pathOf(curId)), null);
      if (audit) audit('notice.delete', pathOf(curId), cfg.name || curId);
      toast('지웠어요.'); await load(PI.BUILTIN.includes(curId) ? curId : 'integration');
    }));
    root.append(listCard, top, sched, content, pageCard, design, popup, banner, notice, h('div', { class: 'sc-save int-foot' }, saveBtn, reset, reload, del));
    dirty(); paintPreview();
  }

  window.addEventListener('beforeunload', (e) => { if (cfg && plain() !== saved) { e.preventDefault(); e.returnValue = ''; } });
  return { show: load };
}
