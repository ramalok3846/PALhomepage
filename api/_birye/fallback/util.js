// 자체(Firebase) 백엔드 공용 도구: 오류, 해시, 서명 쿠키, 날짜
const crypto = require('crypto');

class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
const bad = (m, extra) => new HttpError(400, m, extra);
const unauthorized = (m, extra) => new HttpError(401, m, extra);
const forbidden = (m, extra) => new HttpError(403, m, extra);
const notFound = (m) => new HttpError(404, m);
const conflict = (m, extra) => new HttpError(409, m, extra);

const newId = (n = 9) => crypto.randomBytes(n).toString('base64url');

// ---- 비밀번호 해시 (scrypt) ----
function hashSecret(secret) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(String(secret), salt, 32, { N: 16384, r: 8, p: 1 }, (err, key) =>
      err ? reject(err) : resolve({ s: salt.toString('base64'), h: key.toString('base64') }));
  });
}
function verifySecret(secret, rec) {
  return new Promise((resolve) => {
    if (!rec || !rec.s || !rec.h) return resolve(false);
    crypto.scrypt(String(secret), Buffer.from(rec.s, 'base64'), 32, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) return resolve(false);
      const want = Buffer.from(rec.h, 'base64');
      resolve(want.length === key.length && crypto.timingSafeEqual(want, key));
    });
  });
}
const safeEqual = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

// ---- 서명 토큰(쿠키 값) ----
function secretKey(env) {
  const base = env.BIRYE_SESSION_SECRET || env.FIREBASE_PRIVATE_KEY || 'birye-dev-secret';
  return crypto.createHash('sha256').update('birye-session|' + base).digest();
}
function sign(env, payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', secretKey(env)).update(body).digest('base64url');
  return body + '.' + mac;
}
function verify(env, token, now) {
  if (typeof token !== 'string') return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const want = crypto.createHmac('sha256', secretKey(env)).update(body).digest('base64url');
  if (want.length !== mac.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(mac))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (p.exp && p.exp < now) return null;
    return p;
  } catch { return null; }
}

// ---- 쿠키 ----
const COOKIE_PATH = '/api/birye';
function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((kv) => {
    const i = kv.indexOf('=');
    if (i > 0) out[kv.slice(0, i).trim()] = decodeURIComponent(kv.slice(i + 1).trim());
  });
  return out;
}
function cookieString(name, value, { maxAge, secure }) {
  return `${name}=${encodeURIComponent(value)}; Path=${COOKIE_PATH}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}; Max-Age=${maxAge}`;
}

// ---- 날짜(한국 시간) ----
const KST = 9 * 3600 * 1000;
const kstDate = (ms) => new Date(ms + KST).toISOString().slice(0, 10);

// ---- 문자열 ----
const nfkc = (s) => String(s ?? '').normalize('NFKC').trim();
const keyOf = (s) => nfkc(s).toLowerCase();
const encKey = (s) => encodeURIComponent(s).replace(/\./g, '%2E').replace(/\*/g, '%2A') || '_';

module.exports = {
  HttpError, bad, unauthorized, forbidden, notFound, conflict,
  newId, hashSecret, verifySecret, safeEqual, sign, verify,
  parseCookies, cookieString, kstDate, nfkc, keyOf, encKey,
};
