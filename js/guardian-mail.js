// 아이 관리(/guardian-mail?c=아이UID) — 가입 동의와 같은 이메일 링크 로그인으로 보호자를 확인하고, 외부 메일 허용을 관리해요.
// 권한 확인은 서버(lib/palmail-guardian.js)가 해요.
const P = window.palAuth;
const $ = (s) => document.querySelector(s);
const childUid = (new URLSearchParams(location.search).get('c') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 128);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const KEY = 'pal_guardian_email';
const HERE = location.origin + '/guardian-mail?c=' + encodeURIComponent(childUid);
const msg = (t, ok) => { const m = $('#gd-msg'); m.textContent = t || ''; m.className = 'au-msg' + (ok === 'info' ? ' info' : ok ? ' ok' : ''); };
const only = (id) => ['#gd-loading', '#gd-email-form', '#gm-manage', '#gd-done'].forEach((s) => { $(s).hidden = s !== id; });
const done = (title, text) => { only('#gd-done'); msg(''); $('#gd-done-title').textContent = title; $('#gd-done-text').textContent = text; };
let version = '', max = 20;
const SWITCHES = ['upload', 'preview', 'download', 'remove', 'shareIn', 'shareOut', 'link'];
const TYPES = ['image', 'video', 'audio', 'doc', 'archive', 'program'];
const driveData = () => ({ mode: $('#dr-mode').value, ...Object.fromEntries(SWITCHES.map((k) => [k, $('#dr-' + k).checked])), types: Object.fromEntries(TYPES.map((k) => [k, $('#dr-t-' + k).checked])), friends: $('#dr-friends').value, totalGB: Number($('#dr-totalGB').value) || 0, fileMB: Number($('#dr-fileMB').value) || 0 });
const needsAgree = () => { const d = driveData(); return $('#gm-on').checked || d.mode === 'allow' || (d.mode === 'partial' && (d.shareIn || d.shareOut || d.link)); };
const sync = () => { $('#dr-detail').hidden = $('#dr-mode').value !== 'partial'; $('#gm-agree').hidden = !needsAgree(); };

async function api(data) {
  const r = await fetch('/api/palmail', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await P.getIdToken(true)) }, body: JSON.stringify({ ...data, child: childUid }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.message || '처리하지 못했어요. 잠시 후 다시 해 주세요.'), { code: j.error });
  return j;
}

function row(x) {
  const d = document.createElement('div'); d.className = 'au-row';
  const label = document.createElement('input'), addr = document.createElement('input'), del = document.createElement('button');
  label.placeholder = '이름 (예: 엄마)'; label.maxLength = 20; label.value = x.label || ''; label.setAttribute('aria-label', '이름');
  addr.type = 'email'; addr.placeholder = '메일 주소'; addr.value = x.address || ''; addr.setAttribute('aria-label', '허용할 메일 주소');
  del.type = 'button'; del.className = 'au-btn danger'; del.textContent = '삭제'; del.onclick = () => d.remove();
  d.append(label, addr, del); d.data = () => ({ label: label.value.trim(), address: addr.value.trim() });
  return d;
}

function show(r) {
  version = r.version; max = r.max; only('#gm-manage');
  const kv = $('#gm-summary'); kv.textContent = '';
  [['아이', r.child.id || '(아이디 없음)'], ['외부 메일', r.external ? '허용' : '거부']].forEach(([k, v]) => { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; kv.append(dt, dd); });
  $('#gm-on').checked = r.external;
  $('#gm-list').replaceChildren(...r.allow.map(row));
  $('#gm-c').checked = false;
  const d = r.drive;
  $('#dr-mode').value = d.mode; SWITCHES.forEach((k) => { $('#dr-' + k).checked = d[k]; }); TYPES.forEach((k) => { $('#dr-t-' + k).checked = d.types[k]; });
  $('#dr-friends').value = d.friends.join(', '); $('#dr-totalGB').value = d.totalGB; $('#dr-fileMB').value = d.fileMB;
  $('#gm-manage').onchange = sync; sync();
}

async function load() {
  only('#gd-loading');
  try { show(await api({ action: 'guardianGet' })); }
  catch (e) {
    if (e.code === 'not_guardian' || e.code === 'reauth_required') { await P.signOut().catch(() => {}); only('#gd-email-form'); return msg(e.message); }
    done('관리할 수 없어요', e.message);
  }
}

$('#gm-add').onclick = () => { if ($('#gm-list').children.length < max) { $('#gm-list').append(row({})); $('#gm-list').lastChild.querySelector('input').focus(); } };
$('#gm-save').onclick = async () => {
  const on = $('#gm-on').checked, allow = [...$('#gm-list').children].map((r) => r.data()).filter((x) => x.address);
  if (needsAgree() && !$('#gm-c').checked) return msg('동의 칸을 확인해 주세요.');
  if (on && !allow.length && !confirm('허용 주소가 없으면 외부 메일을 주고받을 수 없어요. 그래도 저장할까요?')) return;
  $('#gm-save').disabled = true;
  try { show(await api({ action: 'guardianSet', external: on, drive: driveData(), agree: needsAgree(), version, name: $('#gm-name').value, allow })); msg('저장했어요.', true); }
  catch (e) { msg(e.message); }
  $('#gm-save').disabled = false;
};
$('#gm-out').onclick = async () => { await P.signOut().catch(() => {}); done('끝났어요', '다시 관리하려면 이 주소에서 이메일 확인을 한 번 더 해 주세요.'); };

async function signInWithLink(email) {
  only('#gd-loading'); msg('');
  try {
    await P.signInWithEmailLink(email, location.href);
    try { history.replaceState(null, '', HERE); localStorage.removeItem(KEY); } catch (e) {}
    await load();
  } catch (e) { console.error(e); only('#gd-email-form'); msg('링크를 확인하지 못했어요. 보호자 이메일을 적고 새 링크를 받아 주세요.'); }
}

(function start() {
  if (!childUid) return done('잘못된 링크예요', '아이의 PAL Mail 설정에서 보낸 링크를 열어 주세요.');
  $('#gd-email-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#gd-email').value.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return msg('이메일 형식이 올바르지 않아요.');
    if (P.isEmailLink(location.href)) return signInWithLink(email);
    try { await P.sendEmailLink(email, HERE); try { localStorage.setItem(KEY, email); } catch (x) {} msg('확인 메일을 보냈어요. 메일의 링크를 열어 주세요.', true); }
    catch (x) { console.error(x); msg('메일을 보내지 못했어요. 잠시 후 다시 해 주세요.'); }
  });
  if (P.isEmailLink(location.href)) {
    let saved = ''; try { saved = localStorage.getItem(KEY) || ''; } catch (e) {}
    if (EMAIL_RE.test(saved)) signInWithLink(saved); else only('#gd-email-form');
  } else {
    // 방금 가입 동의를 마친 경우에는 로그인돼 있어요
    let asked = false;
    P.onAuthStateChanged((u) => { if (asked) return; asked = true; if (u) load(); else only('#gd-email-form'); });
  }
})();
