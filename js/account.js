// 내 계정: 프로필(사진·이름) · 이메일 · 비밀번호 · 개인정보·혜택(생일 등록, 선택 동의) · 동의 내역 · 회원 탈퇴
// 저장 위치: Firebase Auth(이름·이메일·비밀번호) / profiles/{uid}(사진·생일: 본인만 읽고 씀) / users/{uid}/consent(동의 기록)
import { app } from '/js/firebase-init.js?v=20261104d';
import { getDatabase, ref, get, set, update, remove } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const Mb = window.Mb, { h, ic } = Mb;
const db = getDatabase(app);
const root = document.getElementById('mb-root');
document.getElementById('mb-yr').textContent = new Date().getFullYear();
Mb.shell('account');
document.getElementById('mb-hero').replaceWith(Mb.hero('MY ACCOUNT', '내 계정', '프로필과 로그인 정보, 개인정보 동의를 한곳에서 관리해요.'));
const P = () => window.palAuth;
const BIRTH_V = '2026-11';

// ---------- 작은 도구 ----------
const guard = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { console.error(e); Mb.toast(Mb.errText(e), 'err'); } finally { btn.disabled = false; } };
const msgBox = () => { const m = h('div', { class: 'mb-msg', role: 'alert' }); m.say = (t, ok) => { m.textContent = t || ''; m.className = 'mb-msg' + (ok === 'info' ? ' info' : ok ? ' ok' : ''); }; return m; };
const providers = (u) => (u.providerData || []).map((p) => p.providerId);
const row = (k, v, action) => h('div', { class: 'mb-row' }, h('div', { class: 'k', text: k }), h('div', { class: 'v' }, v), h('div', null, action || null));
const card = (id, icon, title, sub, ...kids) => h('section', { class: 'mb-card', id }, h('h2', null, ic(icon), title), sub ? h('p', { class: 'sub', text: sub }) : null, ...kids);

// ---------- 사진: 192px 정사각으로 줄여 profiles/{uid}/photo 에 저장 ----------
function resizePhoto(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return reject(new Error('PNG · JPG · WEBP 이미지만 올릴 수 있어요.'));
    if (file.size > 8 * 1024 * 1024) return reject(new Error('8MB 이하 이미지만 올릴 수 있어요.'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const S = 192, c = document.createElement('canvas'); c.width = c.height = S;
      const k = Math.max(S / img.width, S / img.height), w = img.width * k, hh = img.height * k;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); x.drawImage(img, (S - w) / 2, (S - hh) / 2, w, hh);
      let q = 0.86, out = c.toDataURL('image/jpeg', q);
      while (out.length > 38000 && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      out.length > 38000 ? reject(new Error('사진을 더 줄이지 못했어요. 다른 사진을 써 주세요.')) : resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지를 읽지 못했어요.')); };
    img.src = url;
  });
}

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
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, 'aria-label': '프로필 사진 고르기' });
  const up = h('button', { type: 'button', class: 'mb-btn', onclick: () => file.click() }, ic('camera'), '사진 바꾸기');
  const rm = h('button', { type: 'button', class: 'mb-btn', disabled: !d.profile.photo, onclick: () => guard(rm, async () => { await remove(ref(db, `profiles/${u.uid}/photo`)); Mb.setPhotoCache(u.uid, ''); Mb.toast('사진을 지웠어요.'); rerender(); }) }, '사진 지우기');
  file.addEventListener('change', () => guard(up, async () => {
    const f = file.files && file.files[0]; if (!f) return;
    const data = await resizePhoto(f);
    await set(ref(db, `profiles/${u.uid}/photo`), data); Mb.setPhotoCache(u.uid, data); Mb.toast('프로필 사진을 바꿨어요.'); rerender();
  }).catch(() => {}));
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
    h('div', { style: 'display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-bottom:6px' }, Mb.avatar(u, true), h('div', null, h('b', { text: u.displayName || '(이름 없음)' }), h('div', { class: 'sub', style: 'margin:2px 0 10px;color:var(--muted);font-size:.86rem', text: u.email || '' }), h('div', { class: 'mb-acts', style: 'margin:0' }, up, rm)), file),
    photoMsg,
    row('이름', h('div', null, name, nameMsg), saveName),
    row('이메일', h('div', null, u.email || '-', h('small', null, !hasPw && ids.length ? 'Google 계정 이메일은 Google에서 바꿀 수 있어요.' : (u.emailVerified ? '인증된 이메일이에요.' : '아직 인증 전이에요. 아래 보안에서 인증 메일을 다시 받을 수 있어요.'))), changeEmail),
    row('로그인 방식', (ids.length ? ids.map((i) => L[i] || i) : ['이메일 · 비밀번호']).join(' · ')),
    row('가입일', Mb.fmtDate(u.metadata && u.metadata.creationTime ? Date.parse(u.metadata.creationTime) : 0)));
}

function securityCard(u) {
  const ids = providers(u), hasPw = !ids.length || ids.includes('password');
  const msg = msgBox();
  const kids = [];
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
  } else kids.push(row('비밀번호', h('div', null, 'Google 계정으로 로그인 중이에요.', h('small', null, '비밀번호와 보안 설정은 Google 계정에서 관리해요.'))));
  const out = h('button', { type: 'button', class: 'mb-btn sm', onclick: async () => { await P().signOut(); Mb.toast('로그아웃했어요.'); } }, ic('logout'), '로그아웃');
  kids.push(row('이 기기', h('div', null, '지금 이 브라우저에서 로그인돼 있어요.', h('small', null, '활동이 없으면 정해진 시간 뒤 자동으로 로그아웃돼요.')), out));
  return card('security', 'shield', '보안', '로그인 정보를 안전하게 관리해요.', ...kids, msg);
}

function privacyCard(u, d, rerender) {
  const consent = d.consent || {}, bday = d.profile.birthday;
  const locked = !!d.minor; // 만 14세 미만은 선택 수집·마케팅을 하지 않아요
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

function dangerCard(u) {
  const ids = providers(u), hasPw = !ids.length || ids.includes('password');
  const go = h('button', { type: 'button', class: 'mb-btn danger', text: '회원 탈퇴' }, );
  go.prepend(ic('trash'));
  go.addEventListener('click', async () => {
    const word = h('input', { type: 'text', placeholder: '탈퇴', autocomplete: 'off', 'aria-label': '확인 문구' });
    const pw = hasPw ? h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': '현재 비밀번호', placeholder: '현재 비밀번호' }) : null;
    const body = h('div', null, h('label', { class: 'mb-f' }, h('span', { text: '확인을 위해 "탈퇴"를 입력해 주세요' }), word), pw ? h('label', { class: 'mb-f' }, h('span', { text: '현재 비밀번호' }), pw) : h('p', { class: 'mb-msg info', text: '탈퇴하기를 누르면 Google 계정으로 한 번 더 확인해요.' }));
    if (!(await Mb.dialog({ title: '정말 탈퇴할까요?', text: '계정과 저장된 정보가 삭제되고 되돌릴 수 없어요. 같은 이메일로 다시 가입은 할 수 있어요.', body, ok: '탈퇴하기', danger: true, validate: () => (word.value.trim() !== '탈퇴' ? '"탈퇴"라고 입력해 주세요.' : pw && !pw.value ? '현재 비밀번호를 입력해 주세요.' : '') }))) return;
    await guard(go, async () => {
      const uid = u.uid;
      // 1) 다시 인증 → 2) 내 DB 기록 정리 → 3) 계정 삭제 (인증이 실패하면 아무것도 지우지 않아요)
      await (pw ? P().reauthenticateWithPassword(pw.value) : P().reauthenticateWithGoogle());
      await Promise.all(['users/' + uid, 'profiles/' + uid, 'pal_canva/meta/' + uid, 'pal_canva/data/' + uid, 'pal_canva/billing/' + uid].map((p) => set(ref(db, p), null).catch(() => {})));
      await P().deleteCurrentUser();
      Mb.setPhotoCache(uid, ''); try { localStorage.removeItem('pal_auth_hint'); } catch (e) {}
      location.replace('/?bye=1');
    });
  });
  return h('section', { class: 'mb-card danger', id: 'danger' }, h('h2', null, ic('trash'), '회원 탈퇴'), h('p', { class: 'sub', text: '탈퇴하면 계정과 프로필·동의 기록이 지워져요. 결제·환불 기록처럼 법령에 따라 보관해야 하는 정보는 정해진 기간 동안만 따로 보관해요.' }), h('div', { class: 'mb-acts' }, go));
}

let seq = 0;
async function render(u) {
  const my = ++seq;
  if (!u) { root.replaceChildren(Mb.gate('로그인이 필요해요', '내 계정을 보려면 먼저 로그인해 주세요.')); return; }
  root.replaceChildren(h('div', { class: 'mb-spin', role: 'status' }));
  const d = await load(u);
  if (my !== seq) return;
  const re = () => { render(window.palAuth.currentUser()); };
  const SIDE = [['profile', 'user', '프로필'], ['security', 'shield', '보안'], ['privacy', 'gift', '개인정보 · 혜택'], ['consents', 'check', '동의 내역'], ['danger', 'trash', '회원 탈퇴']];
  const side = h('nav', { class: 'mb-side', 'aria-label': '계정 메뉴' }, SIDE.map((s, i) => h('a', { href: '#' + s[0], class: (i === 0 ? 'on ' : '') + (s[0] === 'danger' ? 'danger' : ''), 'data-k': s[0] }, ic(s[1]), s[2])));
  const main = h('div', { class: 'mb-main' }, profileCard(u, d, re), securityCard(u), privacyCard(u, d, re), consentCard(u, d), dangerCard(u));
  root.replaceChildren(h('div', { class: 'mb-cols' }, side, main));
  if (window.IntersectionObserver) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) side.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.k === e.target.id)); }), { rootMargin: '-25% 0px -65% 0px' });
    SIDE.forEach((s) => { const el = document.getElementById(s[0]); if (el) io.observe(el); });
  }
  if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(() => t.scrollIntoView(), 50); }
}
Mb.onUser(render);
