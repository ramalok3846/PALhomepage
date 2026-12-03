// 열차 안내 시뮬레이터(/korail-lcd)의 뉴스 중계 API (Vercel Node 함수 · Cloudflare Worker 공용)
//   GET /api/rail-news?src=yonhap|google|hani|sbs   → { source, items: [{ title, link, pub }] }
// 브라우저는 다른 사이트의 RSS 를 직접 못 읽어서(CORS) 서버가 대신 받아요. 아래 FEEDS 에 적힌 주소만 읽고, 사용자가 주소를 넣을 수는 없어요.
const FEEDS = {
  yonhap: ['연합뉴스', 'https://www.yna.co.kr/rss/news.xml'],
  google: ['구글 뉴스', 'https://news.google.com/rss?hl=ko&gl=KR&ceid=KR:ko'],
  hani: ['한겨레', 'https://www.hani.co.kr/rss/'],
  sbs: ['SBS 뉴스', 'https://news.sbs.co.kr/news/headlineRssFeed.do?plink=RSSREADER'],
};
const FRESH_MS = 120000;

const decode = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').trim();

function parse(xml) {
  const items = [], re = /<item[\s>][\s\S]*?<\/item>/g;
  let m;
  while ((m = re.exec(xml)) && items.length < 40) {
    const pick = (tag) => { const x = m[0].match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>')); return x ? decode(x[1]) : ''; };
    const title = pick('title');
    if (title) items.push({ title, link: pick('link'), pub: pick('pubDate') });
  }
  return items;
}

function createHandler(getAdmin, getEnv, fetchImpl) {
  const cache = {};
  const load = async (url) => {
    const r = await (fetchImpl || fetch)(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/rss+xml,application/xml,text/xml,*/*' }, signal: AbortSignal.timeout(9000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const items = parse(await r.text());
    if (!items.length) throw new Error('empty');
    return items;
  };
  return async function handler(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'method_not_allowed', items: [] }); }
    const key = String((req.query && req.query.src) || 'yonhap');
    const src = Object.prototype.hasOwnProperty.call(FEEDS, key) ? key : 'yonhap';
    const [source, url] = FEEDS[src];
    let c = cache[src], stale = false;
    if (!c || Date.now() - c.at >= FRESH_MS) {
      try {
        let items;
        try { items = await load(url); } catch (e) { items = await load(url); }
        c = cache[src] = { at: Date.now(), items };
      } catch (e) {
        if (!c) return res.status(502).json({ error: 'feed_unavailable', items: [] });
        stale = true;
      }
    }
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
    return res.status(200).json({ source, items: c.items, ...(stale ? { stale: true } : {}) });
  };
}

module.exports = { createHandler, parse, FEEDS };
