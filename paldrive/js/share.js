/* 공유 링크 화면: 주소의 # 뒤 토큰으로 로그인 없이 열어요 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => (n < 1048576 ? Math.ceil(n / 1024) + 'KB' : (n / 1048576).toFixed(1) + 'MB');
  async function start() {
    let j = {}, ok = false;
    const ask = async (ack) => {
    try {
      const r = await fetch('/api/paldrive', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'open', token: location.hash.slice(1), ack }) });
      ok = r.ok; j = await r.json().catch(() => ({}));
    } catch (e) { ok = false; j = { message: '인터넷 연결을 확인해 주세요.' }; }
    };
    await ask(false);
    if (!ok) { $('name').textContent = j.message || '열지 못했어요.'; return; }
    $('name').textContent = j.name;
    $('info').textContent = `${fmt(j.size)} · ${new Date(j.until).toLocaleDateString('ko-KR')}까지 · 모르는 사람이 보낸 파일은 열기 전에 확인하세요.`;
    if (j.url) $('dl').href = j.url;
    else { // 주의가 필요한 파일: 이유를 보여 주고, 누르면 그때 링크를 받아요
      $('warn').replaceChildren(...j.warn.map((w) => { const li = document.createElement('li'); li.textContent = w; return li; }));
      $('warn').hidden = false; $('dl').textContent = '무시하고 내려받기'; $('dl').href = '#';
      $('dl').onclick = async (e) => {
        e.preventDefault(); $('dl').onclick = null; await ask(true);
        if (!ok || !j.url) { $('info').textContent = j.message || '받지 못했어요. 새로고침해 주세요.'; return; }
        $('dl').href = j.url; $('dl').textContent = '내려받기'; $('dl').click();
      };
    }
    $('dl').hidden = false;
    if (j.view) { $('box').hidden = false; await window.PalDriveView($('box'), { ...j.view, name: j.name, size: j.size }); }
  }
  window.addEventListener('hashchange', () => { if (location.hash.length > 1) location.reload(); });
  start();
})();
