/* PAL·LAGO 통합 안내 — 상단 배너 · 팝업 · 공지 카드 · 카운트다운 (+ 통합 안내 전용 페이지 /integration 의 데이터)
 * 관리자 화면(관리자 > 통합 공지)에서 고친 내용(settings/integration)을 읽어 홈페이지(PC·모바일)에 보여줘요.
 * 저장된 설정이 없으면 아래 DEFAULTS 로 보여주고, 관리자가 "사용 안 함"으로 저장하면 모두 숨겨요.
 * 시간은 항상 한국 시간(KST, +09:00)으로 적고, 카운트다운은 접속한 기기의 시계를 기준으로 줄어들어요.
 * 디자인은 일부러 차분하게: 단색, 얇은 선, 이모지·그라데이션·움직임 없음.
 * 관리자 미리보기와 /integration 페이지도 같은 코드를 써요: PalIntegration.build.{banner|notice|popup}(cfg), PalIntegration.load(cb)
 */
(function (g) {
  'use strict';
  var URL_CFG = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/integration.json';
  var CACHE = 'pal_integration_v2', POPKEY = 'pal_int_pop';

  // ---------- 기본값 ----------
  var DEFAULTS = {
    enabled: true, version: 1, showFrom: '', showUntil: '',
    title: 'PAL·LAGO 통합 안내',
    subtitle: 'PAL과 LAGO AI가 하나의 계정과 데이터로 통합됩니다.',
    body: [
      '- PAL과 LAGO AI의 계정·로그인 정보는 같은 Firebase 데이터베이스로 **통합이 완료**되었습니다.',
      '- 통합 운영과 약관 개정은 **한국 시간 {{통합일}}**부터 시작합니다.',
      '- PAL·LAGO 로그인 시 **구글 또는 이메일 중 한 가지**로 로그인합니다.',
      '- LAGO AI에서 처음 로그인했다면 PAL에서 약관에 동의해야 하고, PAL에서 먼저 로그인했다면 LAGO AI 약관에도 동의한 것으로 보아 자동으로 로그인됩니다.'
    ].join('\n'),
    milestones: [{ label: '통합 · 약관 개정 · 정식 운영 시작', at: '2026-12-01T00:00:00', note: '한국 시간 기준' }],
    // 글 안에 {{통합일}} 을 쓰면 첫 번째 일정의 날짜·시간(한국 시간)으로 바뀌어요. 통합일을 바꿔도 글을 따로 고치지 않아도 돼요.
    progress: [
      { label: '계정·로그인 정보(데이터베이스) 통합', done: true, note: 'PAL과 LAGO AI가 같은 계정 정보를 사용합니다.' },
      { label: '통합 로그인(SSO) 적용', done: true, note: '한 번 로그인하면 두 서비스에서 이어집니다.' },
      { label: '개정 약관 시행', done: false, note: '{{통합일}}' },
      { label: '통합 정식 운영', done: false, note: '{{통합일}}' }
    ],
    changes: [
      { title: '로그인', desc: '구글 또는 이메일 중 한 가지로 로그인하며, PAL과 LAGO AI에서 로그인 상태가 함께 이어집니다.' },
      { title: '개인정보', desc: '개인정보와 계정 정보는 PAL과 LAGO AI에서 공유되며, 통합된 개인정보처리방침이 적용됩니다.' },
      { title: '약관', desc: '개정 약관은 {{통합일}}부터 시행됩니다. 처음 접속하는 서비스에서 약관 동의를 한 번 받습니다.' }
    ],
    faq: [
      { q: '언제부터 통합되나요?', a: '한국 시간 {{통합일}}부터 통합 운영과 개정 약관이 시행됩니다. 계정·로그인 정보(데이터베이스) 통합은 이미 완료되었습니다.' },
      { q: '기존 PAL 계정을 그대로 쓸 수 있나요?', a: '네. 기존 PAL 계정과 이용 내역은 그대로 유지되며 따로 옮기거나 다시 가입하실 필요가 없습니다.' },
      { q: 'LAGO AI 계정은 어떻게 되나요?', a: 'LAGO AI와 PAL은 같은 계정 정보를 사용하므로, 같은 구글 계정이나 이메일로 로그인하시면 됩니다.' },
      { q: '로그인은 어떻게 하나요?', a: '구글 또는 이메일 중 한 가지 방식으로 로그인합니다. 한 번 로그인하면 PAL과 LAGO AI에서 로그인이 이어집니다.' },
      { q: '약관 동의는 어떻게 되나요?', a: 'LAGO AI에서 처음 로그인했다면 PAL에서 약관에 동의해야 합니다. PAL에서 먼저 로그인했다면 LAGO AI 약관에도 동의한 것으로 보고 자동으로 로그인됩니다.' },
      { q: '구글과 이메일 로그인을 둘 다 쓰면 어떻게 되나요?', a: '로그인 방식마다 별도 계정으로 인식될 수 있으니, 사용하시던 한 가지 방식으로 계속 로그인해 주세요.' },
      { q: '문의는 어디로 하나요?', a: '홈페이지 왼쪽 아래 상담 창이나 고객지원 페이지에 남겨 주시면 확인 후 답변드립니다.' }
    ],
    theme: { preset: 'navy', c1: '#0B2A6F', c2: '#0B2A6F', fg: 'light' },
    logo: { src: '', alt: 'PAL', show: true },
    link: { label: '자세히 보기', url: '/integration' },
    link2: { label: '개정 약관 확인', url: '/terms' },
    countdown: { enabled: true, target: 'next', doneText: '통합이 완료되었습니다. 이제 PAL·LAGO를 하나의 계정으로 이용하세요.', hideAfterDays: 7 },
    popup: { enabled: true, frequency: 'daily', delay: 1, closable: true, showHideToday: true, confirmLabel: '확인', showLink: true },
    banner: { enabled: true, text: 'PAL과 LAGO AI가 하나로 통합됩니다', dismissible: true, showCountdown: true, showLink: true },
    notice: { enabled: true, showTimeline: true }
  };
  var PRESETS = {
    navy: { name: '네이비', c1: '#0B2A6F' },
    ink: { name: '잉크', c1: '#1B2030' },
    indigo: { name: '남보라', c1: '#3A3494' },
    teal: { name: '청록', c1: '#0F5C5A' },
    wine: { name: '와인', c1: '#7A2237' }
  };
  var FREQ = { always: '열 때마다', session: '브라우저를 켠 동안 한 번', daily: '하루에 한 번', once: '한 번 닫으면 다시 안 보임' };

  // ---------- 값 정리 ----------
  function str(v, d, max) { return typeof v === 'string' ? v.slice(0, max || 500) : d; }
  function ts(v, d, max) { return str(v, d, max).trim(); }
  function bool(v, d) { return typeof v === 'boolean' ? v : d; }
  function num(v, d, lo, hi) { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; }
  function color(v, d) { return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? v : d; }
  function safeUrl(u) { u = String(u || '').trim(); return (/^\/(?!\/)/.test(u) || /^https:\/\//i.test(u)) ? u.slice(0, 500) : ''; }
  function safeImg(u) {
    u = String(u || '').trim();
    if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(u) && u.length <= 120000) return u;
    return safeUrl(u);
  }
  // "2026-12-01T00:00" / "2026-12-01 00:00:00" (항상 한국 시간으로 봐요) → 밀리초, 잘못되면 NaN
  function parseAt(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(s || '').trim());
    if (!m) return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5], +(m[6] || 0));
  }
  function toInput(ms) {
    var d = new Date(ms + 9 * 3600e3), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + 'T' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds());
  }
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function kst(ms) { // "2026.12.01(화) 0시" · 분·초가 있으면 "0시 30분 15초"
    var d = new Date(ms + 9 * 3600e3), p = function (n) { return String(n).padStart(2, '0'); };
    var t = d.getUTCHours() + '시' + (d.getUTCMinutes() || d.getUTCSeconds() ? ' ' + d.getUTCMinutes() + '분' : '') + (d.getUTCSeconds() ? ' ' + d.getUTCSeconds() + '초' : '');
    return d.getUTCFullYear() + '.' + p(d.getUTCMonth() + 1) + '.' + p(d.getUTCDate()) + '(' + DOW[d.getUTCDay()] + ') ' + t;
  }
  function list(v, d, n, fn) { return (Array.isArray(v) ? v : d).slice(0, n).map(function (x) { return fn(x || {}); }); }

  function normalize(raw) {
    var r = raw && typeof raw === 'object' ? raw : {}, D = DEFAULTS;
    var th = r.theme || {}, lg = r.logo || {}, lk = r.link || {}, l2 = r.link2 || {}, cd = r.countdown || {}, po = r.popup || {}, ba = r.banner || {}, no = r.notice || {};
    var preset = PRESETS[th.preset] ? th.preset : (th.preset === 'custom' ? 'custom' : D.theme.preset);
    var c1 = preset === 'custom' ? color(th.c1, D.theme.c1) : PRESETS[preset].c1;
    var out = {
      enabled: bool(r.enabled, D.enabled), version: num(r.version, 1, 1, 1e9),
      showFrom: str(r.showFrom, '', 30), showUntil: str(r.showUntil, '', 30),
      title: str(r.title, D.title, 120), subtitle: str(r.subtitle, D.subtitle, 200), body: str(r.body, D.body, 4000),
      milestones: list(r.milestones, D.milestones, 8, function (m) { return { label: str(m.label, '', 120), at: str(m.at, '', 30), note: str(m.note, '', 200) }; }).filter(function (m) { return !isNaN(parseAt(m.at)); }),
      progress: list(r.progress, D.progress, 12, function (x) { return { label: ts(x.label, '', 120), done: x.done === true, note: ts(x.note, '', 200) }; }).filter(function (x) { return x.label; }),
      changes: list(r.changes, D.changes, 8, function (x) { return { title: ts(x.title, '', 60), desc: ts(x.desc, '', 400) }; }).filter(function (x) { return x.title; }),
      faq: list(r.faq, D.faq, 30, function (x) { return { q: ts(x.q, '', 200), a: ts(x.a, '', 1500) }; }).filter(function (x) { return x.q && x.a; }),
      theme: { preset: preset, c1: c1, c2: c1, fg: th.fg === 'dark' ? 'dark' : 'light' },
      logo: { src: safeImg(lg.src), alt: str(lg.alt, 'PAL', 60), show: bool(lg.show, true) },
      link: { label: str(lk.label, D.link.label, 40), url: safeUrl(lk.url) },
      link2: { label: str(l2.label, D.link2.label, 40), url: safeUrl(l2.url) },
      countdown: { enabled: bool(cd.enabled, true), target: cd.target === 'next' || cd.target === undefined ? 'next' : String(num(cd.target, 0, 0, 7)), doneText: str(cd.doneText, D.countdown.doneText, 300), hideAfterDays: num(cd.hideAfterDays, 7, 0, 365) },
      popup: { enabled: bool(po.enabled, true), frequency: FREQ[po.frequency] ? po.frequency : 'daily', delay: num(po.delay, 1, 0, 30), closable: bool(po.closable, true), showHideToday: bool(po.showHideToday, true), confirmLabel: str(po.confirmLabel, D.popup.confirmLabel, 30), showLink: bool(po.showLink, true) },
      banner: { enabled: bool(ba.enabled, true), text: str(ba.text, D.banner.text, 200), dismissible: bool(ba.dismissible, true), showCountdown: bool(ba.showCountdown, true), showLink: bool(ba.showLink, true) },
      notice: { enabled: bool(no.enabled, true), showTimeline: bool(no.showTimeline, true) }
    };
    // {{통합일}} 치환
    var first = out.milestones.slice().sort(function (a, b) { return parseAt(a.at) - parseAt(b.at); })[0];
    var dateText = first ? kst(parseAt(first.at)) : '(일정 미정)';
    var fill = function (t) { return typeof t === 'string' ? t.split('{{통합일}}').join(dateText) : t; };
    out.subtitle = fill(out.subtitle); out.body = fill(out.body); out.countdown.doneText = fill(out.countdown.doneText); out.banner.text = fill(out.banner.text);
    out.progress.forEach(function (x) { x.label = fill(x.label); x.note = fill(x.note); });
    out.changes.forEach(function (x) { x.desc = fill(x.desc); });
    out.faq.forEach(function (x) { x.q = fill(x.q); x.a = fill(x.a); });
    // 예전 기본값(개정 약관 확인 → /terms)이 그대로 저장돼 있으면 새 기본값(통합 안내 페이지)으로 봐요. 직접 바꿔 둔 값은 건드리지 않아요.
    if (lk.url === '/terms' && lk.label === '개정 약관 확인') { out.link = { label: D.link.label, url: D.link.url }; if (!('link2' in r)) out.link2 = { label: D.link2.label, url: D.link2.url }; }
    if (!('link' in r) && !out.link.url) out.link.url = D.link.url;
    if (!('link2' in r) && !out.link2.url) out.link2.url = D.link2.url;
    if (!Array.isArray(r.milestones)) out.milestones = D.milestones.slice();
    out.milestones.sort(function (a, b) { return parseAt(a.at) - parseAt(b.at); });
    return out;
  }

  // ---------- 시간 계산 ----------
  function state(cfg, now) {
    now = now == null ? Date.now() : now;
    var ms = cfg.milestones.map(function (m) { return { label: m.label, note: m.note, at: parseAt(m.at) }; });
    var target = null, idx = -1;
    if (cfg.countdown.target === 'next') { for (var i = 0; i < ms.length; i++) if (ms[i].at > now) { target = ms[i]; idx = i; break; } }
    else { var k = Number(cfg.countdown.target); if (ms[k]) { target = ms[k]; idx = k; if (target.at <= now) target = null; } }
    var last = ms.length ? ms[ms.length - 1].at : NaN;
    return { ms: ms, target: target, idx: idx, done: !!ms.length && !target, last: last, now: now };
  }
  function visible(cfg, now) {
    if (!cfg.enabled) return false;
    now = now == null ? Date.now() : now;
    var f = parseAt(cfg.showFrom), u = parseAt(cfg.showUntil);
    if (!isNaN(f) && now < f) return false;
    if (!isNaN(u) && now > u) return false;
    var st = state(cfg, now);
    if (st.done && cfg.countdown.hideAfterDays > 0 && now > st.last + cfg.countdown.hideAfterDays * 86400e3) return false;
    return true;
  }
  function parts(diff) {
    var s = Math.max(0, Math.floor(diff / 1000));
    return { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
  }
  var pad = function (n) { return String(n).padStart(2, '0'); };

  // ---------- DOM 도우미 ----------
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function css() {
    if (document.getElementById('pal-int-css')) return;
    var s = document.createElement('style'); s.id = 'pal-int-css';
    s.textContent = [
      '.pal-int{--pi-ac:#0B2A6F;--pi-fg:#fff;--pi-card:#fff;--pi-ink:#1b2030;--pi-mut:#5b6376;--pi-line:#e1e5ee;--pi-soft:#f3f5fa;font-family:inherit;line-height:1.55}',
      '@media (prefers-color-scheme:dark){.pal-int{--pi-card:#171b25;--pi-ink:#e9ecf4;--pi-mut:#a6aec2;--pi-line:#2a3040;--pi-soft:#1e2330}}',
      '.pal-int.dark{--pi-fg:#1b2030}',
      /* 배너: 얇은 한 줄 */
      '.pal-int-banner{position:relative;z-index:30;display:flex;align-items:center;gap:6px 16px;flex-wrap:wrap;justify-content:center;padding:9px 44px 9px 16px;background:var(--pi-ac);color:var(--pi-fg);font-size:13px}',
      '.pal-int-banner .pi-lab{font-weight:700;opacity:.8;letter-spacing:.02em}',
      '.pal-int-banner .pi-txt{font-weight:600}',
      '.pal-int-banner .pi-sep{opacity:.35}',
      '.pal-int-banner a{color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px;white-space:nowrap}',
      '.pal-int-banner .pi-x{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:28px;height:28px;border:0;background:none;color:inherit;font-size:20px;line-height:1;cursor:pointer;opacity:.8}',
      '.pal-int-logo{height:20px;max-width:90px;object-fit:contain;flex:none}',
      '.pi-chip{font-variant-numeric:tabular-nums;font-weight:700;white-space:nowrap}',
      /* 카운트다운: 숫자 칸 */
      '.pi-cd{display:flex;gap:8px}',
      '.pi-cd>div{min-width:64px;padding:8px 6px 6px;border:1px solid var(--pi-line);border-radius:8px;background:var(--pi-card);color:var(--pi-ink);text-align:center;font-variant-numeric:tabular-nums}',
      '.pi-cd b{display:block;font-size:26px;line-height:1.15;font-weight:700}',
      '.pi-cd small{font-size:11px;color:var(--pi-mut)}',
      '.pi-cd.sm>div{min-width:52px;padding:6px 4px 4px}.pi-cd.sm b{font-size:19px}',
      '.pi-done{padding:10px 12px;border:1px solid var(--pi-line);border-radius:8px;background:var(--pi-soft);color:var(--pi-ink);font-size:14px}',
      /* 팝업 */
      '.pal-int-ov{position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;padding:16px;background:rgba(15,18,25,.55)}',
      '.pal-int-dlg{width:min(560px,100%);max-height:calc(100dvh - 32px);overflow:auto;border-radius:12px;border:1px solid var(--pi-line);border-top:4px solid var(--pi-ac);background:var(--pi-card);color:var(--pi-ink);box-shadow:0 12px 40px rgba(0,0,0,.28)}',
      '.pal-int-dlg .pi-head{position:relative;padding:22px 24px 6px}',
      '.pal-int-dlg .pi-kicker{font-size:12px;font-weight:700;color:var(--pi-ac);letter-spacing:.03em}',
      '@media (prefers-color-scheme:dark){.pal-int-dlg .pi-kicker{color:var(--pi-ink);opacity:.7}}',
      '.pal-int-dlg .pi-head h2{margin:6px 0 4px;font-size:clamp(20px,4.6vw,24px);line-height:1.3;font-weight:700}',
      '.pal-int-dlg .pi-head p{margin:0;color:var(--pi-mut);font-size:14px}',
      '.pal-int-dlg .pi-logo{height:30px;max-width:150px;object-fit:contain;display:block;margin:0 0 12px}',
      '.pal-int-dlg .pi-cdw{padding:14px 24px 0}',
      '.pal-int-dlg .pi-when{margin-top:10px;font-size:13px;color:var(--pi-mut)}',
      '.pal-int-dlg .pi-x{position:absolute;right:12px;top:14px;width:32px;height:32px;border:0;background:none;color:var(--pi-mut);font-size:22px;line-height:1;cursor:pointer}',
      '.pal-int-dlg .pi-bodywrap{padding:12px 24px 4px}',
      '.pi-body{font-size:14.5px;line-height:1.75}',
      '.pi-body p{margin:8px 0}.pi-body ul,.pi-body ol{margin:8px 0 8px 1.2em;display:grid;gap:6px}.pi-body ul{list-style:disc}.pi-body strong{font-weight:700}',
      '.pi-body h3{margin:14px 0 4px;font-size:15px}.pi-body a{color:var(--pi-ac);text-decoration:underline}',
      '.pi-tl{margin:14px 0 4px;padding:12px 14px;border:1px solid var(--pi-line);border-radius:8px;background:var(--pi-soft);font-size:13.5px}',
      '.pi-tl h4{margin:0 0 6px;font-size:12px;color:var(--pi-mut);font-weight:700}.pi-tl ol{margin:0;padding:0;list-style:none;display:grid;gap:8px}',
      '.pi-tl li{display:flex;gap:10px;align-items:flex-start}.pi-tl .dot{flex:none;width:8px;height:8px;border-radius:50%;margin-top:7px;background:var(--pi-ac)}.pi-tl li.past{color:var(--pi-mut)}.pi-tl li.past .dot{background:#9aa3b5}',
      '.pi-tl small{display:block;color:var(--pi-mut)}',
      '.pal-int-dlg .pi-foot{padding:14px 24px 20px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
      '.pal-int-dlg .pi-btn{display:inline-flex;align-items:center;justify-content:center;height:42px;padding:0 20px;border:1px solid var(--pi-ac);border-radius:8px;font:600 14px inherit;cursor:pointer;text-decoration:none}',
      '.pal-int-dlg .pi-btn.pri{background:var(--pi-ac);color:var(--pi-fg)}',
      '.pal-int-dlg .pi-btn.sec{background:transparent;color:var(--pi-ink);border-color:var(--pi-line)}',
      '.pal-int-dlg .pi-hide{margin-left:auto;border:0;background:none;color:var(--pi-mut);font-size:12.5px;cursor:pointer;text-decoration:underline;padding:4px}',
      /* 공지 카드 */
      '.pal-int-notice{margin:18px auto;max-width:1080px;border:1px solid var(--pi-line);border-left:4px solid var(--pi-ac);border-radius:10px;background:var(--pi-card);color:var(--pi-ink);padding:18px 20px}',
      '.pal-int-notice .pi-nh{display:flex;gap:14px 20px;align-items:flex-start;flex-wrap:wrap;justify-content:space-between}',
      '.pal-int-notice .pi-kicker{font-size:12px;font-weight:700;color:var(--pi-mut)}',
      '.pal-int-notice h3{margin:4px 0 2px;font-size:18px;line-height:1.35}',
      '.pal-int-notice .pi-sub{margin:0;font-size:13.5px;color:var(--pi-mut)}',
      '.pal-int-notice .pi-nb{margin-top:10px}',
      '.pal-int-notice .pi-cta{margin-top:12px;display:flex;gap:14px;flex-wrap:wrap}',
      '.pal-int-notice .pi-cta a{font-weight:700;font-size:14px;color:var(--pi-ac);text-decoration:underline;text-underline-offset:3px}',
      '@media (prefers-color-scheme:dark){.pal-int-notice .pi-cta a{color:var(--pi-ink)}}',
      '@media (max-width:560px){.pal-int-banner{padding:9px 38px 9px 12px;font-size:12.5px}.pi-cd>div{min-width:54px}.pi-cd b{font-size:22px}.pal-int-notice{margin:12px 10px}.pal-int-dlg .pi-head,.pal-int-dlg .pi-cdw,.pal-int-dlg .pi-bodywrap,.pal-int-dlg .pi-foot{padding-left:18px;padding-right:18px}}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function wrapTheme(cfg, node) {
    node.classList.add('pal-int'); if (cfg.theme.fg === 'dark') node.classList.add('dark');
    node.style.setProperty('--pi-ac', cfg.theme.c1);
    return node;
  }
  function logo(cfg, cls) { if (!cfg.logo.show || !cfg.logo.src) return null; var i = el('img', cls); i.src = cfg.logo.src; i.alt = cfg.logo.alt || 'PAL'; i.decoding = 'async'; return i; }
  function linkEl(l, cls) { if (!l.url || !l.label) return null; var a = el('a', cls, l.label); a.href = l.url; if (/^https:/i.test(l.url)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; }
  function bodyEl(cfg) {
    var box = el('div', 'pi-body');
    if (g.PalLegal && g.PalLegal.parseBody) {
      g.PalLegal.parseBody(cfg.body).forEach(function (s) { if (s.title) box.appendChild(el('h3', null, s.title)); s.nodes.forEach(function (n) { box.appendChild(n); }); });
    } else cfg.body.split(/\n+/).forEach(function (l) { if (l.trim()) box.appendChild(el('p', null, l.replace(/^[-*]\s+/, '').replace(/\*\*/g, ''))); });
    return box;
  }
  function timeline(cfg, st) {
    var w = el('div', 'pi-tl'); w.appendChild(el('h4', null, '일정 (한국 시간)'));
    var ol = el('ol');
    st.ms.forEach(function (m) {
      var li = el('li', m.at <= st.now ? 'past' : ''); li.appendChild(el('i', 'dot')); var t = el('div');
      t.appendChild(el('b', null, kst(m.at) + (m.label ? ' — ' + m.label : '') + (m.at <= st.now ? ' (완료)' : '')));
      if (m.note) t.appendChild(el('small', null, m.note));
      li.appendChild(t); ol.appendChild(li);
    });
    w.appendChild(ol); return w;
  }
  // 카운트다운 (data-pi-cd 요소는 1초마다 갱신)
  var tickers = [];
  function cdBox(cfg, small) { var w = el('div'); w.setAttribute('data-pi-cd', small ? 'box-sm' : 'box'); w.__cfg = cfg; tickers.push(w); paintCd(w); startTick(); return w; }
  function cdChip(cfg) { var c = el('span', 'pi-chip'); c.setAttribute('data-pi-cd', 'chip'); c.__cfg = cfg; tickers.push(c); paintCd(c); startTick(); return c; }
  function paintCd(node) {
    var cfg = node.__cfg, st = state(cfg), kind = node.getAttribute('data-pi-cd');
    if (!cfg.countdown.enabled) { node.hidden = true; return; }
    node.hidden = false;
    if (!st.target) {
      if (node.__k === 'done') return; node.__k = 'done'; node.textContent = '';
      if (kind === 'chip') node.appendChild(document.createTextNode(st.ms.length ? '통합 완료' : ''));
      else if (st.ms.length) { node.className = 'pi-done'; node.textContent = cfg.countdown.doneText; }
      else node.hidden = true;
      return;
    }
    var p = parts(st.target.at - st.now);
    if (kind === 'chip') {
      var t = '남은 시간 ' + (p.d > 0 ? p.d + '일 ' : '') + pad(p.h) + ':' + pad(p.m) + ':' + pad(p.s);
      if (node.__t !== t) { node.__t = t; node.textContent = t; }
      return;
    }
    if (node.__k !== 'run') {
      node.__k = 'run'; node.textContent = ''; node.className = 'pi-cd' + (kind === 'box-sm' ? ' sm' : '');
      [['d', '일'], ['h', '시간'], ['m', '분'], ['s', '초']].forEach(function (u) { var d = el('div'); d.appendChild(el('b', null, '00')); d.appendChild(el('small', null, u[1])); d.setAttribute('data-u', u[0]); node.appendChild(d); });
    }
    ['d', 'h', 'm', 's'].forEach(function (u) { var b = node.querySelector('[data-u="' + u + '"] b'); var v = u === 'd' ? String(p.d) : pad(p[u]); if (b && b.textContent !== v) b.textContent = v; });
  }
  var timer = 0;
  function startTick() {
    if (timer) return;
    timer = setInterval(function () {
      tickers = tickers.filter(function (n) { return n.isConnected; });
      tickers.forEach(paintCd);
      if (!tickers.length) { clearInterval(timer); timer = 0; }
    }, 1000);
  }

  // ---------- 구성 요소 ----------
  function banner(cfg, opts) {
    opts = opts || {}; css();
    var b = wrapTheme(cfg, el('div', 'pal-int-banner')); b.setAttribute('role', 'region'); b.setAttribute('aria-label', '통합 안내');
    var lg = logo(cfg, 'pal-int-logo'); if (lg) b.appendChild(lg);
    b.appendChild(el('span', 'pi-lab', '통합 안내'));
    b.appendChild(el('span', 'pi-txt', cfg.banner.text || cfg.title));
    var st = state(cfg);
    if (st.target) { b.appendChild(el('span', 'pi-sep', '|')); b.appendChild(el('span', null, kst(st.target.at))); }
    if (cfg.banner.showCountdown && cfg.countdown.enabled) { b.appendChild(el('span', 'pi-sep', '|')); b.appendChild(cdChip(cfg)); }
    if (cfg.banner.showLink) { var a = linkEl(cfg.link, ''); if (a) b.appendChild(a); }
    if (cfg.banner.dismissible && !opts.preview) {
      var x = el('button', 'pi-x', '×'); x.type = 'button'; x.setAttribute('aria-label', '배너 닫기');
      x.addEventListener('click', function () { try { sessionStorage.setItem('pal_int_bx', String(cfg.version)); } catch (e) {} b.remove(); });
      b.appendChild(x);
    }
    return b;
  }
  function notice(cfg) {
    css();
    var n = wrapTheme(cfg, el('section', 'pal-int-notice')); n.setAttribute('aria-label', '통합 공지');
    var h = el('div', 'pi-nh'); var l = el('div');
    var lg = logo(cfg, 'pal-int-logo'); if (lg) { lg.style.display = 'block'; lg.style.marginBottom = '8px'; l.appendChild(lg); }
    l.appendChild(el('div', 'pi-kicker', '공지')); l.appendChild(el('h3', null, cfg.title)); if (cfg.subtitle) l.appendChild(el('p', 'pi-sub', cfg.subtitle));
    h.appendChild(l);
    if (cfg.countdown.enabled) h.appendChild(cdBox(cfg, true));
    n.appendChild(h);
    var b = el('div', 'pi-nb'); b.appendChild(bodyEl(cfg));
    var st = state(cfg);
    if (cfg.notice.showTimeline && st.ms.length) b.appendChild(timeline(cfg, st));
    var a = linkEl(cfg.link, ''), a2 = linkEl(cfg.link2, '');
    if (a || a2) { var c = el('div', 'pi-cta'); if (a) c.appendChild(a); if (a2) c.appendChild(a2); b.appendChild(c); }
    n.appendChild(b); return n;
  }
  function popup(cfg, opts) {
    opts = opts || {}; css();
    var ov = el('div', 'pal-int-ov'); var dlg = wrapTheme(cfg, el('div', 'pal-int-dlg')); dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'pi-t');
    var head = el('div', 'pi-head');
    var lg = logo(cfg, 'pi-logo'); if (lg) head.appendChild(lg);
    head.appendChild(el('div', 'pi-kicker', '통합 안내'));
    var t = el('h2', null, cfg.title); t.id = 'pi-t'; head.appendChild(t);
    if (cfg.subtitle) head.appendChild(el('p', null, cfg.subtitle));
    dlg.appendChild(head);
    var st = state(cfg);
    if (cfg.countdown.enabled) {
      var cw = el('div', 'pi-cdw'); cw.appendChild(cdBox(cfg, false));
      if (st.target) cw.appendChild(el('div', 'pi-when', '한국 시간 ' + kst(st.target.at) + (st.target.label ? ' · ' + st.target.label : '')));
      dlg.appendChild(cw);
    }
    var opener = null, prevOv = '';
    function close(save) {
      if (!ov.isConnected) return; document.removeEventListener('keydown', onKey); ov.remove(); document.documentElement.style.overflow = prevOv;
      if (opener && opener.focus) try { opener.focus(); } catch (e) {}
      if (opts.onClose) opts.onClose(save);
    }
    if (cfg.popup.closable) { var xb = el('button', 'pi-x', '×'); xb.type = 'button'; xb.setAttribute('aria-label', '닫기'); xb.addEventListener('click', function () { close(); }); head.appendChild(xb); }
    var bw = el('div', 'pi-bodywrap'); bw.appendChild(bodyEl(cfg)); if (st.ms.length) bw.appendChild(timeline(cfg, st)); dlg.appendChild(bw);
    var foot = el('div', 'pi-foot');
    var a = cfg.popup.showLink ? linkEl(cfg.link, 'pi-btn pri') : null; if (a) foot.appendChild(a);
    var ok = el('button', 'pi-btn ' + (a ? 'sec' : 'pri'), cfg.popup.confirmLabel || '확인'); ok.type = 'button'; ok.addEventListener('click', function () { close(); }); foot.appendChild(ok);
    if (cfg.popup.showHideToday && !opts.preview) { var hb = el('button', 'pi-hide', '오늘 하루 보지 않기'); hb.type = 'button'; hb.addEventListener('click', function () { close('today'); }); foot.appendChild(hb); }
    dlg.appendChild(foot); ov.appendChild(dlg);
    function onKey(e) { if (e.key === 'Escape' && cfg.popup.closable) close(); }
    if (cfg.popup.closable) ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
    return { el: ov, open: function () { opener = document.activeElement; prevOv = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; document.body.appendChild(ov); document.addEventListener('keydown', onKey); dlg.scrollTop = 0; try { (a || ok).focus({ preventScroll: true }); } catch (e) {} dlg.scrollTop = 0; }, close: close };
  }

  // ---------- 설정 읽기 (홈 · /integration 공용) ----------
  function load(cb) {
    var cached = null; try { cached = JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (e) {}
    var applied = false, last = '';
    function apply(raw, fresh) { var cfg = normalize(raw), sig = JSON.stringify(cfg); if (applied && sig === last) return; applied = true; last = sig; cb(cfg, !fresh); }
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var to = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : 0;
    if (cached && cached.raw !== undefined) apply(cached.raw, false);
    fetch(URL_CFG, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : undefined; })
      .then(function (raw) {
        if (raw === undefined) { if (!applied) apply(null, true); return; }
        try { localStorage.setItem(CACHE, JSON.stringify({ raw: raw, t: Date.now() })); } catch (e) {}
        apply(raw, true);
      })
      .catch(function () { if (!applied) apply(null, true); })
      .then(function () { clearTimeout(to); });
  }

  // ---------- 홈페이지에 붙이기 ----------
  var cur = null, bannerEl = null, noticeEl = null, popupDone = false, obs = null;
  function popupDue(cfg) {
    var rec = {}; try { rec = JSON.parse(localStorage.getItem(POPKEY) || '{}') || {}; } catch (e) {}
    var now = Date.now();
    if (rec.hideUntil && now < rec.hideUntil && rec.v === cfg.version) return false;
    var f = cfg.popup.frequency;
    if (f === 'always') return true;
    if (f === 'session') { try { return sessionStorage.getItem('pal_int_ps') !== String(cfg.version); } catch (e) { return true; } }
    if (f === 'once') return rec.v !== cfg.version || !rec.seen;
    return rec.v !== cfg.version || !rec.t || now - rec.t > 86400e3;
  }
  function remember(cfg, how) {
    var rec = {}; try { rec = JSON.parse(localStorage.getItem(POPKEY) || '{}') || {}; } catch (e) {}
    if (rec.v !== cfg.version) rec = { v: cfg.version };
    rec.t = Date.now(); rec.seen = true; if (how === 'today') rec.hideUntil = Date.now() + 86400e3;
    try { localStorage.setItem(POPKEY, JSON.stringify(rec)); sessionStorage.setItem('pal_int_ps', String(cfg.version)); } catch (e) {}
  }
  function place() {
    if (!noticeEl) return;
    var host = document.querySelector('#main') || document.querySelector('main');
    if (!host) return;
    var hero = host.querySelector('.hero');
    if (noticeEl.parentNode === host && (hero ? noticeEl.previousElementSibling === hero : !noticeEl.previousElementSibling)) return;
    var ref = hero ? hero.nextSibling : host.firstChild;
    if (ref === noticeEl) return;
    host.insertBefore(noticeEl, ref);
  }
  function clear() {
    if (bannerEl) bannerEl.remove(); if (noticeEl) noticeEl.remove(); bannerEl = noticeEl = null; tickers = [];
    var o = document.querySelector('.pal-int-ov'); if (o) o.remove(); document.documentElement.style.overflow = '';
  }
  function mount(cfg, firstTime) {
    clear(); cur = cfg;
    if (!visible(cfg)) return;
    var bx = ''; try { bx = sessionStorage.getItem('pal_int_bx'); } catch (e) {}
    if (cfg.banner.enabled && bx !== String(cfg.version)) { bannerEl = banner(cfg); document.body.insertBefore(bannerEl, document.body.firstChild); }
    if (cfg.notice.enabled) {
      noticeEl = notice(cfg); place();
      var app = document.getElementById('app');
      if (app && !obs && g.MutationObserver) { obs = new MutationObserver(function () { place(); }); obs.observe(app, { childList: true }); }
    }
    if (firstTime && cfg.popup.enabled && !popupDone && popupDue(cfg)) {
      popupDone = true;
      setTimeout(function () { if (cur !== cfg || !visible(cfg)) return; popup(cfg, { onClose: function (how) { remember(cfg, how); } }).open(); }, Math.round(cfg.popup.delay * 1000));
    }
  }
  function run() { var first = true; load(function (cfg) { mount(cfg, first); first = false; }); }

  g.PalIntegration = { DEFAULTS: DEFAULTS, PRESETS: PRESETS, FREQ: FREQ, normalize: normalize, state: state, visible: visible, parseAt: parseAt, toInput: toInput, kst: kst, load: load, parts: parts, build: { banner: banner, notice: notice, popup: popup, cdBox: cdBox, cdChip: cdChip, body: bodyEl, timeline: timeline, css: css } };
  if (!g.PAL_INT_NO_AUTO && g.top === g) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  }
})(window);
