// 관리자 > PAL 아카데미 · AI: Gemini API 키·모델·하루 사용 한도 설정 (최고관리자 전용)
// 키는 서버(/api/academy-ai)가 secrets/gemini 에 저장해요 — 브라우저·규칙으로는 아무도 읽을 수 없어요(.read false).
export function init(ctx) {
  const { h, $, toast, P } = ctx;
  const root = $('#aca-root');

  async function api(action, payload) {
    const token = await P.getIdToken(false);
    let r;
    try { r = await fetch('/api/academy-ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ action, ...(payload || {}) }) }); }
    catch (e) { throw new Error('서버에 연결하지 못했어요.'); }
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j || j.ok !== true) {
      if (r.status === 404 && !j) throw new Error('AI API(/api/academy-ai)를 찾을 수 없어요. 배포된 주소에서 열어 주세요.');
      if (j && j.error === 'server_misconfigured') throw new Error('서버 설정이 아직이에요. Firebase 환경변수(FIREBASE_PROJECT_ID 등)를 넣어 주세요.');
      throw new Error((j && j.message) || ('요청에 실패했어요 (' + ((j && j.error) || r.status) + ')'));
    }
    return j;
  }
  const guard = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { console.error(e); toast(e.message || String(e), 'err'); } finally { btn.disabled = false; } };
  const field = (label, input, hint) => h('label', null, h('span', { text: label }), input, hint ? h('small', { class: 'ac-note', text: hint }) : null);

  async function show() {
    root.replaceChildren(h('p', { class: 'ac-note', text: '불러오는 중…' }));
    let st;
    try { st = await api('getConfig'); } catch (e) { root.replaceChildren(h('section', { class: 'bl-card' }, h('p', { text: e.message }))); return; }
    const c = st.config || {};
    const key = h('input', { type: 'password', autocomplete: 'off', placeholder: c.keySet ? `저장됨 (${c.keyHint || '…'}) — 바꿀 때만 입력` : 'AIza… 로 시작하는 Gemini API 키', 'aria-label': 'Gemini API 키' });
    const model = h('input', { type: 'text', list: 'aca-models', 'aria-label': '모델' }); model.value = c.model || 'gemini-4-hydrogen';
    const dl = h('datalist', { id: 'aca-models' }, ['gemini-4-hydrogen', 'gemini-4-carbon', 'gemini-4-neon', 'gemini-3.5-flash-lite'].map((m) => h('option', { value: m })));
    const imodel = h('input', { type: 'text', list: 'aca-imodels', 'aria-label': '그림 모델' }); imodel.value = c.imageModel || 'gemini-2.5-flash-image';
    const idl = h('datalist', { id: 'aca-imodels' }, ['gemini-2.5-flash-image', 'gemini-3-pro-image-preview'].map((m) => h('option', { value: m })));
    const itest = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '그림 모델 시험' });
    const limit = h('input', { type: 'number', min: 0, max: 100000, 'aria-label': '학원별 하루 한도' }); limit.value = String(c.dailyLimit ?? 200);
    const enabled = h('input', { type: 'checkbox' }); enabled.checked = c.enabled !== false;
    const out = h('p', { class: 'ac-note' });
    const save = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '저장' });
    const test = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '연결 시험' });
    const clear = c.keySet && !c.fromEnv ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '저장된 키 지우기' }) : null;
    save.addEventListener('click', () => guard(save, async () => {
      await api('setConfig', { key: key.value.trim() || undefined, model: model.value.trim(), imageModel: imodel.value.trim(), dailyLimit: Number(limit.value) || 0, enabled: enabled.checked });
      toast('AI 설정을 저장했어요.'); show();
    }));
    test.addEventListener('click', () => guard(test, async () => {
      out.textContent = '시험 중…';
      const r = await api('test', { key: key.value.trim() || undefined, model: model.value.trim() });
      out.textContent = r.test.ok ? `✅ 연결됐어요 · ${r.test.model} · ${r.test.ms}ms · "${r.test.reply}"` : '⚠️ 응답은 왔지만 형식이 달라요. 모델 이름을 확인해 주세요.';
    }));
    itest.addEventListener('click', () => guard(itest, async () => {
      out.textContent = '그림 모델 시험 중… (10~30초)';
      const r = await api('test', { key: key.value.trim() || undefined, image: true, imageModel: imodel.value.trim() });
      out.textContent = r.test.ok ? `✅ 그림 모델 연결됐어요 · ${r.test.model} · ${r.test.ms}ms` : '⚠️ 응답은 왔지만 그림이 없어요. 그림을 만들 수 있는 모델인지 확인해 주세요.';
    }));
    if (clear) clear.addEventListener('click', () => guard(clear, async () => { await api('setConfig', { clearKey: true, model: model.value.trim(), imageModel: imodel.value.trim(), dailyLimit: Number(limit.value) || 0, enabled: enabled.checked }); toast('키를 지웠어요.'); show(); }));
    root.replaceChildren(
      h('section', { class: 'bl-card' }, h('h3', { text: '상태' }),
        h('p', null, c.keySet ? `🔑 API 키: ${c.fromEnv ? '서버 환경변수(GEMINI_API_KEY)' : '저장됨 ' + (c.keyHint || '')}` : '🔑 API 키가 아직 없어요 — 아래에 넣어 주세요.', h('br'),
          `⚙️ ${c.enabled !== false ? '켜짐' : '꺼짐'} · 모델 ${c.model} · 그림 모델 ${c.imageModel || 'gemini-2.5-flash-image'} · 학원별 하루 ${c.dailyLimit}회`, h('br'),
          `📊 오늘 전체 사용 ${st.todayTotal || 0}회 · AI를 써 본 학원 ${st.academies || 0}곳`),
        c.updatedAt ? h('small', { class: 'ac-note', text: '마지막 변경: ' + new Date(c.updatedAt).toLocaleString('ko-KR') }) : null),
      h('section', { class: 'bl-card' }, h('h3', { text: 'Gemini 설정' }),
        h('p', { class: 'ac-note', text: 'PAL 아카데미의 AI 문제 만들기·고치기, 진도표, 시간표, PPT, 학부모 리포트와 PAL Edu Book(교재 스캔 정리 · 손글씨 지우기)이 이 키로 Google Gemini 를 불러요. 키는 Google AI Studio(aistudio.google.com)의 "Get API key"에서 만들어요. 저장한 키는 서버만 읽을 수 있고 이 화면에도 끝 4자리만 보여요.' }),
        h('div', { class: 'bl-form' }, field('API 키', key), field('모델', model, '보통 gemini-4-hydrogen (빠르고 저렴) · 어려운 문제는 gemini-4-carbon'), field('그림 모델', imodel, 'Edu Book 손글씨 지우기에 써요 — 그림을 만들고 고칠 수 있는 모델 (예: gemini-3-pro-image-preview, gemini-2.5-flash-image)'), idl, field('학원별 하루 한도 (회)', limit, '0 = AI 사용 막기 · Edu Book 은 사용자별로 같은 한도'),
          h('label', { class: 'chk' }, enabled, h('span', { text: 'AI 기능 켜기' })), dl,
          h('div', { class: 'bl-btns' }, clear, test, itest, save)), out));
  }
  return { show };
}
