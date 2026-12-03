/* 온라인판: 서비스 워커 등록과 '앱 설치' 버튼 */
(function () {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }).catch(() => { });
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let prompt = null;
  const button = () => document.getElementById('installBtn');
  const show = () => { const b = button(); if (b) b.hidden = !prompt || !!standalone; };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; show(); });
  addEventListener('appinstalled', () => { prompt = null; show(); });
  addEventListener('DOMContentLoaded', () => {
    const b = button(); if (!b) return;
    b.addEventListener('click', async ev => { ev.stopPropagation(); if (!prompt) return; const p = prompt; prompt = null; p.prompt(); await p.userChoice.catch(() => { }); show(); });
    show();
  });
})();
