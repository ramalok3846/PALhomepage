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
document.getElementById('mb-hero').replaceWith(Mb.hero('MY ACCOUNT', '내 계정', '프로필, 환경 설정, 알림, 로그인·보안, 개인정보 동의를 한곳에서 관리해요.'));
const P = () => window.palAuth;
const BIRTH_V = '2026-11';

// ---------- 작은 도구 ----------
const guard = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { console.error(e); Mb.toast(Mb.errText(e), 'err'); } finally { btn.disabled = false; } };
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
const PREF_DEF = { theme: 'system', motion: 'on', start: 'home', bio: '', interests: '', nSvc: true, nSec: true, nBill: true, nEvent: false, nTips: false, nDigest: 'off', showBio: true, lang: 'ko' };
const prefsOf = (d) => Object.assign({}, PREF_DEF, (d.profile && d.profile.prefs) || {});
function savePref(u, k, v) { return update(ref(db, `profiles/${u.uid}/prefs`), { [k]: v }); }

function applyLocal(k, v) {
  try {
    if (k === 'theme') {
      if (v === 'light' || v === 'dark') { localStorage.setItem('pal_theme', v); document.documentElement.setAttribute('data-theme', v); }
      else { localStorage.removeItem('pal_theme'); document.documentElement.removeAttribute('data-theme'); }
    }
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

function aboutCard(u, d, rerender) {
  const pr = prefsOf(d), m = msgBox();
  const bio = h('textarea', { rows: 3, maxlength: 120, placeholder: '나를 한 줄로 소개해 보세요. (120자)', 'aria-label': '소개' });
  bio.value = pr.bio || '';
  const it = h('input', { type: 'text', maxlength: 80, placeholder: '예: 수학, 발표 자료, 퀴즈', 'aria-label': '관심 분야', value: pr.interests || '' });
  const save = h('button', { type: 'button', class: 'mb-btn pri sm', text: '저장' });
  save.addEventListener('click', () => guard(save, async () => {
    await update(ref(db, `profiles/${u.uid}/prefs`), { bio: bio.value.trim().slice(0, 120), interests: it.value.trim().slice(0, 80) });
    d.profile.prefs = Object.assign({}, d.profile.prefs, { bio: bio.value.trim(), interests: it.value.trim() }); m.say('저장했어요.', true);
  }));
  return card('about', 'user', '소개 · 관심 분야', '나를 알려 주는 짧은 소개예요. 내가 정한 만큼만 쓰이고, 비워 둬도 괜찮아요.',
    row('한 줄 소개', bio), row('관심 분야', h('div', null, it, h('small', { text: '쉼표로 나눠 적어요. 서비스 추천 문구에 참고해요.' }))),
    sw(u, d, 'showBio', '소개를 프로필에 보이기', '끄면 소개와 관심 분야는 나만 볼 수 있어요.'),
    m, h('div', { class: 'mb-acts' }, save));
}

function settingsCard(u, d) {
  return card('settings', 'info', '화면 · 환경 설정', '이 기기에서 PAL을 쓸 때의 기본 모양이에요. 저장하면 계정에 남아요.',
    sel(u, d, 'theme', '화면 모드', [['system', '기기 설정 따라가기'], ['light', '라이트'], ['dark', '다크']], '바꾸면 바로 적용돼요.'),
    sel(u, d, 'motion', '움직임', [['on', '기본 (부드러운 전환)'], ['off', '줄이기']], '화면 전환·나타나기 효과를 줄여요.'));
}

function notifyCard(u, d) {
  const locked = Mb.minorRestricted(d.minor);
  return card('notify', 'mail', '알림 설정', '받을 메일을 직접 골라요. 로그인·결제 같은 꼭 필요한 안내는 끌 수 없는 항목이에요.',
    h('div', { class: 'mb-gift', style: 'grid-template-columns:auto 1fr;margin-bottom:14px' }, h('div', { class: 'gi' }, ic('lock')), h('div', null, h('b', { text: '필수 안내' }), h('small', { text: '약관 변경, 보안 문제(비밀번호 변경·의심스러운 로그인), 탈퇴 처리 안내는 항상 보내요.' }))),
    sw(u, d, 'nSvc', '서비스 공지 · 점검 안내', '점검, 장애, 서비스 통합 같은 이용에 영향이 있는 소식이에요.'),
    sw(u, d, 'nSec', '새 로그인 알림', '처음 보는 기기에서 로그인하면 알려 줘요.'),
    sw(u, d, 'nBill', '결제 · 영수증 · 크레딧', '결제 완료, 환불, 크레딧 소진·만료 안내예요.'),
    locked ? h('div', { class: 'mb-msg info', text: '만 14세 미만 회원은 이벤트·소식 메일을 받을 수 없어요.' }) : h('div', null,
      sw(u, d, 'nEvent', '이벤트 · 혜택 (선택)', '쿠폰, 이벤트, 기념일 혜택 소식이에요.'),
      sw(u, d, 'nTips', '새 기능 · 사용 팁 (선택)', '새로 나온 서비스와 쓰는 방법을 알려 드려요.'),
      sel(u, d, 'nDigest', '소식 모아 받기', [['off', '바로 받기'], ['week', '주 1회 모아서'], ['month', '월 1회 모아서']], '선택 소식 메일을 한꺼번에 받아요.')));
}

function activityCard(u, d) {
  const md = u.metadata || {}, t = (x) => (x ? Mb.fmtDate(Date.parse(x)) : '-');
  const ids = providers(u);
  const dl = h('button', { type: 'button', class: 'mb-btn', text: '내 정보 내려받기 (JSON)' });
  dl.prepend(ic('send'));
  dl.addEventListener('click', () => guard(dl, async () => {
    const out = { exportedAt: new Date().toISOString(), uid: u.uid, email: u.email || '', displayName: u.displayName || '', emailVerified: !!u.emailVerified, providers: ids, createdAt: md.creationTime || '', lastSignIn: md.lastSignInTime || '',
      profile: Object.assign({}, d.profile, { photo: d.profile.photo ? '(저장된 사진 있음)' : undefined }), consent: d.consent || null };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'pal-my-data.json' }); document.body.appendChild(a); a.click(); a.remove();
    Mb.toast('내 정보를 내려받았어요.');
  }));
  const back = h('button', { type: 'button', class: 'mb-btn', text: '설정 모두 기본으로' });
  back.addEventListener('click', async () => {
    if (!(await Mb.dialog({ title: '설정을 기본으로 되돌릴까요?', text: '화면 · 알림 · 소개 설정이 처음 값으로 돌아가요. 프로필 사진과 동의 내역은 그대로예요.', ok: '되돌리기' }))) return;
    await guard(back, async () => { await remove(ref(db, `profiles/${u.uid}/prefs`)); applyLocal('theme', 'system'); applyLocal('motion', 'on'); Mb.toast('기본 설정으로 되돌렸어요.'); render(window.palAuth.currentUser()); });
  });
  return card('activity', 'clock', '내 활동 · 내 정보', '가입과 로그인 기록, 그리고 내가 맡겨 둔 정보를 확인해요.',
    row('가입일', Mb.fmtDate(md.creationTime ? Date.parse(md.creationTime) : 0)),
    row('마지막 로그인', t(md.lastSignInTime)),
    row('로그인 방식', (ids.length ? ids.map((i) => ({ password: '이메일 · 비밀번호', 'google.com': 'Google' }[i] || i)) : ['이메일 · 비밀번호']).join(' · ')),
    row('이메일 인증', u.emailVerified ? h('span', { class: 'mb-pill ok' }, ic('check'), '인증됨') : h('span', { class: 'mb-pill warn', text: '인증 전' })),
    row('저장된 정보', h('div', null, '이름 · 이메일 · 프로필 사진 · 생일(선택) · 동의 기록 · 설정', h('small', { text: '결제 정보는 이곳에 저장되지 않아요. 요금제와 결제는 내 요금제 · 크레딧에서 봐요.' }))),
    h('div', { class: 'mb-acts', style: 'margin-top:14px' }, dl, back, h('a', { class: 'mb-btn', href: '/billing', text: '내 요금제 · 크레딧' }), h('a', { class: 'mb-btn', href: '/support', text: '문의하기' })));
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
  { const pr = prefsOf(d); applyLocal('theme', pr.theme); applyLocal('motion', pr.motion); }
  const re = () => { render(window.palAuth.currentUser()); };
  const SIDE = [['profile', 'user', '프로필'], ['about', 'user', '소개 · 관심'], ['settings', 'info', '환경 설정'], ['notify', 'mail', '알림 설정'], ['security', 'shield', '보안'], ['privacy', 'gift', '개인정보 · 혜택'], ['consents', 'check', '동의 내역'], ['activity', 'clock', '내 활동 · 정보'], ['danger', 'trash', '회원 탈퇴']];
  const side = h('nav', { class: 'mb-side', 'aria-label': '계정 메뉴' }, SIDE.map((s, i) => h('a', { href: '#' + s[0], class: (i === 0 ? 'on ' : '') + (s[0] === 'danger' ? 'danger' : ''), 'data-k': s[0] }, ic(s[1]), s[2])));
  const main = h('div', { class: 'mb-main' }, profileCard(u, d, re), aboutCard(u, d, re), settingsCard(u, d), notifyCard(u, d), securityCard(u, re), privacyCard(u, d, re), consentCard(u, d), activityCard(u, d), dangerCard(u));
  root.replaceChildren(h('div', { class: 'mb-cols' }, side, main));
  if (window.IntersectionObserver) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) side.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.k === e.target.id)); }), { rootMargin: '-25% 0px -65% 0px' });
    SIDE.forEach((s) => { const el = document.getElementById(s[0]); if (el) io.observe(el); });
  }
  if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(() => t.scrollIntoView(), 50); }
}
Mb.onUser(render);
