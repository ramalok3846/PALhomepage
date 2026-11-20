/* PAL·LAGO 통합 안내 — 큰 팝업 · 상단 배너 · 공지 카드 + 카운트다운
 * 관리자 화면(관리자 > 통합 공지)에서 고친 내용(settings/integration)을 읽어 홈페이지(PC·모바일)에 보여줘요.
 * 저장된 설정이 없으면 아래 DEFAULTS(기존 통합 안내 문구)로 보여주고, 관리자가 "사용 안 함"으로 저장하면 모두 숨겨요.
 * 시간은 항상 한국 시간(KST, +09:00)으로 적고, 카운트다운은 접속한 기기의 시계를 기준으로 줄어들어요.
 * 관리자 미리보기도 같은 코드를 써요: PalIntegration.build.{banner|notice|popup}(cfg)
 */
(function (g) {
  'use strict';
  var URL_CFG = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/integration.json';
  var CACHE = 'pal_integration_v1', POPKEY = 'pal_int_pop';

  // ---------- 기본값 (기존 홈페이지 통합 안내 문구) ----------
  var DEFAULTS = {
    enabled: true, version: 1, showFrom: '', showUntil: '',
    title: 'PAL•LAGO 통합 안내',
    subtitle: 'PAL과 LAGO AI가 하나로 통합돼요',
    body: [
      '- PAL과 LAGO AI는 하나로 통합됩니다. 통합과 약관 개정, 정식 운영은 **한국 시간 2026.12.01(화) 0시**부터 시작합니다.',
      '- PAL은 이미 통합 SSO를 사용하고 있으며, LAGO AI가 통합되면서 개인정보, 로그인, SSO 등이 PAL과 LAGO AI에서 모두 공유됩니다.',
      '- PAL•LAGO 로그인 시 **구글/이메일 중 한 가지**로 로그인해야 합니다.',
      '- LAGO AI에서 처음 로그인했다면 PAL에서 약관에 동의해야 하고, PAL에서 먼저 로그인했다면 LAGO AI의 약관에도 동의한 것으로 보아 자동 로그인됩니다.'
    ].join('\n'),
    milestones: [{ label: '통합 · 약관 개정 · 정식 운영 시작', at: '2026-12-01T00:00:00', note: '한국 시간 기준' }],
    theme: { preset: 'violet', c1: '#6a4be0', c2: '#a77bff', fg: 'light' },
    logo: { src: '', alt: 'PAL', show: true },
    link: { label: '개정 약관 확인', url: '/terms' },
    countdown: { enabled: true, target: 'next', doneText: '통합이 완료되었어요. 이제 PAL•LAGO를 하나의 계정으로 이용하세요.', hideAfterDays: 7 },
    popup: { enabled: true, frequency: 'daily', delay: 1, closable: true, showHideToday: true, confirmLabel: '확인했어요', showLink: true },
    banner: { enabled: true, text: 'PAL과 LAGO AI가 하나로 통합돼요', dismissible: true, showCountdown: true, showLink: true },
    notice: { enabled: true, showTimeline: true }
  };
  var PRESETS = {
    violet: { name: '보라', c1: '#6a4be0', c2: '#a77bff' },
    pink: { name: '핑크', c1: '#e0409a', c2: '#ff8fb8' },
    blue: { name: '파랑', c1: '#2563eb', c2: '#38bdf8' },
    sunset: { name: '노을', c1: '#ff6a3d', c2: '#ff3d86' },
    mint: { name: '민트', c1: '#0e9f78', c2: '#22d3ee' },
    night: { name: '밤하늘', c1: '#1e1b4b', c2: '#6d28d9' }
  };
  var FREQ = { always: '열 때마다', session: '브라우저를 켠 동안 한 번', daily: '하루에 한 번', once: '한 번 닫으면 다시 안 보임' };

  // ---------- 값 정리 ----------
  function str(v, d, max) { return typeof v === 'string' ? v.slice(0, max || 500) : d; }
  function bool(v, d) { return typeof v === 'boolean' ? v : d; }
  function num(v, d, lo, hi) { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; }
  function color(v, d) { return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? v : d; }
  function safeUrl(u) { u = String(u || '').trim(); return (/^\/(?!\/)/.test(u) || /^https:\/\//i.test(u)) ? u.slice(0, 500) : ''; }
  function safeImg(u) {
    u = String(u || '').trim();
    if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(u) && u.length <= 120000) return u;
    return safeUrl(u);
  }
  // "2026-12-01T00:00" / "2026-12-01 00:00:00" (+09:00 은 생략 가능, 항상 한국 시간으로 봐요) → 밀리초, 잘못되면 NaN
  function parseAt(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(s || '').trim());
    if (!m) return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 9, +m[5], +(m[6] || 0));
  }
  function toInput(ms) { // 밀리초 → "YYYY-MM-DDTHH:mm:ss" (한국 시간)
    var d = new Date(ms + 9 * 3600e3), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + 'T' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds());
  }
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function kst(ms) { // "2026.12.01(화) 0시" · 분이 있으면 "0시 30분"
    var d = new Date(ms + 9 * 3600e3), p = function (n) { return String(n).padStart(2, '0'); };
    var t = d.getUTCHours() + '시' + (d.getUTCMinutes() || d.getUTCSeconds() ? ' ' + d.getUTCMinutes() + '분' : '') + (d.getUTCSeconds() ? ' ' + d.getUTCSeconds() + '초' : '');
    return d.getUTCFullYear() + '.' + p(d.getUTCMonth() + 1) + '.' + p(d.getUTCDate()) + '(' + DOW[d.getUTCDay()] + ') ' + t;
  }

  function normalize(raw) {
    var r = raw && typeof raw === 'object' ? raw : {}, D = DEFAULTS;
    var th = r.theme || {}, lg = r.logo || {}, lk = r.link || {}, cd = r.countdown || {}, po = r.popup || {}, ba = r.banner || {}, no = r.notice || {};
    var preset = PRESETS[th.preset] ? th.preset : (th.preset === 'custom' ? 'custom' : D.theme.preset);
    var base = PRESETS[preset] || D.theme;
    var ms = Array.isArray(r.milestones) ? r.milestones : D.milestones;
    var out = {
      enabled: bool(r.enabled, D.enabled), version: num(r.version, 1, 1, 1e9),
      showFrom: str(r.showFrom, '', 30), showUntil: str(r.showUntil, '', 30),
      title: str(r.title, D.title, 120), subtitle: str(r.subtitle, D.subtitle, 200), body: str(r.body, D.body, 4000),
      milestones: ms.slice(0, 8).map(function (m) { m = m || {}; return { label: str(m.label, '', 120), at: str(m.at, '', 30), note: str(m.note, '', 200) }; }).filter(function (m) { return !isNaN(parseAt(m.at)); }),
      theme: { preset: preset, c1: preset === 'custom' ? color(th.c1, D.theme.c1) : base.c1, c2: preset === 'custom' ? color(th.c2, D.theme.c2) : base.c2, fg: th.fg === 'dark' ? 'dark' : 'light' },
      logo: { src: safeImg(lg.src), alt: str(lg.alt, 'PAL', 60), show: bool(lg.show, true) },
      link: { label: str(lk.label, D.link.label, 40), url: safeUrl(lk.url) },
      countdown: { enabled: bool(cd.enabled, true), target: cd.target === 'next' || cd.target === undefined ? 'next' : String(num(cd.target, 0, 0, 7)), doneText: str(cd.doneText, D.countdown.doneText, 300), hideAfterDays: num(cd.hideAfterDays, 7, 0, 365) },
      popup: { enabled: bool(po.enabled, true), frequency: FREQ[po.frequency] ? po.frequency : 'daily', delay: num(po.delay, 1, 0, 30), closable: bool(po.closable, true), showHideToday: bool(po.showHideToday, true), confirmLabel: str(po.confirmLabel, D.popup.confirmLabel, 30), showLink: bool(po.showLink, true) },
      banner: { enabled: bool(ba.enabled, true), text: str(ba.text, D.banner.text, 200), dismissible: bool(ba.dismissible, true), showCountdown: bool(ba.showCountdown, true), showLink: bool(ba.showLink, true) },
      notice: { enabled: bool(no.enabled, true), showTimeline: bool(no.showTimeline, true) }
    };
    if (!out.link.url && !('link' in r)) out.link.url = D.link.url;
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
      '.pal-int{--pi-c1:#6a4be0;--pi-c2:#a77bff;--pi-fg:#fff;--pi-fg2:rgba(255,255,255,.86);font-family:inherit}',
      '.pal-int.dark{--pi-fg:#1a1340;--pi-fg2:rgba(26,19,64,.78)}',
      '.pal-int-grad{background:linear-gradient(120deg,var(--pi-c1),var(--pi-c2));color:var(--pi-fg)}',
      /* 배너 */
      '.pal-int-banner{position:relative;z-index:30;display:flex;align-items:center;gap:10px 14px;flex-wrap:wrap;justify-content:center;padding:10px 44px 10px 16px;font-size:14px;line-height:1.4;box-shadow:0 2px 14px rgba(40,20,120,.25)}',
      '.pal-int-banner .pi-badge{flex:none}',
      '.pal-int-banner .pi-txt{font-weight:700}',
      '.pal-int-banner .pi-x{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:28px;height:28px;border:0;border-radius:50%;background:rgba(255,255,255,.22);color:inherit;cursor:pointer;font-size:16px;line-height:1}',
      '.pal-int-logo{height:26px;max-width:110px;object-fit:contain;flex:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.2))}',
      '.pi-badge{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.22);font-weight:800;font-size:12px;letter-spacing:.02em}',
      '.pi-link{display:inline-flex;align-items:center;height:30px;padding:0 14px;border-radius:999px;background:#fff;color:var(--pi-c1);font-weight:800;font-size:13px;text-decoration:none;white-space:nowrap}',
      '.pal-int.dark .pi-link{background:#1a1340;color:#fff}',
      '.pi-chip{display:inline-flex;gap:6px;align-items:baseline;padding:3px 12px;border-radius:999px;background:rgba(0,0,0,.2);font-variant-numeric:tabular-nums;font-weight:800;font-size:13px;white-space:nowrap}',
      '.pal-int.dark .pi-chip{background:rgba(255,255,255,.55)}',
      /* 카운트다운 박스 */
      '.pi-cd{display:flex;gap:8px;justify-content:center}',
      '.pi-cd>div{min-width:62px;padding:10px 6px;border-radius:14px;background:rgba(255,255,255,.2);text-align:center;font-variant-numeric:tabular-nums}',
      '.pi-cd b{display:block;font-size:30px;line-height:1.1}',
      '.pi-cd small{font-size:11px;opacity:.85;font-weight:700}',
      '.pi-cd.sm>div{min-width:52px;padding:7px 4px}.pi-cd.sm b{font-size:22px}',
      '.pi-done{padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.2);font-weight:700;text-align:center;line-height:1.5}',
      /* 팝업 */
      '.pal-int-ov{position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;padding:16px;background:rgba(18,10,50,.62);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);animation:pi-fade .25s}',
      '.pal-int-dlg{width:min(580px,100%);max-height:calc(100dvh - 32px);overflow:auto;border-radius:26px;background:var(--pi-card,#fff);color:var(--pi-ink,#241c4a);box-shadow:0 30px 80px rgba(0,0,0,.45);animation:pi-pop .32s cubic-bezier(.2,.9,.3,1.2)}',
      '@media (prefers-color-scheme:dark){.pal-int-dlg{--pi-card:#1b1634;--pi-ink:#efeaff}}',
      '.pal-int-dlg .pi-head{position:relative;padding:26px 24px 22px;text-align:center}',
      '.pal-int-dlg .pi-head h2{margin:12px 0 4px;font-size:clamp(22px,5vw,28px);line-height:1.25}',
      '.pal-int-dlg .pi-head p{margin:0 0 16px;color:var(--pi-fg2);font-size:15px}',
      '.pal-int-dlg .pi-logo{height:44px;max-width:180px;object-fit:contain;display:block;margin:0 auto 4px}',
      '.pal-int-dlg .pi-when{margin-top:12px;font-size:13px;font-weight:700;opacity:.92}',
      '.pal-int-dlg .pi-x{position:absolute;right:12px;top:12px;width:34px;height:34px;border:0;border-radius:50%;background:rgba(255,255,255,.25);color:inherit;font-size:18px;cursor:pointer}',
      '.pal-int-dlg .pi-bodywrap{padding:18px 24px 6px}',
      '.pi-body{font-size:14.5px;line-height:1.7}',
      '.pi-body p{margin:8px 0}.pi-body ul,.pi-body ol{margin:8px 0 8px 1.2em;display:grid;gap:6px}.pi-body ul{list-style:disc}.pi-body strong{color:var(--pi-c1)}',
      '.pi-body h3{margin:14px 0 4px;font-size:15px}.pi-body a{color:var(--pi-c1);font-weight:700}',
      '.pi-tl{margin:14px 0 4px;padding:12px 14px;border-radius:14px;background:rgba(122,92,240,.08);border:1px solid rgba(122,92,240,.18);font-size:13.5px}',
      '.pi-tl h4{margin:0 0 6px;font-size:13px;opacity:.8}.pi-tl ol{margin:0;padding:0;list-style:none;display:grid;gap:6px}',
      '.pi-tl li{display:flex;gap:8px;align-items:flex-start}.pi-tl .dot{flex:none;width:10px;height:10px;border-radius:50%;margin-top:5px;background:var(--pi-c1)}.pi-tl li.past{opacity:.55}.pi-tl li.past .dot{background:#999}',
      '.pi-tl small{display:block;opacity:.75}',
      '.pal-int-dlg .pi-foot{padding:14px 24px 22px;display:grid;gap:8px}',
      '.pal-int-dlg .pi-btn{display:flex;align-items:center;justify-content:center;height:48px;border:0;border-radius:14px;font:800 15px inherit;cursor:pointer;text-decoration:none}',
      '.pal-int-dlg .pi-btn.pri{background:linear-gradient(120deg,var(--pi-c1),var(--pi-c2));color:var(--pi-fg)}',
      '.pal-int-dlg .pi-btn.sec{background:rgba(122,92,240,.1);color:var(--pi-c1)}',
      '.pal-int-dlg .pi-hide{border:0;background:none;color:inherit;opacity:.65;font-size:12.5px;cursor:pointer;text-decoration:underline;padding:4px}',
      /* 공지 카드 */
      '.pal-int-notice{margin:18px auto;max-width:1080px;border-radius:22px;overflow:hidden;box-shadow:0 10px 34px rgba(60,30,160,.18);background:var(--pi-card,#fff);color:var(--pi-ink,#241c4a)}',
      '@media (prefers-color-scheme:dark){.pal-int-notice{--pi-card:#1b1634;--pi-ink:#efeaff}}',
      '.pal-int-notice .pi-nh{display:flex;gap:14px;align-items:center;flex-wrap:wrap;justify-content:space-between;padding:16px 20px}',
      '.pal-int-notice .pi-nh h3{margin:6px 0 0;font-size:19px;line-height:1.3}',
      '.pal-int-notice .pi-nh p{margin:2px 0 0;font-size:13.5px;color:var(--pi-fg2)}',
      '.pal-int-notice .pi-nb{padding:14px 20px 18px}',
      '.pal-int-notice .pi-cta{margin-top:12px;display:flex;gap:8px;flex-wrap:wrap}',
      '.pal-int-notice .pi-cta a{display:inline-flex;align-items:center;height:40px;padding:0 18px;border-radius:12px;background:linear-gradient(120deg,var(--pi-c1),var(--pi-c2));color:var(--pi-fg);font-weight:800;text-decoration:none;font-size:14px}',
      '@media (max-width:560px){.pal-int-banner{padding:10px 40px 10px 12px;font-size:13px}.pi-cd>div{min-width:54px}.pi-cd b{font-size:24px}.pal-int-notice{margin:12px 10px;border-radius:18px}}',
      '@keyframes pi-fade{from{opacity:0}to{opacity:1}}@keyframes pi-pop{from{opacity:0;transform:translateY(18px) scale(.96)}to{opacity:1;transform:none}}',
      '@media (prefers-reduced-motion:reduce){.pal-int-ov,.pal-int-dlg{animation:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function wrapTheme(cfg, node) { // 색상 변수를 가진 컨테이너
    node.classList.add('pal-int'); if (cfg.theme.fg === 'dark') node.classList.add('dark');
    node.style.setProperty('--pi-c1', cfg.theme.c1); node.style.setProperty('--pi-c2', cfg.theme.c2);
    return node;
  }
  function logo(cfg, cls) { if (!cfg.logo.show || !cfg.logo.src) return null; var i = el('img', cls); i.src = cfg.logo.src; i.alt = cfg.logo.alt || 'PAL'; i.decoding = 'async'; return i; }
  function linkEl(cfg, cls) { if (!cfg.link.url || !cfg.link.label) return null; var a = el('a', cls, cfg.link.label); a.href = cfg.link.url; if (/^https:/i.test(cfg.link.url)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; }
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
      t.appendChild(el('b', null, (m.at <= st.now ? '✓ ' : '') + kst(m.at) + (m.label ? ' — ' + m.label : '')));
      if (m.note) t.appendChild(el('small', null, m.note));
      li.appendChild(t); ol.appendChild(li);
    });
    w.appendChild(ol); return w;
  }
  // 카운트다운 (data-pi-cd 요소는 1초마다 갱신)
  var tickers = [];
  function cdBox(cfg, small) {
    var wrap = el('div'); wrap.setAttribute('data-pi-cd', small ? 'box-sm' : 'box');
    wrap.__cfg = cfg; tickers.push(wrap); paintCd(wrap); startTick(); return wrap;
  }
  function cdChip(cfg) { var c = el('span', 'pi-chip'); c.setAttribute('data-pi-cd', 'chip'); c.__cfg = cfg; tickers.push(c); paintCd(c); startTick(); return c; }
  function paintCd(node) {
    var cfg = node.__cfg, st = state(cfg), kind = node.getAttribute('data-pi-cd');
    if (!cfg.countdown.enabled) { node.hidden = true; return; }
    node.hidden = false;
    if (!st.target) { // 끝났거나 일정 없음
      var key = 'done'; if (node.__k === key) return; node.__k = key; node.textContent = '';
      if (kind === 'chip') node.appendChild(document.createTextNode(st.ms.length ? '통합 완료' : ''));
      else if (st.ms.length) { node.className = 'pi-done'; node.textContent = cfg.countdown.doneText; }
      else node.hidden = true;
      return;
    }
    var p = parts(st.target.at - st.now);
    if (kind === 'chip') {
      var t = (p.d > 0 ? 'D-' + p.d + ' ' : '') + pad(p.h) + ':' + pad(p.m) + ':' + pad(p.s);
      if (node.__t !== t) { node.__t = t; node.textContent = ''; node.appendChild(el('span', null, '⏳')); node.appendChild(el('span', null, t)); }
      return;
    }
    if (node.__k !== 'run') { node.__k = 'run'; node.textContent = ''; node.className = 'pi-cd' + (kind === 'box-sm' ? ' sm' : '');
      [['d', '일'], ['h', '시간'], ['m', '분'], ['s', '초']].forEach(function (u) { var d = el('div'); d.appendChild(el('b', null, '00')); d.appendChild(el('small', null, u[1])); d.setAttribute('data-u', u[0]); node.appendChild(d); }); }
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
    var b = wrapTheme(cfg, el('div', 'pal-int-banner pal-int-grad')); b.setAttribute('role', 'region'); b.setAttribute('aria-label', '통합 안내');
    var lg = logo(cfg, 'pal-int-logo'); if (lg) b.appendChild(lg);
    b.appendChild(el('span', 'pi-badge', '📢 통합 안내'));
    b.appendChild(el('span', 'pi-txt', cfg.banner.text || cfg.title));
    var st = state(cfg);
    if (st.target) { var when = el('span', null, '⏰ ' + kst(st.target.at)); when.style.opacity = '.92'; when.style.fontWeight = '600'; b.appendChild(when); }
    if (cfg.banner.showCountdown && cfg.countdown.enabled) b.appendChild(cdChip(cfg));
    if (cfg.banner.showLink) { var a = linkEl(cfg, 'pi-link'); if (a) b.appendChild(a); }
    if (cfg.banner.dismissible && !opts.preview) {
      var x = el('button', 'pi-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', '배너 닫기');
      x.addEventListener('click', function () { try { sessionStorage.setItem('pal_int_bx', String(cfg.version)); } catch (e) {} b.remove(); });
      b.appendChild(x);
    }
    return b;
  }
  function notice(cfg) {
    css();
    var n = wrapTheme(cfg, el('section', 'pal-int-notice')); n.setAttribute('aria-label', '통합 공지');
    var h = el('div', 'pi-nh pal-int-grad'); var l = el('div');
    var lg = logo(cfg, 'pal-int-logo'); if (lg) { lg.style.marginBottom = '6px'; lg.style.display = 'block'; l.appendChild(lg); }
    l.appendChild(el('span', 'pi-badge', '📢 공지')); l.appendChild(el('h3', null, cfg.title)); if (cfg.subtitle) l.appendChild(el('p', null, cfg.subtitle));
    h.appendChild(l);
    if (cfg.countdown.enabled) { var cd = cdBox(cfg, true); h.appendChild(cd); }
    n.appendChild(h);
    var b = el('div', 'pi-nb'); b.appendChild(bodyEl(cfg));
    var st = state(cfg);
    if (cfg.notice.showTimeline && st.ms.length) b.appendChild(timeline(cfg, st));
    var a = linkEl(cfg, ''); if (a) { var c = el('div', 'pi-cta'); c.appendChild(a); b.appendChild(c); }
    n.appendChild(b); return n;
  }
  function popup(cfg, opts) {
    opts = opts || {}; css();
    var ov = el('div', 'pal-int-ov'); var dlg = wrapTheme(cfg, el('div', 'pal-int-dlg')); dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'pi-t');
    var head = el('div', 'pi-head pal-int-grad');
    var lg = logo(cfg, 'pi-logo'); if (lg) head.appendChild(lg);
    head.appendChild(el('span', 'pi-badge', '📢 통합 안내'));
    var t = el('h2', null, cfg.title); t.id = 'pi-t'; head.appendChild(t);
    if (cfg.subtitle) head.appendChild(el('p', null, cfg.subtitle)); else head.appendChild(el('p', null, ''));
    var st = state(cfg);
    if (cfg.countdown.enabled) head.appendChild(cdBox(cfg, false));
    if (st.target) head.appendChild(el('div', 'pi-when', '⏰ 한국 시간 ' + kst(st.target.at) + (st.target.label ? ' · ' + st.target.label : '')));
    var closeBtn = null;
    function close(save) {
      if (!ov.isConnected) return; document.removeEventListener('keydown', onKey); ov.remove(); document.documentElement.style.overflow = prevOv;
      if (opener && opener.focus) try { opener.focus(); } catch (e) {}
      if (opts.onClose) opts.onClose(save);
    }
    if (cfg.popup.closable) { closeBtn = el('button', 'pi-x', '✕'); closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', '닫기'); closeBtn.addEventListener('click', function () { close(); }); head.appendChild(closeBtn); }
    dlg.appendChild(head);
    var bw = el('div', 'pi-bodywrap'); bw.appendChild(bodyEl(cfg)); if (st.ms.length) bw.appendChild(timeline(cfg, st)); dlg.appendChild(bw);
    var foot = el('div', 'pi-foot');
    var a = cfg.popup.showLink ? linkEl(cfg, 'pi-btn pri') : null; if (a) foot.appendChild(a);
    var ok = el('button', 'pi-btn ' + (a ? 'sec' : 'pri'), cfg.popup.confirmLabel || '확인'); ok.type = 'button'; ok.addEventListener('click', function () { close(); }); foot.appendChild(ok);
    if (cfg.popup.showHideToday && !opts.preview) { var hb = el('button', 'pi-hide', '오늘 하루 보지 않기'); hb.type = 'button'; hb.addEventListener('click', function () { close('today'); }); foot.appendChild(hb); }
    dlg.appendChild(foot); ov.appendChild(dlg);
    var opener = null, prevOv = '';
    function onKey(e) { if (e.key === 'Escape' && cfg.popup.closable) close(); }
    if (cfg.popup.closable) ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
    return { el: ov, open: function () { opener = document.activeElement; prevOv = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; document.body.appendChild(ov); document.addEventListener('keydown', onKey); dlg.scrollTop = 0; try { (a || ok).focus({ preventScroll: true }); } catch (e) {} dlg.scrollTop = 0; }, close: close };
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
    return rec.v !== cfg.version || !rec.t || now - rec.t > 86400e3; // daily
  }
  function remember(cfg, how) {
    var rec = {}; try { rec = JSON.parse(localStorage.getItem(POPKEY) || '{}') || {}; } catch (e) {}
    if (rec.v !== cfg.version) rec = { v: cfg.version };
    rec.t = Date.now(); rec.seen = true; if (how === 'today') rec.hideUntil = Date.now() + 86400e3;
    try { localStorage.setItem(POPKEY, JSON.stringify(rec)); sessionStorage.setItem('pal_int_ps', String(cfg.version)); } catch (e) {}
  }
  function place() { // 공지 카드: 히어로 아래(홈 내용이 다시 그려져도 다시 붙여요)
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
    if (cfg.banner.enabled && bx !== String(cfg.version)) {
      bannerEl = banner(cfg); document.body.insertBefore(bannerEl, document.body.firstChild);
    }
    if (cfg.notice.enabled) {
      noticeEl = notice(cfg); place();
      var app = document.getElementById('app');
      if (app && !obs && g.MutationObserver) { obs = new MutationObserver(function () { place(); }); obs.observe(app, { childList: true }); }
    }
    if (firstTime && cfg.popup.enabled && !popupDone && popupDue(cfg)) {
      popupDone = true;
      setTimeout(function () { if (cur !== cfg || !visible(cfg)) return; var p = popup(cfg, { onClose: function (how) { remember(cfg, how); } }); p.open(); }, Math.round(cfg.popup.delay * 1000));
    }
  }
  function load() {
    var cached = null; try { cached = JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (e) {}
    var first = true, applied = false;
    function apply(raw, isFresh) {
      var cfg = normalize(raw);
      var sig = JSON.stringify(cfg);
      if (applied && cur && JSON.stringify(cur) === sig) return;
      applied = true; mount(cfg, first); first = false;
    }
    // 캐시가 있으면 바로 그리고(깜빡임 최소화), 없으면 서버 응답을 잠깐 기다려요. 서버에서 못 읽으면 기본값.
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var to = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : 0;
    if (cached && cached.raw !== undefined) apply(cached.raw, false);
    fetch(URL_CFG, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : undefined; })
      .then(function (raw) {
        if (raw === undefined) { if (!applied) apply(null); return; }
        try { localStorage.setItem(CACHE, JSON.stringify({ raw: raw, t: Date.now() })); } catch (e) {}
        apply(raw, true);
      })
      .catch(function () { if (!applied) apply(null); })
      .then(function () { clearTimeout(to); });
  }

  g.PalIntegration = { DEFAULTS: DEFAULTS, PRESETS: PRESETS, FREQ: FREQ, normalize: normalize, state: state, visible: visible, parseAt: parseAt, toInput: toInput, kst: kst, build: { banner: banner, notice: notice, popup: popup } };
  if (!g.PAL_INT_NO_AUTO && g.top === g) { // 관리자 미리보기 같은 iframe 안에서는 자동으로 띄우지 않아요
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
  }
})(window);
