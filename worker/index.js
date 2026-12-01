import { handleApi as handleServerApi } from "../lib/worker-api.mjs";

// Cloudflare Worker: 정적 사이트(ASSETS)를 서빙하면서, Vercel의
// middleware.js(서브도메인 분기 + 화이트리스트) 역할과
// api/download.js(로그인 검증 후 Firebase Storage 서명 URL 발급) 역할을
// 하나의 Worker 안에서 대신합니다.
//
// Vercel의 firebase-admin(Node.js) 대신, Cloudflare Workers에서 바로 쓸 수 있는
// Web Crypto API로 서비스 계정 JWT 서명 + GCS V4 서명 URL을 직접 만듭니다.

// 로그인 여부만 확인하면 되므로, 공개 웹 API 키로 Identity Toolkit REST API를
// 사용합니다 (putreceipt 저장소의 verifyIdTokenEmail과 동일한 방식).
const FIREBASE_WEB_API_KEY = "AIzaSyCEmf0KIiaF11nmS2CfBNA5yxZA9nrtmUU";

// 외부에서 임의의 경로를 넣을 수 없도록, 요청 가능한 파일을 화이트리스트로만 매핑합니다.
const FILE_MAP = {
  "auxiliary_server.exe": "releases/auxiliary_server.exe",
  "auxiliary_server.apk": "releases/auxiliary_server.apk",
  "pal_main.exe": "releases/pal_main.exe",
  "pal_main.apk": "releases/pal_main.apk",
  "PALbrowserSetup.exe": "releases/PALbrowserSetup.exe",
  "PALbrowser.apk": "releases/PALbrowser.apk",
};

// --- ramalok.kr/putreceipt를 putreceipt 프로젝트(다른 Cloudflare 계정에 배포된
// workers.dev 주소)로 리버스 프록시합니다. putreceipt가 이 계정(ramalok3846)
// 소유의 도메인/Workers Route로 직접 옮겨지기 전까지의 임시 방편입니다.
// iframe 대신 프록시를 쓰는 이유: iframe은 X-Frame-Options로 막히기 쉽고,
// 주소창이 workers.dev로 새지 않아야(=ramalok.kr/putreceipt 유지) 하기 때문입니다.
// (원본 주소는 config/site.json 의 proxies 에서 와요 — 아래 SITE 는 파일 뒤쪽 자동 생성 구간에 있어요)
const putreceiptOrigin = () => SITE.proxies["/putreceipt"].origin;


function rewriteLocationHeader(location, requestUrl) {
  try {
    const loc = new URL(location, requestUrl);
    if (loc.origin === putreceiptOrigin()) {
      const rewritten = new URL(requestUrl);
      rewritten.pathname = "/putreceipt" + loc.pathname;
      rewritten.search = loc.search;
      rewritten.hash = loc.hash;
      return rewritten.toString();
    }
  } catch {
    // location이 상대/절대 URL로 파싱이 안 되면 그대로 둡니다.
  }
  return location;
}

// --- ramalok.kr/bbald_ai를 빨드 AI 프로젝트(별도 Cloudflare Worker: bbald_ai
// 저장소, wrangler.toml name = "bbald-ai")로 리버스 프록시합니다. putreceipt와
// 동일한 패턴입니다. 배포 후 실제 workers.dev 주소(또는 커스텀 도메인)를
// Cloudflare 대시보드 > Workers & Pages > palhomepage > Settings > Variables
// 에서 BBALD_AI_ORIGIN 환경변수로 넣어주면 아래 기본값 대신 그 값을 씁니다.
const BBALD_AI_ORIGIN_DEFAULT = "https://bbald-origin.ramalok.kr";

function bbaldAiOrigin(env) {
  return env.BBALD_AI_ORIGIN || BBALD_AI_ORIGIN_DEFAULT;
}

function rewriteBbaldAiLocationHeader(location, requestUrl, origin) {
  try {
    const loc = new URL(location, requestUrl);
    if (loc.origin === origin) {
      const rewritten = new URL(requestUrl);
      rewritten.pathname = "/bbald_ai" + loc.pathname;
      rewritten.search = loc.search;
      rewritten.hash = loc.hash;
      return rewritten.toString();
    }
  } catch {
    // location이 상대/절대 URL로 파싱이 안 되면 그대로 둡니다.
  }
  return location;
}

async function proxyToBbaldAi(request, env, targetPath) {
  const origin = bbaldAiOrigin(env);
  const targetUrl = new URL(targetPath || "/", origin);
  targetUrl.search = new URL(request.url).search;

  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("x-bbald-proxy");
  headers.delete("x-bbald-client-ip");
  if (env.BBALD_PROXY_SECRET) {
    headers.set("x-bbald-proxy", env.BBALD_PROXY_SECRET);
    const ip = request.headers.get("cf-connecting-ip");
    if (ip) headers.set("x-bbald-client-ip", ip);
  }

  const proxyRequest = new Request(targetUrl.toString(), {
    method: request.method,
    headers,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
    redirect: "manual",
  });

  const res = await fetch(proxyRequest);

  if ([301, 302, 303, 307, 308].includes(res.status)) {
    const location = res.headers.get("location");
    if (location) {
      const responseHeaders = new Headers(res.headers);
      responseHeaders.set("location", rewriteBbaldAiLocationHeader(location, request.url, origin));
      return new Response(res.body, { status: res.status, headers: responseHeaders });
    }
  }

  return res;
}

async function proxyToPutreceipt(request, targetPath) {
  const targetUrl = new URL(targetPath || "/", putreceiptOrigin());
  targetUrl.search = new URL(request.url).search;

  const headers = new Headers(request.headers);
  headers.delete("host");

  const proxyRequest = new Request(targetUrl.toString(), {
    method: request.method,
    headers,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
    redirect: "manual",
  });

  const res = await fetch(proxyRequest);

  if ([301, 302, 303, 307, 308].includes(res.status)) {
    const location = res.headers.get("location");
    if (location) {
      const responseHeaders = new Headers(res.headers);
      responseHeaders.set("location", rewriteLocationHeader(location, request.url));
      return new Response(res.body, { status: res.status, headers: responseHeaders });
    }
  }

  return res;
}

async function verifyIdToken(idToken) {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_WEB_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.users?.[0] || null;
}

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(message) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(message));
  return toHex(hash);
}

function pemToArrayBuffer(pem) {
  const b64 = pem.replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function importSigningKey(pem) {
  return crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(pem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

// RFC 3986 기준 퍼센트 인코딩 (encodeURIComponent가 놔두는 !'()* 까지 인코딩).
function rfc3986Encode(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

// GCS V4 서명 URL을 서비스 계정 개인키로 직접 서명해서 만듭니다.
// (Google Cloud Storage "Signing URLs manually" 문서의 알고리즘을 그대로 구현)
async function generateV4SignedUrl(env, objectPath, expiresSeconds, downloadFilename) {
  const bucket = env.FIREBASE_STORAGE_BUCKET;
  const clientEmail = env.FIREBASE_CLIENT_EMAIL;
  const privateKey = (env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n");

  const now = new Date();
  const datestamp = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
  const timestamp = `${String(now.getUTCHours()).padStart(2, "0")}${String(now.getUTCMinutes()).padStart(2, "0")}${String(now.getUTCSeconds()).padStart(2, "0")}`;
  const requestDatetime = `${datestamp}T${timestamp}Z`;

  const credentialScope = `${datestamp}/auto/storage/goog4_request`;
  const credential = `${clientEmail}/${credentialScope}`;

  const host = "storage.googleapis.com";
  const canonicalUri = `/${bucket}/${objectPath.split("/").map(rfc3986Encode).join("/")}`;

  const queryParams = {
    "X-Goog-Algorithm": "GOOG4-RSA-SHA256",
    "X-Goog-Credential": credential,
    "X-Goog-Date": requestDatetime,
    "X-Goog-Expires": String(expiresSeconds),
    "X-Goog-SignedHeaders": "host",
    "response-content-disposition": `attachment; filename="${downloadFilename}"`,
  };
  const canonicalQueryString = Object.keys(queryParams)
    .sort()
    .map(k => `${rfc3986Encode(k)}=${rfc3986Encode(queryParams[k])}`)
    .join("&");

  const canonicalRequest = [
    "GET",
    canonicalUri,
    canonicalQueryString,
    `host:${host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "GOOG4-RSA-SHA256",
    requestDatetime,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const key = await importSigningKey(privateKey);
  const signature = await crypto.subtle.sign(
    { name: "RSASSA-PKCS1-v1_5" },
    key,
    new TextEncoder().encode(stringToSign)
  );

  return `https://${host}${canonicalUri}?${canonicalQueryString}&X-Goog-Signature=${toHex(signature)}`;
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store, max-age=0" },
  });
}

async function handleDownload(request, env) {
  if (request.method !== "GET") return jsonResponse(405, { error: "method_not_allowed" });

  const url = new URL(request.url);
  const fileKey = url.searchParams.get("file");
  const storagePath = fileKey ? FILE_MAP[fileKey] : null;
  if (!storagePath) return jsonResponse(400, { error: "invalid_file" });

  const authHeader = request.headers.get("authorization") || "";
  const match = /^Bearer (.+)$/.exec(authHeader);
  if (!match) return jsonResponse(401, { error: "missing_token" });

  const user = await verifyIdToken(match[1]);
  if (!user) return jsonResponse(401, { error: "invalid_token" });

  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY || !env.FIREBASE_STORAGE_BUCKET) {
    return jsonResponse(500, { error: "server_misconfigured" });
  }

  try {
    const signedUrl = await generateV4SignedUrl(env, storagePath, 30, fileKey);
    return jsonResponse(200, { url: signedUrl, file: fileKey });
  } catch (err) {
    return jsonResponse(500, { error: "storage_error" });
  }
}

// --- 라우팅: 아래 자동 생성 구간의 라우터(palRoute)를 Vercel middleware.js 와 똑같이 씁니다. ---
// <sync:router>  (scripts/sync.mjs 가 config/site.json 으로 자동 생성 — 직접 고치지 마세요)
const SITE = {
  "hosts": {
    "general": [
      "ramalok.kr",
      "www.ramalok.kr",
      "palhomepage.vercel.app"
    ],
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
      "/signup": "/site/signup.html",
      "/reset-password": "/site/reset-password.html",
      "/verify-email": "/site/verify-email.html",
      "/terms": "/site/terms.html",
      "/privacy": "/site/privacy.html",
      "/refund": "/site/refund.html",
      "/support": "/site/support.html",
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
      "/sso-bridge": "/site/sso-bridge.html",
      "/integration": "/site/integration.html",
      "/notice": "/site/notice.html",
      "/guardian": "/site/guardian.html",
      "/console": "/pal-console/index.html"
    },
    "admin": {
      "/admin": "/admin/index.html"
    },
    "mobile": {
      "/": "/mobile/index.html"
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
    "/integration/": "/integration"
  },
  "assetPrefixes": [
    "/css/",
    "/js/",
    "/poland-quiz/",
    "/pal-canva/",
    "/doraksil/",
    "/birye-sikdang/",
    "/pal_monitor/",
    "/pal_browser/",
    "/jjedu-ms-canva/",
    "/pal-console/",
    "/palmath/",
    "/purpletalk/"
  ],
  "rootFiles": [
    "/favicon.png",
    "/favicon2.png",
    "/favicon.ico",
    "/favicon-16.png",
    "/favicon-32.png",
    "/favicon-192.png",
    "/favicon-512.png"
  ],
  "slashDirs": [
    "/poland-quiz",
    "/pal-canva",
    "/doraksil",
    "/birye-sikdang",
    "/jjedu-ms-canva",
    "/palmath",
    "/purpletalk"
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
      "/login",
      "/signup",
      "/reset-password",
      "/verify-email",
      "/sso-bridge",
      "/guardian",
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

  var isAdminHost = has(S.hosts.admin, host) || startsWithAny(S.hosts.adminPrefixes, host);
  var adminFile = S.pages.admin['/admin'];
  var M = S.mobile || {};
  var isMobileHost = !!M.enabled && (has(S.hosts.mobile || [], host) || startsWithAny(S.hosts.mobilePrefixes || [], host));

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

  function matchesPreview(h) {
    for (var k = 0; k < S.previewHosts.regex.length; k++) if (new RegExp(S.previewHosts.regex[k]).test(h)) return true;
    return false;
  }
}
// </sync:router>

function serveAsset(request, env, assetPath) {
  // wrangler.toml 의 html_handling = "none" 이므로 정확한 파일 경로로 요청해요.
  const p = assetPath.endsWith("/") ? assetPath + "index.html" : assetPath;
  return env.ASSETS.fetch(new Request(new URL(p, request.url), request));
}


// 라우터의 redirect 결과를 응답으로 (m 주소 자동 연결은 기기마다 달라서 캐시하지 않아요)
function redirectResponse(r) {
  const h = new Headers({ Location: r.to });
  if (r.vary) { h.set("Cache-Control", "private, no-store"); h.set("Vary", "User-Agent, Sec-CH-UA-Mobile"); }
  return new Response(null, { status: r.status, headers: h });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // *.workers.dev 주소에서는 확인용으로 /admin 을 열어요(로그인 + admins 등록 계정만 사용 가능).
    const r = palRoute({ url, host: request.headers.get("host") || url.hostname, method: request.method, ua: request.headers.get("user-agent") || "", chMobile: request.headers.get("sec-ch-ua-mobile") || "", env: { preview: true } });

    if (r.kind === "redirect") return redirectResponse(r);
    if (r.kind === "notfound") return Response.redirect(new URL("/404", url).toString(), 302);
    if (r.kind === "proxy") {
      if (r.name === "putreceipt") return proxyToPutreceipt(request, r.path);
      if (r.name === "bbald_ai") return proxyToBbaldAi(request, env, r.path);
    }
    if (r.kind === "rewrite") return serveAsset(request, env, r.path);

    // 통과: API 또는 정적 파일
    if (url.pathname === "/api/download") return handleDownload(request, env);
    if (url.pathname.startsWith("/api/")) {
      const api = await handleApi(request, env, url.pathname);
      if (api) return api;
    }
    return serveAsset(request, env, url.pathname);
  },
};

// 서버 기능 API (계정 관리 · 요금 · SSO): Vercel 함수와 같은 핵심 로직을 REST 어댑터로 실행해요. (환경변수는 FIREBASE_* 3개)
async function handleApi(request, env, pathname) {
  // PAL 비례식당 API: 이 호스팅(Cloudflare)에서는 자체 Firebase 백엔드가 없어 원본 백엔드로만 전달합니다.
  // (Vercel 에서는 api/birye/[...path].js 가 원본 우선 + 자체 백엔드 장애 대응까지 처리합니다.)
  if (pathname.startsWith("/api/birye/")) {
    const url = new URL(request.url);
    const origin = (env.BIRYE_ORIGIN || "https://birye-sikdang.kjh0413kjh.workers.dev").replace(/\/+$/, "");
    const target = new URL(origin + "/api/" + pathname.slice("/api/birye/".length) + url.search);
    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.delete("authorization");
    headers.set("origin", origin);
    headers.set("referer", origin + "/");
    return fetch(target, { method: request.method, headers, body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual" });
  }
  return handleServerApi(request, env, pathname);
}
