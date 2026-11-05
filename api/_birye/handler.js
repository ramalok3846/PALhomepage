// /api/birye/*  — 원본 백엔드 우선 + 장애 시 자체 Firebase 백엔드
const Config = require('./config.js');
const Proxy = require('./proxy.js');

// 인스턴스(웜 상태) 안에서 원본 장애를 잠깐 기억해, 죽은 서버를 매 요청마다 기다리지 않게 합니다.
const state = { downUntil: 0 };

function createHandler(deps = {}) {
  const env = deps.env || process.env;
  const now = deps.now || Date.now;
  const getFallback = deps.getFallback || (() => require('./fallback/index.js'));
  const fetchImpl = deps.fetch || fetch;
  const st = deps.state || state;

  return async function handler(req, res) {
    const cfg = Config.read(env);
    res.setHeader('Cache-Control', 'no-store, max-age=0');

    const url = new URL(req.url, 'http://x');
    // 반드시 /api/birye/<경로> 이어야 합니다(../ 로 다른 API 에 닿는 것 방지)
    const sub = url.pathname.startsWith('/api/birye/') ? url.pathname.slice('/api/birye/'.length).replace(/\/+$/, '') : '';
    if (!sub || !/^[a-z0-9\-/]+$/i.test(sub) || sub.includes('//')) {
      return res.status(404).json({ error: '알 수 없는 요청이에요.' });
    }
    const search = url.search || '';

    // 1) 원본 우선
    const useOrigin = cfg.mode !== 'firebase' && !(cfg.mode === 'auto' && now() < st.downUntil);
    if (useOrigin) {
      const r = await Proxy.forward(req, { origin: cfg.origin, timeoutMs: cfg.timeoutMs, fetchImpl }, sub, search);
      if (r.ok) {
        st.downUntil = 0;
        res.setHeader('X-Birye-Backend', 'origin');
        for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
        res.setHeader('Cache-Control', r.headers['cache-control'] || 'no-store, max-age=0');
        if (r.cookies.length) res.setHeader('Set-Cookie', r.cookies);
        return res.status(r.status).send(r.body);
      }
      if (cfg.mode === 'origin') {
        return res.status(502).json({ error: '비례식당 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', code: 'ORIGIN_DOWN' });
      }
      st.downUntil = now() + cfg.failoverMs;
    }

    // 2) 자체(Firebase) 백엔드
    res.setHeader('X-Birye-Backend', 'firebase');
    try {
      return await getFallback().handle(req, res, { sub, search, query: Object.fromEntries(url.searchParams), env, now });
    } catch (e) {
      const status = Number.isInteger(e && e.status) ? e.status : 500;
      if (status >= 500) console.error('[birye] fallback error', e);
      return res.status(status).json({ error: status >= 500 ? '저장 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.' : (e.message || '요청을 처리하지 못했어요.'), ...(e && e.extra ? e.extra : {}) });
    }
  };
}

module.exports = createHandler();
module.exports.createHandler = createHandler;
module.exports.state = state;
