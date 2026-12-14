/* PALAttend — 앱 받기(EXE · APK · PWA) + 약관 동의 + 앱별 권한 설정
 *  앱은 두 가지예요:
 *   · parent  = PAL edu 패런츠 (학부모)  — 알림 허용 · 배터리 최적화 제외
 *   · attend  = PALAttend 출결 (입구 태블릿 · 학원)  — 알림 허용 · 배터리 최적화 제외 · 앱 고정(화면 고정)
 *  받기 전에 PAL 이용약관 · 개인정보처리방침 · 앱 이용 안내에 동의해야 해요. 동의 기록은 이 기기에 남겨요 (Lab.consent()).
 *  설치 파일 주소(APK · EXE)는 시스템 관리자가 정해요 (PAL 아카데미 › 출결 · 학부모 › 시스템 관리자). 비어 있으면 "준비 중"이에요. PWA 는 파일 없이 브라우저에서 바로 설치해요. */
(function (g) {
  'use strict';
  const Lab = g.Lab; if (!Lab) return;
  const { h, mount } = Lab;
  Lab.TERMS_VER = '2026-12-15'; // 앱 이용 약관이 바뀌면 올려요 (통화 녹음 안내 추가)
  const APPS = {
    parent: { name: 'PAL edu 패런츠', desc: '아이의 등원 · 하원 알림을 받고 학원과 앱으로 전화해요', start: '/palparents/', perms: ['알림 허용', '배터리 최적화 제외', '로그온(부팅) 시 자동 실행 (선택)'], apk: 'parentApk', exe: 'parentExe' },
    attend: { name: 'PALAttend 출결', desc: '입구 태블릿에서 학생 등원 · 하원을 찍는 출결 앱이에요', start: '/palacademy/?mode=attend', perms: ['알림 허용', '배터리 최적화 제외', '앱 고정(화면 고정)', '로그온(부팅) 시 자동 실행 (선택)'], apk: 'attendApk', exe: 'attendExe' },
  };
  Lab.APPS = APPS;
  let deferred = null; g.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
  Lab.canPromptInstall = () => !!deferred;
  Lab.consent = () => { try { return JSON.parse(localStorage.getItem('palattend:consent') || 'null'); } catch (e) { return null; } };
  const saveConsent = (app, kind) => { try { localStorage.setItem('palattend:consent', JSON.stringify({ ver: Lab.TERMS_VER, at: Date.now(), app, kind, ua: String(navigator.userAgent).slice(0, 120) })); } catch (e) {} };
  const origin = () => (Lab.NATIVE ? 'https://www.ramalok.kr' : location.origin);
  const DL = () => origin() + '/api/download';
  /** 사이트에 올라온 설치 파일(GitHub Actions 가 빌드해 Firebase Storage 에 올린 것)이 있는지: { 'PAL-parents.apk': true, … } */
  Lab.appFilesReady = async () => { try { const r = await fetch(DL() + '?status=pal_apps', { cache: 'no-store' }); const j = await r.json(); const o = {}; Object.keys(j.files || {}).forEach((k) => { o[k] = !!(j.files[k] && j.files[k].ready); }); return o; } catch (e) { return {}; } };
  const APP_FILES = { parent: { apk: 'PAL-parents.apk', exe: 'PAL-parents-setup.exe' }, attend: { apk: 'PAL-attend.apk', exe: 'PAL-attend-setup.exe' } };

  /** 이 브라우저에서 PWA(설치형 웹앱)를 깔도록 해요. 안 되면 설치 방법을 안내해요 */
  async function pwa(app) {
    if (deferred) { try { deferred.prompt(); const r = await deferred.userChoice; deferred = null; return r && r.outcome === 'accepted' ? '설치했어요' : '설치를 취소했어요'; } catch (e) {} }
    if (Lab.isIOS()) return '사파리 아래 공유 버튼 → “홈 화면에 추가”를 눌러 주세요.';
    if (Lab.standalone()) return '이미 앱으로 열려 있어요.';
    const here = location.pathname.indexOf(APPS[app].start.split('?')[0]) === 0;
    return here ? '주소창 오른쪽의 설치(앱 설치) 아이콘이나 브라우저 메뉴의 “앱 설치 / 홈 화면에 추가”를 눌러 주세요.' : `${APPS[app].name} 페이지(${origin()}${APPS[app].start})에서 설치할 수 있어요. 열어 드릴게요.`;
  }

  /** 앱 받기 창. o: { app:'parent'|'attend', downloads:{parentApk,…}, onClose } */
  Lab.installDialog = (o) => {
    const app = APPS[o.app] || APPS.parent, dl = o.downloads || {}; const back = h('div.pa-modal-bg'); const close = () => { back.remove(); o.onClose && o.onClose(); };
    const agree = { terms: false, privacy: false, app: false }; let ready = {}; // 사이트에 올라와 있는 설치 파일
    const cards = h('div.pa-inst-cards'), note = h('p.pa-inst-note', ''); const all = () => agree.terms && agree.privacy && agree.app;
    const link = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
    const chk = (k, label, a) => h('label.pa-inst-chk', h('input', { type: 'checkbox', onchange: (e) => { agree[k] = e.target.checked; draw(); } }), h('span', h('b', '[필수] '), label, ' ', a));
    const opt = (ic, title, sub, btn) => h('div.pa-inst-card' + (all() ? '' : '.off'), h('div.pa-inst-ic', 'svg:' + ic + ':24'), h('div.pa-inst-tx', h('b', title), h('small', sub)), btn);
    const siteFile = (kind) => (APP_FILES[o.app] || {})[kind]; const hasFile = (kind, href) => !!href || !!ready[siteFile(kind)];
    const getBtn = (href, kind) => hasFile(kind, href) ? h('button.pa-inst-btn', { type: 'button', disabled: !all(), onclick: async () => { saveConsent(o.app, kind); note.textContent = '';
      if (!href) { try { const r = await fetch(`${DL()}?file=${encodeURIComponent(siteFile(kind))}&consent=${encodeURIComponent(Lab.TERMS_VER)}`, { cache: 'no-store' }); const j = await r.json(); if (!r.ok || !j.url) throw new Error(j.message || '파일을 아직 준비하고 있어요.'); href = j.url; } catch (e) { note.textContent = e.message; return; } }
      const a = h('a', { href, rel: 'noopener noreferrer', target: '_blank' }); document.body.appendChild(a); a.click(); a.remove(); note.textContent = `${title(kind)} 받기를 시작했어요. 설치 후 처음 열 때 알림 · 배터리 최적화 안내가 나와요.`; } }, 'svg:download:16', ' 받기') : h('span.pa-inst-soon', '준비 중');
    const title = (k) => ({ apk: '안드로이드 앱(APK)', exe: '윈도우 앱(EXE)', pwa: '설치형 웹앱(PWA)' }[k]);
    const draw = () => {
      mount(cards,
        opt('desktop', 'EXE — 윈도우 컴퓨터', '입구 컴퓨터 · 학원 PC 에 한 번에 설치돼요. 새 버전은 알아서 업데이트돼요', getBtn(dl[app.exe], 'exe')),
        opt('android', 'APK — 안드로이드', '폰 · 태블릿에 설치해요. 설치할 때 “출처를 알 수 없는 앱” 허용이 필요해요', getBtn(dl[app.apk], 'apk')),
        opt('tablet', 'PWA — 설치 없이 앱처럼', '브라우저에서 바로 홈 화면에 추가해요 (안드로이드 · 윈도우 · 아이폰 모두)', h('button.pa-inst-btn', { type: 'button', disabled: !all(), onclick: async () => { saveConsent(o.app, 'pwa'); note.textContent = await pwa(o.app); if (!Lab.canPromptInstall() && !Lab.isIOS() && location.pathname.indexOf(app.start.split('?')[0]) !== 0) setTimeout(() => { location.href = app.start; }, 1200); } }, 'svg:plus:16', ' 설치')));
    };
    mount(back, h('div.pa-modal.pa-inst', h('div.pa-inst-head', h('h3', `${app.name} 받기`), h('button.pa-inst-x', { type: 'button', 'aria-label': '닫기', onclick: close }, 'svg:close:18')), h('p.pa-inst-sub', app.desc),
      h('div.pa-inst-perms', h('b', '앱이 요청하는 권한'), h('ul', app.perms.map((p) => h('li', p)))),
      h('div.pa-inst-terms',
        h('div.pa-inst-scroll', { tabindex: 0 },
          h('b', '앱 이용 안내 (요약)'),
          h('ol', h('li', '이 앱은 PAL 학원 서비스(PAL 아카데미 · PAL edu 패런츠)의 일부이며, 학원과 학부모 사이의 출결 알림 · 메시지 · 앱 전화를 위해 쓰여요.'),
            h('li', '설치 파일은 PAL 이 정한 주소에서만 받으세요. 다른 곳에서 받은 파일은 안전을 보장할 수 없어요.'),
            h('li', '알림 권한은 등원 · 하원 · 전화 · 메시지 알림에만 쓰고, 배터리 최적화 제외는 알림이 늦지 않게 하려는 거예요. 언제든 기기 설정에서 끌 수 있어요.'),
            o.app === 'attend' ? h('li', '앱 고정(화면 고정)은 입구 태블릿에서 학생이 다른 앱으로 나가지 못하게 해요. 나올 때는 학원 잠금 번호나 기기의 화면 고정 해제 방법을 써요.') : null,
            h('li', '앱 전화는 학원이 켠 경우 통화 음성을 자동으로 녹음해요(시작할 때 “녹음됩니다”라고 알려요). 원장 · 실장만 들을 수 있고 보관 기간(기본 30일)이 지나면 지워져요. 폭언 대응 기록도 학원에 남아요.'),
            h('li', '수집하는 정보: 학생 이름 · 학년 · 등원/하원 기록 · 학부모 인증용 전화번호 뒤 4자리(비교만 하고 새로 저장하지 않아요) · 앱 연결 시각 · 이 기기에 저장되는 로그인 정보.'),
            h('li', '이 앱 이용 안내는 PAL 이용약관 · 개인정보처리방침의 내용을 바꾸지 않고, 서로 다르면 PAL 이용약관 · 개인정보처리방침이 우선해요.')),
          h('p', link('/app-terms', '앱 이용 약관 전체 보기'))),
        chk('terms', 'PAL 이용약관에 동의합니다.', link('/terms', '보기')),
        chk('privacy', '개인정보처리방침을 읽었고 개인정보 수집 · 이용에 동의합니다.', link('/privacy', '보기')),
        chk('app', `${app.name} 앱 이용 안내와 권한 요청(${app.perms.join(' · ')})에 동의합니다.`, link('/app-terms', '보기'))),
      cards, note, h('p.pa-inst-foot', '동의 기록(버전 ' + Lab.TERMS_VER + ')은 이 기기에 저장돼요.')));
    draw(); document.body.appendChild(back); Lab.appFilesReady().then((r) => { ready = r; draw(); });
    back.addEventListener('click', (e) => { if (e.target === back) close(); });
    return { close };
  };


  /* ---------- 로그온(부팅) 시 자동 실행 · PC 앱 업데이트 ---------- */
  const PD = () => g.palDesktop || null;
  /** 이 기기에서 "켜면 앱 자동 실행"이 되는지: { kind:'pc'|'android'|'none', on, ready } — ready=false 면 켜도 아직 안 열려요(안드로이드 10+ “다른 앱 위에 표시” 허용 필요) */
  Lab.autostartState = async () => {
    const d = PD(); if (d && d.autostart) { try { const r = await d.autostart.get(); return r.supported ? { kind: 'pc', on: !!r.on, ready: true } : { kind: 'none' }; } catch (e) { return { kind: 'none' }; } }
    const n = Lab.native(); if (n && n.bootState) { try { const r = await n.bootState(); return { kind: 'android', on: !!r.enabled, ready: !!r.canStart }; } catch (e) {} }
    return { kind: 'none' };
  };
  Lab.setAutostart = async (on) => {
    const d = PD(); if (d && d.autostart) { try { await d.autostart.set(!!on); } catch (e) {} return Lab.autostartState(); }
    const n = Lab.native(); if (n && n.setBoot) { try { await n.setBoot({ enabled: !!on }); } catch (e) {} }
    return Lab.autostartState();
  };
  /** 앱 다시 시작 · 종료: PC 앱(EXE) · 안드로이드 앱은 진짜로 끄고 켜고, 브라우저 · PWA 는 새로고침만 해요(브라우저는 스스로 창을 닫을 수 없어요) */
  Lab.canQuit = () => !!((PD() && PD().app) || (Lab.native() && Lab.native().quitApp));
  Lab.appRestart = async () => {
    const d = PD(); if (d && d.app) { try { await d.app.relaunch(); return 'pc'; } catch (e) {} }
    const n = Lab.native(); if (n && n.restartApp) { try { await n.restartApp(); return 'native'; } catch (e) {} }
    location.reload(); return 'reload';
  };
  Lab.appQuit = async () => {
    const d = PD(); if (d && d.app) { try { await d.app.quit(); return 'pc'; } catch (e) {} }
    const n = Lab.native(); if (n && n.quitApp) { try { await n.quitApp(); return 'native'; } catch (e) {} }
    try { window.close(); } catch (e) {} return 'close';
  };
  Lab.pcUpdate = () => { const d = PD(); return d && d.update ? d.update : null; };
  const UPD_TXT = { idle: '아직 확인하지 않았어요', checking: '새 버전을 확인하는 중…', none: '최신 버전이에요', downloading: '새 버전을 받는 중…', ready: '새 버전을 받아 두었어요 · 설치할 수 있어요', error: '확인하지 못했어요 (인터넷을 확인해 주세요)', dev: '이 실행에서는 업데이트를 확인하지 않아요' };
  Lab.updText = (u) => (UPD_TXT[u.status] || '') + (u.status === 'downloading' && u.percent ? ` ${u.percent}%` : '') + (u.version && (u.status === 'ready' || u.status === 'downloading') ? ` (v${u.version})` : '');

  /* ---------- 안드로이드 앱(APK) 새 버전 확인 · 받기 ----------
   * 앱이 사이트의 latest-android.json 과 자기 버전을 견줘요. 새 버전이면 "업데이트" 안내가 떠요 → 누르면 APK 를 받고 설치 화면이 열려요(설치 한 번 누르기).
   * 처음 한 번은 “이 앱이 다른 앱을 설치하도록 허용”을 켜야 해요(설정 화면을 열어 드려요). 이 기능은 이 기능이 들어간 APK 부터 있어요. */
  Lab.apkKind = () => (/^\/palparents/.test(location.pathname) ? 'parent' : /^\/palacademy/.test(location.pathname) ? 'attend' : null);
  Lab.apkInfo = async (kind) => {
    const n = Lab.native(); if (!n || !n.appVersion || !kind) return null;
    try { const me = await n.appVersion(); const r = await fetch(origin() + '/api/app-update/' + kind + '/latest-android.json', { cache: 'no-store' }); if (!r.ok) return { me, latest: null, newer: false }; const latest = await r.json(); return { me, latest, newer: Number(latest.versionCode) > Number(me.code), kind }; } catch (e) { return null; }
  };
  Lab.apkInstall = async (info, onPct) => {
    const n = Lab.native(); if (!n || !n.downloadAndInstall || !info || !info.latest) return 'failed';
    let sub = null; try { if (n.addListener && onPct) sub = await n.addListener('updateProgress', (e) => onPct(e.percent)); } catch (e) {}
    try { const r = await n.downloadAndInstall({ url: origin() + '/api/app-update/' + info.kind + '/' + encodeURIComponent(info.latest.file) }); return r && r.needPermission ? 'permission' : 'started'; } catch (e) { return 'failed'; } finally { try { sub && sub.remove(); } catch (e) {} }
  };
  Lab.apkUpdateDialog = (info) => {
    const back = h('div.pa-modal-bg'); const close = () => back.remove(); const pct = h('small', ''); const btn = h('button.pa-inst-btn', { type: 'button' }, '업데이트');
    btn.onclick = async () => { btn.disabled = true; pct.textContent = '받는 중…'; const r = await Lab.apkInstall(info, (p) => { pct.textContent = `받는 중… ${p}%`; }); btn.disabled = false;
      pct.textContent = r === 'permission' ? '설정 화면에서 “이 출처 허용”을 켠 뒤, 돌아와서 다시 눌러 주세요.' : r === 'started' ? '설치 화면에서 “설치”를 눌러 주세요.' : '받지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.'; };
    mount(back, h('div.pa-modal.pa-inst', h('div.pa-inst-head', h('h3', '새 버전이 있어요'), h('button.pa-inst-x', { type: 'button', 'aria-label': '닫기', onclick: close }, 'svg:close:18')),
      h('p.pa-inst-sub', `현재 v${info.me.name || info.me.code} → 새 버전 v${info.latest.versionName || ''} (빌드 ${info.latest.versionCode})`), h('p.pa-inst-note', '업데이트를 누르면 새 앱을 받아 설치 화면이 열려요. “설치”를 한 번 눌러 주세요.'), pct,
      h('div.pa-row', btn, h('button', { type: 'button', onclick: close }, '나중에'))));
    document.body.appendChild(back); back.addEventListener('click', (e) => { if (e.target === back) close(); });
  };
  // 앱을 열고 잠시 뒤 한 번 확인 (하루 한 번만 안내해요)
  setTimeout(async () => { try { const k = Lab.apkKind(); if (!k || !Lab.native()) return; const last = Number(localStorage.getItem('palattend:apkAsk') || 0); if (Date.now() - last < 20 * 3600e3) return; const i = await Lab.apkInfo(k); if (i && i.newer) { localStorage.setItem('palattend:apkAsk', String(Date.now())); Lab.apkUpdateDialog(i); } } catch (e) {} }, 6000);

  /** 앱별 권한 설정 창: 알림 · 배터리 최적화 제외 (+ 출결 앱은 앱 고정). 상태를 보여주고 버튼으로 요청해요 */
  Lab.appSetup = (appKey) => {
    const app = APPS[appKey] || APPS.parent; const back = h('div.pa-modal-bg'); const body = h('div'); const close = () => back.remove();
    const badge = (st) => h('span.pa-st.' + (st === 'granted' ? 'ok' : st === 'denied' ? 'bad' : ''), st === 'granted' ? '켜짐' : st === 'denied' ? '막힘' : st === 'unsupported' ? '지원 안 함' : st === 'unknown' ? '확인 불가' : '꺼짐');
    const row = (ic, t, d, st, btn) => h('div.pa-set-row', h('div.pa-inst-ic', 'svg:' + ic + ':22'), h('div.pa-inst-tx', h('b', t, ' ', st ? badge(st) : null), h('small', d)), btn);
    const draw = async () => {
      const [ns, bs, au] = await Promise.all([Lab.notifState(), Lab.batteryState(), Lab.autostartState()]); const nt = Lab.net(); const [camS, micS] = await Promise.all([Lab.permState('camera'), Lab.permState('microphone')]); const permBadge = (v) => (v === 'prompt' ? 'default' : v === 'unknown' ? 'unknown' : v); const netTxt = (n) => (n.online ? (n.reachable === false ? '서버에 연결되지 않아요' : n.synced ? `인터넷 연결됨 · 서버 응답 ${n.rtt}ms · 서버 시간과 차이 ${(Math.abs(n.offset) / 1000).toFixed(1)}초${Math.abs(n.offset) >= 1500 ? (n.offset > 0 ? ' (이 기기 시계가 느려요 — 서버 시간으로 기록해요)' : ' (이 기기 시계가 빨라요 — 서버 시간으로 기록해요)') : ''}` : '확인하는 중…') : '인터넷이 끊겨 있어요') + (new Date().getTimezoneOffset() === -540 ? '' : ' · 이 기기의 시간대가 한국이 아니에요'); const pinned = Lab.isPinned(); const apk = await Lab.apkInfo(appKey); const pcu = Lab.pcUpdate(); const up = pcu ? await pcu.status().catch(() => null) : null;
      mount(body,
        row('bell', '알림 허용', '등원 · 하원 · 전화 · 메시지를 알려 드려요', ns, ns === 'granted' || ns === 'unsupported' ? null : h('button.pa-inst-btn', { type: 'button', onclick: async () => { const r = await Lab.askNotif(); Lab.toast(r === 'granted' ? '알림을 켰어요' : '알림이 허용되지 않았어요. 기기 설정에서 허용해 주세요.'); draw(); } }, '허용')),
        row('battery', '배터리 최적화 제외', Lab.native() ? '앱이 닫혀 있어도 알림이 오도록 “제한 없음”으로 바꿔요' : '웹에서는 직접 바꿀 수 없어서 설정 화면을 열어 드려요 (설정 → 앱 → 배터리 → 제한 없음)', bs, bs === 'granted' ? null : h('button.pa-inst-btn', { type: 'button', onclick: async () => { const r = await Lab.askBattery(); if (r === 'manual') Lab.toast('설정 → 앱 → ' + app.name + ' → 배터리 → 제한 없음 으로 바꿔 주세요'); setTimeout(draw, 1500); } }, '설정')),
        appKey === 'attend' ? row('lock', '앱 고정 (화면 고정)', Lab.native() ? '학생이 다른 앱으로 나가지 못하게 이 앱에 화면을 고정해요' : '전체 화면 + 화면 꺼짐 방지로 고정해요. (기기의 “화면 고정”은 설정 › 보안에서 켤 수 있어요)', pinned ? 'granted' : 'default', h('button.pa-inst-btn', { type: 'button', onclick: async () => { const r = await Lab.pinApp(!pinned); Lab.toast(r === 'off' ? '앱 고정을 풀었어요' : r === 'failed' ? '앱 고정을 할 수 없어요. 기기 설정을 확인해 주세요.' : '앱을 고정했어요'); draw(); } }, pinned ? '풀기' : '고정')) : null,
        row('refresh', '앱 다시 시작 · 종료', Lab.canQuit() ? '앱을 껐다 켜거나 완전히 종료해요' : '화면을 새로고침해요 (브라우저는 직접 창을 닫아 주세요)', '', h('div.pa-row', h('button.pa-inst-btn', { type: 'button', onclick: () => { if (confirm('앱을 다시 시작할까요?')) Lab.appRestart(); } }, '다시 시작'), Lab.canQuit() ? h('button.pa-inst-btn', { type: 'button', onclick: () => { if (confirm('앱을 종료할까요?')) Lab.appQuit(); } }, '종료') : null)),
        row('camera', '카메라', 'QR 읽기 · 영상 통화에 써요. 막혀 있으면 “요청”을 누르거나 기기 설정에서 켜 주세요', permBadge(camS), h('div.pa-row', h('button.pa-inst-btn', { type: 'button', onclick: async () => { const r = await Lab.askMedia('camera'); Lab.toast('카메라: ' + Lab.MEDIA_MSG[r]); draw(); } }, '요청'), h('button.pa-inst-btn', { type: 'button', onclick: () => { Lab.openOsSettings('camera').then((ok) => { if (!ok) Lab.toast('브라우저 주소창의 자물쇠(사이트 설정)에서 카메라를 허용해 주세요'); }); } }, '기기 설정'))),
        row('mic', '마이크', '앱 전화 · 영상 통화에 써요', permBadge(micS), h('div.pa-row', h('button.pa-inst-btn', { type: 'button', onclick: async () => { const r = await Lab.askMedia('microphone'); Lab.toast('마이크: ' + Lab.MEDIA_MSG[r]); draw(); } }, '요청'), h('button.pa-inst-btn', { type: 'button', onclick: () => { Lab.openOsSettings('microphone').then((ok) => { if (!ok) Lab.toast('브라우저 주소창의 자물쇠(사이트 설정)에서 마이크를 허용해 주세요'); }); } }, '기기 설정'))),
        row('bell', '알림 테스트', Lab.native() ? '지금 이 기기로 알림을 한 번 보내 봐요 (안 보이면 기기 설정 › 앱 › 알림을 확인해 주세요)' : '지금 이 기기로 알림을 한 번 보내 봐요', '', h('button.pa-inst-btn', { type: 'button', onclick: () => { const ok = Lab.notify('PAL 알림 테스트', '이 알림이 보이면 알림이 정상으로 오는 거예요.', 'test'); Lab.toast(ok ? '테스트 알림을 보냈어요. 화면 위나 알림 목록을 확인해 주세요.' : '알림을 보낼 수 없어요. 위의 “알림 허용”을 먼저 켜 주세요.'); } }, '테스트 알림 보내기')),
        row('wifi', '연결 상태 · 서버 시간', netTxt(nt), nt.online && nt.reachable !== false ? 'granted' : 'denied', h('button.pa-inst-btn', { type: 'button', onclick: async () => { Lab.toast('서버에 확인하는 중…'); await Lab.syncTime(3); draw(); } }, '지금 확인')),
        au.kind !== 'none' ? row('power', au.kind === 'pc' ? '윈도우 로그온 시 자동 실행' : '기기를 켜면 앱 자동 실행', au.kind === 'pc' ? '컴퓨터를 켜고 로그인하면 이 앱이 저절로 열려요' : (au.on && !au.ready ? '“다른 앱 위에 표시”를 허용해야 켜질 때 열려요. 설정 화면에서 허용해 주세요' : '기기를 켜면 이 앱이 저절로 열려요 (안드로이드 10 이상은 “다른 앱 위에 표시” 허용이 필요해요)'), au.on && au.ready ? 'granted' : 'default',
          h('button.pa-inst-btn', { type: 'button', onclick: async () => { const r = await Lab.setAutostart(!au.on); Lab.toast(r.on ? (r.ready ? '로그온 시 자동 실행을 켰어요' : '켰어요. 이제 “다른 앱 위에 표시”를 허용해 주세요') : '자동 실행을 껐어요'); draw(); } }, au.on ? '끄기' : '켜기')) : null,
        apk ? row('download', '앱 업데이트', apk.newer ? `새 버전이 있어요 (v${apk.latest.versionName}, 빌드 ${apk.latest.versionCode})` : apk.latest ? `최신 버전이에요 (빌드 ${apk.me.code})` : '업데이트 정보를 아직 못 받았어요', apk.newer ? 'default' : 'granted', apk.newer ? h('button.pa-inst-btn', { type: 'button', onclick: () => { close(); Lab.apkUpdateDialog(apk); } }, '업데이트') : null) : null,
        up && up.status !== 'dev' ? row('download', '앱 업데이트', Lab.updText(up) + (appKey === 'attend' ? ' · 설치 시간대 ' + String(up.installFrom).padStart(2, '0') + '~' + String(up.installTo).padStart(2, '0') + '시' : ' · 새 버전을 받으면 다시 시작할지 물어요') + ' · 현재 v' + up.current, up.status === 'ready' ? 'granted' : '', h('button.pa-inst-btn', { type: 'button', onclick: async () => { if (up.status === 'ready') { await pcu.install(); return; } const r = await pcu.check(); Lab.toast(Lab.updText(r)); setTimeout(draw, 800); } }, up.status === 'ready' ? '지금 설치' : '지금 확인')) : null,
      );
    };
    mount(back, h('div.pa-modal.pa-inst', h('div.pa-inst-head', h('h3', `${app.name} 권한`), h('button.pa-inst-x', { type: 'button', 'aria-label': '닫기', onclick: close }, 'svg:close:18')), h('p.pa-inst-sub', '처음 한 번만 설정하면 돼요. 아래 상태가 모두 “켜짐”이면 준비 끝이에요.'), body, h('div.pa-row', h('button.pri', { type: 'button', onclick: close }, '닫기'))));
    document.body.appendChild(back); draw(); back.addEventListener('click', (e) => { if (e.target === back) close(); });
    return { close, refresh: draw };
  };
})(window);
