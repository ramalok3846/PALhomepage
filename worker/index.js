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
  "/404",
  "/404.html",
  "/oauth/callback/google",
  "/favicon.png",
  "/favicon2.png",
]);

// vercel.json의 cleanUrls/rewrites와 동일한 매핑.
const CLEAN_URL_MAP = {
  "/download": "/download.html",
  "/changelog": "/changelog.html",
  "/terms": "/terms.html",
  "/support": "/support.html",
  "/license": "/license.html",
  "/guide": "/guide.html",
  "/reset-password": "/reset-password.html",
  "/verify-email": "/verify-email.html",
};

function isAllowedAsset(pathname) {
  return pathname.startsWith("/css/") || pathname.startsWith("/js/") || /^\/favicon(-16|-32|-192|-512|2)?\.(png|ico)$/.test(pathname);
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
    if (url.pathname === "/api/download") return handleDownload(request, env);
    return handleStatic(request, env);
  },
};
