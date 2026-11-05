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
};

// --- ramalok.kr/putreceipt를 putreceipt 프로젝트(다른 Cloudflare 계정에 배포된
// workers.dev 주소)로 리버스 프록시합니다. putreceipt가 이 계정(ramalok3846)
// 소유의 도메인/Workers Route로 직접 옮겨지기 전까지의 임시 방편입니다.
// iframe 대신 프록시를 쓰는 이유: iframe은 X-Frame-Options로 막히기 쉽고,
// 주소창이 workers.dev로 새지 않아야(=ramalok.kr/putreceipt 유지) 하기 때문입니다.
const PUTRECEIPT_ORIGIN = "https://putreceipt.lagem1535.workers.dev";
// putreceipt가 루트 경로로 호출하는 API들 — /putreceipt 프리픽스 없이도 그대로 넘겨줍니다.
const PUTRECEIPT_API_PATHS = new Set([
  "/api/ai-chat",
  "/api/pr-action",
  "/api/preview-status",
  "/api/access-status",
  "/api/management/managers",
  "/api/management/banned",
  "/api/management/settings",
  "/api/management/users",
  "/api/notices",
  "/api/management/notices",
  "/api/management/user-limits",
  "/api/management/log",
]);

function rewriteLocationHeader(location, requestUrl) {
  try {
    const loc = new URL(location, requestUrl);
    if (loc.origin === PUTRECEIPT_ORIGIN) {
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
const BBALD_AI_ORIGIN_DEFAULT = "https://bbald-ai.ramalok.workers.dev";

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
  const targetUrl = new URL(targetPath || "/", PUTRECEIPT_ORIGIN);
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

// --- 아래는 기존 middleware.js(서브도메인 분기 + 화이트리스트)를 그대로 옮긴 로직 ---

const ALLOWED_PATHS = new Set([
  "/",
  "/pal_monitor",
  "/pal_monitor.html",
  "/pal_monitor_terms",
  "/pal_monitor_terms.html",
  "/privacy",
  "/privacy.html",
  "/refund",
  "/refund.html",
  "/download",
  "/download.html",
  "/changelog",
  "/changelog.html",
  "/terms",
  "/terms.html",
  "/support",
  "/support.html",
  "/license",
  "/license.html",
  "/guide",
  "/guide.html",
  "/guide.pdf",
  "/reset-password",
  "/reset-password.html",
  "/verify-email",
  "/verify-email.html",
  "/temp",
  "/temp.html",
  "/signup",
  "/signup.html",
  "/login",
  "/login.html",
  "/404",
  "/404.html",
  "/oauth/callback/google",
  "/favicon.png",
  "/favicon2.png",
]);

// vercel.json의 cleanUrls/rewrites와 동일한 매핑.
const CLEAN_URL_MAP = {
  "/pal_monitor": "/pal_monitor.html",
  "/pal_monitor_terms": "/pal_monitor_terms.html",
  "/privacy": "/privacy.html",
  "/refund": "/refund.html",
  "/download": "/pal_monitor.html",
  "/changelog": "/changelog.html",
  "/terms": "/terms.html",
  "/support": "/support.html",
  "/license": "/license.html",
  "/guide": "/guide.html",
  "/reset-password": "/reset-password.html",
  "/verify-email": "/verify-email.html",
  "/temp": "/temp.html",
  "/signup": "/signup.html",
  "/login": "/login.html",
};

function isAllowedAsset(pathname) {
  // /poland-quiz/ : 세계박람회 폴란드 퀴즈(오프라인 설치형 정적 앱) 폴더 전체 허용
  // /pal-canva/ : PAL Canva(디자인 에디터) 폴더 전체 허용 - 페이지마다 폴더/index.html 구조
  return pathname.startsWith("/poland-quiz/") || pathname.startsWith("/birye-sikdang/") || pathname.startsWith("/doraksil/") || pathname.startsWith("/pal-canva/") || pathname.startsWith("/css/") || pathname.startsWith("/js/") || /^\/favicon(-16|-32|-192|-512|2)?\.(png|ico)$/.test(pathname);
}

function serveAsset(request, env, assetPath) {
  return env.ASSETS.fetch(new Request(new URL(assetPath, request.url), request));
}

async function handleStatic(request, env) {
  const url = new URL(request.url);
  const host = request.headers.get("host") || "";
  const pathname = url.pathname;

  // admin.ramalok.kr 접속 시 admin.html 서빙.
  if (host.startsWith("admin.") && (pathname === "/" || pathname === "/admin" || pathname === "/admin.html")) {
    return serveAsset(request, env, "/admin.html");
  }

  if (CLEAN_URL_MAP[pathname]) {
    return serveAsset(request, env, CLEAN_URL_MAP[pathname]);
  }

  if (ALLOWED_PATHS.has(pathname) || isAllowedAsset(pathname)) {
    return env.ASSETS.fetch(request);
  }

  // 화이트리스트에 없는 경로는 404로 리다이렉트 (기존 middleware.js와 동일).
  const redirectUrl = new URL(request.url);
  redirectUrl.pathname = "/404.html";
  redirectUrl.search = "";
  return Response.redirect(redirectUrl.toString(), 302);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/putreceipt") {
      const redirectUrl = new URL(request.url);
      redirectUrl.pathname = "/putreceipt/";
      return Response.redirect(redirectUrl.toString(), 301);
    }
    if (url.pathname.startsWith("/putreceipt/")) {
      return proxyToPutreceipt(request, url.pathname.slice("/putreceipt".length));
    }
    if (PUTRECEIPT_API_PATHS.has(url.pathname)) {
      return proxyToPutreceipt(request, url.pathname);
    }

    if (url.pathname === "/bbald_ai") {
      const redirectUrl = new URL(request.url);
      redirectUrl.pathname = "/bbald_ai/";
      return Response.redirect(redirectUrl.toString(), 301);
    }
    if (url.pathname.startsWith("/bbald_ai/")) {
      return proxyToBbaldAi(request, env, url.pathname.slice("/bbald_ai".length));
    }

    if (url.pathname === "/poland-quiz") {
      const redirectUrl = new URL(request.url);
      redirectUrl.pathname = "/poland-quiz/";
      return Response.redirect(redirectUrl.toString(), 308);
    }

    // PAL 비례식당: 슬래시 없는 주소는 슬래시 있는 주소로 맞춰줍니다(상대경로 안정화).
    if (url.pathname === "/birye-sikdang") {
      const redirectUrl = new URL(request.url);
      redirectUrl.pathname = "/birye-sikdang/";
      return Response.redirect(redirectUrl.toString(), 308);
    }
    if (url.pathname.startsWith("/birye-sikdang/") && !url.pathname.endsWith("/")) {
      const lastSegment = url.pathname.slice(url.pathname.lastIndexOf("/") + 1);
      if (lastSegment && !lastSegment.includes(".")) {
        const redirectUrl = new URL(request.url);
        redirectUrl.pathname = url.pathname + "/";
        return Response.redirect(redirectUrl.toString(), 308);
      }
    }
    // 비례식당 API: 이 호스팅(Cloudflare)에서는 자체 Firebase 백엔드가 없어 원본 백엔드로만 전달합니다.
    // (Vercel 에서는 api/birye/[...path].js 가 원본 우선 + 자체 백엔드 장애 대응까지 처리합니다.)
    if (url.pathname.startsWith("/api/birye/")) {
      const origin = (env.BIRYE_ORIGIN || "https://birye-sikdang.kjh0413kjh.workers.dev").replace(/\/+$/, "");
      const target = new URL(origin + "/api/" + url.pathname.slice("/api/birye/".length) + url.search);
      const headers = new Headers(request.headers);
      headers.delete("host");
      headers.delete("authorization");
      headers.set("origin", origin);
      headers.set("referer", origin + "/");
      return fetch(target, { method: request.method, headers, body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual" });
    }
    // 도락실(/doraksil/): 폴란드 퀴즈와 같은 방식 - 슬래시 없는 주소는 슬래시 있는 주소로 맞춰줍니다.
    if (url.pathname === "/doraksil") {
      const redirectUrl = new URL(request.url);
      redirectUrl.pathname = "/doraksil/";
      return Response.redirect(redirectUrl.toString(), 308);
    }

    // PAL Canva: 슬래시 없는 주소는 슬래시 있는 주소로 맞춰줍니다(상대경로 안정화).
    // 마지막 조각에 점(.)이 있으면 css/js 같은 실제 파일이므로 건드리지 않습니다.
    if (url.pathname === "/pal-canva") {
      const redirectUrl = new URL(request.url);
      redirectUrl.pathname = "/pal-canva/";
      return Response.redirect(redirectUrl.toString(), 308);
    }
    if (url.pathname.startsWith("/pal-canva/") && !url.pathname.endsWith("/")) {
      const lastSegment = url.pathname.slice(url.pathname.lastIndexOf("/") + 1);
      if (lastSegment && !lastSegment.includes(".")) {
        const redirectUrl = new URL(request.url);
        redirectUrl.pathname = url.pathname + "/";
        return Response.redirect(redirectUrl.toString(), 308);
      }
    }

    // 계정 관리 API는 Vercel(Node + firebase-admin)에서만 동작합니다. Cloudflare Worker로 옮기면 별도 구현이 필요합니다.
    if (url.pathname === "/api/admin-accounts" || url.pathname === "/api/sso-exchange" || url.pathname === "/api/billing") {
      return jsonResponse(501, { error: "not_supported_on_this_host", message: "계정 관리 API는 아직 이 호스팅에서 지원하지 않아요." });
    }

    if (url.pathname === "/api/download") return handleDownload(request, env);
    return handleStatic(request, env);
  },
};
