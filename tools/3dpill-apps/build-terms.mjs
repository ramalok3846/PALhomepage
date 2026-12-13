// terms.txt(한 곳에서 관리하는 약관 원문) → 3dpill/terms.html + 설치 프로그램용 텍스트를 만들어요.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const src = fs.readFileSync(path.join(here, 'terms.txt'), 'utf8').replace(/\r/g, '').split('\n');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let title = '', html = '', open = '', list = false, plain = [];
const closeList = () => { if (list) { html += '</ul>\n'; list = false; } };
for (const ln of src) {
  if (ln.startsWith('# ')) { title = ln.slice(2); plain.push(title, ''); }
  else if (ln.startsWith('## ')) { closeList(); if (open) html += '</section>\n'; open = ln.slice(3); html += `<section><h2>${esc(open)}</h2>\n`; plain.push('', ln.slice(3)); }
  else if (ln.startsWith('- ')) { if (!list) { html += '<ul>\n'; list = true; } html += `<li>${esc(ln.slice(2))}</li>\n`; plain.push('  - ' + ln.slice(2)); }
  else if (ln.trim()) { closeList(); html += `<p class="${open ? '' : 'meta'}">${esc(ln)}</p>\n`; plain.push(ln); }
}
closeList(); if (open) html += '</section>\n';
const page = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="robots" content="noindex">
<style>
@font-face{font-family:'PalPill';src:url(fonts/LGSmartUI-SemiBold.subset.woff2) format('woff2');font-weight:100 900;font-display:swap}
body{margin:0;font-family:PalPill,"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;color:#141414;background:#fafafa;line-height:1.7}
main{max-width:760px;margin:0 auto;padding:28px 20px 64px}
h1{font-size:24px;margin:0 0 8px}h2{font-size:16px;margin:26px 0 8px;padding-top:14px;border-top:1px solid #e6e6e6}
p.meta{color:#6b6b6b;font-size:13px;margin:2px 0}li{font-size:14px;margin:6px 0}ul{padding-left:20px}
a{color:#2354d8}.top{font-size:13px;margin-bottom:14px}
</style>
</head>
<!-- 이 문서는 기본 양식입니다. 운영자(PAL)의 실제 운영 방식과 맞는지 운영자가 검토한 뒤 사용하세요. 원문: tools/3dpill-apps/terms.txt (build-terms.mjs 로 생성) -->
<body><main>
<p class="top"><a href="./">← 스마트 약통 3D로 돌아가기</a></p>
<h1>${esc(title)}</h1>
${html}</main></body></html>
`;
fs.writeFileSync(path.join(root, '3dpill/terms.html'), page);
const out = path.join(here, 'build'); fs.mkdirSync(out, { recursive: true });
const text = plain.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
fs.writeFileSync(path.join(out, 'terms-win.txt'), '﻿' + text.replace(/\n/g, '\r\n'));   // NSIS(유니코드): UTF-8 BOM + CRLF
fs.writeFileSync(path.join(out, 'terms-android.txt'), text);
console.log('약관 생성: terms.html', page.length, 'bytes');
