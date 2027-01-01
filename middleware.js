// Vercel Edge Middleware — 모든 페이지 요청을 먼저 거쳐 가요.
// 어떤 도메인에서 어떤 주소를 보여줄지는 config/site.json 에서 정하고, 아래 "자동 생성 구간"의 라우터가 판단해요.
// (Cloudflare Worker(worker/index.js)도 같은 라우터 코드를 써서 두 호스팅이 똑같이 동작해요.)
//   - 관리자 도메인(admin.ramalok.kr · adminpalhomepage.vercel.app): 관리자 화면만
//   - 일반 도메인(ramalok.kr · palhomepage.vercel.app): 홈페이지와 서비스, /admin 은 닫힘
export const config = {
  matcher: ['/((?!_next).*)'], // /api 도 거쳐요: lagoai. 호스트의 API 를 넘겨야 해서 (다른 호스트의 /api 는 바로 통과)
};

// <sync:router>  (scripts/sync.mjs 가 config/site.json 으로 자동 생성 — 직접 고치지 마세요)
const SITE = {
  "hosts": {
    "general": [
      "ramalok.kr",
      "www.ramalok.kr",
      "palhomepage.vercel.app"
    ],
    "_services": "서비스 전용 서브도메인. 기존 주소에서 넘어오는 설정은 PAL Drive 관리 → 주소 이동 (docs/SUBDOMAINS.md)",
    "_proxyHosts": "호스트 전체를 외부 서비스로 넘기는 주소. path 는 일반 도메인에서 그 주소로 보내는 짧은 주소",
    "proxyHosts": {
      "lagoai.ramalok.kr": {
        "origin": "https://lago-ai-home.lagem1535.workers.dev",
        "path": "/lagoai"
      }
    },
    "services": {
      "drive.ramalok.kr": {
        "base": "/paldrive",
        "main": "www.ramalok.kr",
        "pages": {
          "/": "/paldrive/index.html",
          "/admin": "/paldrive/admin.html",
          "/share": "/paldrive/share.html",
          "/desktop": "/paldrive/desktop.html",
          "/link": "/paldrive/link.html"
        }
      },
      "mail.ramalok.kr": {
        "base": "/palmail",
        "main": "www.ramalok.kr",
        "pages": {
          "/": "/palmail/index.html"
        }
      }
    },
    "admin": [
      "admin.ramalok.kr",
      "adminpalhomepage.vercel.app"
    ],
    "adminToGeneral": {
      "admin.ramalok.kr": "ramalok.kr",
      "adminpalhomepage.vercel.app": "palhomepage.vercel.app"
    },
    "adminPrefixes": [
      "admin."
    ],
    "generalToAdmin": {
      "ramalok.kr": "admin.ramalok.kr",
      "www.ramalok.kr": "admin.ramalok.kr",
      "palhomepage.vercel.app": "adminpalhomepage.vercel.app"
    },
    "mobile": [
      "m.ramalok.kr",
      "mpalhomepage.vercel.app",
      "m.localhost"
    ],
    "mobilePrefixes": [
      "m."
    ],
    "mobileToGeneral": {
      "m.ramalok.kr": "www.ramalok.kr",
      "mpalhomepage.vercel.app": "palhomepage.vercel.app",
      "m.localhost": "localhost"
    },
    "generalToMobile": {
      "ramalok.kr": "m.ramalok.kr",
      "www.ramalok.kr": "m.ramalok.kr",
      "palhomepage.vercel.app": "mpalhomepage.vercel.app",
      "localhost": "m.localhost"
    }
  },
  "pages": {
    "general": {
      "/": "/site/index.html",
      "/login": "/site/login.html",
      "/login-g": "/site/login-g.html",
      "/logout": "/site/logout.html",
      "/devtools-blocked": "/site/devtools-blocked.html",
      "/signup": "/site/signup.html",
      "/reset-password": "/site/reset-password.html",
      "/verify-email": "/site/verify-email.html",
      "/terms": "/site/terms.html",
      "/privacy": "/site/privacy.html",
      "/app-terms": "/site/app-terms.html",
      "/refund": "/site/refund.html",
      "/support": "/site/support.html",
      "/services": "/site/services.html",
      "/home-classic": "/site/home-classic.html",
      "/palcss1": "/site/palcss1.html",
      "/test": "/site/test.html",
      "/2026": "/site/test.html",
      "/yearend": "/site/test.html",
      "/account": "/site/account.html",
      "/billing": "/site/billing.html",
      "/license": "/site/license.html",
      "/404": "/404.html",
      "/pal_monitor": "/pal_monitor/index.html",
      "/pal_monitor/guide": "/pal_monitor/guide.html",
      "/pal_monitor/changelog": "/pal_monitor/changelog.html",
      "/pal_monitor/terms": "/pal_monitor/terms.html",
      "/pal_browser": "/pal_browser/index.html",
      "/pal_browser/download": "/pal_browser/download.html",
      "/pal_browser/terms": "/pal_browser/terms.html",
      "/pal_browser/app-auth": "/pal_browser/app-auth.html",
      "/pal_browser/changelog": "/pal_browser/changelog.html",
      "/pal_browser/update": "/pal_browser/update.html",
      "/pal_browser/link": "/pal_browser/link.html",
      "/pal_browser/admin": "/pal_browser/admin.html",
      "/sso-bridge": "/site/sso-bridge.html",
      "/paldrive/admin": "/paldrive/admin.html",
      "/paldrive/share": "/paldrive/share.html",
      "/paldrive/desktop": "/paldrive/desktop.html",
      "/paldrive/link": "/paldrive/link.html",
      "/integration": "/site/integration.html",
      "/notice": "/site/notice.html",
      "/pal-ad-test": "/site/pal-ad-test.html",
      "/guardian": "/site/guardian.html",
      "/family": "/site/guardian-mail.html",
      "/guardian-mail": "/site/guardian-mail.html",
      "/console": "/pal-console/index.html",
      "/clawdWidget": "/ClawdWidget/download/page.html",
      "/ClawdWidget": "/ClawdWidget/download/page.html",
      "/clawdwidget": "/ClawdWidget/download/page.html"
    },
    "admin": {
      "/admin": "/admin/index.html"
    },
    "mobile": {
      "/": "/mobile/index.html",
      "/home-classic": "/mobile/home-classic.html"
    }
  },
  "aliases": {
    "/index.html": "/",
    "/admin.html": "/admin"
  },
  "legacyRedirects": {
    "/download": "/pal_monitor",
    "/download.html": "/pal_monitor",
    "/pal_monitor.html": "/pal_monitor",
    "/pal_monitor_terms": "/pal_monitor/terms",
    "/pal_monitor_terms.html": "/pal_monitor/terms",
    "/guide": "/pal_monitor/guide",
    "/guide.html": "/pal_monitor/guide",
    "/guide.pdf": "/pal_monitor/guide.pdf",
    "/changelog": "/pal_monitor/changelog",
    "/changelog.html": "/pal_monitor/changelog",
    "/unify": "/integration",
    "/unify.html": "/integration",
    "/notice/": "/notice",
    "/integration/": "/integration",
    "/palenglish": "/edu-palbank/english/",
    "/palenglish/": "/edu-palbank/english/",
    "/ktx": "/korail-lcd/",
    "/ktx/": "/korail-lcd/",
    "/ktx/index.html": "/korail-lcd/",
    "/ktx/settings": "/korail-lcd/settings",
    "/ktx/timetable": "/korail-lcd/timetable",
    "/ktx/settings.html": "/korail-lcd/settings.html",
    "/ktx/timetable.html": "/korail-lcd/timetable.html"
  },
  "assetPrefixes": [
    "/css/",
    "/js/",
    "/promo/",
    "/brand/",
    "/poland-quiz/",
    "/pal-canva/",
    "/palplace/",
    "/doraksil/",
    "/birye-sikdang/",
    "/pal_monitor/",
    "/pal_browser/",
    "/jjedu-ms-canva/",
    "/pal-console/",
    "/palmath/",
    "/palscience/",
    "/paledu/",
    "/edu-palbank/",
    "/palacademy/",
    "/paledubook/",
    "/palparents/",
    "/palattend/",
    "/purpletalk/",
    "/palmail/",
    "/paldrive/",
    "/korail-lcd/",
    "/dronegame/",
    "/3dpill/",
    "/ClawdWidget/download/"
  ],
  "rootFiles": [
    "/favicon.png",
    "/favicon.svg",
    "/favicon.ico",
    "/favicon-16.png",
    "/favicon-32.png",
    "/favicon-192.png",
    "/favicon-512.png",
    "/ads.txt"
  ],
  "slashDirs": [
    "/poland-quiz",
    "/pal-canva",
    "/palplace",
    "/doraksil",
    "/birye-sikdang",
    "/jjedu-ms-canva",
    "/palmath",
    "/palscience",
    "/paledu",
    "/edu-palbank",
    "/edu-palbank/english",
    "/palacademy",
    "/palacademy/admin",
    "/palacademy/link",
    "/paledubook",
    "/paledubook/admin",
    "/palparents",
    "/purpletalk",
    "/palmail",
    "/paldrive",
    "/korail-lcd",
    "/dronegame",
    "/3dpill"
  ],
  "proxies": {
    "/putreceipt": {
      "origin": "https://putreceipt.lagem1535.workers.dev",
      "apiPaths": [
        "/api/ai-chat",
        "/api/pr-action",
        "/api/preview-status",
        "/api/access-status",
        "/api/notices"
      ],
      "apiPrefixes": [
        "/api/management/"
      ]
    },
    "/bbald_ai": {
      "origin": "https://bbald-origin.ramalok.kr"
    }
  },
  "apiPrefixes": [
    "/api/"
  ],
  "previewHosts": {
    "regex": [
      "^[a-z0-9-]+-(git-[a-z0-9-]+|[a-z0-9]{9})-[a-z0-9-]+\\.vercel\\.app$",
      "^[a-z0-9-]+\\.[a-z0-9-]+\\.workers\\.dev$"
    ]
  },
  "nestedSlashDirs": [
    "/pal-canva",
    "/birye-sikdang",
    "/purpletalk"
  ],
  "mobile": {
    "_설명": "폰으로 들어오면 m 주소(모바일 전용 홈)로, PC로 m 주소에 들어오면 일반 주소로 보내요. 태블릿은 PC 화면. ?view=pc|m 은 이번 한 번만 보는 선택이라 저장하지 않아요(페이지가 주소에서 지워 새로고침하면 원래대로).",
    "enabled": true,
    "uaRegex": "iPhone|iPod|Android.+Mobile|Windows Phone|IEMobile|BlackBerry|Opera Mini|Opera Mobi|webOS",
    "skipPaths": [
      "/family",
      "/login",
      "/login-g",
      "/logout",
      "/devtools-blocked",
      "/signup",
      "/reset-password",
      "/verify-email",
      "/sso-bridge",
      "/guardian",
      "/guardian-mail",
      "/console",
      "/account",
      "/billing"
    ]
  }
};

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
// </sync:router>

// 라우터의 redirect 결과를 응답으로 (m 주소 자동 연결은 기기마다 달라서 캐시하지 않아요)
function redirectResponse(r) {
  const h = new Headers({ Location: r.to });
  if (r.vary) { h.set('Cache-Control', 'private, no-store'); h.set('Vary', 'User-Agent, Sec-CH-UA-Mobile'); }
  return new Response(null, { status: r.status, headers: h });
}

// 빨드 AI(/bbald_ai) 프록시에 비밀 헤더를 붙여요. BBALD_PROXY_SECRET 이 없으면 아무것도 하지 않아서
// 기존처럼 vercel.json 의 rewrites 가 그대로 처리해요. (@vercel/edge 의 rewrite 와 같은 규약: x-middleware-rewrite + 요청 헤더 덮어쓰기)
// 빨드 AI 화면(HTML 문서 요청)에는 광고 스크립트 한 줄을 끼워 넣어요 (js/pal-ads.js). 그 밖의 요청은 위 규칙 그대로예요.
async function bbaldAdPage(request, url, r) {
  const conf = SITE.proxies && SITE.proxies['/bbald_ai'];
  if (!conf || !conf.origin || request.method !== 'GET' || !(request.headers.get('accept') || '').includes('text/html')) return undefined;
  if (/\.[a-z0-9]+$/i.test(r.path || '/')) return undefined;
  try {
    const secret = (typeof process !== 'undefined' && process.env && process.env.BBALD_PROXY_SECRET) || '';
    const target = new URL(r.path || '/', conf.origin);
    target.search = url.search;
    const hd = new Headers();
    request.headers.forEach(function (v, k) { if (k !== 'host' && k !== 'x-bbald-proxy' && k !== 'x-bbald-client-ip' && k !== 'accept-encoding') hd.set(k, v); });
    if (secret) {
      hd.set('x-bbald-proxy', secret);
      const ip = (request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0] || '').trim();
      if (ip) hd.set('x-bbald-client-ip', ip);
    }
    const res = await fetch(target, { headers: hd, redirect: 'manual' });
    if (res.status !== 200 || !(res.headers.get('content-type') || '').includes('text/html')) return undefined; // 기존 방식(리라이트)에 맡겨요
    const html = (await res.text()).replace(/<\/head>/i, '<script src="/js/pal-ads.js" defer></script></head>');
    const out = new Headers(res.headers);
    out.delete('content-length'); out.delete('content-encoding');
    out.set('Cache-Control', 'private, no-store');
    return new Response(html, { status: 200, headers: out });
  } catch (e) { return undefined; }
}

function bbaldProxy(request, url, r) {
  const secret = (typeof process !== 'undefined' && process.env && process.env.BBALD_PROXY_SECRET) || '';
  const conf = SITE.proxies && SITE.proxies['/bbald_ai'];
  if (!secret || !conf || !conf.origin) return undefined;
  const target = new URL(r.path || '/', conf.origin);
  target.search = url.search;
  const ip = (request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0] || '').trim();
  const merged = new Headers();
  request.headers.forEach(function (v, k) { if (k !== 'host' && k !== 'x-bbald-proxy' && k !== 'x-bbald-client-ip') merged.set(k, v); });
  merged.set('x-bbald-proxy', secret);
  if (ip) merged.set('x-bbald-client-ip', ip);
  const out = new Headers({ 'x-middleware-rewrite': target.toString(), 'Cache-Control': 'private, no-store' });
  const keys = [];
  merged.forEach(function (v, k) { out.set('x-middleware-request-' + k, v); keys.push(k); });
  out.set('x-middleware-override-headers', keys.join(','));
  return new Response(null, { headers: out });
}

// 코레일 열차 안내(/korail-lcd): 파일·경로를 주소창으로 직접 여는 접근은 차단 화면으로 (화면이 불러 쓰는 요청은 그대로)
function korailFileBlock(request, url) {
  if (!url.pathname.startsWith('/korail-lcd/') || request.headers.get('sec-fetch-dest') !== 'document') return null;
  if (!/\.(js|json|css|txt|md|webmanifest|mp3|m4a|woff2|svg|png|ico)$/i.test(url.pathname)) return null;
  return new Response(null, { status: 302, headers: { Location: new URL('/korail-lcd/blocked#file', url).toString(), 'Cache-Control': 'private, no-store', Vary: 'Sec-Fetch-Dest' } });
}

// 관리자 '주소 이동'(settings/redirects.list) — 라우터가 '없는 주소'로 판단한 경우에만 확인해요 (실제 페이지는 건드리지 않아요)
// 값은 RTDB 공개 읽기(REST)로 받아 이 서버(isolate) 메모리에 60초 캐시해요. 받아 오지 못하면 그냥 404 로 가요.
let __userRedir = { at: 0, list: [] };
async function userRedirect(url) {
  if (url.pathname.length > 200) return null;
  const now = Date.now();
  if (now - __userRedir.at > 60000) {
    __userRedir.at = now; // 실패해도 60초 동안은 다시 시도하지 않아요
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 1500);
      const res = await fetch('https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app/settings/redirects/list.json', { signal: ctl.signal }); clearTimeout(t);
      const d = res.ok ? await res.json() : null;
      __userRedir.list = Array.isArray(d) ? d : (d && typeof d === 'object' ? Object.values(d) : []);
    } catch (e) { /* 이전 목록 유지 */ }
  }
  const key = (p) => String(p || '').replace(/\/+$/, '').toLowerCase() || '/';
  const here = key(url.pathname);
  for (const r of __userRedir.list) {
    if (!r || r.enabled === false || typeof r.from !== 'string' || typeof r.to !== 'string') continue;
    if (key(r.from) !== here) continue;
    if (!(/^\/(?!\/)/.test(r.to) || /^https:\/\//i.test(r.to))) continue;
    const dest = new URL(r.to, url);
    if (!dest.search && url.search) dest.search = url.search;
    if (dest.origin === url.origin && key(dest.pathname) === here) continue; // 자기 자신으로 가는 이동은 무시
    const code = [301, 302, 307, 308].includes(Number(r.code)) ? Number(r.code) : 302;
    return new Response(null, { status: code, headers: { Location: dest.toString(), 'Cache-Control': 'public, max-age=60' } });
  }
  return null;
}

// 관리자 '접속 확인'(/_pal/route-check?path=/주소): 이 사이트의 주소가 실제로 열리는지 확인하고, 열리면 페이지의 이름·설명·아이콘도 알려 줘요.
// 관리자 화면(다른 도메인)은 일반 도메인의 페이지를 직접 읽을 수 없어서 서버가 대신 받아 와요. 내 사이트 주소만 확인하고, 응답에는 요약만 담아요.
const __GENERAL_OF = { 'admin.ramalok.kr': 'https://ramalok.kr', 'adminpalhomepage.vercel.app': 'https://palhomepage.vercel.app' };
async function routeCheck(url) {
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  const p = url.searchParams.get('path') || '';
  if (!/^\/[A-Za-z0-9_\-\/.%]{0,120}$/.test(p) || p.includes('..') || p.startsWith('//') || p.startsWith('/api/') || p.startsWith('/_pal/')) return json({ ok: false, status: 0, error: '확인할 수 없는 주소 형식이에요.' }, 400);
  const t = new URL(p, __GENERAL_OF[url.hostname] || url.origin);
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(t, { redirect: 'follow', signal: ctl.signal, headers: { 'user-agent': 'PAL-route-check', accept: 'text/html,*/*' } });
    clearTimeout(timer);
    const fin = new URL(res.url || t);
    const out = { ok: res.status >= 200 && res.status < 400 && fin.pathname !== '/404', status: res.status, final: fin.origin === t.origin ? (fin.pathname === t.pathname ? '' : fin.pathname) : fin.origin + fin.pathname };
    if (out.ok && /text\/html/i.test(res.headers.get('content-type') || '')) {
      const html = (await res.text()).slice(0, 200000);
      const pick = (re) => { const m = re.exec(html); return m ? m[1].replace(/\s+/g, ' ').trim() : ''; };
      out.title = pick(/<title[^>]*>([\s\S]*?)<\/title>/i);
      out.desc = pick(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i) || pick(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i);
      out.icon = pick(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*href=["']([^"']+)["']/i);
    }
    return json(out);
  } catch (e) { clearTimeout(timer); return json({ ok: false, status: 0, error: '연결하지 못했어요.' }); }
}

// 호스트 전체 프록시(lagoai.): 주소는 그대로 두고 외부 서비스의 같은 경로를 보여줘요.
function hostProxy(request, url, r, host) {
  const target = new URL(r.path, r.origin);
  target.search = url.search;
  const out = new Headers({ 'x-middleware-rewrite': target.toString() });
  const keys = [];
  request.headers.forEach(function (v, k) {
    if (k === 'host') return;
    // 이 주소에서 보낸 요청만 원본 주소로 바꿔요(원본의 같은 출처 검사 통과). 다른 사이트의 Origin 은 그대로 둬요.
    if ((k === 'origin' || k === 'referer') && (v === 'https://' + host || v.indexOf('https://' + host + '/') === 0)) v = r.origin + v.slice(8 + host.length);
    out.set('x-middleware-request-' + k, v); keys.push(k);
  });
  out.set('x-middleware-override-headers', keys.join(','));
  return new Response(null, { headers: out });
}

// lagoai. 는 PAL 통합 로그인을 써요: 로그인 화면의 PAL 버튼이 /pal-login 으로, 약관·계정은 www, LAGO 화면에는 js/pal-lago.js 를 끼워 넣어요.
async function lagoHost(request, url, conf, host) {
  const p = url.pathname;
  const to = (loc) => new Response(null, { status: 302, headers: { Location: loc, 'Cache-Control': 'no-store' } });
  // 이 사이트(PAL)의 파일을 그대로 쓰는 주소
  if (/^\/(js|css|brand)\//.test(p) || p === '/api/sso-exchange' || p === '/site/lago-login') return undefined;
  if (p === '/pal-login') return new Response(null, { headers: { 'x-middleware-rewrite': new URL('/site/lago-login', url).toString() } });
  if (/^\/signup\/?$/.test(p)) return to(new URL('/login', url).toString()); // LAGO 로그인 화면(PAL 버튼)
  if (/^\/(terms|privacy|account)\/?$/.test(p)) return to('https://www.ramalok.kr' + p.replace(/\/$/, ''));
  if (request.method === 'GET' && !p.startsWith('/api/') && (request.headers.get('accept') || '').includes('text/html')) {
    try {
      const target = new URL(p, conf.origin); target.search = url.search;
      const res = await fetch(target, { headers: { accept: 'text/html' }, redirect: 'manual' });
      if (res.status === 200 && (res.headers.get('content-type') || '').includes('text/html')) {
        const html = (await res.text()).replace(/<head[^>]*>/i, (h) => h + '<script src="/js/pal-lago.js?v=20270101"></script>');
        const out = new Headers(res.headers);
        out.delete('content-length'); out.delete('content-encoding'); out.delete('etag');
        out.set('Cache-Control', 'no-cache');
        return new Response(html, { status: 200, headers: out });
      }
    } catch (e) { /* 아래 그대로 넘기기 */ }
  }
  return hostProxy(request, url, { origin: conf.origin, path: p }, host);
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const reqHost = String(request.headers.get('host') || url.hostname).toLowerCase().replace(/:\d+$/, '');
  const proxied = (SITE.hosts.proxyHosts || {})[reqHost];
  if (proxied) return lagoHost(request, url, proxied, reqHost);
  if (url.pathname.startsWith('/api')) return undefined; // 서버 함수·API 프록시는 vercel.json 이 처리해요
  if (url.pathname === '/_pal/route-check' && request.method === 'GET') return routeCheck(url);
  const blocked = korailFileBlock(request, url);
  if (blocked) return blocked;
  const host = request.headers.get('host') || url.hostname;
  // 운영(production) 배포에서는 VERCEL_ENV 가 'production' 이라 미리보기 전용 예외(일반 주소의 /admin)가 꺼져요.
  const vercelEnv = (typeof process !== 'undefined' && process.env && process.env.VERCEL_ENV) || '';
  const r = palRoute({ url, host, method: request.method, ua: request.headers.get('user-agent') || '', chMobile: request.headers.get('sec-ch-ua-mobile') || '', env: { preview: vercelEnv ? vercelEnv === 'preview' : true } });

  if (r.kind === 'redirect') return redirectResponse(r);
  if (r.kind === 'notfound') { const ur = await userRedirect(url); if (ur) return ur; return Response.redirect(new URL('/404', url).toString(), 302); }
  if (r.kind === 'proxy' && r.name === 'bbald_ai') { const ad = await bbaldAdPage(request, url, r); if (ad) return ad; const px = bbaldProxy(request, url, r); if (px) return px; }
  if (r.kind === 'rewrite') {
    // 주소는 그대로 두고 해당 파일(site/index.html, admin/index.html …)을 보여줘요.
    // vercel.json 의 rewrites 는 cleanUrls 와 함께 쓰면 .html 목적지를 못 찾아 404 가 나는 경우가 있어서(루트 홈페이지 404 원인),
    // 확실하게 동작하는 이 방식(미들웨어가 직접 파일을 가져옴)으로 처리해요. 관리자 화면은 지저분한 파라미터를 지워요.
    const target = new URL(r.path, url);
    target.search = '';
    return fetch(target);
  }
  // 프록시 · 통과(정적 파일·API)는 vercel.json(자동 생성)과 Vercel 이 처리해요.
}
