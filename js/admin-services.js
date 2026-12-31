// 관리자 > 서비스 관리: 서비스별 관리자 화면을 한곳에 모으고, LAGO AI 팝업(settings/lago)을 여기서 고쳐요.
// 저장은 최고관리자만 돼요(database.rules.all.json 의 settings 쓰기 규칙).
const WWW = 'https://www.ramalok.kr';
const LINKS = [
  ['LAGO AI', 'https://lagoai.ramalok.kr/admin'], ['PAL Drive', WWW + '/paldrive/admin'], ['PALbrowser', WWW + '/pal_browser/admin'],
  ['PAL 아카데미', WWW + '/palacademy/admin/'], ['PAL Edu Book', WWW + '/paledubook/admin/'], ['PALMath', WWW + '/palmath/admin/'],
  ['PurpleTalk', WWW + '/purpletalk/admin/'], ['비례식당', WWW + '/birye-sikdang/admin/'], ['도락실', WWW + '/doraksil/admin/'],
  ['폴란드 퀴즈', WWW + '/poland-quiz/admin/'], ['카카오 챗봇', 'https://kakaobot.ramalok.kr/admin']
];

export function init(ctx) {
  const { h, $, toast, audit, rtdb } = ctx;
  const { db, ref, get, set } = rtdb;
  const root = $('#services-root');
  const BASE = { enabled: true, version: 1, frequency: 'daily', title: 'PAL·LAGO 통합 안내', body: 'PAL과 LAGO AI가 하나의 계정으로 통합됐어요.\nPAL 계정으로 로그인하면 두 서비스에서 이어져요.\n2026년 12월 31일부터 개정 약관이 적용돼요.', button: '자세히 보기', url: WWW + '/integration' };

  async function render() {
    let cur = null;
    try { cur = (await get(ref(db, 'settings/lago/popup'))).val(); } catch (e) { toast('LAGO 설정을 읽지 못했어요.', 'err'); }
    const c = Object.assign({}, BASE, cur || {});
    const on = h('input', { type: 'checkbox' }); on.checked = c.enabled !== false;
    const title = h('input', { type: 'text', maxlength: 80 }); title.value = c.title;
    const body = h('textarea', { rows: 5, maxlength: 1000 }); body.value = c.body;
    const btnText = h('input', { type: 'text', maxlength: 30 }); btnText.value = c.button || '';
    const url = h('input', { type: 'text', maxlength: 300 }); url.value = c.url || '';
    const freq = h('select', null, [['daily', '하루 한 번'], ['once', '한 번만'], ['always', '열 때마다']].map(([v, t]) => h('option', { value: v, text: t }))); freq.value = c.frequency;
    const field = (label, el) => h('label', { class: 'fld' }, h('span', { text: label }), el);
    const save = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '팝업 저장' });
    save.addEventListener('click', async () => {
      const link = url.value.trim();
      if (link && !/^(https:\/\/|\/(?!\/))/.test(link)) return toast('버튼 주소는 https:// 또는 / 로 시작해야 해요.', 'err');
      save.disabled = true;
      // version 을 올리면 이미 닫은 사람에게도 다시 보여요
      const next = { enabled: on.checked, version: (Number(c.version) || 0) + 1, frequency: freq.value, title: title.value.trim(), body: body.value.trim(), button: btnText.value.trim(), url: link, updatedAt: Date.now() };
      try { await set(ref(db, 'settings/lago/popup'), next); Object.assign(c, next); if (audit) audit('lago.popup', 'settings/lago/popup', 'LAGO 팝업 저장'); toast('LAGO 팝업을 저장했어요.'); }
      catch (e) { toast('저장하지 못했어요. 최고관리자만 저장할 수 있어요.', 'err'); }
      save.disabled = false;
    });
    let ny = null;
    try { ny = (await get(ref(db, 'settings/newyear'))).val(); } catch (e) {}
    const nySel = h('select', null, [['auto', '자동 (2027-01-01 ~ 02-10)'], ['on', '항상 켜기'], ['off', '끄기']].map(([v, t]) => h('option', { value: v, text: t }))); nySel.value = (ny && ny.mode) || 'auto';
    const nySave = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '새해 꾸미기 저장' });
    nySave.addEventListener('click', async () => {
      try { await set(ref(db, 'settings/newyear'), { mode: nySel.value, updatedAt: Date.now() }); if (audit) audit('site.newyear', 'settings/newyear', nySel.value); toast('새해 꾸미기 설정을 저장했어요.'); }
      catch (e) { toast('저장하지 못했어요. 최고관리자만 저장할 수 있어요.', 'err'); }
    });
    root.textContent = '';
    root.append(
      h('section', { class: 'bl-card' }, h('h3', { text: '새해 꾸미기' }), h('p', { class: 'ac-note', text: '아이콘·로고·홈 인사 띠·불꽃놀이를 한 번에 켜고 꺼요.' }), h('div', { class: 'bl-form' }, field('적용', nySel)), h('div', { class: 'ai-row' }, nySave)),
      h('section', { class: 'bl-card' }, h('h3', { text: 'LAGO AI · 통합 안내 팝업' }),
        h('p', { class: 'ac-note', text: 'lagoai.ramalok.kr 에 뜨는 팝업이에요. 저장하면 새로 여는 화면부터 적용돼요.' }),
        h('div', { class: 'bl-form' }, field('팝업 사용', on), field('제목', title), field('내용 (한 줄이 한 항목)', body), field('버튼 글자 (비우면 버튼 없음)', btnText), field('버튼 주소', url), field('보여 주는 주기', freq)),
        h('div', { class: 'ai-row' }, save)),
      h('section', { class: 'bl-card' }, h('h3', { text: '서비스별 관리자 화면' }),
        h('div', { class: 'ai-row', style: 'flex-wrap:wrap' }, LINKS.map(([name, href]) => h('a', { class: 'btn btn-ghost btn-sm', href, target: '_blank', rel: 'noopener', text: name })))));
  }

  return { show() { render(); } };
}
