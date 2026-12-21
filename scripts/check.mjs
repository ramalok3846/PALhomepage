// 배포 전 점검: 라우트가 가리키는 파일이 있는지, 페이지 안의 내부 링크가 깨지지 않았는지, 호스팅 설정이 안전한지 확인해요.
//   npm run check   (CI에서도 자동으로 돌아요)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'config/site.json'), 'utf8'));
const exists = (p) => fs.existsSync(path.join(root, p.replace(/^\//, '')));
let errors = 0, warns = 0;
const err = (m) => { errors++; console.log('✖ ' + m); };
const warn = (m) => { warns++; console.log('! ' + m); };

// 1) 라우트 대상 파일
const pages = { ...cfg.pages.general, ...cfg.pages.admin };
for (const [route, file] of Object.entries(pages)) if (!exists(file)) err(`라우트 ${route} 가 가리키는 파일이 없어요: ${file}`);

// 2) 이동 대상이 실제 라우트/파일인지
const known = (p) => p in pages || p === '/' || cfg.assetPrefixes.some((a) => p.startsWith(a)) || cfg.rootFiles.includes(p) || cfg.slashDirs.includes(p) || Object.keys(cfg.proxies).some((b) => p === b || p.startsWith(b + '/'));
for (const [from, to] of Object.entries(cfg.legacyRedirects)) {
  if (from.startsWith('_')) continue;
  const clean = to.split('?')[0].split('#')[0];
  if (!known(clean) && !exists(clean)) err(`옛 주소 ${from} 의 이동 대상이 없어요: ${to}`);
}

// 3) 프록시 이름과 같은 폴더가 있으면 프록시가 가려져요
for (const base of Object.keys(cfg.proxies)) if (exists(base)) err(`폴더 ${base}/ 가 외부 서비스 프록시(${base})와 이름이 같아요 — 폴더 이름을 바꿔 주세요`);

// 4) 페이지 안의 내부 링크 검사
const SCAN_DIRS = ['site', 'admin', 'pal_monitor', 'pal_browser', 'mobile', 'purpletalk'];
const files = [];
(function walk(dir) {
  for (const f of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, f.name);
    if (f.isDirectory()) walk(rel); else if (/\.(html|js)$/.test(f.name)) files.push(rel);
  }
})('.' === '.' ? 'js' : '.');
for (const d of SCAN_DIRS) (function walk(dir) { for (const f of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) { const rel = path.posix.join(dir, f.name); if (f.isDirectory()) walk(rel); else if (/\.html$/.test(f.name)) files.push(rel); } })(d);
files.push('404.html', 'js/home-templates.json', 'js/home-default.json');
const LINK = /(?:href|src|action)=["'](\/[^"'#?\s]*)|import\(["'](\/[^"']+)["']\)|from ["'](\/[^"']+)["']|"url":\s*"(\/[^"?#]*)"/g;
const resolves = (p) => {
  if (p === '/') return true;
  if (p in pages || p in cfg.legacyRedirects || (p in cfg.aliases)) return true;
  if (cfg.slashDirs.some((d) => p === d || p.startsWith(d + '/'))) return true;
  if (Object.keys(cfg.proxies).some((b) => p === b || p.startsWith(b + '/'))) return true;
  if (cfg.apiPrefixes.some((a) => p.startsWith(a))) return true;
  if (cfg.rootFiles.includes(p)) return exists(p);
  if (cfg.assetPrefixes.some((a) => p.startsWith(a))) return p.endsWith('/') ? true : exists(p);
  return false;
};
for (const f of [...new Set(files)]) {
  const text = fs.readFileSync(path.join(root, f), 'utf8');
  const bad = new Set();
  for (const m of text.matchAll(LINK)) {
    const p = (m[1] || m[2] || m[3] || m[4] || '').split('?')[0];
    if (!p || p.startsWith('//') || /[가-힣]/.test(p)) continue;
    if (!resolves(p)) bad.add(p);
  }
  for (const p of bad) err(`${f}: 깨진 링크 ${p}`);
}

// 5) 호스팅 설정
const ai = fs.existsSync(path.join(root, '.assetsignore')) ? fs.readFileSync(path.join(root, '.assetsignore'), 'utf8').split('\n').map((x) => x.trim()) : [];
for (const must of ['.git', '.github', 'api', 'lib', 'worker', 'scripts', 'config', 'docs', 'old-page', 'node_modules', 'wrangler.toml', 'vercel.json', 'middleware.js', 'package.json', 'database.rules.all.json']) if (!ai.includes(must)) err(`.assetsignore 에 ${must} 가 없어요 (Cloudflare 에 공개되면 안 되는 파일)`);
const wr = fs.readFileSync(path.join(root, 'wrangler.toml'), 'utf8');
if (!/html_handling\s*=\s*"none"/.test(wr)) err('wrangler.toml 의 [assets] 에 html_handling = "none" 이 필요해요 (라우터가 정확한 파일 경로로 요청해요)');
const vj = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
if (vj.cleanUrls !== true) warn('vercel.json cleanUrls 가 꺼져 있어요');

// 5-1) Firebase 규칙: 익명 상담(consults)처럼 "정해진 칸만 허용($other: false)"하는 곳에 클라이언트가 보내는 칸이 모두 선언돼 있는지
try {
  const rules = JSON.parse(fs.readFileSync(path.join(root, 'database.rules.all.json'), 'utf8')).rules;
  const node = rules.consults && rules.consults.$id;
  const sent = ['text', 'name', 'email', 'status', 'ts', 'reply']; // js/home-extras.js · js/admin-console.js 가 쓰는 칸
  if (!node) err('database.rules.all.json 에 consults 규칙이 없어요');
  else if (node.$other && node.$other['.validate'] === false) for (const k of sent) if (!(k in node)) err(`consults 규칙에 "${k}" 칸이 선언돼 있지 않아 상담 전송이 거절돼요`);
} catch (e) { err('database.rules.all.json 을 읽지 못했어요: ' + e.message); }

// 6) 서비스 폴더에 index.html
for (const d of ['poland-quiz', 'pal-canva', 'pal_monitor', 'doraksil', 'birye-sikdang', 'jjedu-ms-canva', 'mobile']) if (!exists(d + '/index.html')) err(`${d}/index.html 이 없어요`);


// Vercel 무료(Hobby) 플랜은 서버 함수를 12개까지만 배포해요. 넘으면 배포가 통째로 실패하니(2026-12 api/id.js 사례) 미리 막아요.
// 폴더 이름이 _ 로 시작하는 파일(공용 코드)은 함수로 세지 않아요. 새 기능은 기존 함수(예: /api/account 의 action)에 합치세요.
{
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name.startsWith('_') ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.(js|mjs|ts)$/.test(e.name) ? [path.join(d, e.name)] : []));
  const fns = walk(path.join(root, 'api'));
  if (fns.length > 12) err(`api/ 서버 함수가 ${fns.length}개예요 (Vercel 무료 플랜 한도 12개). 새 기능은 기존 함수에 합쳐 주세요: ${fns.map((f) => path.relative(root, f)).join(', ')}`);
}
console.log(errors ? `\n${errors}개 오류, ${warns}개 경고` : `\n점검 통과 (경고 ${warns}개)`);
process.exit(errors ? 1 : 0);
