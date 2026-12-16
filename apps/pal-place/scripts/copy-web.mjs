// www/ 를 만들어요. PAL플레이스 앱은 화면을 https://m.ramalok.kr/palplace/ 에서 불러오고(capacitor.config.json 의 server.url),
// 서비스 워커(palplace/sw.js)가 화면을 기기에 저장해서 인터넷이 없어도 열려요.
// 여기 www/index.html 은 "처음 실행인데 인터넷이 없을 때" 보여 줄 안내 화면이에요. (Capacitor 가 webDir 를 비워 둘 수 없어서 필요해요)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(app, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>PAL플레이스</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F6F4FF;color:#2A2440;font-family:system-ui,sans-serif;text-align:center;padding:24px}button{margin-top:16px;padding:12px 22px;border:0;border-radius:999px;background:#7C5CFC;color:#fff;font-size:16px;font-weight:700}</style></head>
<body><div><h2>PAL플레이스</h2><p>처음 열 때는 인터넷 연결이 필요해요.<br>연결한 뒤 다시 시도해 주세요.<br><small>한 번 열고 나면 비행기 모드에서도 열려요.</small></p><button onclick="location.href='https://m.ramalok.kr/palplace/'">다시 열기</button></div></body></html>`);
console.log('www 준비:', path.relative(process.cwd(), out));
