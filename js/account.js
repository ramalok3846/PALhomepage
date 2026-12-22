// 내 계정: 프로필(사진·이름) · 이메일 · 비밀번호 · 개인정보·혜택(생일 등록, 선택 동의) · 동의 내역 · 회원 탈퇴
// 저장 위치: Firebase Auth(이름·이메일·비밀번호) / profiles/{uid}(사진·생일: 본인만 읽고 씀) / users/{uid}/consent(동의 기록)
import { app } from '/js/firebase-init.js?v=20261214b';
import { getDatabase, ref, get, set, update, remove } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import * as Photo from '/js/profile-photo.js?v=20261129d';

const Mb = window.Mb, { h, ic } = Mb;
const db = getDatabase(app);
const root = document.getElementById('mb-root');
document.getElementById('mb-yr').textContent = new Date().getFullYear();
Mb.shell('account');
document.getElementById('mb-hero').replaceWith(Mb.hero('MY ACCOUNT', '내 계정', '프로필, 화면 설정, 알림, 로그인·보안, 개인정보 동의를 한곳에서 관리해요.'));
const P = () => window.palAuth;
const BIRTH_V = '2026-11';

// ---------- 작은 도구 ----------
const denied = (e) => /permission/i.test(String((e && (e.code || e.message)) || ''));
const guard = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { console.error(e); Mb.toast(denied(e) ? '저장하지 못했어요. 서버 설정(데이터베이스 규칙)이 아직 최신이 아닌 것 같아요. 관리자에게 알려 주세요.' : Mb.errText(e), 'err'); } finally { btn.disabled = false; } };
const msgBox = () => { const m = h('div', { class: 'mb-msg', role: 'alert' }); m.say = (t, ok) => { m.textContent = t || ''; m.className = 'mb-msg' + (ok === 'info' ? ' info' : ok ? ' ok' : ''); }; return m; };
const providers = (u) => (u.providerData || []).map((p) => p.providerId);
const row = (k, v, action) => h('div', { class: 'mb-row' }, h('div', { class: 'k', text: k }), h('div', { class: 'v' }, v), h('div', null, action || null));
const card = (id, icon, title, sub, ...kids) => h('section', { class: 'mb-card', id }, h('h2', null, ic(icon), title), sub ? h('p', { class: 'sub', text: sub }) : null, ...kids);

// ---------- 화면 ----------
async function load(u) {
  const rd = async (p) => { try { return (await get(ref(db, p))).val(); } catch (e) { return null; } };
  const [profile, consent, minor] = await Promise.all([rd(`profiles/${u.uid}`), rd(`users/${u.uid}/consent`), rd(`minors/${u.uid}`)]);
  return { profile: profile || {}, consent: consent || null, minor: minor || (consent && consent.minor === true ? { status: 'pending' } : null) };
}

// PAL 아이디: 아이디@ramalok.kr 로 로그인하고 PAL Mail 주소로도 써요. 구글로만 가입한 계정은 비밀번호를 함께 정해야 아이디로 로그인돼요.
function idRow(u) {
  const noPw = () => !providers(P().auth.currentUser || u).includes('password') && !!u.email;
  const val = h('span', { text: '불러오는 중…' }), note = h('p', { class: 'sub', hidden: true }), msg = msgBox();
  const btn = h('button', { type: 'button', class: 'mb-btn sm', text: '만들기' }), pwBtn = h('button', { type: 'button', class: 'mb-btn sm', text: '비밀번호 정하기', hidden: true }), del = h('button', { type: 'button', class: 'mb-btn sm', text: '지우기', hidden: true });
  let cur = '';
  const paint = (id, auto) => {
    cur = id || ''; val.textContent = window.PalId.addr(cur) || '아직 없어요'; btn.textContent = cur ? '바꾸기' : '만들기'; del.hidden = !cur;
    pwBtn.hidden = !(cur && noPw()); note.hidden = !auto && pwBtn.hidden; note.textContent = (auto ? '이메일로 자동으로 만든 아이디예요. 바꿀 수 있어요. ' : '') + (cur && noPw() ? '비밀번호를 정하면 이 아이디로도 로그인할 수 있어요.' : '');
  };
  const pwFields = () => { const a = h('input', { type: 'password', autocomplete: 'new-password' }), b = h('input', { type: 'password', autocomplete: 'new-password' }); return { a, b, el: h('div', null, h('label', { class: 'mb-f' }, h('span', { text: '아이디 로그인에 쓸 비밀번호 (6자 이상)' }), a), h('label', { class: 'mb-f' }, h('span', { text: '비밀번호 확인' }), b)) }; };
  const pwBad = (f) => (f.a.value.length < 6 ? '비밀번호는 6자 이상으로 해 주세요.' : f.a.value !== f.b.value ? '비밀번호 두 칸이 달라요.' : '');
  if (window.PalId) window.PalId.get().then((j) => paint(j.ok ? j.id : '', j.auto)).catch(() => { val.textContent = '불러오지 못했어요'; });
  btn.addEventListener('click', async () => {
    const inp = h('input', { type: 'text', maxlength: 31, autocapitalize: 'none', spellcheck: 'false', value: cur, 'aria-label': 'PAL 아이디', placeholder: '영문 소문자로 시작 4~20자' });
    const out = h('div', { class: 'aa-note idh' }), full = h('p', { class: 'sub' }), f = noPw() ? pwFields() : null; window.PalId.hint(inp, out);
    const show = () => { full.textContent = '내 주소: ' + (window.PalId.norm(inp.value) || '아이디') + '@' + window.PalId.DOMAIN; }; inp.addEventListener('input', show); show();
    const body = h('div', null, h('label', { class: 'mb-f' }, h('span', { text: '새 아이디' }), inp, out), full, f ? f.el : null, h('p', { class: 'sub', text: f ? '비밀번호는 나중에 정해도 돼요. 비워 두면 아이디만 만들고, 로그인은 지금처럼 Google 로 해요.' : '지금 쓰는 비밀번호로 이 아이디에 로그인할 수 있어요.' }));
    const bad = () => (!window.PalId.RE.test(window.PalId.norm(inp.value)) ? window.PalId.MSG.format : f && (f.a.value || f.b.value) ? pwBad(f) : '');
    if (!(await Mb.dialog({ title: cur ? '아이디 바꾸기' : '아이디 만들기', body, ok: '저장', validate: bad }))) return;
    await guard(btn, async () => {
      const j = await window.PalId.set(window.PalId.norm(inp.value)); if (!j.ok) throw new Error(window.PalId.err(j)); paint(j.id);
      if (f && f.a.value) { try { await P().linkPassword(f.a.value); } catch (e) { throw new Error('아이디는 만들었지만 비밀번호를 정하지 못했어요. ' + Mb.errText(e)); } paint(j.id); }
      Mb.toast('아이디를 저장했어요.');
    });
  });
  pwBtn.addEventListener('click', async () => {
    const f = pwFields(); if (!(await Mb.dialog({ title: '비밀번호 정하기', body: f.el, ok: '저장', validate: () => pwBad(f) }))) return;
    await guard(pwBtn, async () => { await P().linkPassword(f.a.value); paint(cur); Mb.toast('이제 아이디로도 로그인할 수 있어요.'); });
  });
  del.addEventListener('click', async () => {
    if (!(await Mb.dialog({ title: '아이디를 지울까요?', body: h('p', { text: '지우면 아이디로 로그인할 수 없고, 이메일이나 Google 로 로그인해요. 나중에 다시 만들 수 있어요.' }), ok: '지우기' }))) return;
    await guard(del, async () => { const j = await window.PalId.remove(); if (!j.ok) throw new Error(window.PalId.err(j)); paint(''); Mb.toast('아이디를 지웠어요.'); });
  });
  return row('PAL 아이디', h('div', null, val, note, msg), h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px' }, pwBtn, btn, del));
}

// ---------- 한눈에: 내 계정 요약 · 완성도 · 바로가기 ----------
function overviewCard(u, d) {
  const ids = providers(u), meta = u.metadata || {};
  const when = (t) => (t ? new Date(t).toLocaleString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-');
  const L = { password: '이메일 · 비밀번호', 'google.com': 'Google' };
  const checks = [
    [!!(u.displayName && u.displayName.trim()), '이름(닉네임) 정하기', 'profile'],
    [!!u.photoURL, '프로필 사진 올리기', 'profile'],
    [!!u.emailVerified, '이메일 인증하기', 'security'],
    [ids.includes('password'), '이메일 비밀번호 로그인 켜기', 'security'],
    [ids.includes('google.com'), 'Google 로그인 연결하기', 'security']
  ];
  const done = checks.filter((c) => c[0]).length, pct = Math.round((done / checks.length) * 100);
  const go = (id) => { const t = document.getElementById(id); if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'start' }); try { history.replaceState(null, '', '#' + id); } catch (e) { /* 무시 */ } } };
  const list = h('ul', { class: 'mb-todo' }, checks.map(([ok, t, id]) => h('li', { class: ok ? 'ok' : '' }, h('span', { class: 'dot', 'aria-hidden': 'true', text: ok ? '✓' : '' }), ok ? h('span', { text: t.replace(/하기$|정하기$|올리기$|켜기$|연결하기$/, '') + ' 완료' }) : h('button', { type: 'button', class: 'mb-link', text: t, onclick: () => go(id) }))));
  const act = h('div', { class: 'mb-quick' },
    h('a', { class: 'mb-btn pri', href: '/billing' }, ic('card'), '요금제 · 크레딧'),
    h('a', { class: 'mb-btn', href: '/support' }, ic('info'), '고객지원'),
    h('button', { type: 'button', class: 'mb-btn', onclick: () => { if (window.PalSSO) window.PalSSO.login({ prompt: 'login' }); } }, ic('user'), '다른 계정으로 로그인'),
    h('button', { type: 'button', class: 'mb-btn danger', onclick: () => { if (window.PalSSO) window.PalSSO.logout({ page: true, service: 'account' }); } }, ic('lock'), '로그아웃'));
  return card('overview', 'info', '내 계정 한눈에', '가입 정보와 계정 설정 상태를 모아 봤어요.',
    row('이름', u.displayName || '(이름 없음)'), row('이메일', u.email || '-', u.email ? h('span', { class: 'mb-pill ' + (u.emailVerified ? 'ok' : 'warn'), text: u.emailVerified ? '인증됨' : '인증 전' }) : null),
    row('로그인 방법', ids.length ? ids.map((x) => L[x] || x).join(' · ') : '-', h('a', { class: 'mb-btn sm', href: '/login-g#t=merge', text: '통합·연결' })), idRow(u), row('가입한 날', when(meta.creationTime)), row('마지막 로그인', when(meta.lastSignInTime)),
    h('div', { class: 'mb-prog', role: 'img', 'aria-label': `계정 완성도 ${pct}%` }, h('div', { class: 'bar' }, h('i', { style: `width:${pct}%` })), h('b', { text: `계정 완성도 ${pct}%` })),
    list, act);
}

function profileCard(u, d, rerender) {
  const ids = providers(u), hasPw = !ids.length || ids.includes('password');
  const L = { password: '이메일 · 비밀번호', 'google.com': 'Google' };
  const photoMsg = msgBox();
  const dep = { P: P(), db, ref, set };
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, 'aria-label': '프로필 사진 고르기' });
  const up = h('button', { type: 'button', class: 'mb-btn', onclick: () => file.click() }, ic('camera'), '사진 올리기');
  const viaUrl = h('button', { type: 'button', class: 'mb-btn', onclick: async () => {
    const inp = h('input', { type: 'url', placeholder: 'https://example.com/photo.jpg', 'aria-label': '이미지 주소' });
    if (!(await Mb.dialog({ title: '이미지 주소로 정하기', text: '인터넷에 올려 둔 이미지의 주소(https://…)를 붙여 넣어 주세요.', body: h('label', { class: 'mb-f' }, h('span', { text: '이미지 주소' }), inp), ok: '사진으로 쓰기', validate: () => (/^https:\/\/\S+$/i.test(inp.value.trim()) ? '' : 'https:// 로 시작하는 주소를 넣어 주세요.') }))) return;
    await guard(viaUrl, async () => { await Photo.useImageUrl(dep, inp.value); Mb.repaint(); Mb.toast('프로필 사진을 바꿨어요.'); rerender(); });
  } }, ic('link'), '이미지 주소');
  const gp = Photo.googlePhoto(u), custom = !!u.photoURL && u.photoURL !== gp;
  const rm = h('button', { type: 'button', class: 'mb-btn', disabled: !custom && !d.profile.photo, onclick: () => guard(rm, async () => { await Photo.resetPhoto(dep); Mb.repaint(); Mb.toast(gp ? 'Google 프로필 사진으로 되돌렸어요.' : '사진을 지웠어요.'); rerender(); }) }, gp ? 'Google 사진으로' : '사진 지우기');
  file.addEventListener('change', () => guard(up, async () => {
    const f = file.files && file.files[0]; file.value = ''; if (!f) return;
    await Photo.uploadPhoto(dep, f); Mb.repaint(); Mb.toast('프로필 사진을 바꿨어요.'); rerender();
  }));
  const name = h('input', { type: 'text', maxlength: 40, value: u.displayName || '', 'aria-label': '이름', placeholder: '표시할 이름' });
  const nameMsg = msgBox();
  const saveName = h('button', { type: 'button', class: 'mb-btn pri sm', text: '저장' });
  saveName.addEventListener('click', () => guard(saveName, async () => { await P().updateDisplayName(name.value.trim()); Mb.repaint(); nameMsg.say('이름을 저장했어요.', true); }));

  // 이메일 변경
  const changeEmail = h('button', { type: 'button', class: 'mb-btn sm', text: '변경', disabled: !hasPw && ids.length > 0 });
  changeEmail.addEventListener('click', async () => {
    const ne = h('input', { type: 'email', placeholder: 'new@example.com', autocomplete: 'email', 'aria-label': '새 이메일' });
    const pw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': '현재 비밀번호', placeholder: '현재 비밀번호' });
    const body = h('div', null, h('label', { class: 'mb-f' }, h('span', { text: '새 이메일' }), ne), hasPw ? h('label', { class: 'mb-f' }, h('span', { text: '현재 비밀번호' }), pw) : null, h('p', { class: 'mb-msg info', text: '새 이메일로 확인 메일을 보내요. 메일의 링크를 열어야 이메일이 바뀌어요.' }));
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!(await Mb.dialog({ title: '이메일 변경', body, ok: '확인 메일 보내기', validate: () => (!EMAIL_RE.test(ne.value.trim()) ? '이메일 형식이 올바르지 않아요.' : ne.value.trim().toLowerCase() === (u.email || '').toLowerCase() ? '지금 쓰는 이메일과 같아요.' : hasPw && !pw.value ? '현재 비밀번호를 입력해 주세요.' : '') }))) return;
    await guard(changeEmail, async () => { if (hasPw) await P().reauthenticateWithPassword(pw.value); await P().updateUserEmail(ne.value.trim()); Mb.toast(`${ne.value.trim()} 로 확인 메일을 보냈어요.`); });
  });

  return card('profile', 'user', '프로필', '다른 사람에게 보이는 이름과 사진이에요.',
    h('div', { style: 'display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-bottom:6px' }, Mb.avatar(u, true), h('div', null, h('b', { text: u.displayName || '(이름 없음)' }), h('div', { class: 'sub', style: 'margin:2px 0 10px;color:var(--muted);font-size:.86rem', text: u.email || '' }), h('div', { class: 'mb-acts', style: 'margin:0' }, up, viaUrl, rm), h('div', { class: 'sub', style: 'margin:8px 0 0;font-size:.78rem;color:var(--faint)', text: '이 사진과 이름은 홈·관리자 등 PAL 모든 서비스에 같이 보여요.' })), file),
    photoMsg,
    row('이름', h('div', null, name, nameMsg, h('small', { text: 'PAL 모든 서비스에 이 이름으로 보여요.' })), saveName),
    row('이메일', h('div', null, u.email || '-', h('small', null, !hasPw && ids.length ? 'Google 계정 이메일은 Google에서 바꿀 수 있어요.' : (u.emailVerified ? '인증된 이메일이에요.' : '아직 인증 전이에요. 아래 보안에서 인증 메일을 다시 받을 수 있어요.'))), changeEmail),
    row('로그인 방식', (ids.length ? ids.map((i) => L[i] || i) : ['이메일 · 비밀번호']).join(' · ')),
    row('가입일', Mb.fmtDate(u.metadata && u.metadata.creationTime ? Date.parse(u.metadata.creationTime) : 0)));
}

function securityCard(u, rerender) {
  const ids = providers(u), hasPw = !ids.length || ids.includes('password'), hasGoogle = ids.includes('google.com');
  const msg = msgBox();
  const kids = [];
  // ---- 로그인 방법: Google 과 이메일을 한 계정에 함께 연결해 둘 수 있어요 (Google 로그인이 종료돼도 이메일로 계속 쓸 수 있게) ----
  const methodActs = h('div', { class: 'mb-acts', style: 'margin:0' });
  if (hasGoogle && !hasPw && u.email) {
    const add = h('button', { type: 'button', class: 'mb-btn sm pri', text: '이메일 로그인 추가' });
    add.addEventListener('click', async () => {
      const n1 = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': '새 비밀번호' }), n2 = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': '새 비밀번호 확인' });
      const body = h('div', null, h('p', { class: 'sub', text: `${u.email} 에 비밀번호를 정하면 이 이메일과 비밀번호로도 로그인할 수 있어요.` }), h('label', { class: 'mb-f' }, h('span', { text: '비밀번호 (6자 이상)' }), n1), h('label', { class: 'mb-f' }, h('span', { text: '비밀번호 확인' }), n2));
      if (!(await Mb.dialog({ title: '이메일 로그인 추가', body, ok: '추가하기', validate: () => (n1.value.length < 6 ? '비밀번호는 6자 이상이어야 해요.' : n1.value !== n2.value ? '비밀번호 두 칸이 달라요.' : '') }))) return;
      await guard(add, async () => {
        try { await P().linkPassword(n1.value); }
        catch (e) { if (e && e.code === 'auth/requires-recent-login') { await P().reauthenticateWithGoogle(u.email); await P().linkPassword(n1.value); } else throw e; }
        Mb.toast('이메일 로그인을 추가했어요.'); rerender();
      });
    });
    methodActs.appendChild(add);
  }
  if (hasPw && !hasGoogle) {
    const add = h('button', { type: 'button', class: 'mb-btn sm', text: 'Google 연결' });
    add.addEventListener('click', () => guard(add, async () => { await P().linkGoogle(u.email); Mb.toast('Google 로그인을 연결했어요.'); rerender(); }));
    methodActs.appendChild(add);
  }
  if (hasPw && hasGoogle) {
    const off = h('button', { type: 'button', class: 'mb-btn sm', text: 'Google 연결 해제' });
    off.addEventListener('click', async () => {
      if (!(await Mb.dialog({ title: 'Google 연결을 해제할까요?', text: '해제하면 이메일과 비밀번호로만 로그인할 수 있어요. 언제든 다시 연결할 수 있어요.', ok: '해제하기' }))) return;
      await guard(off, async () => { await P().unlinkProvider('google.com'); Mb.toast('Google 연결을 해제했어요.'); rerender(); });
    });
    methodActs.appendChild(off);
  }
  kids.push(row('로그인 방법', h('div', null, h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, h('span', { class: 'mb-pill ' + (hasPw ? 'ok' : ''), text: '이메일 · 비밀번호' + (hasPw ? ' 사용 중' : ' 없음') }), h('span', { class: 'mb-pill ' + (hasGoogle ? 'ok' : ''), text: 'Google' + (hasGoogle ? ' 사용 중' : ' 없음') })), h('small', null, hasGoogle && !hasPw ? 'Google 로그인이 곧 종료될 예정이에요. 지금 이메일 로그인도 추가해 두면 계속 같은 계정으로 쓸 수 있어요.' : '같은 이메일이면 어느 방법으로 로그인해도 같은 계정이에요.')), methodActs));
  if (hasPw) {
    const chg = h('button', { type: 'button', class: 'mb-btn sm', text: '비밀번호 변경' });
    chg.addEventListener('click', async () => {
      const cur = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': '현재 비밀번호' }), n1 = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': '새 비밀번호' }), n2 = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': '새 비밀번호 확인' });
      const body = h('div', null, h('label', { class: 'mb-f' }, h('span', { text: '현재 비밀번호' }), cur), h('label', { class: 'mb-f' }, h('span', { text: '새 비밀번호 (6자 이상)' }), n1), h('label', { class: 'mb-f' }, h('span', { text: '새 비밀번호 확인' }), n2));
      if (!(await Mb.dialog({ title: '비밀번호 변경', body, ok: '변경하기', validate: () => (!cur.value ? '현재 비밀번호를 입력해 주세요.' : n1.value.length < 6 ? '새 비밀번호는 6자 이상이어야 해요.' : n1.value !== n2.value ? '새 비밀번호 두 칸이 달라요.' : n1.value === cur.value ? '현재 비밀번호와 같아요.' : '') }))) return;
      await guard(chg, async () => { await P().changePassword(cur.value, n1.value); msg.say('비밀번호를 바꿨어요.', true); });
    });
    const rst = h('button', { type: 'button', class: 'mb-btn sm', text: '재설정 메일 받기' });
    rst.addEventListener('click', () => guard(rst, async () => { await P().resetPassword(u.email); msg.say(`${u.email} 로 재설정 메일을 보냈어요. (스팸함도 확인해 주세요)`, true); }));
    kids.push(row('비밀번호', h('div', null, '●●●●●●●●', h('small', null, '잊어버렸다면 재설정 메일을 받을 수 있어요.')), h('div', { class: 'mb-acts', style: 'margin:0' }, chg, rst)));
    if (!u.emailVerified) {
      const ver = h('button', { type: 'button', class: 'mb-btn sm', text: '인증 메일 보내기' });
      ver.addEventListener('click', () => guard(ver, async () => { await P().sendVerificationEmail(); msg.say('인증 메일을 보냈어요.', true); }));
      kids.push(row('이메일 인증', h('span', { class: 'mb-pill warn', text: '인증 전' }), ver));
    } else kids.push(row('이메일 인증', h('span', { class: 'mb-pill ok' }, ic('check'), '인증됨')));
  } else kids.push(row('비밀번호', h('div', null, '아직 비밀번호가 없어요.', h('small', null, '위의 "이메일 로그인 추가"로 비밀번호를 정할 수 있어요.'))));
  if (ids.includes('google.com')) kids.push(row('계정 변경', h('div', null, 'Google 계정의 이메일은 Google에서 관리해서 PAL에서 바꿀 수 없어요.', h('small', null, '다른 Google 계정을 쓰려면 그 계정으로 새로 가입한 뒤, 필요하면 이전 계정을 탈퇴하세요. 이전 계정의 데이터는 자동으로 옮겨지지 않아요. 옮겨야 할 데이터가 있다면 고객지원으로 문의해 주세요.')), h('a', { class: 'mb-btn sm', href: '/support#consult', text: '문의하기' })));
  const out = h('button', { type: 'button', class: 'mb-btn sm', onclick: async () => { if (window.PalSSO && window.PalSSO.logout) { window.PalSSO.logout({ page: true, redirect: location.origin + '/', service: 'home' }); return; } await P().signOut(); Mb.toast('로그아웃했어요.'); } }, ic('logout'), '로그아웃');
  kids.push(row('이 기기', h('div', null, '지금 이 브라우저에서 로그인돼 있어요.', h('small', null, '활동이 없으면 정해진 시간 뒤 자동으로 로그아웃돼요.')), out));
  return card('security', 'shield', '보안', '로그인 정보를 안전하게 관리해요.', ...kids, msg);
}

function privacyCard(u, d, rerender) {
  const consent = d.consent || {}, bday = d.profile.birthday;
  const locked = Mb.minorRestricted(d.minor); // 만 14세 미만(또는 동의 대기)은 선택 수집·마케팅을 하지 않아요
  const kids = [];
  if (locked) {
    kids.push(h('div', { class: 'mb-msg info', text: '만 14세 미만 회원은 개인정보를 최소한으로만 받아서, 생일 등록과 소식 메일 수신을 쓸 수 없어요. 만 14세가 되면 이용할 수 있어요.' }));
  } else {
    // 생일 등록 (선택 수집)
    const mo = h('select', { 'aria-label': '월' }, h('option', { value: '', text: '월' }), ...Array.from({ length: 12 }, (_, i) => h('option', { value: String(i + 1), text: `${i + 1}월` })));
    const dy = h('select', { 'aria-label': '일' }, h('option', { value: '', text: '일' }), ...Array.from({ length: 31 }, (_, i) => h('option', { value: String(i + 1), text: `${i + 1}일` })));
    if (bday && bday.md) { mo.value = String(Number(bday.md.slice(0, 2))); dy.value = String(Number(bday.md.slice(3, 5))); }
    const agree = h('input', { type: 'checkbox', checked: !!(bday && bday.agreed) });
    const m = msgBox();
    const save = h('button', { type: 'button', class: 'mb-btn pri', text: bday ? '생일 바꾸기' : '생일 등록하기', disabled: true });
    const valid = () => { const M = Number(mo.value), D = Number(dy.value); return M && D && D <= new Date(2024, M, 0).getDate() && agree.checked; };
    const sync = () => { save.disabled = !valid(); };
    [mo, dy, agree].forEach((x) => x.addEventListener('change', sync)); sync();
    save.addEventListener('click', () => guard(save, async () => {
      const md = String(mo.value).padStart(2, '0') + '-' + String(dy.value).padStart(2, '0');
      await set(ref(db, `profiles/${u.uid}/birthday`), { md, agreed: true, at: Date.now(), v: BIRTH_V });
      Mb.toast('생일을 등록했어요. 기념일에 혜택을 받을 수 있어요.'); rerender();
    }));
    const del = bday ? h('button', { type: 'button', class: 'mb-btn', text: '동의 철회 · 생일 삭제', onclick: () => guard(del, async () => {
      if (!(await Mb.dialog({ title: '동의를 철회할까요?', text: '등록한 생일을 지워요. 이미 받은 혜택은 그대로예요.', ok: '철회하고 삭제', danger: true }))) return;
      await remove(ref(db, `profiles/${u.uid}/birthday`)); Mb.toast('생일 정보를 삭제했어요.'); rerender();
    }) }) : null;
    kids.push(h('div', { class: 'mb-gift', style: 'grid-template-columns:auto 1fr' }, h('div', { class: 'gi' }, ic('gift')), h('div', null, h('b', { text: '생일 · 기념일 혜택 (선택)' }), h('small', { text: '생일을 알려 주시면 생일 기간에 크레딧을 드려요. 가입 기념일 혜택은 따로 등록하지 않아도 받을 수 있어요.' }))));
    kids.push(h('div', null,
      h('div', { class: 'mb-row', style: 'border:0;padding:0 0 12px;grid-template-columns:150px 1fr' }, h('div', { class: 'k', text: '생일 (월 · 일)' }), h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:8px;max-width:280px' }, mo, dy)),
      h('div', { class: 'mb-card', style: 'padding:14px 16px;background:var(--tint);box-shadow:none;border-radius:12px;margin-bottom:12px' },
        h('b', { style: 'font-size:.88rem', text: '선택 항목 수집 · 이용 안내' }),
        h('ul', { style: 'margin:8px 0 0;padding-left:18px;color:var(--muted);font-size:.84rem;line-height:1.8' },
          h('li', null, h('b', { text: '수집 항목  ' }), '생일의 월·일 (출생 연도는 받지 않아요)'),
          h('li', null, h('b', { text: '이용 목적  ' }), '생일·기념일 혜택(크레딧) 지급과 안내'),
          h('li', null, h('b', { text: '보유 기간  ' }), '동의를 철회하거나 탈퇴할 때까지, 철회·탈퇴 시 지체 없이 삭제'),
          h('li', null, h('b', { text: '거부할 권리  ' }), '동의하지 않아도 다른 서비스는 그대로 이용할 수 있어요. 혜택만 받을 수 없어요.')),
        h('a', { href: '/privacy', target: '_blank', rel: 'noopener', style: 'display:inline-block;margin-top:8px;font-size:.84rem;color:var(--link);text-decoration:underline;text-underline-offset:3px', text: '개인정보처리방침 보기' })),
      h('label', { class: 'mb-sw', style: 'margin-bottom:14px' }, agree, h('i'), h('span', null, h('b', { text: '[선택] 생일 정보 수집·이용에 동의합니다' }), h('small', { text: '위 안내를 확인했고, 혜택 지급 목적으로 생일(월·일)을 받는 것에 동의해요.' }))),
      m, h('div', { class: 'mb-acts' }, save, del)));
    // 소식·공지 메일
    const mk = h('input', { type: 'checkbox', checked: consent.marketing === true, disabled: !d.consent });
    const mm = msgBox();
    mk.addEventListener('change', () => guard(mk, async () => {
      await update(ref(db, `users/${u.uid}/consent`), { marketing: mk.checked, marketingAt: Date.now() });
      mm.say(mk.checked ? '소식·공지 메일을 받아요.' : '소식·공지 메일을 받지 않아요.', true);
    }).catch(() => { mk.checked = !mk.checked; }));
    kids.push(h('div', { style: 'border-top:1px solid var(--line);margin-top:18px;padding-top:18px' }, h('label', { class: 'mb-sw' }, mk, h('i'), h('span', null, h('b', { text: '[선택] 소식 · 공지 이메일 수신' }), h('small', { text: '새 기능, 이벤트, 중요한 공지를 이메일로 받아요. 언제든 끌 수 있어요.' }))), mm));
  }
  return card('privacy', 'gift', '개인정보 · 혜택', '선택 항목은 동의한 경우에만 수집하고, 언제든 철회할 수 있어요.', ...kids);
}

function consentCard(u, d) {
  const c = d.consent, bday = d.profile.birthday;
  const when = (t) => (t ? Mb.fmtDate(t) : '-');
  const items = [];
  if (c) {
    items.push(['이용약관 · 개인정보 수집·이용', c.terms && c.privacy ? `동의 · ${when(c.at)}` : '동의 기록 없음', c.terms && c.privacy, `버전 ${c.version || '-'}`]);
    items.push([c.minor ? '법정대리인 동의 (만 14세 미만)' : '만 14세 이상 확인', c.minor ? (d.minor && d.minor.status === 'approved' ? '동의 완료' : '동의 대기') : '확인', c.minor ? (d.minor && d.minor.status === 'approved') : !!c.age14, '']);
    items.push(['소식 · 공지 이메일(선택)', c.marketing ? `수신 · ${when(c.marketingAt || c.at)}` : '수신 안 함', !!c.marketing, '']);
  } else items.push(['동의 기록', '불러오지 못했어요', false, '']);
  items.push(['생일 정보 수집·이용(선택)', bday && bday.agreed ? `동의 · ${when(bday.at)}` : '동의 안 함', !!(bday && bday.agreed), bday && bday.v ? `버전 ${bday.v}` : '']);
  return card('consents', 'check', '동의 내역', '내가 동의한 항목과 시각이에요. 선택 항목은 위에서 바꿀 수 있어요.',
    h('ul', { class: 'mb-list' }, items.map((i) => h('li', null, h('div', null, h('b', { text: i[0], style: 'font-weight:600' }), i[3] ? h('div', { class: 'd', text: i[3] }) : null), h('span', { class: 'mb-pill ' + (i[2] ? 'ok' : ''), text: i[1] })))),
    h('div', { class: 'mb-acts', style: 'margin-top:14px' }, h('a', { class: 'mb-btn sm', href: '/terms', text: '이용약관' }), h('a', { class: 'mb-btn sm', href: '/privacy', text: '개인정보처리방침' })));
}

// ---------- 환경 설정 · 알림 · 소개 · 내 정보 (profiles/{uid}/prefs 에 저장) ----------
// 저장 값은 짧은 글자·켜기/끄기뿐이에요. 본인만 읽고 쓸 수 있어요(규칙: profiles/$uid/prefs).
const PREF_DEF = { theme: 'system', motion: 'on', fs: 'md', nSvc: true, nEvent: false, nTips: false, notifyEmail: '' };
const prefsOf = (d) => Object.assign({}, PREF_DEF, (d.profile && d.profile.prefs) || {});
function savePref(u, k, v) { return update(ref(db, `profiles/${u.uid}/prefs`), { [k]: v }); }

function applyLocal(k, v) {
  try {
    if (k === 'theme') {
      if (v === 'light' || v === 'dark') { localStorage.setItem('pal_theme', v); document.documentElement.setAttribute('data-theme', v); }
      else { localStorage.removeItem('pal_theme'); document.documentElement.removeAttribute('data-theme'); }
    }
    if (k === 'fs') { const z = { sm: 90, md: 100, lg: 112, xl: 125 }[v] || 100; if (z === 100) localStorage.removeItem('pal_fs'); else localStorage.setItem('pal_fs', String(z)); document.documentElement.style.fontSize = z === 100 ? '' : z + '%'; }
    if (k === 'motion') { if (v === 'off') localStorage.setItem('pal_motion', 'off'); else localStorage.removeItem('pal_motion'); document.documentElement.classList.toggle('pal-calm', v === 'off'); }
  } catch (e) {}
}
const sw = (u, d, key, title, small) => {
  const pr = prefsOf(d), cb = h('input', { type: 'checkbox', checked: pr[key] === true });
  cb.addEventListener('change', () => guard(cb, async () => { await savePref(u, key, cb.checked); d.profile.prefs = Object.assign({}, d.profile.prefs, { [key]: cb.checked }); Mb.toast('저장했어요.'); }).catch(() => { cb.checked = !cb.checked; }));
  return h('label', { class: 'mb-sw', style: 'margin:0 0 14px' }, cb, h('i'), h('span', null, h('b', { text: title }), small ? h('small', { text: small }) : null));
};
const sel = (u, d, key, label, opts, help) => {
  const pr = prefsOf(d), s = h('select', { 'aria-label': label }, opts.map(([v, t]) => h('option', { value: v, text: t })));
  s.value = pr[key];
  s.addEventListener('change', () => guard(s, async () => { await savePref(u, key, s.value); d.profile.prefs = Object.assign({}, d.profile.prefs, { [key]: s.value }); applyLocal(key, s.value); Mb.toast('저장했어요.'); }));
  return row(label, h('div', null, s, help ? h('small', { text: help }) : null));
};

function settingsCard(u, d) {
  return card('settings', 'info', '화면 설정', '이 브라우저에서 PAL을 볼 때의 모양이에요. 바로 적용되고 계정에도 저장돼요.',
    sel(u, d, 'theme', '화면 모드', [['system', '기기 설정 따라가기'], ['light', '라이트'], ['dark', '다크']], '밝은 화면과 어두운 화면 중에 골라요.'),
    sel(u, d, 'fs', '글자 크기', [['sm', '작게'], ['md', '보통'], ['lg', '크게'], ['xl', '아주 크게']], '새 디자인으로 바뀐 페이지의 글자와 간격이 함께 커져요.'),
    sel(u, d, 'motion', '움직임', [['on', '기본 (부드러운 전환)'], ['off', '줄이기']], '화면 전환과 나타나는 효과를 줄여요.'));
}

function notifyCard(u, d, rerender) {
  const locked = Mb.minorRestricted(d.minor), pr = prefsOf(d);
  const mail = h('input', { type: 'email', maxlength: 120, placeholder: u.email || 'name@example.com', value: pr.notifyEmail || '', 'aria-label': '알림 받을 이메일' });
  const mm = msgBox();
  const sv = h('button', { type: 'button', class: 'mb-btn pri sm', text: '저장' });
  sv.addEventListener('click', () => guard(sv, async () => {
    const v = mail.value.trim();
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { mm.say('이메일 형식이 올바르지 않아요.'); return; }
    await savePref(u, 'notifyEmail', v); d.profile.prefs = Object.assign({}, d.profile.prefs, { notifyEmail: v }); mm.say(v ? '이 주소로 알림을 보내 드릴게요.' : '로그인 이메일로 보내 드릴게요.', true);
  }));
  const off = h('button', { type: 'button', class: 'mb-btn', text: '선택 알림 모두 끄기' });
  off.addEventListener('click', () => guard(off, async () => { await update(ref(db, `profiles/${u.uid}/prefs`), { nSvc: false, nEvent: false, nTips: false }); Mb.toast('선택 알림을 모두 껐어요.'); rerender(); }));
  return card('notify', 'mail', '알림 설정', '받을 메일을 직접 골라요. 여기서 끈 메일은 보내지 않아요.',
    h('div', { class: 'mb-gift', style: 'grid-template-columns:auto 1fr;margin-bottom:14px' }, h('div', { class: 'gi' }, ic('lock')), h('div', null, h('b', { text: '꼭 필요한 안내는 항상 보내요' }), h('small', { text: '약관 변경, 비밀번호·보안 관련 안내, 탈퇴 처리 안내는 끌 수 없어요.' }))),
    sw(u, d, 'nSvc', '서비스 공지 · 업데이트', '점검, 장애, 서비스 통합, 업데이트 같은 이용에 영향이 있는 소식이에요.'),
    locked ? h('div', { class: 'mb-msg info', text: '만 14세 미만 회원은 이벤트·혜택, 새 기능·팁 메일을 받을 수 없어요.' }) : h('div', null,
      sw(u, d, 'nEvent', '이벤트 · 혜택 (선택)', '쿠폰, 이벤트, 기념일 혜택 소식이에요. 아래 "소식 · 공지 이메일 수신"에도 동의해야 받아요.'),
      sw(u, d, 'nTips', '새 기능 · 사용 팁 (선택)', '새로 나온 서비스와 쓰는 방법이에요. 아래 "소식 · 공지 이메일 수신"에도 동의해야 받아요.')),
    row('알림 받을 이메일', h('div', null, mail, mm, h('small', { text: '비워 두면 로그인한 이메일(' + (u.email || '-') + ')로 보내요.' })), sv),
    h('div', { class: 'mb-acts', style: 'margin-top:6px' }, off));
}

function dangerCard(u) {
  // 재인증 방식: Google 이 연결된 계정은 Google 로그인 창(가입한 같은 계정만 통과), 비밀번호만 있는 계정은 비밀번호. 최종 확인은 서버(/api/account)가 한 번 더 해요.
  const ids = providers(u), useGoogle = ids.includes('google.com'), usePw = !useGoogle && (ids.includes('password') || !ids.length);
  const go = h('button', { type: 'button', class: 'mb-btn danger', text: '회원 탈퇴' });
  go.prepend(ic('trash'));
  go.addEventListener('click', async () => {
    const word = h('input', { type: 'text', placeholder: '탈퇴', autocomplete: 'off', 'aria-label': '확인 문구' });
    const pw = usePw ? h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': '현재 비밀번호', placeholder: '현재 비밀번호' }) : null;
    const body = h('div', null, h('label', { class: 'mb-f' }, h('span', { text: '확인을 위해 "탈퇴"를 입력해 주세요' }), word), pw ? h('label', { class: 'mb-f' }, h('span', { text: '현재 비밀번호' }), pw) : h('p', { class: 'mb-msg info', text: `탈퇴하기를 누르면 Google 로그인 창이 열려요. 가입한 Google 계정(${u.email || ''})으로 한 번 더 인증해야 탈퇴가 진행돼요. 다른 Google 계정으로는 탈퇴할 수 없어요.` }));
    if (!(await Mb.dialog({ title: '정말 탈퇴할까요?', text: '계정과 프로필·동의 기록이 바로 삭제되고 되돌릴 수 없어요. 같은 이메일로 다시 가입은 할 수 있지만 이전 데이터는 돌아오지 않아요.', body, ok: useGoogle ? 'Google로 인증하고 탈퇴' : '탈퇴하기', danger: true, validate: () => (word.value.trim() !== '탈퇴' ? '"탈퇴"라고 입력해 주세요.' : pw && !pw.value ? '현재 비밀번호를 입력해 주세요.' : '') }))) return;
    await guard(go, async () => {
      try { await (useGoogle ? P().reauthenticateWithGoogle(u.email || '') : P().reauthenticateWithPassword(pw.value)); }
      catch (e) {
        if (e && (e.code === 'auth/user-mismatch' || e.code === 'auth/wrong-credential')) throw new Error(`가입한 Google 계정(${u.email || ''})으로 인증해 주세요. 다른 계정으로는 탈퇴할 수 없어요.`);
        throw e;
      }
      const token = await P().getIdToken(true); // 방금 인증한 토큰 — 서버가 "최근 5분 안 · 같은 방식으로 인증했는지" 확인해요
      const r = await fetch('/api/account', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ action: 'delete', confirm: '탈퇴' }) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || !j.ok) {
        const m = { reauth_required: '인증 시간이 지났어요. 다시 시도해 주세요.', google_reauth_required: 'Google 계정으로 다시 인증해 주세요.', password_reauth_required: '비밀번호로 다시 인증해 주세요.', admin_account: (j && j.message) || '관리자 계정은 권한을 먼저 풀어야 해요.', server_misconfigured: '지금은 탈퇴를 처리할 수 없어요. 고객지원으로 문의해 주세요.' };
        throw new Error(m[j && j.error] || '탈퇴를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
      try { await P().signOut(); } catch (e) {}
      try { localStorage.removeItem('pal_auth_hint'); } catch (e) {}
      location.replace('/?bye=1');
    });
  });
  return h('section', { class: 'mb-card danger', id: 'danger' }, h('h2', null, ic('trash'), '회원 탈퇴'), h('p', { class: 'sub', text: useGoogle ? 'Google 계정은 비밀번호가 아니라 Google 로그인 창으로 한 번 더 인증해요. 탈퇴하면 계정과 프로필·동의 기록이 바로 삭제돼요. 결제·환불 기록처럼 법령에 따라 보관해야 하는 정보만 정해진 기간 동안 따로 보관해요.' : '탈퇴하면 계정과 프로필·동의 기록이 바로 삭제돼요. 결제·환불 기록처럼 법령에 따라 보관해야 하는 정보만 정해진 기간 동안 따로 보관해요.' }), h('div', { class: 'mb-acts' }, go));
}

let seq = 0;
async function render(u) {
  const my = ++seq;
  if (!u) { root.replaceChildren(Mb.gate('로그인이 필요해요', '내 계정을 보려면 먼저 로그인해 주세요.')); return; }
  root.replaceChildren(h('div', { class: 'mb-spin', role: 'status' }));
  const d = await load(u);
  if (my !== seq) return;
  { const pr = prefsOf(d); applyLocal('theme', pr.theme); applyLocal('motion', pr.motion); applyLocal('fs', pr.fs); }
  const re = () => { render(window.palAuth.currentUser()); };
  const SIDE = [['overview', 'info', '한눈에'], ['profile', 'user', '프로필'], ['settings', 'info', '화면 설정'], ['notify', 'mail', '알림 설정'], ['security', 'shield', '보안'], ['privacy', 'gift', '개인정보 · 혜택'], ['consents', 'check', '동의 내역'], ['danger', 'trash', '회원 탈퇴']];
  const side = h('nav', { class: 'mb-side', 'aria-label': '계정 메뉴' }, SIDE.map((s, i) => h('a', { href: '#' + s[0], class: (i === 0 ? 'on ' : '') + (s[0] === 'danger' ? 'danger' : ''), 'data-k': s[0] }, ic(s[1]), s[2])));
  const main = h('div', { class: 'mb-main' }, overviewCard(u, d), profileCard(u, d, re), settingsCard(u, d), notifyCard(u, d, re), securityCard(u, re), privacyCard(u, d, re), consentCard(u, d), dangerCard(u));
  root.replaceChildren(h('div', { class: 'mb-cols' }, side, main));
  if (window.IntersectionObserver) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) side.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.k === e.target.id)); }), { rootMargin: '-25% 0px -65% 0px' });
    SIDE.forEach((s) => { const el = document.getElementById(s[0]); if (el) io.observe(el); });
  }
  if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(() => t.scrollIntoView(), 50); }
}
Mb.onUser(render);
