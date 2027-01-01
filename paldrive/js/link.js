/* PAL Drive 데스크톱 기기 연결 — 앱이 보여 준 코드를 로그인한 사람이 승인해요 (서버: lib/pal-browser-core.js link-approve). 글자는 textContent 로만 넣어요. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), clean = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const code = clean(new URLSearchParams(location.search).get('code')); let done = false;
  const say = (title, text, ...on) => { $('title').textContent = title; $('text').textContent = text || ''; for (const id of ['codeBox', 'manual', 'login', 'approve', 'cancel', 'openApp']) $(id).hidden = !on.includes(id); };
  const ERR = { code_not_found: '코드가 없거나 시간이 지났어요. 앱에서 다시 로그인을 눌러 주세요.', already_approved: '이미 연결된 코드예요.', guardian_consent_required: '법정대리인 동의가 끝나야 쓸 수 있어요.', user_disabled: '사용할 수 없는 계정이에요.' };
  if (!window.PalSSO) return say('로그인 기능을 불러오지 못했어요', '새로 고침한 뒤 다시 해 주세요.');
  $('login').onclick = () => window.PalSSO.login({ redirect: location.href, service: 'paldrive' });
  $('cancel').onclick = () => { done = true; say('연결하지 않았어요', '이 창을 닫아도 돼요.'); };
  $('manual').onsubmit = (e) => { e.preventDefault(); const c = clean($('codeInput').value); if (c.length === 8) location.search = '?code=' + c; };
  $('approve').onclick = async () => {
    $('approve').disabled = true;
    try {
      const r = await fetch('/api/download', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + await window.PalSSO.getIdToken() }, body: JSON.stringify({ action: 'link-approve', code }) }), b = await r.json().catch(() => ({}));
      done = true; if (!r.ok) return say('연결하지 못했어요', ERR[b.error] || '잠시 뒤 다시 해 주세요.');
      say('연결했어요', '잠시 뒤 앱에서 동기화가 시작돼요. 이 창은 닫아도 돼요.', 'openApp');
    } catch (e) { say('연결하지 못했어요', '인터넷 연결을 확인해 주세요.', 'codeBox', 'approve', 'cancel'); } finally { $('approve').disabled = false; }
  };
  const show = (u) => {
    if (done) return;
    if (!u) return say('로그인이 필요해요', '로그인하면 PAL Drive 앱을 내 계정에 연결할 수 있어요.', 'login');
    const who = u.displayName || u.email || '회원';
    if (code.length !== 8) return say('연결 코드를 입력해 주세요', '앱 화면에 보이는 8자리예요.', 'manual');
    $('code').textContent = code.slice(0, 4) + '-' + code.slice(4); say('이 PC 를 연결할까요?', `${who} 님의 드라이브를 PAL Drive 앱에서 쓰게 돼요.`, 'codeBox', 'approve', 'cancel');
  };
  show(null); window.PalSSO.onChange(show);
})();
