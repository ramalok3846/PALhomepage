// config/site.json 을 원본으로 vercel.json 과 middleware.js · worker/index.js 의 "자동 생성 구간"을 만듭니다.
//   node scripts/sync.mjs          → 파일을 갱신
//   node scripts/sync.mjs --check  → 어긋나 있으면 실패(종료코드 1) — CI에서 사용
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
const vercel = {
  cleanUrls: true,
  rewrites,
  redirects: uniq(redirects),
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

let dirty = [];
for (const [f, content] of Object.entries(generated)) {
  const fp = path.join(root, f); const cur = fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : null;
  if (cur !== content) { dirty.push(f); if (!check) fs.writeFileSync(path.join(root, f), content); }
}
if (check) { if (dirty.length) { console.error('자동 생성 파일이 config/site.json 과 달라요: ' + dirty.join(', ') + '\n→ `npm run sync` 를 실행해 주세요.'); process.exit(1); } console.log('sync: 최신 상태예요'); }
else console.log(dirty.length ? 'sync: 갱신 ' + dirty.join(', ') : 'sync: 이미 최신이에요');
