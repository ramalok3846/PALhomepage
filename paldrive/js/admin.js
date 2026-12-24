/* PAL Drive 관리 화면 — 권한 확인은 서버(/api/paldrive 의 policy·setPolicy)가 해요 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  async function api(action, data) {
    const r = await fetch('/api/paldrive', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await window.palAuth.getIdToken()) }, body: JSON.stringify({ ...data, action }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || '처리하지 못했어요.');
    return j;
  }
  const fill = (p, bounds) => {
    for (const k of ['block', 'warn']) $(k).value = p[k].join(' ');
    for (const k of ['warnMB', 'fileMB', 'totalGB']) { $(k).value = p[k]; if (bounds) { $(k).min = bounds[k][0]; $(k).max = bounds[k][1]; } }
  };
  async function start() {
    const ok = window.palAuth || await new Promise((res) => { window.addEventListener('pal-firebase-ready', () => res(true), { once: true }); setTimeout(() => res(!!window.palAuth), 8000); });
    let user = ok && await new Promise((res) => { let d = false; window.palAuth.onAuthStateChanged((u) => { if (!d) { d = true; res(u); } }); setTimeout(() => { if (!d) { d = true; res(null); } }, 6000); });
    if (!user) { $('msg').textContent = '관리자 계정으로 PAL Drive 에 먼저 로그인해 주세요.'; return; }
    try {
      const r = await api('policy');
      fill(r.policy, r.bounds); $('form').hidden = false; $('msg').textContent = '';
      $('vt').textContent = r.virusTotal ? 'VirusTotal 해시 조회: 켜짐' : 'VirusTotal 해시 조회: 꺼짐 (환경변수 VIRUSTOTAL_API_KEY 를 넣으면 켜져요)';
      $('reset').onclick = () => { fill(r.defaults); $('msg').textContent = '기본값을 채웠어요. 저장을 눌러야 적용돼요.'; };
    } catch (e) { $('msg').textContent = e.message; return; }
    $('form').onsubmit = async (e) => {
      e.preventDefault();
      try { const r = await api('setPolicy', { policy: Object.fromEntries(['block', 'warn', 'warnMB', 'fileMB', 'totalGB'].map((k) => [k, $(k).value])) }); fill(r.policy); $('msg').textContent = '저장했어요.'; }
      catch (err) { $('msg').textContent = err.message; }
      window.scrollTo(0, 0);
    };
  }
  start();
})();
