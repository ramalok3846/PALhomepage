// 사이트 라우터 — Vercel(middleware.js)과 Cloudflare Worker(worker/index.js)가 "똑같은 코드"로 판단합니다.
// 이 파일의 내용이 `npm run sync` 로 두 파일의 자동 생성 구간에 그대로 복사돼요. (직접 두 곳을 고치지 마세요)
// 입력: { url: URL, host: 'ramalok.kr', env: { preview: true|false }, method?, ua?, chMobile? }   (ua·chMobile 은 m 주소 자동 연결에 써요)
// 출력: { kind: 'pass' }                              — 그대로 통과(정적 파일·API 등은 각 플랫폼이 처리)
//       { kind: 'rewrite', path, force }               — 주소는 그대로 두고 그 파일을 보여줌 (force: Vercel 미들웨어가 직접 처리해야 하는 경우)
//       { kind: 'redirect', to, status, vary? }        — 다른 주소로 이동 (vary: 기기마다 달라지는 이동이라 캐시하지 않음)
//       { kind: 'proxy', name, path }                  — 외부 서비스(putreceipt, bbald_ai)로 프록시
//       { kind: 'hostproxy', origin, path }          — 그 호스트 전체를 외부 서비스로 (lagoai.ramalok.kr)
//       { kind: 'notfound' }                           — 허용되지 않은 경로 → /404
function palRoute(input) {
  var S = SITE;
  var url = input.url, search = url.search || '';
  var host = String(input.host || url.hostname || '').toLowerCase().replace(/:\d+$/, '');
  var env = input.env || {};
  var p = url.pathname;

  function has(list, v) { return list.indexOf(v) > -1; }
  function startsWithAny(list, v) { for (var i = 0; i < list.length; i++) if (v.indexOf(list[i]) === 0) return true; return false; }
  function redirect(path, status, origin) { return { kind: 'redirect', to: (origin || url.origin) + path + search, status: status || 308 }; }
  function lastSeg(x) { return x.slice(x.lastIndexOf('/') + 1); }

  // ---- 호스트 전체 프록시 (lagoai.) : 경로를 그대로 외부 서비스로 ----
  var proxyHosts = S.hosts.proxyHosts || {};
  if (proxyHosts[host]) return { kind: 'hostproxy', origin: proxyHosts[host].origin, path: p };

  var isAdminHost = has(S.hosts.admin, host) || startsWithAny(S.hosts.adminPrefixes, host);
  var adminFile = S.pages.admin['/admin'];
  var M = S.mobile || {};
  var isMobileHost = !!M.enabled && (has(S.hosts.mobile || [], host) || startsWithAny(S.hosts.mobilePrefixes || [], host));

  // ---- 서비스 전용 서브도메인 (drive. · mail.): 첫 화면이 그 서비스예요 ----
  var services = S.hosts.services || {};
  if (services[host]) {
    var svc = services[host];
    if (Object.prototype.hasOwnProperty.call(svc.pages, p)) return { kind: 'rewrite', path: svc.pages[p], force: true };
    var inner = servicePath(svc, p); // /paldrive/admin → /admin 처럼 짧은 주소로
    if (inner) return redirect(inner, 308);
    var isFile = lastSeg(p).indexOf('.') > 0 && !/\.html$/.test(p); // 파일만 통과 (다른 서비스 화면은 대표 주소에서)
    if (startsWithAny(S.apiPrefixes, p) || (isFile && (startsWithAny(S.assetPrefixes, p) || has(S.rootFiles, p)))) return { kind: 'pass' };
    // 로그인·계정·약관 같은 나머지 화면은 대표 주소에서 열어요
    return { kind: 'redirect', to: 'https://' + svc.main + p + search, status: 302 };
  }
  // 예전 주소(www/paldrive 등) → 새 주소 이동은 관리자 설정에 따라 화면에서 해요 (js/pal-move.js)

  // ---- 관리자 도메인: 관리자 화면 전용 ----
  if (isAdminHost) {
    if (p === '/' || p === '/admin' || p === '/admin.html') return { kind: 'rewrite', path: adminFile, force: true };
    if (startsWithAny(S.apiPrefixes, p) || startsWithAny(S.assetPrefixes.filter(function (x) { return x === '/css/' || x === '/js/'; }), p) || has(S.rootFiles, p)) return { kind: 'pass' };
    // 관리자 도메인에서는 일반 홈페이지 페이지를 보여주지 않고, 짝이 되는 일반 도메인으로 보내요.
    var gen = S.hosts.adminToGeneral[host];
    if (gen && p !== '/404') return { kind: 'redirect', to: 'https://' + gen + p + search, status: 302 };
    return { kind: 'notfound' };
  }

  // ---- 모바일 자동 연결 (네이버·유튜브처럼): 폰은 m 주소, PC는 일반 주소 ----
  // 페이지(홈·약관·서비스 폴더 등)를 열 때만 판단하고, API·이미지·스크립트 같은 파일은 건드리지 않아요.
  // 태블릿은 PC 화면으로 봐요.
  // ?view=pc / ?view=m 은 "이번 한 번만" 그 화면을 보는 선택이에요. 쿠키 등으로 저장하지 않고, 페이지가 주소에서 지워 주기 때문에
  // 새로고침하면 다시 기기에 맞는 화면으로 돌아와요. (js/view-guard.js)
  if (M.enabled) {
    var onM = isMobileHost, mTarget = onM ? S.hosts.mobileToGeneral[host] : (S.hosts.generalToMobile || {})[host];
    var method = String(input.method || 'GET').toUpperCase();
    var pageNav = (method === 'GET' || method === 'HEAD') && (has(Object.keys(S.pages.general), p) || p === '/' || has(S.slashDirs, p) || startsWithAny(S.slashDirs.map(function (x) { return x + '/'; }), p));
    // 로그인 허브 화면(/login 등)과 로그인 연결용 숨은 창(/sso-bridge)은 폰이어도 www 에 그대로 둬요. (허브가 m 으로 옮겨 가면 로그인 연결이 끊겨요)
    if (has(M.skipPaths || [], p)) pageNav = false;
    if (mTarget && pageNav) {
      var vq = url.searchParams.get('view'), picked = vq === 'pc' || vq === 'm' ? vq : '';
      var phone = input.chMobile === '?1' || new RegExp(M.uaRegex, 'i').test(input.ua || '');
      var wantM = picked ? picked === 'm' : phone;
      var port = url.port ? ':' + url.port : '';
      // 호스트를 넘어갈 때도 ?view= 를 그대로 가져가요. (넘어간 쪽이 반대로 되돌려 보내는 무한 이동이 생기지 않게)
      if (onM !== wantM) return { kind: 'redirect', to: url.protocol + '//' + mTarget + port + p + (url.search || ''), status: 302, vary: true };
    }
  }

  // ---- 일반 도메인 ----
  // 0) 짧은 주소(/lagoai) → 그 서비스의 전용 주소
  for (var ph in proxyHosts) {
    var short = proxyHosts[ph].path;
    if (short && (p === short || p.indexOf(short + '/') === 0)) return { kind: 'redirect', to: 'https://' + ph + (p.slice(short.length) || '/') + search, status: 302 };
  }

  // 1) 외부 서비스 프록시 (/putreceipt, /bbald_ai)
  var names = Object.keys(S.proxies);
  for (var i = 0; i < names.length; i++) {
    var base = names[i], conf = S.proxies[base];
    if (p === base) return redirect(base + '/', 308);
    if (p.indexOf(base + '/') === 0) {
      // 하위 페이지(점 없는 조각)는 슬래시를 붙여 상대경로를 맞춰요. 단 /api/ 호출은 건드리지 않아요.
      var rest = p.slice(base.length);
      var isApi = rest.indexOf('/api/') === 0;
      if (!isApi && !/\/$/.test(p) && lastSeg(p) && lastSeg(p).indexOf('.') < 0) return redirect(p + '/', 308);
      return { kind: 'proxy', name: base.slice(1), path: rest };
    }
    if (conf.apiPaths && (has(conf.apiPaths, p) || (conf.apiPrefixes && startsWithAny(conf.apiPrefixes, p)))) return { kind: 'proxy', name: base.slice(1), path: p };
  }
  // 2) 폴더형 서비스(/poland-quiz, /pal-canva): 슬래시를 붙여 상대경로를 맞춰요.
  for (var j = 0; j < S.slashDirs.length; j++) {
    var d = S.slashDirs[j];
    if (p === d) return redirect(d + '/', 308);
    if (p.indexOf(d + '/') === 0 && !/\/$/.test(p) && lastSeg(p) && lastSeg(p).indexOf('.') < 0 && has(S.nestedSlashDirs || [], d)) return redirect(p + '/', 308);
  }
  // 3) 별칭 · 옛 주소
  if (S.aliases[p] !== undefined) {
    var a = S.aliases[p];
    if (a === '/admin') p = '/admin';
    else if (env.keepAliases) p = a; // 개발 서버: 별칭을 그대로 열어 줘요
    else return redirect(a, 308);
  }
  if (Object.prototype.hasOwnProperty.call(S.legacyRedirects, p)) return redirect(S.legacyRedirects[p], 308);
  // 주소 끝의 슬래시: /reset-password/?mode=… 처럼 슬래시가 붙어 와도(메일 링크 등) 열리게, 슬래시 없는 주소로 보내요 (?뒤는 그대로)
  if (p.length > 1 && /\/$/.test(p)) {
    var noSlash = p.replace(/\/+$/, '');
    if (noSlash && noSlash !== '/404' && noSlash !== '/admin' && (Object.prototype.hasOwnProperty.call(S.pages.general, noSlash) || (isMobileHost && S.pages.mobile && Object.prototype.hasOwnProperty.call(S.pages.mobile, noSlash)))) return redirect(noSlash, 308);
  }
  // .html 로 직접 들어온 페이지 → 깨끗한 주소로
  if (/\.html$/.test(p)) {
    var clean = p.slice(0, -5);
    if (Object.prototype.hasOwnProperty.call(S.pages.general, clean) && clean !== '/404') {
      if (env.keepAliases) return { kind: 'rewrite', path: S.pages.general[clean] };
      return redirect(clean, 308);
    }
  }
  // 4) 관리자 화면: 일반 도메인에서는 열리지 않아요. (미리보기 배포 주소에서만 확인용으로 열림)
  if (p === '/admin') {
    if ((env.preview && matchesPreview(host)) || env.devAdmin) return { kind: 'rewrite', path: adminFile, force: true };
    return { kind: 'notfound' };
  }
  // 5) 페이지 · 에셋
  if (isMobileHost && S.pages.mobile && Object.prototype.hasOwnProperty.call(S.pages.mobile, p)) return { kind: 'rewrite', path: S.pages.mobile[p] };
  if (Object.prototype.hasOwnProperty.call(S.pages.general, p)) return { kind: 'rewrite', path: S.pages.general[p] };
  if (startsWithAny(S.assetPrefixes, p) || startsWithAny(S.apiPrefixes, p) || has(S.rootFiles, p)) return { kind: 'pass' };
  return { kind: 'notfound' };

  /** 서비스 폴더 안의 "화면" 주소면 서브도메인에서의 짧은 주소를, 아니면(파일 등) '' */
  function servicePath(sv, x) {
    if (x.indexOf(sv.base + '/') !== 0) return '';
    var rest = x.slice(sv.base.length).replace(/\.html$/, '').replace(/\/index$/, '/');
    return Object.prototype.hasOwnProperty.call(sv.pages, rest) ? rest : '';
  }
  function matchesPreview(h) {
    for (var k = 0; k < S.previewHosts.regex.length; k++) if (new RegExp(S.previewHosts.regex[k]).test(h)) return true;
    return false;
  }
}
