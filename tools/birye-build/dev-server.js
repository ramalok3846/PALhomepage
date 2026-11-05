#!/usr/bin/env node
// 로컬 확인용 서버: 리포 루트를 정적으로 서빙하고 /api/birye/* 를 Vercel 함수처럼 실행합니다.
//   node tools/birye-build/dev-server.js [포트]      (BIRYE_MODE / BIRYE_ORIGIN 등 환경변수 사용 가능)
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const handler = require('../../api/_birye/handler.js');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webm': 'video/webm', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.json': 'application/json', '.jpg': 'image/jpeg' };

function wrap(res) {
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { if (!res.getHeader('content-type')) res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); return res; };
  res.send = (b) => { res.end(b); return res; };
  return res;
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname.startsWith('/api/birye/')) {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString();
      req.body = raw ? (() => { try { return JSON.parse(raw); } catch { return raw; } })() : undefined;
      Promise.resolve(handler(req, wrap(res))).catch((e) => { console.error(e); res.statusCode = 500; res.end('{"error":"dev"}'); });
    });
    return;
  }
  let p = path.join(root, decodeURIComponent(u.pathname));
  if (!p.startsWith(root)) { res.statusCode = 403; return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  else if (!fs.existsSync(p) && fs.existsSync(path.join(p, 'index.html'))) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('Content-Type', MIME[path.extname(p)] || 'application/octet-stream');
  fs.createReadStream(p).pipe(res);
}).listen(Number(process.argv[2]) || 8790, '127.0.0.1', () => console.log('dev server on', process.argv[2] || 8790));
