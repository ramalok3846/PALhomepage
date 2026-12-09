// 관리자 > 보안: 자동 로그아웃(회원·관리자 화면) 켜기/끄기·시간, 로그인 허용 방식, 로그인 유지 방식, 전체 로그아웃
// 저장 위치: settings/security (모든 페이지의 js/firebase-init.js 와 통합 로그인 화면이 읽어요)
export function init(ctx) {
  const { h, $, toast, askConfirm, P, rtdb, audit } = ctx;
  const { db, ref, get, set } = rtdb;
  const root = $('#sc-root');
  const D = { session: { idle: { enabled: true, minutes: 60, warn: true }, admin: { enabled: true, minutes: 60 } }, login: { enabled: true, email: true, google: true }, persist: 'local' };
  let cur = JSON.parse(JSON.stringify(D)), meta = {}, dlTtl = 60, ads = { enabled: true, home: true, video: true, slot: true, full: true, fullHours: 6, skipSec: 5 };
  const PRESETS = [10, 15, 30, 60, 120, 240, 480];
  const label = (m) => (m % 60 === 0 ? `${m / 60}시간` : `${m}분`);
  const guard = async (btn, fn) => { btn.disabled = true; try { await fn(); } catch (e) { console.error(e); toast(e.message || String(e), 'err'); } finally { btn.disabled = false; } };

  async function load() {
    try {
      const v = (await get(ref(db, 'settings/security'))).val() || {};
      cur = JSON.parse(JSON.stringify(D));
      const i = v.session && v.session.idle, a = v.session && v.session.admin, l = v.login;
      if (i) Object.assign(cur.session.idle, { enabled: i.enabled !== false, minutes: Number(i.minutes) || 60, warn: i.warn !== false });
      if (a) Object.assign(cur.session.admin, { enabled: a.enabled !== false, minutes: Number(a.minutes) || 60 });
      if (l) Object.assign(cur.login, { enabled: l.enabled !== false, email: l.email !== false, google: l.google !== false });
      if (v.persist === 'session') cur.persist = 'session';
      meta = { updatedAt: v.updatedAt, by: v.by };
      try { const a = (await get(ref(db, 'settings/ads'))).val() || {}; ['enabled', 'home', 'video', 'slot', 'full'].forEach((k) => { ads[k] = a[k] !== false; }); ads.fullHours = Number(a.fullHours) >= 1 ? Math.min(168, Math.floor(Number(a.fullHours))) : 6; ads.skipSec = a.skipSec != null && Number(a.skipSec) >= 0 ? Math.min(15, Math.floor(Number(a.skipSec))) : 5; } catch (e) {}
      try { const t = Number((await get(ref(db, 'downloadConfig/ttlSec'))).val()); dlTtl = t >= 10 && t <= 600 ? Math.floor(t) : 60; } catch (e) { dlTtl = 60; }
    } catch (e) { if (/permission/i.test(String(e && (e.code || e.message)))) toast('보안 설정을 읽을 수 없어요. Firebase 규칙이 아직 배포되지 않았을 수 있어요.', 'err'); }
    render();
  }

  function sw(text, get_, set_, hint) {
    const cb = h('input', { type: 'checkbox' }); cb.checked = !!get_();
    cb.addEventListener('change', () => { set_(cb.checked); dirty(); });
    return h('label', { class: 'sw sc-sw' }, cb, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text }), hint ? h('small', { text: hint }) : null));
  }
  function minutesField(get_, set_, enabledGet) {
    const num = h('input', { type: 'number', min: 1, max: 1440, 'aria-label': '분 단위 시간' });
    const chips = h('div', { class: 'sc-chips' });
    const paint = () => {
      num.value = String(get_());
      chips.textContent = '';
      PRESETS.forEach((m) => { const b = h('button', { type: 'button', class: 'sc-chip' + (get_() === m ? ' on' : ''), text: label(m) }); b.addEventListener('click', () => { set_(m); paint(); dirty(); }); chips.appendChild(b); });
    };
    num.addEventListener('input', () => { const n = Math.floor(Number(num.value)); if (n >= 1 && n <= 1440) { set_(n); chips.querySelectorAll('.sc-chip').forEach((c) => c.classList.toggle('on', c.textContent === label(n))); dirty(); } });
    paint();
    return h('div', { class: 'sc-time' }, chips, h('label', { class: 'sc-num' }, num, h('span', { text: '분 (1~1440)' })));
  }

  let saveBtn;
  const dirty = () => { if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '변경사항 저장'; } };

  function render() {
    root.textContent = '';
    const c = cur;
    const idleCard = h('section', { class: 'bl-card' }, h('h3', { text: '회원 자동 로그아웃' }),
      h('p', { class: 'ac-note', text: '홈페이지와 연결된 서비스에서, 정한 시간 동안 화면을 터치하거나 입력하지 않으면 자동으로 로그아웃해요. 같은 주소의 여러 탭·서비스는 활동 기록을 함께 써요.' }),
      sw('자동 로그아웃 사용', () => c.session.idle.enabled, (v) => (c.session.idle.enabled = v), '끄면 직접 로그아웃하기 전까지 로그인이 유지돼요.'),
      minutesField(() => c.session.idle.minutes, (v) => (c.session.idle.minutes = v)),
      sw('로그아웃 1분 전에 안내 표시 (5분 이상일 때)', () => c.session.idle.warn, (v) => (c.session.idle.warn = v)));
    const adminCard = h('section', { class: 'bl-card' }, h('h3', { text: '관리자 화면 자동 로그아웃' }),
      h('p', { class: 'ac-note', text: '이 관리자 화면에만 따로 적용돼요. 편집 중에는 입력이 활동으로 잡혀요. 보안을 위해 회원보다 짧게 두는 것을 권해요.' }),
      sw('관리자 화면 자동 로그아웃 사용', () => c.session.admin.enabled, (v) => (c.session.admin.enabled = v)),
      minutesField(() => c.session.admin.minutes, (v) => (c.session.admin.minutes = v)));
    const loginCard = h('section', { class: 'bl-card' }, h('h3', { text: '로그인 허용' }),
      h('p', { class: 'ac-note', text: '회원 로그인(통합 로그인 화면)에만 적용돼요. 관리자 로그인은 항상 가능해요. 이미 로그인한 회원은 영향을 받지 않아요.' }),
      sw('회원 로그인 허용', () => c.login.enabled, (v) => (c.login.enabled = v), '끄면 "점검 중" 안내가 보이고 새 로그인이 막혀요.'),
      sw('이메일·비밀번호 로그인', () => c.login.email, (v) => (c.login.email = v)),
      sw('Google 로그인', () => c.login.google, (v) => (c.login.google = v)));
    const persist = h('select', { 'aria-label': '로그인 유지 방식' }, h('option', { value: 'local', text: '계속 유지 — 한 번 로그인하면 브라우저를 닫아도 유지 (기본)' }), h('option', { value: 'session', text: '브라우저를 닫으면 로그아웃 — 공용 기기에 알맞아요' }));
    persist.value = c.persist; persist.addEventListener('change', () => { c.persist = persist.value; dirty(); });
    const persistCard = h('section', { class: 'bl-card' }, h('h3', { text: '로그인 유지 방식' }), h('p', { class: 'ac-note', text: '다음 로그인부터 적용돼요. 이미 로그인한 기기는 그대로예요.' }), persist);
    // PAL 자체 광고 (settings/ads — js/pal-ads.js 가 읽어요)
    const adSw = (text, key, hint) => { const cb = h('input', { type: 'checkbox' }); cb.checked = !!ads[key]; cb.addEventListener('change', () => { ads[key] = cb.checked; }); return h('label', { class: 'sw sc-sw' }, cb, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text }), hint ? h('small', { text: hint }) : null)); };
    const adHours = h('input', { type: 'number', min: 1, max: 168, 'aria-label': '전체화면 광고 간격(시간)' }); adHours.value = String(ads.fullHours);
    const adSkip = h('input', { type: 'number', min: 0, max: 15, 'aria-label': '건너뛰기 대기(초)' }); adSkip.value = String(ads.skipSec);
    const adBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '광고 설정 저장' });
    adBtn.addEventListener('click', () => guard(adBtn, async () => {
      const hh = Math.floor(Number(adHours.value)), ss = Math.floor(Number(adSkip.value));
      if (!(hh >= 1 && hh <= 168)) throw new Error('전체화면 광고 간격은 1~168시간으로 적어 주세요.');
      if (!(ss >= 0 && ss <= 15)) throw new Error('건너뛰기 대기는 0~15초로 적어 주세요.');
      ads.fullHours = hh; ads.skipSec = ss;
      await set(ref(db, 'settings/ads'), { enabled: ads.enabled, home: ads.home, video: ads.video, slot: ads.slot, full: ads.full, fullHours: hh, skipSec: ss, updatedAt: Date.now(), by: (P.currentUser() && P.currentUser().email) || '' });
      if (audit) audit('security.ads', 'settings/ads', ads.enabled ? '광고 켜짐' : '광고 꺼짐');
      toast('광고 설정을 저장했어요. 방문자 화면에는 최대 10분 안에 반영돼요.');
    }));
    const adCard = h('section', { class: 'bl-card' }, h('h3', { text: 'PAL 자체 광고' }),
      h('p', { class: 'ac-note', text: 'PAL 서비스끼리 서로 알리는 광고예요. 홈 상단 배너·소개 영상, 서비스 하단 슬롯·전체화면에 나와요. 로그인·계정·관리자 화면과 메신저·편집기에는 나오지 않아요.' }),
      adSw('광고 전체 사용', 'enabled', '끄면 아래 항목과 상관없이 모든 광고가 사라져요.'),
      adSw('홈 상단 배너', 'home'), adSw('홈 소개 영상', 'video'), adSw('서비스 하단 슬롯', 'slot'), adSw('서비스 전체화면 광고', 'full', '건너뛰기 버튼이 있고, 같은 사람에게는 정한 시간에 한 번만 보여요.'),
      h('div', { class: 'sc-time' }, h('label', { class: 'sc-num' }, adHours, h('span', { text: '시간마다 한 번 (1~168)' })), h('label', { class: 'sc-num' }, adSkip, h('span', { text: '초 뒤에 건너뛰기 (0~15)' })), adBtn));
    // 다운로드 링크 유효시간 (PALbrowser 등 /api/download 가 발급하는 임시 링크)
    const ttlNum = h('input', { type: 'number', min: 10, max: 600, 'aria-label': '다운로드 링크 유효시간(초)' }); ttlNum.value = String(dlTtl);
    const ttlBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm', text: '유효시간 저장' });
    ttlBtn.addEventListener('click', () => guard(ttlBtn, async () => {
      const n = Math.floor(Number(ttlNum.value));
      if (!(n >= 10 && n <= 600)) throw new Error('10~600초 사이로 적어 주세요.');
      await set(ref(db, 'downloadConfig/ttlSec'), n); dlTtl = n; if (audit) audit('security.download-ttl', 'downloadConfig/ttlSec', `${n}초`);
      toast(`다운로드 링크 유효시간을 ${n}초로 저장했어요. 다음에 발급하는 링크부터 적용돼요.`);
    }));
    const dlCard = h('section', { class: 'bl-card' }, h('h3', { text: '다운로드 링크 유효시간' }),
      h('p', { class: 'ac-note', text: 'PALbrowser 등 파일을 내려받을 때 만들어 주는 임시 링크가 몇 초 동안만 유효할지 정해요. 기본은 60초이고, 시간이 지나면 방문자는 "링크 갱신" 버튼으로 새 링크를 받아요. 부정 사용을 막으려면 짧게 두세요.' }),
      h('div', { class: 'sc-time' }, h('label', { class: 'sc-num' }, ttlNum, h('span', { text: '초 (10~600)' })), ttlBtn));
    saveBtn = h('button', { type: 'button', class: 'btn btn-primary', text: '저장됨', disabled: true });
    saveBtn.addEventListener('click', () => guard(saveBtn, async () => {
      const safe = (m) => Math.min(1440, Math.max(1, Math.floor(Number(m)) || 60));
      c.session.idle.minutes = safe(c.session.idle.minutes); c.session.admin.minutes = safe(c.session.admin.minutes);
      if (!c.login.enabled || (!c.login.email && !c.login.google)) {
        if (!(await askConfirm({ title: '회원 로그인을 막을까요?', message: c.login.enabled ? '이메일과 Google 로그인이 모두 꺼져 새 로그인이 불가능해요.' : '회원 로그인이 꺼져 있어 새 로그인이 막혀요. 관리자 로그인은 그대로 가능해요.', okText: '저장', danger: true }))) return;
      }
      if (!c.session.admin.enabled && !(await askConfirm({ title: '관리자 자동 로그아웃을 끌까요?', message: '관리자 화면이 자동으로 로그아웃되지 않아 공용 기기에서는 위험할 수 있어요.', okText: '끄기', danger: true }))) return;
      const data = { session: c.session, login: c.login, persist: c.persist, updatedAt: Date.now(), by: (P.currentUser() && P.currentUser().email) || '' };
      await set(ref(db, 'settings/security'), data); if (audit) audit('security.save', 'settings/security', `회원 ${c.session.idle.enabled ? c.session.idle.minutes + '분' : '꺼짐'} · 관리자 ${c.session.admin.enabled ? c.session.admin.minutes + '분' : '꺼짐'} · 로그인 ${c.login.enabled ? '허용' : '막음'}`); meta = { updatedAt: data.updatedAt, by: data.by };
      saveBtn.textContent = '저장됨'; saveBtn.disabled = true; toast('보안 설정을 저장했어요. 열려 있는 화면에는 곧 반영돼요.'); render(); saveBtn.textContent = '저장됨';
    }));
    // 전체 로그아웃
    const killBtn = h('button', { type: 'button', class: 'btn danger btn-sm', text: '모든 회원 지금 로그아웃' });
    killBtn.addEventListener('click', () => guard(killBtn, async () => {
      if (!(await askConfirm({ title: '모든 회원을 로그아웃시킬까요?', message: '모든 기기에서 회원 로그인이 풀려요(내 계정은 제외). 보안 사고가 의심될 때 쓰세요. 되돌릴 수 없어요.', okText: '전체 로그아웃', danger: true, requireText: '전체 로그아웃' }))) return;
      const token = await P.getIdToken(false);
      const r = await fetch('/api/admin-accounts', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ action: 'revokeAll' }) });
      let j = null; try { j = await r.json(); } catch (e) {}
      if (!r.ok || !j || !j.ok) throw new Error(j && j.error === 'server_misconfigured' ? '서버 설정이 아직이에요 (Vercel 환경변수 확인).' : (j && (j.message || j.error)) || '요청에 실패했어요.');
      toast(`${j.count}명의 로그인을 해제했어요.${j.failed ? ` (실패 ${j.failed})` : ''}`);
    }));
    const dangerCard = h('section', { class: 'bl-card' }, h('h3', { text: '긴급 조치' }), h('p', { class: 'ac-note', text: '회원이 로그인한 모든 기기에서 로그인을 한꺼번에 풀어요. 개별 회원은 계정 설정에서 "모든 기기에서 로그아웃시키기"를 쓰세요.' }), h('div', { class: 'bl-btns' }, killBtn));
    const foot = h('div', { class: 'sc-save' }, saveBtn, meta.updatedAt ? h('small', { text: `마지막 저장 ${new Date(meta.updatedAt).toLocaleString('ko-KR')}${meta.by ? ' · ' + meta.by : ''}` }) : h('small', { text: '아직 저장한 적이 없어서 기본값(자동 로그아웃 60분)이 적용돼요.' }));
    root.append(idleCard, adminCard, loginCard, persistCard, foot, adCard, dlCard, dangerCard);
  }
  return { show: load };
}
