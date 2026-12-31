// config/site.json 을 원본으로 vercel.json 과 middleware.js · worker/index.js 의 "자동 생성 구간"을 만듭니다.
//   node scripts/sync.mjs          → 파일을 갱신
//   node scripts/sync.mjs --check  → 어긋나 있으면 실패(종료코드 1) — CI에서 사용
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const check = process.argv.includes('--check');
const cfg = JSON.parse(read('config/site.json'));
const router = read('scripts/router.src.js').trimEnd();

// ---- 라우터가 쓰는 설정만 추려서 한 덩어리로 ----
const SITE = {
  hosts: cfg.hosts, pages: cfg.pages, aliases: omitMeta(cfg.aliases), legacyRedirects: omitMeta(cfg.legacyRedirects),
  assetPrefixes: cfg.assetPrefixes, rootFiles: cfg.rootFiles, slashDirs: cfg.slashDirs, proxies: cfg.proxies,
  apiPrefixes: cfg.apiPrefixes, previewHosts: cfg.previewHosts, nestedSlashDirs: cfg.nestedSlashDirs, mobile: cfg.mobile,
};
function omitMeta(o) { const r = {}; for (const k of Object.keys(o)) if (!k.startsWith('_')) r[k] = o[k]; return r; }

const block = (name) => ({ start: `// <sync:${name}>`, end: `// </sync:${name}>` });
function inject(file, name, body) {
  const b = block(name);
  const src = read(file);
  const i = src.indexOf(b.start), j = src.indexOf(b.end);
  if (i < 0 || j < 0) throw new Error(`${file}: ${b.start} ... ${b.end} 표시가 없어요`);
  const next = src.slice(0, i) + `${b.start}  (scripts/sync.mjs 가 config/site.json 으로 자동 생성 — 직접 고치지 마세요)\n${body}\n` + src.slice(j);
  return next;
}

const siteConst = `const SITE = ${JSON.stringify(SITE, null, 2)};`;
const generated = { 'middleware.js': inject('middleware.js', 'router', `${siteConst}\n\n${router}`), 'worker/index.js': inject('worker/index.js', 'router', `${siteConst}\n\n${router}`) };

// ---- vercel.json ----
const pages = cfg.pages.general;
const rewrites = [];
// 목적지는 cleanUrls 가 만드는 "깨끗한" 경로로 적어요 (.html·index.html 없이). 실제 페이지는 middleware.js 가 직접 가져오고, 이건 보조예요.
const cleanDest = (f) => f.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
for (const [from, to] of Object.entries(pages)) { if (from !== '/404') rewrites.push({ source: from, destination: cleanDest(to) }); }
for (const [base, c] of Object.entries(cfg.proxies)) {
  rewrites.push({ source: base, destination: `${c.origin}/` }, { source: `${base}/`, destination: `${c.origin}/` }, { source: `${base}/(.*)`, destination: `${c.origin}/$1` });
  for (const ap of c.apiPaths || []) rewrites.push({ source: ap, destination: `${c.origin}${ap}` });
  for (const pf of c.apiPrefixes || []) rewrites.push({ source: `${pf}(.*)`, destination: `${c.origin}${pf}$1` });
}
const redirects = [];
for (const [from, to] of Object.entries(SITE.legacyRedirects)) redirects.push({ source: from, destination: to, permanent: true });
for (const from of Object.keys(pages)) if (from !== '/' && from !== '/404') redirects.push({ source: `${from}.html`, destination: from, permanent: true });
const seen = new Set(); const uniq = (arr) => arr.filter((r) => (seen.has(r.source) ? false : (seen.add(r.source), true)));
const H0 = cfg.hosts.proxyHosts || {};
const vercel = {
  cleanUrls: true,
  rewrites,
  // 호스트 전체 프록시(lagoai.)에는 이 사이트의 옛 주소 이동을 적용하지 않아요
  redirects: uniq(redirects).map((r) => (Object.keys(H0).length ? { ...r, missing: Object.keys(H0).map((value) => ({ type: 'host', value })) } : r)),
  ...(cfg.vercelFunctions ? { functions: cfg.vercelFunctions } : {}),
  headers: [...(cfg.vercelHeaders || []), { source: '/(css|js)/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }, { key: 'Cloudflare-CDN-Cache-Control', value: 'max-age=0' }] }],
};
generated['vercel.json'] = JSON.stringify(vercel, null, 2) + '\n';

// ---- 브라우저용 도메인 도우미 (js/site-hosts.js) ----
const H = cfg.hosts;
generated['js/site-hosts.js'] = `/* 자동 생성 파일 — config/site.json 을 고친 뒤 \`npm run sync\` 로 갱신하세요. (직접 고치지 마세요) */
(function (g) {
  'use strict';
  var H = ${JSON.stringify({ general: H.general, admin: H.admin, adminToGeneral: H.adminToGeneral, generalToAdmin: H.generalToAdmin, adminPrefixes: H.adminPrefixes, mobile: H.mobile, mobilePrefixes: H.mobilePrefixes, mobileToGeneral: H.mobileToGeneral, generalToMobile: H.generalToMobile })};
  function host(h) { return String(h || location.hostname).toLowerCase().replace(/:\\d+$/, ''); }
  g.PalHosts = {
    isAdmin: function (h) { h = host(h); if (H.admin.indexOf(h) > -1) return true; return H.adminPrefixes.some(function (p) { return h.indexOf(p) === 0; }); },
    isGeneral: function (h) { return H.general.indexOf(host(h)) > -1; },
    /* 일반 도메인 → 짝이 되는 관리자 도메인 (없으면 '') */
    adminFor: function (h) { return H.generalToAdmin[host(h)] || ''; },
    /* 관리자 도메인 → 짝이 되는 일반 도메인 (없으면 '') */
    generalFor: function (h) { return H.adminToGeneral[host(h)] || ''; },
    isMobile: function (h) { h = host(h); return H.mobile.indexOf(h) > -1 || H.mobilePrefixes.some(function (p) { return h.indexOf(p) === 0; }); },
    /* 일반 주소 → m 주소 / m 주소 → 일반 주소 (없으면 '') */
    mobileFor: function (h) { return H.generalToMobile[host(h)] || ''; },
    desktopFor: function (h) { return H.mobileToGeneral[host(h)] || ''; }
  };
})(window);
`;


// ---- 화면 연결 확인 엔진 규칙 (js/view-guard.js 의 RULES 부분만 갱신) — 서버 라우터와 같은 폰 판별 규칙·한 주소만 쓰는 화면 목록을 써요 ----
{
  const vg = 'js/view-guard.js', cur = fs.readFileSync(path.join(root, vg), 'utf8');
  const rules = JSON.stringify({ ua: (cfg.mobile || {}).uaRegex || '', skip: (cfg.mobile || {}).skipPaths || [] });
  generated[vg] = cur.replace(/(\/\/ RULES:BEGIN\n)[\s\S]*?(\n\s*\/\/ RULES:END)/, (m, a, b) => a + '  var RULES = ' + rules + ';' + b);
}

// ---- 연결된 서비스 목록 (js/connected-services.js) — 홈 바로가기 카드 "자동 추가"와 관리자 "연결된 서비스 가져오기"가 써요 ----
// config/site.json 의 폴더형 서비스(slashDirs)·서비스 페이지·프록시를 모아서, 각 서비스 HTML 의 제목·설명·아이콘을 읽어 이름·설명·아이콘을 채워요.
{
  const EXCLUDE = new Set(['jjedu-ms-canva']); // 행사용 페이지 등은 자동 카드에서 빼요
  const PROXY_INFO = { '/putreceipt': ['putreceipt', '영수증모아 바로가기'], '/bbald_ai': ['빨드 AI', '빨드와 대화하기'] };
  const strip = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const meta = (htmlFile) => {
    const fp = path.join(root, htmlFile);
    if (!fs.existsSync(fp)) return {};
    const html = fs.readFileSync(fp, 'utf8');
    const title = strip((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1]);
    const desc = strip((/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i.exec(html) || /<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i.exec(html) || [])[1]);
    return { title, desc };
  };
  const split = (title) => { const m = /^(.+?)\s+(?:—|–|\||·|-)\s+(.+)$/.exec(title); return m ? [m[1].trim(), m[2].trim()] : [title, '']; };
  const folders = cfg.slashDirs.filter((d) => !cfg.slashDirs.some((o) => o !== d && d.startsWith(o + '/'))); // 안쪽 하위 폴더(/palacademy/admin 등)는 제외
  const cand = [];
  for (const d of folders) cand.push({ path: d + '/', id: d.slice(1), file: d.slice(1) + '/index.html' });
  for (const [p, dest] of Object.entries(cfg.pages.general)) { const m = /^\/([^/]+)$/.exec(p); if (m && /^\/[^/]+\/index\.html$/.test(dest) && !['admin', 'console', '404'].includes(m[1]) && !dest.startsWith('/site/') && !dest.startsWith('/pal-console/')) cand.push({ path: p, id: m[1], file: dest.slice(1) }); }
  const list = [], seen = new Set();
  for (const c of cand) {
    if (EXCLUDE.has(c.id) || seen.has(c.id)) continue; seen.add(c.id);
    const mt = meta(c.file), [nm, tail] = split(mt.title || c.id);
    const short = (t) => { t = strip(t); if (t.length <= 40) return t; const first = t.split(/(?<=[.!?。])\s|\s[—–]\s|\s·\s/)[0]; return (first.length <= 40 ? first : first.slice(0, 38).trim() + '…'); };
    const desc = short(tail && tail.length <= 40 ? tail : (mt.desc || tail || '')).replace(/^.*?\s[—–]\s/, (m0) => (m0.length < 20 ? '' : m0));
    const desc2 = desc === nm ? '' : desc;
    const svg = 'brand/svc/' + c.id + '.svg';
    list.push({ id: c.id, name: nm.slice(0, 40), desc: desc2, url: c.path, image: fs.existsSync(path.join(root, svg)) ? '/' + svg : '' });
  }
  for (const base of Object.keys(cfg.proxies)) { const id = base.slice(1); if (seen.has(id)) continue; const [nm, ds] = PROXY_INFO[base] || [id, '']; list.push({ id, name: nm, desc: ds, url: base, image: '', proxy: true }); }
  list.unshift({ id: 'test', name: '2026 연말 정리', desc: '올해 만든 것과 내년 계획', url: '/test', image: '/favicon.svg' }); // 기본으로 카드에 넣을 일반 페이지
  generated['js/yearend-source.txt'] = fs.readFileSync(path.join(root, 'site/test.html'), 'utf8'); // 관리자 '연말 정리' 글 편집기가 읽는 원본 (같은 도메인에서 읽으려고 복사)
  generated['js/connected-services.js'] = `/* 자동 생성 파일 — \`npm run sync\` 가 config/site.json 과 각 서비스 HTML 로 만들어요. (직접 고치지 마세요)
 * 연결된 서비스 목록: 홈 "바로가기 카드"가 목록에 없는 서비스를 자동으로 보여 주고(관리자 > 사이트 설정 > 바로가기 카드의 "새 서비스 자동 추가"),
 * 관리자 화면의 "연결된 서비스 가져오기" 버튼이 이 목록(+ 실제 페이지의 제목·설명·아이콘)을 카드로 넣어 줘요. */
window.PalConnected = ${JSON.stringify(list, null, 1)};
`;
}

// ---- 홈(PC·모바일) 정적 기본 화면 = 편집기 기본값(js/landing-render.js DEFAULT)에서 만들어요 ----
// 정적 HTML 과 편집기 미리보기가 따로 놀아서 "미리보기와 실제 화면이 달랐던" 문제를 없애요. 기본 화면을 바꾸려면 landing-render.js 의 DEFAULT 를 고치고 npm run sync 를 해요.
{
  const L = createRequire(import.meta.url)(path.join(root, 'js/landing-render.js')).PalLanding;
  const c = L.normalize(L.DEFAULT);
  for (const f of ['site/index.html', 'mobile/index.html']) {
    const fp = path.join(root, f); if (!fs.existsSync(fp)) continue;
    let h = fs.readFileSync(fp, 'utf8');
    if (!/data-ld-lp/.test(h)) continue;
    h = h.replace(/<main>[\s\S]*?<\/main>/, () => '<main>\n' + L.mainHtml(c) + '\n</main>');
    h = h.replace(/<footer class="ld-foot">[\s\S]*?<\/footer>/, () => L.footerHtml(c).trim());
    const bh = L.bannerHtml(c);
    if (bh) h = h.replace(/<div class="banner"[^\n]*<\/div>(?=\n<header)/, () => bh.trim());
    generated[f] = h;
  }
}

let dirty = [];
for (const [f, content] of Object.entries(generated)) {
  const fp = path.join(root, f); const cur = fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : null;
  if (cur !== content) { dirty.push(f); if (!check) fs.writeFileSync(path.join(root, f), content); }
}
if (check) { if (dirty.length) { console.error('자동 생성 파일이 config/site.json 과 달라요: ' + dirty.join(', ') + '\n→ `npm run sync` 를 실행해 주세요.'); process.exit(1); } console.log('sync: 최신 상태예요'); }
else console.log(dirty.length ? 'sync: 갱신 ' + dirty.join(', ') : 'sync: 이미 최신이에요');
