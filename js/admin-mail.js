// 관리자 > 메일: 업데이트·공지·이벤트 메일의 모양과 내용을 편집하고, 회원의 알림 설정에 맞춰 보내요.
// 저장: settings/mail/layout (공통 모양) · settings/mail/templates/{종류} (종류별 문구) — 최고관리자만 저장해요.
// 발송: /api/admin-accounts (action mail.*) — 서버가 회원의 알림 설정·수신 동의·만 14세 미만 여부를 확인해서 받을 사람만 골라 보내요.
export function init(ctx) {
  const { h, $, toast, askConfirm, audit, P, rtdb } = ctx;
  const { db, ref, get, set, query, limitToLast } = rtdb;
  const M = window.PalMail;
  const root = $('#mail-root');
  let layout = M.normLayout(null), tpls = {}, cur = 'notice', msg = null, status = null;

  async function api(action, payload) {
    const token = await P.getIdToken(false);
    const r = await fetch('/api/admin-accounts', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ action: 'mail.' + action, ...(payload || {}) }) });
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j || !j.ok) { const e = new Error((j && (j.message || j.error)) || 'http_' + r.status); e.data = j || {}; throw e; }
    return j;
  }
  const err = (e) => {
    const d = (e && e.data) || {};
    if (d.error === 'mail_not_configured') return '메일 서비스가 아직 연결되지 않았어요. (환경변수 ' + (d.missing || []).join(', ') + ' 필요)';
    return (e && e.message) || '실패했어요';
  };
  // 작업을 끝날 때까지 이어서 보내요 (한 번에 60명씩 · 화면을 닫아도 아래 "이어 보내기"로 계속할 수 있어요)
  async function drive(jobId, total) {
    const out = $('#mail-prog'); let r;
    do {
      r = await api('run', { jobId });
      if (out) out.textContent = `보내는 중… ${r.next}/${total}명 (성공 ${r.sent} · 실패 ${r.failed})`;
    } while (!r.done);
    if (out) out.textContent = `끝났어요. ${r.sent}명에게 보냈어요` + (r.failed ? ` (실패 ${r.failed}명)` : '') + '.';
    toast(`${r.sent}명에게 보냈어요` + (r.failed ? ` (실패 ${r.failed}명)` : ''), r.failed ? 'err' : undefined); loadLog();
  }
  const base = (c) => Object.assign({ cat: c, title: '' }, M.DEFAULT_TEMPLATES[c], (tpls && tpls[c]) || {});
  const fld = (label, get_, set_, o = {}) => {
    const i = o.rows ? h('textarea', { rows: o.rows }) : h('input', { type: 'text', maxlength: o.max || 300, placeholder: o.ph || '' });
    i.value = get_() || '';
    i.addEventListener('input', () => { set_(i.value); if (o.live !== false) paintPreview(); });
    return h('label', { class: 'fld' }, h('span', { text: label }), i, o.help ? h('small', { class: 'ac-note', text: o.help }) : null);
  };
  const sel = (label, opts, val, on) => { const s = h('select', null, opts.map(([v, t]) => h('option', { value: v, text: t }))); s.value = val; s.addEventListener('change', () => on(s.value)); return h('label', { class: 'fld' }, h('span', { text: label }), s); };
  const pv = h('iframe', { class: 'mail-pv', title: '메일 미리보기', sandbox: '', style: 'width:100%;height:560px;border:1px solid var(--line);border-radius:12px;background:#f3f4f8' });
  function paintPreview() { try { pv.srcdoc = M.render(layout, Object.assign({}, msg, { cat: cur }), { name: '홍길동' }).html; } catch (e) {} }

  async function load() {
    try { layout = M.normLayout((await get(ref(db, 'settings/mail/layout'))).val()); } catch (e) {}
    try { tpls = (await get(ref(db, 'settings/mail/templates'))).val() || {}; } catch (e) { tpls = {}; }
    try { status = await api('status'); } catch (e) { status = { configured: false, error: err(e) }; }
    msg = base(cur);
    render();
  }

  function render() {
    root.textContent = '';
    // 1. 연결 상태
    root.appendChild(h('section', { class: 'bl-card' }, h('h3', { text: '메일 서비스 연결' }),
      status && status.configured
        ? h('p', { class: 'ac-note', text: '연결됨 · 보내는 주소 ' + (status.from || '') })
        : h('p', { class: 'ac-note', text: '아직 연결되지 않았어요. ' + (status && status.error ? '(' + status.error + ') ' : '') + 'SendGrid(sendgrid.com) 또는 Resend 에서 보내는 주소(또는 도메인)를 인증하고 API 키를 만든 뒤, Vercel 과 Cloudflare 의 환경변수에 SENDGRID_API_KEY(또는 RESEND_API_KEY)를 넣어 주세요. 보내는 주소는 따로 정하지 않으면 PAL <noreply@ramalok.kr> 이에요(MAIL_FROM 으로 바꿀 수 있어요). 그 전에도 아래에서 모양을 편집하고 미리볼 수 있어요.' })));

    // 2. 공통 모양
    const L = layout;
    const color = h('input', { type: 'color' }); color.value = L.color;
    color.addEventListener('input', () => { L.color = color.value; paintPreview(); });
    const saveL = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '메일 모양 저장' });
    saveL.addEventListener('click', async () => {
      try { await set(ref(db, 'settings/mail/layout'), Object.assign({}, M.normLayout(L), { updatedAt: Date.now() })); if (audit) audit('mail.layout', 'settings/mail/layout', '메일 모양 저장'); toast('메일 모양을 저장했어요.'); }
      catch (e) { toast('저장하지 못했어요. 메일 모양은 최고관리자만 저장할 수 있어요.', 'err'); }
    });
    root.appendChild(h('section', { class: 'bl-card' }, h('h3', { text: '메일 모양 (모든 메일 공통)' }),
      h('div', { class: 'bl-form' },
        fld('서비스 이름', () => L.brand, (v) => (L.brand = v), { max: 30 }),
        h('label', { class: 'fld' }, h('span', { text: '대표 색' }), color),
        fld('로고 이미지 주소 (선택)', () => L.logo, (v) => (L.logo = v), { ph: '/brand/logo.png 또는 https://…' }),
        fld('위쪽 짧은 글 (선택)', () => L.headerText, (v) => (L.headerText = v), { max: 80 }),
        fld('서명', () => L.signature, (v) => (L.signature = v), { max: 120 }),
        fld('아래 안내 문구', () => L.footer, (v) => (L.footer = v), { rows: 2, max: 300 }),
        fld('답장 받을 주소 (선택)', () => L.replyTo, (v) => (L.replyTo = v), { max: 120, ph: 'help@ramalok.kr' })),
      h('div', { class: 'ai-row' }, saveL)));

    // 3. 작성
    const catSel = h('select', null, Object.keys(M.CATS).map((k) => h('option', { value: k, text: M.CATS[k].label })));
    catSel.value = cur;
    catSel.addEventListener('change', () => { cur = catSel.value; msg = base(cur); render(); });
    const who = h('p', { class: 'ac-note', text: '' });
    const hints = { must: '약관·보안 안내 전용이에요. 알림을 끈 회원·이메일 미인증·만 14세 미만을 포함해 모든 회원의 가입 이메일로 가요. 홍보·이벤트에는 쓰지 마세요.', notice: '"서비스 공지 · 업데이트 알림"을 켜 둔 회원 모두(기본값 켜짐)에게 가요.', event: '소식 메일 수신에 동의하고 "이벤트 · 혜택" 알림을 켠 회원에게만 가요. 만 14세 미만은 제외돼요.', tips: '소식 메일 수신에 동의하고 "새 기능 · 사용 팁" 알림을 켠 회원에게만 가요. 만 14세 미만은 제외돼요.' };
    who.textContent = hints[cur];
    const btn = (text, cls, fn) => { const b = h('button', { type: 'button', class: 'btn ' + cls + ' btn-sm', text }); b.addEventListener('click', async () => { b.disabled = true; try { await fn(); } catch (e) { toast(err(e), 'err'); } finally { b.disabled = false; } }); return b; };
    const countOut = h('p', { class: 'ac-note' });
    const prog = h('p', { class: 'ac-note', id: 'mail-prog' });
    const bar = h('div', { class: 'ai-row' },
      btn('템플릿으로 저장', 'btn-ghost', async () => {
        try { await set(ref(db, 'settings/mail/templates/' + cur), M.normMsg(msg)); tpls[cur] = M.normMsg(msg); toast('이 종류의 기본 문구로 저장했어요.'); }
        catch (e) { toast('저장하지 못했어요. 템플릿 저장은 최고관리자만 할 수 있어요.', 'err'); }
      }),
      btn('처음 문구로', 'btn-ghost', async () => { msg = Object.assign({ cat: cur, title: '' }, M.DEFAULT_TEMPLATES[cur]); render(); }),
      btn('나에게 테스트 보내기', 'btn-ghost', async () => { const r = await api('test', { message: Object.assign({}, msg, { cat: cur }) }); toast(r.to + ' 로 테스트 메일을 보냈어요.'); }),
      btn('받는 사람 수 확인', 'btn-ghost', async () => {
        const r = await api('count', { message: Object.assign({}, msg, { cat: cur }) }); const s = r.skipped || {};
        countOut.textContent = `확인한 회원 ${r.scanned}명 중 ${r.eligible}명에게 가요. 제외: 알림 끔 ${s.prefOff || 0} · 수신 동의 없음 ${s.noConsent || 0} · 만 14세 미만 ${s.minor || 0} · 이메일 미인증 ${s.unverified || 0}` + (r.truncated ? ' (회원이 많아 앞의 5000명만 확인했어요)' : '');
      }),
      btn('회원에게 보내기', 'btn-primary', async () => {
        const c = await api('count', { message: Object.assign({}, msg, { cat: cur }) });
        if (!c.eligible) return toast('받을 회원이 없어요.', 'err');
        if (!c.configured) return toast('메일 서비스가 아직 연결되지 않았어요.', 'err');
        if (!(await askConfirm({ title: c.eligible + '명에게 보낼까요?', message: `"${M.CATS[cur].label}" 메일을 알림 설정에 맞는 회원 ${c.eligible}명에게 보내요. 보낸 뒤에는 되돌릴 수 없어요. 먼저 "나에게 테스트 보내기"로 확인했나요?`, okText: '보내기' }))) return;
        const j = await api('send', { message: Object.assign({}, msg, { cat: cur }), confirm: '보내기' });
        await drive(j.jobId, j.total);
      }));
    root.appendChild(h('section', { class: 'bl-card' }, h('h3', { text: '메일 쓰기' }),
      h('p', { class: 'ac-note', text: '중요 안내 빠른 채우기 — 누르면 종류·제목·본문이 한 번에 채워져요. 【 】 칸은 채워야 보낼 수 있어요.' }),
      h('div', { class: 'ai-row', style: 'flex-wrap:wrap' }, ...M.QUICK.map((t) => btn(t.label, 'btn-ghost', async () => {
        const clean = JSON.stringify(M.normMsg(msg)) === JSON.stringify(M.normMsg(base(cur)));
        if (!clean && !(await askConfirm({ title: '이 템플릿으로 바꿀까요?', message: '지금 쓰고 있는 내용이 바뀌어요.', okText: '바꾸기' }))) return;
        cur = t.msg.cat; msg = Object.assign({}, t.msg); render();
      }))),
      h('div', { class: 'bl-form' },
        h('label', { class: 'fld' }, h('span', { text: '메일 종류' }), catSel),
        fld('관리용 제목 ({title} 자리에 들어가요)', () => msg.title, (v) => (msg.title = v), { max: 80, help: '예: 12월 점검 안내' }),
        fld('메일 제목', () => msg.subject, (v) => (msg.subject = v), { max: 150, help: '{title}, {name}, {brand} 를 쓸 수 있어요.' }),
        sel('작성 방식', [['text', '쉬운 글쓰기 (제목 + 본문)'], ['html', 'HTML 직접 쓰기 (모양 틀 안에 넣기)'], ['raw', 'HTML 전체 직접 쓰기 (모양 틀 없이)']], msg.mode || 'text', (v) => { msg.mode = v; if (v !== 'text' && !(msg.html || '').trim()) msg.html = M.HTML_PRESETS[v === 'raw' ? 'full' : (M.HTML_PRESETS[cur] ? cur : 'notice')].html; render(); }),
        (msg.mode || 'text') === 'text' ? fld('큰 제목', () => msg.heading, (v) => (msg.heading = v), { max: 150 }) : null),
      who,
      (msg.mode || 'text') === 'text'
        ? fld('본문', () => msg.body, (v) => (msg.body = v), { rows: 9, max: 6000, help: '빈 줄로 문단을 나눠요. **굵게**, [글자](/주소) 를 쓸 수 있어요. {name} 은 받는 분 이름이에요.' })
        : h('div', null,
          fld('HTML', () => msg.html, (v) => (msg.html = v), { rows: 16, max: 40000, help: '{name}(받는 분 이름), {title}, {brand}, {color}(대표 색) 를 쓸 수 있어요. 아래 "기본 HTML" 버튼으로 시작해 보세요. 스크립트·프레임·폼·이벤트 속성은 자동으로 지워져요. 이미지는 https:// 주소만 쓰세요. 메일은 표(table)와 인라인 style 이 가장 잘 보여요. 아래 안내 문구(수신 설정 링크)는 항상 붙어요.' }),
          h('div', { class: 'ai-row' }, ...Object.keys(M.HTML_PRESETS).map((k) => btn('기본 HTML: ' + M.HTML_PRESETS[k].name, 'btn-ghost', async () => {
            if (msg.html && msg.html.trim() && !(await askConfirm({ title: '기본 HTML로 바꿀까요?', message: '지금 쓴 HTML이 선택한 기본 HTML로 바뀌어요.', okText: '바꾸기' }))) return;
            msg.html = M.HTML_PRESETS[k].html; if (msg.mode === 'text') msg.mode = 'html'; render();
          })))),

      h('div', { class: 'bl-form' },
        fld('버튼 글자 (비우면 버튼 없음)', () => msg.button, (v) => (msg.button = v), { max: 30 }),
        fld('버튼 주소', () => msg.url, (v) => (msg.url = v), { ph: '/notice 또는 https://…' })),
      h('div', { class: 'ac-note', text: '아래는 실제 메일과 같은 모양의 미리보기예요.' }), pv, bar, countOut, prog, h('div', { id: 'mail-resume' })));
    paintPreview(); loadResume();

    // 4. 기록
    root.appendChild(h('section', { class: 'bl-card' }, h('h3', { text: '보낸 기록' }), h('div', { id: 'mail-log' }, h('p', { class: 'ac-note', text: '불러오는 중…' }))));
    loadLog();
  }

  async function loadResume() {
    const box = $('#mail-resume'); if (!box) return;
    try {
      const v = (await get(query(ref(db, 'mailJobs'), limitToLast(5)))).val() || {};
      Object.keys(v).filter((k) => v[k].status === 'running').forEach((k) => {
        const j = v[k], b = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '이어 보내기' });
        b.addEventListener('click', async () => { b.disabled = true; try { await drive(k, j.total); } catch (e) { toast(err(e), 'err'); } finally { b.disabled = false; } });
        box.appendChild(h('p', { class: 'ac-note', text: `끝나지 않은 발송: ${j.subject} · ${j.next}/${j.total}명 보냄` }));
        box.appendChild(b);
      });
    } catch (e) {}
  }

  async function loadLog() {
    const box = $('#mail-log'); if (!box) return;
    try {
      const v = (await get(query(ref(db, 'mailLog'), limitToLast(15)))).val() || {};
      const rows = Object.values(v).sort((a, b) => b.ts - a.ts);
      box.textContent = '';
      if (!rows.length) { box.appendChild(h('p', { class: 'ac-note', text: '아직 보낸 메일이 없어요.' })); return; }
      rows.forEach((r) => box.appendChild(h('p', { class: 'ac-note', text: `${new Date(r.ts).toLocaleString('ko-KR')} · ${(M.CATS[r.cat] || {}).label || r.cat} · ${r.subject} · ${r.sent}명 발송` + (r.failed ? ` (실패 ${r.failed})` : '') + ' · ' + r.by })));
    } catch (e) { box.textContent = ''; box.appendChild(h('p', { class: 'ac-note', text: '기록을 읽을 수 없어요. Firebase 규칙을 다시 게시했는지 확인해 주세요.' })); }
  }

  return { show() { load(); } };
}
