// 법정대리인(보호자) 동의 페이지 — 만 14세 미만 아동이 가입하면 보호자 이메일로 이 페이지의 링크(/guardian?c=아동UID)를 보내요.
// 1) 보호자가 메일의 링크를 열면 Firebase 이메일 링크 로그인으로 "그 이메일의 주인"임을 확인하고
// 2) 아동의 가입 요청(minors/{uid})을 보여준 뒤 동의 여부를 받아 기록해요. (규칙: 보호자 이메일로 확인된 사람만 status 를 바꿀 수 있어요)
import { app } from '/js/firebase-init.js?v=20261214b';
import { getDatabase, ref, get, update } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const P = window.palAuth;
const db = getDatabase(app);
const $ = (s) => document.querySelector(s);
const q = new URLSearchParams(location.search);
const childUid = (q.get('c') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 128);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KEY = 'pal_guardian_email';
const msg = (t, ok) => { const m = $('#gd-msg'); m.textContent = t || ''; m.className = 'au-msg' + (ok === 'info' ? ' info' : ok ? ' ok' : ''); };
const only = (id) => ['#gd-loading', '#gd-email-form', '#gd-consent', '#gd-done'].forEach((s) => { $(s).hidden = s !== id; });
const errText = (e) => ({
  'auth/invalid-action-code': '링크가 만료됐거나 이미 사용됐어요. 아동 계정의 "동의 요청 다시 보내기"로 새 메일을 받아 주세요.',
  'auth/expired-action-code': '링크가 만료됐어요. 아동 계정의 "동의 요청 다시 보내기"로 새 메일을 받아 주세요.',
  'auth/invalid-email': '이메일이 링크를 받은 주소와 달라요. 동의 요청 메일을 받은 이메일을 입력해 주세요.',
  'auth/network-request-failed': '네트워크 연결을 확인해 주세요.',
  'auth/too-many-requests': '시도가 너무 많아요. 잠시 후 다시 해 주세요.',
  'auth/user-disabled': '사용이 중지된 계정이에요. 고객지원으로 문의해 주세요.',
}[e && e.code] || '확인하지 못했어요. 잠시 후 다시 시도해 주세요.' + (e && e.code ? ` (${e.code})` : ''));
const isDenied = (e) => /permission|PERMISSION_DENIED/i.test(String((e && (e.code || e.message)) || ''));

function finish(title, text) {
  only('#gd-done'); msg('');
  $('#gd-h1').textContent = '법정대리인 동의'; $('#gd-sub').textContent = '';
  $('#gd-done-title').textContent = title; $('#gd-done-text').textContent = text;
  try { localStorage.removeItem(KEY); } catch (e) {}
  P.signOut().catch(() => {}); // 보호자 확인용 로그인은 끝나면 바로 풀어요
}

async function loadConsent() {
  only('#gd-loading');
  let rec = null;
  try { rec = (await get(ref(db, `minors/${childUid}`))).val(); }
  catch (e) {
    if (isDenied(e)) { only('#gd-email-form'); return msg('이 이메일로는 확인할 수 없어요. 동의 요청 메일을 받은 보호자 이메일로 다시 확인해 주세요.'); }
    return msg('불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  if (!rec) return finish('요청을 찾을 수 없어요', '이미 철회됐거나 없는 요청이에요. 문의는 고객지원으로 해 주세요.');
  if (rec.status !== 'pending') {
    return finish(rec.status === 'approved' ? '이미 동의가 완료됐어요' : '이미 처리된 요청이에요', rec.status === 'approved' ? '아동 계정으로 로그인해서 서비스를 이용할 수 있어요.' : '동의하지 않는 것으로 처리된 요청이에요. 다시 가입하려면 아동 계정에서 새로 요청해야 해요.');
  }
  only('#gd-consent');
  const kv = $('#gd-summary'); kv.textContent = '';
  const add = (k, v) => { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; kv.append(dt, dd); };
  add('요청', 'PAL 계정 가입 (만 14세 미만)');
  add('아동 출생연도', (rec.birth || '').slice(0, 4) + '년');
  add('보호자', `${rec.guardian.name} (${rec.guardian.relation === 'guardian' ? '법정대리인' : '부 또는 모'})`);
  add('요청 일시', new Date(rec.requestedAt || Date.now()).toLocaleString('ko-KR'));
  $('#gd-name').value = '';
  const sync = () => { $('#gd-approve').disabled = !($('#gd-c1').checked && $('#gd-c2').checked && $('#gd-name').value.trim().length >= 2); };
  ['#gd-c1', '#gd-c2'].forEach((s) => $(s).addEventListener('change', sync)); $('#gd-name').addEventListener('input', sync); sync();
  $('#gd-approve').onclick = async () => {
    $('#gd-approve').disabled = true; msg('');
    try {
      await update(ref(db, `minors/${childUid}`), { status: 'approved', approvedAt: Date.now(), approvedName: $('#gd-name').value.trim(), method: 'email-link' });
      if ($('#gd-mail').checked) { try { localStorage.removeItem(KEY); } catch (e) {} location.href = '/guardian-mail?c=' + encodeURIComponent(childUid); return; } // 로그인 상태로 넘어가요
      finish('동의가 완료됐어요', '아동이 로그인해서 서비스를 이용할 수 있어요. 동의는 언제든 고객지원으로 철회를 요청할 수 있어요.');
    } catch (e) { console.error(e); msg('동의를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.'); sync(); }
  };
  $('#gd-reject').onclick = async () => {
    if (!confirm('동의하지 않으면 아동 계정은 이용할 수 없게 돼요. 계속할까요?')) return;
    try {
      await update(ref(db, `minors/${childUid}`), { status: 'rejected', approvedAt: Date.now(), method: 'email-link' });
      finish('동의하지 않는 것으로 처리했어요', '아동 계정은 이용할 수 없어요. 마음이 바뀌면 아동이 새로 가입 요청을 보내야 해요.');
    } catch (e) { console.error(e); msg('처리하지 못했어요. 잠시 후 다시 시도해 주세요.'); }
  };
}

async function signInWithLink(email) {
  only('#gd-loading'); msg('');
  try {
    await P.signInWithEmailLink(email, location.href);
    try { history.replaceState(null, '', '/guardian?c=' + encodeURIComponent(childUid)); } catch (e) {}
    await loadConsent();
  } catch (e) { console.error(e); only('#gd-email-form'); msg(errText(e)); }
}

(function start() {
  if (!childUid) { only('#gd-done'); $('#gd-done-title').textContent = '잘못된 링크예요'; $('#gd-done-text').textContent = '받은 메일의 링크를 그대로 열어 주세요.'; return; }
  $('#gd-email-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = $('#gd-email').value.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return msg('이메일 형식이 올바르지 않아요.');
    if (P.isEmailLink(location.href)) signInWithLink(email); else loadConsent();
  });
  if (P.isEmailLink(location.href)) {
    let saved = ''; try { saved = localStorage.getItem(KEY) || ''; } catch (e) {}
    if (saved && EMAIL_RE.test(saved)) signInWithLink(saved); else { only('#gd-email-form'); }
  } else {
    // 이미 확인된 상태로 다시 연 경우
    P.onAuthStateChanged((u) => { if (u) loadConsent(); else { only('#gd-email-form'); msg('메일로 받은 링크를 열어 주세요. 링크를 열면 본인 확인이 시작돼요.', 'info'); } });
  }
})();
