// palparents/(웹앱) → www/ 로 복사하고, 앱에서 쓸 서버 주소를 넣어요.
// 앱 안에서는 화면 파일이 기기에 있고, 데이터만 https://ramalok.kr/api/pal-parents 에서 가져와요.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, '..');
const src = path.resolve(app, '../../palparents');
const out = path.join(app, 'www');
const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
const SKIP = new Set(['sw.js', 'manifest.webmanifest']); // 앱에서는 서비스 워커 · 웹 설치 정보가 필요 없어요

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true, filter: (p) => !SKIP.has(path.basename(p)) });
// 앱 전화 · ARS 엔진(PALAttend)은 학원 화면과 같은 파일을 /palattend/ 로 같이 넣어요 (index.html 이 /palattend/... 로 불러요)
fs.cpSync(path.resolve(app, '../../palattend'), path.join(out, 'palattend'), { recursive: true });

const cfg = {
  PALPARENTS_NATIVE: true,
  PALPARENTS_API: process.env.PALPARENTS_API || 'https://www.ramalok.kr/api/pal-parents',
  PALATTEND_API: process.env.PALATTEND_API || 'https://www.ramalok.kr/api/pal-attend',
  PALPARENTS_API2: process.env.PALPARENTS_API2 || 'https://palhomepage.vercel.app/api/pal-parents',
  PALPARENTS_APP_VERSION: pkg.version,
};
const file = path.join(out, 'index.html');
let html = fs.readFileSync(file, 'utf8');
if (!html.includes('<!--APP-CONFIG-->')) throw new Error('palparents/index.html 에 <!--APP-CONFIG--> 자리가 없어요');
const js = Object.entries(cfg).map(([k, v]) => `window.${k}=${JSON.stringify(v)};`).join('');
html = html.replace('<!--APP-CONFIG-->', `<script>${js}</script>`)
  .replace(/\?v=[\w.-]+/g, '') // 기기 안 파일이라 캐시 깨기 값이 필요 없어요
  .replace(/<link rel="manifest"[^>]*>\n?/, '');
fs.writeFileSync(file, html);
console.log('www 준비:', path.relative(process.cwd(), out), '(API:', cfg.PALPARENTS_API + ')');
