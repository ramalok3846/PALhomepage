// 관리자 > 광고: 웹(PC 홈 양옆)·빨드 AI(전체화면 30초) 광고 켜기/끄기
// 저장 위치: settings/ads { web: bool, bbald: bool, updatedAt, by }  (값이 없으면 켜짐 — js/pal-ads.js 가 읽어요)
export function init(ctx) {
  const { h, $, toast, audit, rtdb } = ctx;
  const { db, ref, get, set } = rtdb;
  const root = $('#ad-root');
  const ITEMS = [
    { key: 'web', title: '웹 사이드 광고', desc: 'PC 홈페이지(ramalok.kr) 화면 양옆에 세로 광고가 떠요. 화면 너비가 1380px 이상일 때만 보여요.' },
    { key: 'bbald', title: '빨드 AI 전체화면 광고', desc: '대화를 정해진 횟수만큼 할 때마다 전체화면 광고가 30초 동안 나와요. 처음 들어올 때는 나오지 않아요. 로그인 여부와 관계없이 같아요.' },
    { key: 'hideMinor', title: '만 14세 미만 회원에게는 광고 숨기기', label: '숨기기', desc: '켜면 로그인한 회원이 만 14세 미만(아동 기록 기준)일 때 웹·빨드 AI 광고를 보여주지 않아요. 로그인하지 않은 방문자는 나이를 알 수 없어서 광고가 나와요. 끄면 아동 회원에게도 광고가 나와요.' },
  ];
  let cur = { web: true, bbald: true, bbaldEvery: 3, hideMinor: true };

  async function save(patch) {
    const email = (ctx.P && ctx.P.currentUser && ctx.P.currentUser() && ctx.P.currentUser().email) || '';
    const next = Object.assign({}, cur, patch);
    await set(ref(db, 'settings/ads'), { web: next.web, bbald: next.bbald, bbaldEvery: next.bbaldEvery, hideMinor: next.hideMinor, updatedAt: Date.now(), by: email });
    cur = next;
  }

  async function load() {
    try { const v = (await get(ref(db, 'settings/ads'))).val() || {}; cur = { web: v.web !== false, bbald: v.bbald !== false, bbaldEvery: Math.min(50, Math.max(1, Math.floor(Number(v.bbaldEvery)) || 3)), hideMinor: v.hideMinor !== false }; }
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
          await save({ [it.key]: next });
          if (audit) audit('ads.' + it.key, 'settings/ads/' + it.key, next ? '켬' : '끔');
          toast(it.title + '을(를) ' + (next ? '켰어요' : '껐어요') + '. 방문자 화면에 바로 반영돼요.');
        } catch (e) { cb.checked = !next; toast('저장하지 못했어요: ' + (e.message || e), 'err'); } finally { cb.disabled = false; }
      });
      root.appendChild(h('section', { class: 'bl-card' }, h('h3', { text: it.title }), h('p', { class: 'ac-note', text: it.desc }),
        h('label', { class: 'sw sc-sw' }, cb, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: it.label || '노출' })))));
    });
    const num = h('input', { type: 'number', min: 1, max: 50, 'aria-label': '광고가 나오는 대화 횟수' }); num.value = String(cur.bbaldEvery);
    const chips = h('div', { class: 'sc-chips' });
    const paint = () => { chips.textContent = ''; [2, 3, 4, 5, 10].forEach((m) => { const b = h('button', { type: 'button', class: 'sc-chip' + (cur.bbaldEvery === m ? ' on' : ''), text: m + '번' }); b.addEventListener('click', () => apply(m)); chips.appendChild(b); }); };
    const apply = async (m) => {
      const n = Math.floor(Number(m)); if (!(n >= 1 && n <= 50)) return toast('1~50 사이로 적어 주세요.', 'err');
      try { await save({ bbaldEvery: n }); num.value = String(n); paint(); if (audit) audit('ads.bbald', 'settings/ads/bbaldEvery', n + '번마다'); toast('빨드 AI 광고를 대화 ' + n + '번마다 보이게 저장했어요.'); } catch (e) { toast('저장하지 못했어요: ' + (e.message || e), 'err'); }
    };
    paint();
    const sv = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '저장' }); sv.addEventListener('click', () => apply(num.value));
    root.appendChild(h('section', { class: 'bl-card' }, h('h3', { text: '빨드 AI 광고 주기' }),
      h('p', { class: 'ac-note', text: '대화를 몇 번 할 때마다 광고를 보여줄지 정해요. 예: 3번이면 3번째, 6번째, 9번째 대화가 끝난 뒤에 나와요. 처음 들어올 때는 나오지 않아요. 같은 탭을 새로고침하면 횟수는 이어서 세요.' }),
      h('div', { class: 'sc-time' }, chips, h('label', { class: 'sc-num' }, num, h('span', { text: '번마다 (1~50)' })), sv)));
    root.appendChild(h('p', { class: 'ac-note', text: 'AdSense 게시자 ID·광고 단위 ID 는 js/pal-ads.js 에 넣어요 (승인 후). 연결 전에는 운영 화면에 아무것도 보이지 않아요.' }));
  }
  return { show: load };
}
