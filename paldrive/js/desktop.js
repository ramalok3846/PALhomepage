/* PAL Drive 데스크톱 받기 — 로그인한 회원에게 /api/download 가 짧은 링크를 줘요 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), FILE = 'PALDriveSetup.exe', get = $('get'); let user = null, ready = null;
  const paint = () => { get.disabled = ready === false; get.textContent = ready === false ? '파일을 준비하고 있어요' : user ? 'Windows 용 받기' : '로그인하고 받기'; };
  get.onclick = async () => {
    if (!user) return window.PalSSO.login({ redirect: location.href, service: 'paldrive' });
    get.disabled = true; $('msg').textContent = '';
    try {
      const r = await fetch('/api/download?file=' + FILE, { headers: { authorization: 'Bearer ' + await window.PalSSO.getIdToken() } }), b = await r.json();
      if (!r.ok) throw new Error(b.message || '지금은 받을 수 없어요. 잠시 뒤 다시 해 주세요.');
      const a = document.createElement('a'); a.href = b.url; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); $('msg').textContent = '받기 시작했어요. 받은 파일을 열면 설치돼요.';
    } catch (e) { $('msg').textContent = e.message; } finally { paint(); }
  };
  if (window.PalSSO) window.PalSSO.onChange((u) => { user = u; paint(); }); paint();
  fetch('/api/download?status=paldrive').then((r) => r.json()).then((b) => { const f = b.files && b.files[FILE]; if (!f) return; ready = f.ready; if (f.ready && f.size) $('info').textContent += ` · ${(f.size / 1048576).toFixed(1)}MB`; paint(); }).catch(() => {});
})();
