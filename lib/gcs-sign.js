// Google Cloud Storage V4 서명 URL 만들기 (Vercel Node · Cloudflare Worker 공용)
// firebase-admin 없이 서비스 계정 개인키로 직접 서명해요. WebCrypto(subtle)만 써서 두 곳에서 똑같이 동작해요.
// 문서: "Signing URLs manually" (GOOG4-RSA-SHA256)
const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
// RFC 3986 퍼센트 인코딩 (encodeURIComponent 가 놔두는 !'()* 까지 인코딩)
const r3986 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
function pemToBytes(pem) {
  const b64 = String(pem).replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----/, '').replace(/-----END [A-Z ]*PRIVATE KEY-----/, '').replace(/\s+/g, '');
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
let keyCache = { pem: '', key: null };
async function signingKey(subtle, pem) {
  if (keyCache.pem === pem && keyCache.key) return keyCache.key;
  const key = await subtle.importKey('pkcs8', pemToBytes(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  keyCache = { pem, key }; return key;
}

/** opts: { subtle, bucket, clientEmail, privateKey, objectPath, expiresSeconds, filename, nowMs, method, headers, disposition, responseType, query } → 서명된 https 주소
 *  method 는 기본 GET. headers 에 적은 헤더는 서명에 들어가서, 요청할 때 똑같이 보내야 해요. */
async function signV4Url(opts) {
  const { subtle, bucket, clientEmail, objectPath, expiresSeconds, filename } = opts;
  const privateKey = String(opts.privateKey || '').replace(/\\n/g, '\n');
  const now = new Date(opts.nowMs || Date.now());
  const p = (n) => String(n).padStart(2, '0');
  const datestamp = `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}`;
  const requestDatetime = `${datestamp}T${p(now.getUTCHours())}${p(now.getUTCMinutes())}${p(now.getUTCSeconds())}Z`;
  const scope = `${datestamp}/auto/storage/goog4_request`;
  const host = 'storage.googleapis.com';
  const canonicalUri = `/${bucket}/${objectPath.split('/').map(r3986).join('/')}`;
  const method = opts.method || 'GET';
  const heads = { host };
  Object.keys(opts.headers || {}).forEach((k) => { heads[k.toLowerCase()] = String(opts.headers[k]).trim(); });
  const names = Object.keys(heads).sort(), signed = names.join(';');
  const q = {
    'X-Goog-Algorithm': 'GOOG4-RSA-SHA256', 'X-Goog-Credential': `${clientEmail}/${scope}`, 'X-Goog-Date': requestDatetime,
    'X-Goog-Expires': String(expiresSeconds), 'X-Goog-SignedHeaders': signed,
    ...(opts.query || {}),
  };
  if (method === 'GET') q['response-content-disposition'] = opts.disposition || `attachment; filename="${filename}"`;
  if (method === 'GET' && opts.responseType) q['response-content-type'] = opts.responseType;
  const cqs = Object.keys(q).sort().map((k) => `${r3986(k)}=${r3986(q[k])}`).join('&');
  const canonicalRequest = [method, canonicalUri, cqs, names.map((n) => `${n}:${heads[n]}\n`).join(''), signed, 'UNSIGNED-PAYLOAD'].join('\n');
  const hash = toHex(await subtle.digest('SHA-256', enc.encode(canonicalRequest)));
  const stringToSign = ['GOOG4-RSA-SHA256', requestDatetime, scope, hash].join('\n');
  const sig = await subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, await signingKey(subtle, privateKey), enc.encode(stringToSign));
  return `https://${host}${canonicalUri}?${cqs}&X-Goog-Signature=${toHex(sig)}`;
}

module.exports = { signV4Url };
