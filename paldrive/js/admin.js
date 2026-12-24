/* PAL Drive 관리 화면 — 로그인·권한 확인은 매 요청마다 서버(lib/paldrive-admin.js)가 해요. 화면의 숨김은 편의용이에요. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => { if (v == null || v === false) return; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'class') n.className = v; else n.setAttribute(k, v); });
    kids.flat().forEach((c) => { if (c != null && c !== false) n.append(c); }); return n;
  };
  const size = (n) => (n < 1048576 ? Math.round(n / 1024) + 'KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + 'MB' : (n / 1073741824).toFixed(2) + 'GB');
  const when = (t) => new Date(t).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
  const say = (m) => { $('msg').textContent = m || ''; if (m) window.scrollTo(0, 0); };
  async function api(action, data) {
    const r = await fetch('/api/paldrive', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await window.palAuth.getIdToken()) }, body: JSON.stringify({ ...data, action }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || (j.error === 'invalid_token' ? '로그인이 풀렸어요. 다시 로그인해 주세요.' : '처리하지 못했어요.'));
    return j;
  }
  const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { say(e.message); } };
  const sure = (title, ok, typed) => new Promise((done) => {
    const d = $('dlg'), box = typed ? el('input', { placeholder: `"${typed}" 입력`, 'aria-label': title }) : null;
    let out = false;
    d.replaceChildren(el('form', { onsubmit: (e) => { e.preventDefault(); out = box ? box.value.trim() : true; d.close(); } }, el('h2', {}, title), box,
      el('div', {}, el('button', { type: 'button', class: 'ds-btn', onclick: () => d.close() }, '취소'), el('button', { type: 'submit', class: 'ds-btn ds-btn--primary' }, ok))));
    d.onclose = () => done(out); d.showModal();
  });
  const btn = (label, fn, cls) => el('button', { type: 'button', class: cls || 'ds-btn', onclick: guard(fn) }, label);
  const card = (title, ...kids) => el('section', { class: 'card' }, el('h2', {}, title), ...kids);

  // ---- 설정 (칸 정의) ----
  const check = (k, label, help) => ({ k, label, help, type: 'check' });
  const num = (k, label, help, step) => ({ k, label, help, type: 'number', step: step || 1 });
  const list = (k, label, help) => ({ k, label, help, type: 'list' });
  const pick = (k, label, options, help) => ({ k, label, help, options, type: 'pick' });
  const SETTINGS = [
    ['서비스', [check('service', 'PAL Drive 사용', '끄면 관리자만 들어올 수 있고 공유 링크도 닫혀요.'), { k: 'notice', label: '안내 문구', help: '드라이브 화면 위(점검 중이면 점검 안내)에 보여요.', type: 'text' }]],
    ['기능', [check('upload', '업로드'), check('preview', '미리보기'), check('shareLink', '링크 공유'), check('shareUser', 'PAL 아이디 공유'), check('linkNeedsEmail', '링크는 이메일 인증한 회원만')]],
    ['용량 · 한도', [num('totalGB', '1인당 저장 공간 (GB)', '', 0.1), num('fileMB', '파일 하나 최대 (MB)'), num('dayGB', '하루 업로드 (GB)', '저장 공간보다 작으면 저장 공간만큼으로 봐요.', 0.1), num('items', '파일·폴더 개수'), num('trashDays', '휴지통 보관 일수')]],
    ['공유 한도', [num('linkMaxDays', '링크 최대 기간 (일)'), num('linkOpens', '링크 하나의 하루 열람 수'), num('shareTo', '파일 하나를 공유할 사람 수'), num('shareDay', '1인당 하루 공유 횟수')]],
    ['차단 · 경고', [list('block', '차단 확장자', '올릴 수도 받을 수도 없어요.'), list('warn', '경고 확장자', '확인한 뒤 올리거나 받을 수 있어요.'), num('warnMB', '큰 파일 경고 (MB)'), check('blockDisguised', '사진·문서로 위장한 실행 파일 차단'), check('warnEncrypted', '암호 압축 파일 경고')]],
  ];
  const VT = [['VirusTotal 사용 방식', [
    pick('vtMode', '어떤 파일을 조회할까요', [['all', '올라온 모든 파일'], ['risky', '경고 확장자와 압축 파일만'], ['list', '아래 확장자만'], ['off', '사용 안 함']]),
    list('vtList', '조회할 확장자', '"아래 확장자만"일 때 써요.'), num('vtDaily', '하루 조회 한도', '무료 키는 500건이에요.'),
    num('vtBlockAt', '차단 기준 (악성 판정 수)'), num('vtWarnAt', '경고 기준 (악성 판정 수)'),
    pick('vtFail', '조회하지 못했을 때', [['allow', '그냥 통과'], ['warn', '경고 표시']], '한도 초과·연결 실패일 때예요.')]]];

  async function settings(groups, extra) {
    const r = await api('policy'), inputs = {};
    const field = (f) => {
      let i;
      if (f.type === 'check') i = el('input', { type: 'checkbox' });
      else if (f.type === 'list') i = el('textarea', { rows: '3', spellcheck: 'false' });
      else if (f.type === 'pick') i = el('select', {}, f.options.map(([v, t]) => el('option', { value: v }, t)));
      else i = el('input', f.type === 'number' ? { type: 'number', step: String(f.step), min: String(r.bounds[f.k][0]), max: String(r.bounds[f.k][1]), required: 'required' } : { type: 'text', maxlength: '200' });
      inputs[f.k] = { f, i };
      return el('label', { class: f.type === 'check' ? 'chk' : '' }, f.type === 'check' ? [i, el('span', {}, f.label, f.help && el('small', {}, f.help))] : [el('span', {}, f.label, f.help && el('small', {}, f.help)), i]);
    };
    const fill = (p) => Object.values(inputs).forEach(({ f, i }) => { if (f.type === 'check') i.checked = p[f.k]; else i.value = f.type === 'list' ? p[f.k].join(' ') : p[f.k]; });
    const form = el('form', { onsubmit: guard(async (e) => {
      e.preventDefault();
      const policy = Object.fromEntries(Object.values(inputs).map(({ f, i }) => [f.k, f.type === 'check' ? i.checked : i.value]));
      fill((await api('setPolicy', { policy })).policy); say('저장했어요.');
    }) }, extra || null, groups.map(([title, fields]) => card(title, fields.map(field))),
      el('div', { class: 'bar-actions' }, el('button', { class: 'ds-btn ds-btn--primary', type: 'submit' }, '저장'), el('button', { class: 'ds-btn', type: 'button', onclick: () => { fill(r.defaults); say('기본값을 채웠어요. 저장해야 적용돼요.'); } }, '기본값 채우기')));
    fill(r.policy); $('view').replaceChildren(form);
  }

  async function overview() {
    const s = await api('adminStats'), me = await api('adminMe');
    const row = (k, v) => el('li', {}, el('span', {}, k), el('b', {}, v));
    $('view').replaceChildren(
      card('사용 현황', el('ul', { class: 'kv' }, row('파일이 있는 사용자', s.users + '명'), row('파일', s.files + '개 (휴지통 ' + s.trashed + ')'), row('사용 용량', size(s.bytes)), row('살아 있는 공유 링크', s.links + '개'), row('오늘 VirusTotal 조회', s.vtToday + '건'))),
      card('내 계정과 권한', el('ul', { class: 'kv' }, row('이메일', me.me.email || '-'), row('UID', me.me.uid), row('등급', me.me.label), row('설정 변경', me.can.settings ? '가능' : '권한 없음'), row('사용자·파일 관리', me.can.users ? '가능' : '권한 없음'), row('마지막 로그인', me.me.authTime ? when(me.me.authTime * 1000) : '-')),
        el('p', {}, '로그인한 지 12시간이 지나면 다시 로그인해야 바꿀 수 있어요. 등급은 PAL 관리자 화면에서 바꿔요.')));
  }

  async function moves() {
    const r = await api('redirects'), box = {};
    const chk = (label, on) => { const i = el('input', { type: 'checkbox' }); i.checked = on; return [el('label', { class: 'chk' }, i, el('span', {}, label)), i]; };
    const cards = [['drive', 'PAL Drive', 'drive.ramalok.kr', [['home', '첫 화면 (/paldrive)'], ['share', '공유 링크 화면'], ['admin', '관리 화면']]], ['mail', 'PAL Mail', 'mail.ramalok.kr', [['home', '첫 화면 (/palmail)']]]].map(([svc, name, host, pages]) => {
      const c = r.rules[svc], mode = el('select', {}, [['auto', '자동 (새 주소가 열릴 때만)'], ['on', '항상 이동'], ['off', '이동 안 함']].map(([v, t]) => el('option', { value: v }, t))); mode.value = c.mode;
      const from = [['www', 'www.ramalok.kr'], ['apex', 'ramalok.kr'], ['m', 'm.ramalok.kr']].map(([k, t]) => [k, ...chk(t, c.from[k])]);
      const pg = pages.map(([k, t]) => [k, ...chk(t, c.pages[k])]);
      const [ql, q] = chk('? 뒤의 값 유지', c.keepQuery), [hl, h] = chk('# 뒤의 값 유지 (공유 링크·메일 첨부 링크에 필요)', c.keepHash);
      const state = el('p', {}, '새 주소를 확인하는 중…'), probe = new Image();
      probe.onload = () => { state.textContent = `https://${host} 가 열려요.`; };
      probe.onerror = () => { state.textContent = `아직 https://${host} 가 열리지 않아요. DNS·Vercel 도메인 연결을 확인해 주세요.`; };
      probe.src = `https://${host}/brand/svc/pal${svc}.svg?probe=${Date.now()}`;
      box[svc] = () => ({ mode: mode.value, from: Object.fromEntries(from.map(([k, , i]) => [k, i.checked])), pages: Object.fromEntries(pg.map(([k, , i]) => [k, i.checked])), keepQuery: q.checked, keepHash: h.checked });
      return card(`${name} → ${host}`, state, el('label', {}, el('span', {}, '이동 방식'), mode), el('h3', {}, '어느 주소에서'), from.map((x) => x[1]), el('h3', {}, '어느 화면을'), pg.map((x) => x[1]), el('h3', {}, '주소 값'), ql, hl);
    });
    $('view').replaceChildren(...cards, el('p', { class: 'warn' }, '잘못 설정해 화면이 안 열리면 주소 뒤에 ?stay=1 을 붙여 들어오세요.'),
      el('div', { class: 'bar-actions' }, btn('저장', async () => { if (Object.values(box).some((f) => f().mode === 'on') && !(await sure('"항상 이동"은 새 주소가 안 열리면 화면이 끊겨요. 저장할까요?', '저장'))) return; await api('setRedirects', { rules: { drive: box.drive(), mail: box.mail() } }); say('저장했어요.'); }, 'ds-btn ds-btn--primary')));
  }

  async function mail() {
    const call = async (data) => {
      const r = await fetch('/api/palmail', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await window.palAuth.getIdToken()) }, body: JSON.stringify(data) });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || 'PAL Mail 설정을 불러오지 못했어요.'); return j;
    };
    const r = await call({ action: 'adminConfig' }), inputs = {};
    const field = (k, label, help) => { const i = el('input', { type: 'number', min: String(r.bounds[k][0]), max: String(r.bounds[k][1]), required: 'required' }); i.value = r.config[k]; inputs[k] = i; return el('label', {}, el('span', {}, label, help && el('small', {}, help)), i); };
    const ext = el('input', { type: 'checkbox' }); ext.checked = r.config.external;
    $('view').replaceChildren(el('form', { onsubmit: guard(async (e) => {
      e.preventDefault();
      await call({ action: 'setAdminConfig', config: { external: ext.checked, ...Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value])) } }); say('저장했어요.');
    }) }, el('p', { class: 'warn' }, `${r.ready ? '발송 서비스가 연결돼 있어요.' : '발송 서비스 환경변수가 없어요.'} ${r.inbound ? '받기도 연결돼 있어요.' : '받기 비밀값이 없어요.'} 오늘 외부 발송 ${r.extToday}통.`),
      card('외부 메일', el('label', { class: 'chk' }, ext, el('span', {}, '외부 메일 주고받기 사용', el('small', {}, '끄면 PAL 회원끼리만 주고받아요.'))), field('extDay', '회원 1인당 하루 외부 발송 (명)'), field('extTotal', '전체 하루 외부 발송 (통)', 'Resend 무료 요금제는 하루 100통이에요.'), field('inDay', '회원 1인당 하루 외부 수신 (통)')),
      card('PAL 회원끼리', field('intDay', '회원 1인당 하루 발송 (명)'), field('to', '한 번에 받는 사람 (명)')),
      el('div', { class: 'bar-actions' }, el('button', { class: 'ds-btn ds-btn--primary', type: 'submit' }, '저장'))));
  }

  let found = '';
  async function users() {
    const q = el('input', { type: 'text', placeholder: 'PAL 아이디, 이메일 또는 UID', 'aria-label': '사용자 찾기' }), out = el('div');
    const load = guard(async (query) => {
      say('');
      const r = await api('adminFind', { q: query }), u = r.user, o = r.override; found = u.uid;
      const status = el('select', {}, [['ok', '정상'], ['readonly', '읽기·삭제만'], ['blocked', '이용 차단']].map(([v, t]) => el('option', { value: v }, t))); status.value = o.status;
      const gb = el('input', { type: 'number', step: '0.1', min: '0', max: '100' }); gb.value = o.totalGB;
      const note = el('input', { type: 'text', maxlength: '200' }); note.value = o.note;
      const act = (name, data) => api(name, { uid: u.uid, ...data });
      out.replaceChildren(
        card(u.id || u.email || u.uid, el('p', {}, [u.email, 'UID ' + u.uid, u.admin && '관리자: ' + u.admin, u.disabled && '로그인 사용 중지된 계정', '사용 ' + size(r.used)].filter(Boolean).join(' · ')),
          el('label', {}, el('span', {}, '이용 상태'), status), el('label', {}, el('span', {}, '개인 저장 공간 (GB)', el('small', {}, '0 이면 기본값')), gb), el('label', {}, el('span', {}, '관리 메모'), note),
          el('div', { class: 'bar-actions' }, btn('저장', async () => { await act('adminSetUser', { status: status.value, totalGB: gb.value, note: note.value }); say('저장했어요.'); }, 'ds-btn ds-btn--primary'),
            btn('공유 링크 모두 끊기', async () => { if (await sure('이 사용자의 공유 링크를 모두 끊을까요?', '끊기')) { await act('adminRevokeLinks'); load(u.uid); } }),
            btn('드라이브 전체 삭제', async () => { const c = await sure('모든 파일을 지워요. 되돌릴 수 없어요.', '삭제', '삭제'); if (c) { await act('adminWipe', { confirm: c }); say('모두 지웠어요.'); load(u.uid); } }, 'ds-btn danger'))),
        card(`파일 ${r.files.length}개`, el('p', {}, '관리자는 파일 내용은 열 수 없어요. 이 목록을 여는 것도 기록에 남아요.'),
          el('ul', { class: 'kv' }, r.files.map((f) => el('li', {}, el('span', {}, (f.dir ? '📁 ' : '') + f.name, el('small', {}, [!f.dir && size(f.size), when(f.at), f.trashed && '휴지통', f.scan && f.scan !== 'ok' && '검사: ' + f.scan, f.link && '링크 공유', f.shared && f.shared + '명 공유'].filter(Boolean).join(' · '))),
            btn('삭제', async () => { if (await sure(`"${f.name}" 을(를) 완전히 지울까요?`, '삭제')) { await act('adminDeleteFile', { id: f.id }); load(u.uid); } }, 'link danger'))))));
    });
    $('view').replaceChildren(card('사용자 찾기', el('form', { class: 'find', onsubmit: (e) => { e.preventDefault(); load(q.value); } }, q, el('button', { class: 'ds-btn ds-btn--primary', type: 'submit' }, '찾기'))), out);
    if (found) load(found);
  }

  async function links() {
    const r = await api('adminLinks');
    $('view').replaceChildren(card(`살아 있는 공유 링크 ${r.items.length}개`, el('ul', { class: 'kv' }, r.items.map((l) => el('li', {}, el('span', {}, l.name, el('small', {}, `${l.owner || l.uid} · ${when(l.until)}까지 · 오늘 ${l.today}회`)),
      btn('끊기', async () => { if (await sure('이 링크를 끊을까요?', '끊기')) { await api('adminRevokeLink', { token: l.token }); await links(); } }, 'link danger'))))));
  }

  async function logs() {
    const r = await api('adminLog');
    $('view').replaceChildren(card('최근 관리 기록', el('ul', { class: 'kv' }, r.items.map((x) => el('li', {}, el('span', {}, x.detail || x.action, el('small', {}, `${when(x.ts)} · ${x.by} · ${x.action} · ${x.target}`)))))));
  }

  async function start() {
    const login = () => $('msg').replaceChildren('관리자 계정으로 로그인해 주세요. ', el('a', { href: '/login?redirect=' + encodeURIComponent(location.origin + '/paldrive/admin') + '&service=paldrive' }, '로그인'));
    const ok = window.palAuth || await new Promise((res) => { window.addEventListener('pal-firebase-ready', () => res(true), { once: true }); setTimeout(() => res(!!window.palAuth), 8000); });
    let user = ok && await new Promise((res) => { let d = false; window.palAuth.onAuthStateChanged((u) => { if (!d) { d = true; res(u); } }); setTimeout(() => { if (!d) { d = true; res(null); } }, 6000); });
    if (!user) return login();
    let me;
    try { me = await api('adminMe'); } catch (e) { say(e.message); return; }
    $('who').textContent = `${me.me.email || me.me.uid} · ${me.me.label}`;
    const vtState = el('p', { class: 'warn' }, me.virusTotal ? `API 키가 연결돼 있어요. 오늘 ${me.vtToday}건 조회했어요.` : 'API 키가 없어서 지금은 조회하지 않아요. Vercel 환경변수 VIRUSTOTAL_API_KEY 를 넣고 재배포해 주세요.');
    const TABS = [['개요', overview, me.can.settings || me.can.users], ['설정', () => settings(SETTINGS), me.can.settings], ['PAL Mail', mail, me.can.settings], ['주소 이동', moves, me.can.settings], ['바이러스 검사', () => settings(VT, vtState), me.can.settings],
      ['사용자', users, me.can.users], ['공유 링크', links, me.can.users], ['기록', logs, me.can.settings]].filter((x) => x[2]);
    if (!TABS.length) { say('PAL Drive를 관리할 권한이 없어요. (보안 설정 또는 계정 관리 권한이 필요해요)'); return; }
    const open = guard(async (i) => { say(''); [...$('tabs').children].forEach((c, n) => c.setAttribute('aria-current', String(n === i))); $('view').replaceChildren(); await TABS[i][1](); });
    $('tabs').replaceChildren(...TABS.map(([name], i) => el('button', { type: 'button', onclick: () => open(i) }, name)));
    open(0);
  }
  start();
})();
