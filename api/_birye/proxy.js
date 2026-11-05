// 원본 비례식당 백엔드로 요청을 그대로 전달합니다.
// "서버가 안 되는 상태"(연결 실패·시간 초과·Cloudflare 오류 페이지)만 infra 실패로 보고,
// 원본이 JSON 으로 돌려주는 정상 오류(401·400·D1 한도 안내 등)는 그대로 학생/교사에게 보여 줍니다.

const HOP = new Set(['host', 'connection', 'content-length', 'content-encoding', 'transfer-encoding', 'keep-alive',
  'upgrade', 'te', 'trailer', 'proxy-authorization', 'proxy-authenticate',
  'report-to', 'nel', 'server', 'alt-svc', 'cf-ray', 'cf-cache-status', 'cf-placement', 'vary']);

function clientIp(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xff || String(req.headers['x-real-ip'] || '');
}

function buildRequest(req, origin, subPath, search) {
  const method = (req.method || 'GET').toUpperCase();
  const headers = {
    accept: req.headers.accept || 'application/json',
    'accept-encoding': 'identity',
    'user-agent': req.headers['user-agent'] || 'PAL-birye-proxy',
    // 원본이 Origin/Referer 로 같은 사이트 요청인지 확인할 수 있어서 원본 주소로 맞춥니다.
    origin,
    referer: origin + '/',
  };
  if (req.headers.cookie) headers.cookie = req.headers.cookie;
  const ip = clientIp(req);
  if (ip) headers['x-forwarded-for'] = ip;
  // Firebase ID 토큰(Authorization)은 우리 서버(Firebase 백엔드) 전용이라 원본으로는 보내지 않습니다.
  let body;
  if (method !== 'GET' && method !== 'HEAD') {
    headers['content-type'] = req.headers['content-type'] || 'application/json';
    if (req.body !== undefined && req.body !== null) {
      body = typeof req.body === 'string' || Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body);
    }
  }
  return { url: origin + '/api/' + subPath + search, init: { method, headers, body, redirect: 'manual' } };
}

function isInfraFailure(status, contentType) {
  if (status >= 520 && status <= 530) return true;
  if (status === 502 || status === 503 || status === 504) return !/json/i.test(contentType || '');
  if (status >= 500) return /html|text\/plain/i.test(contentType || '');
  if (status === 429) return /html/i.test(contentType || '');
  return false;
}

// 쿠키 정리: Domain 제거, Path=/api... → /api/birye...
function fixCookie(c) {
  return c
    .replace(/;\s*Domain=[^;]*/i, '')
    .replace(/(;\s*Path=)\/api(?=[/;]|$)/i, '$1/api/birye');
}

/**
 * @returns {Promise<{ok:true,status,headers,cookies,body:Buffer} | {ok:false,reason}>}
 */
async function forward(req, { origin, timeoutMs, fetchImpl = fetch }, subPath, search) {
  const { url, init } = buildRequest(req, origin, subPath, search);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetchImpl(url, { ...init, signal: ctl.signal });
    const ct = r.headers.get('content-type') || '';
    const buf = Buffer.from(await r.arrayBuffer());
    if (isInfraFailure(r.status, ct)) return { ok: false, reason: 'origin-' + r.status };
    const headers = {};
    r.headers.forEach((v, k) => { if (!HOP.has(k.toLowerCase()) && k.toLowerCase() !== 'set-cookie') headers[k.toLowerCase()] = v; });
    const cookies = (typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : []).map(fixCookie);
    return { ok: true, status: r.status, headers, cookies, body: buf };
  } catch (e) {
    return { ok: false, reason: e && e.name === 'AbortError' ? 'origin-timeout' : 'origin-unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { forward, isInfraFailure, fixCookie, buildRequest };
