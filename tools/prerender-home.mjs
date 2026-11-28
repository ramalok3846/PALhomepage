// site/index.html 의 "기본 화면"(<!--prerender:start--> ~ <!--prerender:end-->)을
// js/home-default.json + js/home-render.js 로 다시 그려 넣어요.  사용: node tools/prerender-home.mjs
// (Playwright 가 필요해요. 기본값이나 렌더러를 바꿨을 때 한 번 실행하세요.)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const data = JSON.parse(read('js/home-default.json'));
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<!doctype html><html><head></head><body><div id="app"></div></body></html>');
await page.addScriptTag({ content: read('js/home-render.js') });
const out = await page.evaluate((d) => {
  const app = document.getElementById('app');
  window.PalHome.mount(app, d, { force: true });
  return { html: app.innerHTML, key: app.getAttribute('data-h') };
}, data);
await browser.close();

// 줄바꿈을 섹션 단위로 넣어 읽기 쉽게
const body = out.html
  .replace(/<main /, '\n<main ').replace(/<\/main>/, '\n</main>\n')
  .replace(/<section /g, '\n<section ').replace(/<footer /, '\n<footer ');
const file = 'site/index.html';
let html = read(file);
html = html.replace(/<div id="app" data-h="[^"]*">\n<!--prerender:start-->[\s\S]*?<!--prerender:end-->/,
  `<div id="app" data-h="${out.key}">\n<!--prerender:start-->\n${body.trim()}\n\n<!--prerender:end-->`);
writeFileSync(new URL(file, root), html);
console.log('prerender 갱신:', out.key);
