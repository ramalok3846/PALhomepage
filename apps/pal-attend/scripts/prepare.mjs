// 출결 앱은 라이브 사이트(capacitor.config.json 의 server.url)를 열어요. www/ 에는 인터넷이 안 될 때 보여 줄 안내 화면만 둬요.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(app, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PALAttend 출결</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#0F1B2D;color:#fff;font-family:sans-serif;text-align:center"><div><h2>PALAttend 출결</h2><p>인터넷에 연결한 뒤 앱을 다시 열어 주세요.</p></div></body></html>');
console.log('www 준비:', path.relative(process.cwd(), out));
