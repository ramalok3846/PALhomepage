// 로컬 개발 서버: 운영과 같은 라우터(config/site.json)로 페이지를 보여줘요.   npm run dev  (기본 포트 8765)
// - 정적 파일은 저장소 폴더에서 읽고, /api/* 와 외부 프록시는 지원하지 않아요(운영에서만 동작).
// - Host 헤더에 따라 일반/관리자 도메인이 다르게 보여요: curl -H "Host: admin.ramalok.kr" http://localhost:8765/
// - /admin.html · /index.html 같은 옛 별칭도 그대로 열어요(테스트 편의).
import http from 'node:http';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(root, 'middleware.js'), 'utf8');
let code = src.slice(src.indexOf('// <sync:router>'), src.indexOf('// </sync:router>')) + '\n;palRoute;';
// 폰 UA 로 localhost 에 들어오면 m.localhost 로 이동해요. 끄고 보려면 DEV_MOBILE=0 npm run dev
if (process.env.DEV_MOBILE === '0') { const i = code.indexOf('"mobile": {'); code = code.slice(0, i) + code.slice(i).replace('"enabled": true', '"enabled": false'); }
const palRoute = vm.runInNewContext(code, { URL, URLSearchParams });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.bcmap': 'application/octet-stream' };
const port = Number(process.argv[2] || process.env.PORT || 8765);
function send(res, status, headers, body) { res.writeHead(status, headers); res.end(body); }
function serveFile(res, file, status = 200) {
  let f = path.join(root, decodeURIComponent(file));
  if (!f.startsWith(root)) return send(res, 403, {}, 'forbidden');
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) return send(res, 404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Not found: ' + file);
  send(res, status, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }, fs.readFileSync(f));
}
http.createServer((req, res) => {
  const host = (req.headers['x-forwarded-host'] || req.headers.host || 'localhost').toString();
  const url = new URL(req.url, 'http://' + host);
  const hostName = process.env.DEV_HOST || host.replace(/:\d+$/, '');
  const r = palRoute({ url, host: hostName, method: req.method, ua: req.headers['user-agent'] || '', chMobile: req.headers['sec-ch-ua-mobile'] || '', env: { preview: true, keepAliases: true, devAdmin: true } });
  if (r.kind === 'redirect') {
    const loc = /^https?:\/\/([^/]*\.)?localhost(:\d+)?\//.test(r.to) && r.to.indexOf(url.origin) !== 0 ? r.to : r.to.replace(/^https:\/\/[^/]+/, url.origin).replace(/^http:\/\/[^/]+/, url.origin);
    const hd = { Location: loc };
    return send(res, r.status, hd, '');
  }
  if (r.kind === 'notfound') return serveFile(res, '/404.html', 404);
  if (r.kind === 'proxy') return send(res, 502, { 'Content-Type': 'text/plain; charset=utf-8' }, '개발 서버는 외부 서비스 프록시를 지원하지 않아요: ' + r.name);
  if (r.kind === 'rewrite') return serveFile(res, r.path);
  if (url.pathname.startsWith('/api/')) return send(res, 501, { 'Content-Type': 'application/json' }, JSON.stringify({ error: 'dev_server_no_api' }));
  return serveFile(res, url.pathname);
}).listen(port, () => console.log(`개발 서버: http://localhost:${port}  (npm run dev)`));
