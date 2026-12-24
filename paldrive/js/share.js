/* 공유 링크 화면: 주소의 # 뒤 토큰으로 로그인 없이 열어요 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => (n < 1048576 ? Math.ceil(n / 1024) + 'KB' : (n / 1048576).toFixed(1) + 'MB');
  async function start() {
    let j = {}, ok = false;
    try {
      const r = await fetch('/api/paldrive', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'open', token: location.hash.slice(1) }) });
      ok = r.ok; j = await r.json().catch(() => ({}));
    } catch (e) { j = { message: '인터넷 연결을 확인해 주세요.' }; }
    if (!ok) { $('name').textContent = j.message || '열지 못했어요.'; return; }
    $('name').textContent = j.name;
    $('info').textContent = `${fmt(j.size)} · ${new Date(j.until).toLocaleDateString('ko-KR')}까지 · 모르는 사람이 보낸 파일은 열기 전에 확인하세요.`;
    $('dl').href = j.url; $('dl').hidden = false;
    if (j.view) { $('box').hidden = false; await window.PalDriveView($('box'), { ...j.view, name: j.name, size: j.size }); }
  }
  window.addEventListener('hashchange', () => location.reload());
  start();
})();
