// 관리자 > 광고: 웹(PC 홈 양옆)·빨드 AI(전체화면 30초) 광고 켜기/끄기
// 저장 위치: settings/ads { web: bool, bbald: bool, updatedAt, by }  (값이 없으면 켜짐 — js/pal-ads.js 가 읽어요)
export function init(ctx) {
  const { h, $, toast, audit, rtdb } = ctx;
  const { db, ref, get, set } = rtdb;
  const root = $('#ad-root');
  const ITEMS = [
    { key: 'web', title: '웹 사이드 광고', desc: 'PC 홈페이지(ramalok.kr) 화면 양옆에 세로 광고가 떠요. 화면 너비가 1380px 이상일 때만 보여요.' },
    { key: 'bbald', title: '빨드 AI 전체화면 광고', desc: '빨드 AI에 들어올 때 전체화면 광고가 30초 동안 나와요. 같은 탭에서는 한 번만 나와요.' },
  ];
  let cur = { web: true, bbald: true };

  async function load() {
    try { const v = (await get(ref(db, 'settings/ads'))).val() || {}; cur = { web: v.web !== false, bbald: v.bbald !== false }; }
    catch (e) { if (/permission/i.test(String(e && (e.code || e.message)))) toast('광고 설정을 읽을 수 없어요. Firebase 규칙이 아직 배포되지 않았을 수 있어요.', 'err'); }
    render();
  }
  function render() {
    root.textContent = '';
    ITEMS.forEach((it) => {
      const cb = h('input', { type: 'checkbox' }); cb.checked = !!cur[it.key];
      cb.addEventListener('change', async () => {
        const next = cb.checked; cb.disabled = true;
        try {
          const email = (ctx.P && ctx.P.currentUser && ctx.P.currentUser() && ctx.P.currentUser().email) || '';
          await set(ref(db, 'settings/ads'), { web: it.key === 'web' ? next : cur.web, bbald: it.key === 'bbald' ? next : cur.bbald, updatedAt: Date.now(), by: email });
          cur[it.key] = next; if (audit) audit('ads.' + it.key, 'settings/ads/' + it.key, next ? '켬' : '끔');
          toast(it.title + '을(를) ' + (next ? '켰어요' : '껐어요') + '. 방문자 화면에 바로 반영돼요.');
        } catch (e) { cb.checked = !next; toast('저장하지 못했어요: ' + (e.message || e), 'err'); } finally { cb.disabled = false; }
      });
      root.appendChild(h('section', { class: 'bl-card' }, h('h3', { text: it.title }), h('p', { class: 'ac-note', text: it.desc }),
        h('label', { class: 'sw sc-sw' }, cb, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: '노출' })))));
    });
    root.appendChild(h('p', { class: 'ac-note', text: 'AdSense 게시자 ID·광고 단위 ID 는 js/pal-ads.js 에 넣어요 (승인 후). 연결 전에는 운영 화면에 아무것도 보이지 않아요.' }));
  }
  return { show: load };
}
