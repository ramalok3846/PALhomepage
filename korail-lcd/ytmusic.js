/* 온라인판 전용: 코레일TV 공식 유튜브 영상의 구간을 배경음악으로 재생합니다(음원 파일을 복제해 올리지 않음).
   new Audio() 처럼 쓸 수 있는 객체를 돌려줍니다. 주소 형식: yt:<영상ID>:<시작초>:<끝초>
   유튜브 약관에 따라 재생하는 동안에는 플레이어가 화면에 보입니다. */
(function () {
  const KTX = 'LONNAfgVs7Q', GEN = 'Z3pXdnq8vV0';   // 코레일TV: KTX 플레이리스트 / 일반열차 플레이리스트
  const seg = (v, a, b) => `yt:${v}:${a}:${b}`;
  const mong = seg(KTX, 0, 221), vibes = seg(KTX, 224, 458), happy = seg(KTX, 464, 787), spring = seg(GEN, 0, 78), moon = seg(GEN, 79, 128), fly = seg(GEN, 130, 183);
  window.WEB_MUSIC = {
    ktx: { wait: mong, start: happy, mid: vibes, term: vibes, after: happy },
    gen: { wait: spring, start: spring, mid: moon, term: fly },
    pk: { 'pk:ktx1': mong, 'pk:ktx2': vibes, 'pk:ktx3': happy, 'pk:ktxall': seg(KTX, 0, 787), 'pk:gen1': spring, 'pk:gen2': moon, 'pk:gen3': fly, 'pk:genall': seg(GEN, 0, 183) }
  };

  let apiReady = null;
  function loadApi() {
    return apiReady || (apiReady = new Promise((ok, no) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); ok(); };
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { apiReady = null; no(new Error('youtube')); }; document.head.append(s);
    }));
  }
  function dock() {
    let d = document.getElementById('ytDock');
    if (!d) { d = document.createElement('div'); d.id = 'ytDock'; d.style.cssText = 'position:fixed;right:10px;bottom:44px;z-index:30;display:flex;gap:8px;align-items:flex-end'; document.body.append(d); }
    return d;
  }

  window.YTMusic = function (src) {
    const [, id, a, b] = src.split(':'), start = +a, end = +b;
    let player = null, box = null, ready = false, want = false, vol = 1, at = start, drop = 0, timer = 0;
    const el = {
      src, readyState: 4, paused: true, onended: null,
      get duration() { return end; },
      get volume() { return vol; },
      set volume(v) { vol = Math.max(0, Math.min(1, +v || 0)); if (ready) player.setVolume(Math.round(vol * 100)); },
      get currentTime() { return ready ? player.getCurrentTime() : at; },
      set currentTime(t) { at = Math.max(start, start + (+t || 0)); if (ready) player.seekTo(at, true); },
      addEventListener(type, fn) { if (type === 'loadedmetadata') setTimeout(fn, 0); },
      removeEventListener() { },
      play() {
        want = true; el.paused = false; clearTimeout(drop);
        if (ready) { player.playVideo(); return Promise.resolve(); }
        if (box) return Promise.resolve();
        return loadApi().then(() => {
          if (!want || box) return;
          box = document.createElement('div'); box.style.cssText = 'width:240px;height:200px;border-radius:12px;overflow:hidden;box-shadow:0 8px 30px #0008;background:#000';
          const host = document.createElement('div'); box.append(host); dock().append(box);
          player = new YT.Player(host, {
            width: 240, height: 200, videoId: id, host: 'https://www.youtube-nocookie.com',
            playerVars: { start: Math.floor(at), end: Math.ceil(end), autoplay: 1, playsinline: 1, rel: 0, controls: 1 },
            events: {
              onReady() { ready = true; player.setVolume(Math.round(vol * 100)); if (at > start) player.seekTo(at, true); if (want) player.playVideo(); },
              onStateChange(e) { if (e.data === 0) { el.paused = true; if (el.onended) el.onended(); el.pause(); } }
            }
          });
          clearInterval(timer); timer = setInterval(() => { if (ready && want && player.getCurrentTime() >= end - 0.3) { el.pause(); if (el.onended) el.onended(); } }, 500);
        });
      },
      pause() {
        want = false; el.paused = true; if (ready) { at = player.getCurrentTime(); player.pauseVideo(); }
        clearTimeout(drop); drop = setTimeout(() => { clearInterval(timer); try { if (player) player.destroy(); } catch (e) { } if (box) box.remove(); player = box = null; ready = false; if (at >= end - 1) at = start; }, 900);
      }
    };
    return el;
  };
})();
