// PAL 소개 영상(promo/pal-promo.mp4)과 포스터(promo/pal-promo.jpg)를 만들어요. (개발 도구 — 배포되지 않아요)
// 사용: node tools/promo-video/render.mjs   (Playwright + ffmpeg 필요) — 장면 내용은 tools/promo-video/scene.html, 그림은 js/pal-promo.js
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FPS = 24;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pal-ad-'));
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await pg.goto(pathToFileURL(path.join(root, 'tools/promo-video/scene.html')).href);
await pg.waitForFunction('typeof window.frame === "function"');
const total = await pg.evaluate('window.TOTAL');
const n = Math.round(total / 1000 * FPS);
for (let i = 0; i < n; i++) {
  await pg.evaluate((t) => window.frame(t), Math.round(i * 1000 / FPS));
  await pg.screenshot({ path: path.join(tmp, 'f' + String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 90 });
}
await pg.evaluate('window.frame(4300)');
await pg.screenshot({ path: path.join(root, 'promo/pal-promo.jpg'), type: 'jpeg', quality: 80 });
await b.close();
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(tmp, 'f%04d.jpg'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', path.join(root, 'promo/pal-promo.mp4')]);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('ok', n, '프레임', (fs.statSync(path.join(root, 'promo/pal-promo.mp4')).size / 1024).toFixed(0) + 'KB');
