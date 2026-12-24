// 약관·처리방침·환불 정책의 "기본 내용"(site/terms.html · privacy.html · refund.html 의 본문)을 js/legal-drafts.json 으로 다시 만들어요.
//   node scripts/build-legal-static.mjs          → 세 페이지의 <article> 를 개정안 내용으로 갱신
//   node scripts/build-legal-static.mjs --check  → 어긋나 있으면 실패(종료코드 1)
// 관리자 > 약관·정책 에서 게시한 내용은 DB(legal/*)에 있어 이 파일과 별개예요. 이 파일은 "게시본이 없을 때/불러오는 동안" 보이는 기본 내용이에요.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const drafts = JSON.parse(fs.readFileSync(path.join(root, 'js/legal-drafts.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const safeUrl = (u) => (/^\/(?!\/)/.test(u) || /^https:\/\//i.test(u) || /^mailto:[^\s]+$/i.test(u) || /^#[\w-]+$/.test(u)) ? u : '';
function inline(t) {
  let out = '', last = 0, m; const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  while ((m = re.exec(t))) {
    out += esc(t.slice(last, m.index));
    if (m[1] != null) out += `<strong>${esc(m[1])}</strong>`;
    else { const u = safeUrl(m[3]); out += u ? `<a href="${esc(u)}"${/^https:/i.test(u) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(m[2])}</a>` : esc(m[2]); }
    last = re.lastIndex;
  }
  return out + esc(t.slice(last));
}
const isRow = (l) => /^\s*\|.*\|\s*$/.test(l);
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
function sections(body) {
  const lines = body.replace(/\r\n?/g, '\n').split('\n'); const secs = []; let cur = null, i = 0;
  const ensure = () => { if (!cur) { cur = { title: '', html: '' }; secs.push(cur); } return cur; };
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    const h2 = /^##\s+(.+)$/.exec(l); if (h2 && !/^###/.test(l)) { cur = { title: h2[1].trim(), html: '' }; secs.push(cur); i++; continue; }
    const h3 = /^###\s+(.+)$/.exec(l); if (h3) { ensure().html += `<h3>${inline(h3[1].trim())}</h3>`; i++; continue; }
    if (/^\s*[-*]\s+/.test(l) || /^\s*\d+[.)]\s+/.test(l)) {
      const ordered = /^\s*\d+[.)]\s+/.test(l); let h = ordered ? '<ol class="lg-ol">' : '<ul>';
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/.test(lines[i]) : /^\s*[-*]\s+/.test(lines[i]))) { h += `<li>${inline(lines[i].replace(/^\s*(?:[-*]|\d+[.)])\s+/, ''))}</li>`; i++; }
      ensure().html += h + (ordered ? '</ol>' : '</ul>'); continue;
    }
    if (isRow(l)) {
      const rows = []; while (i < lines.length && isRow(lines[i])) { rows.push(lines[i]); i++; }
      let head = null, bodyRows = rows;
      if (rows.length > 1 && /^\s*\|?[\s:|-]+\|?\s*$/.test(rows[1]) && /-/.test(rows[1])) { head = cells(rows[0]); bodyRows = rows.slice(2); }
      let h = '<table class="lg-table">';
      if (head) h += '<thead><tr>' + head.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead>';
      h += '<tbody>' + bodyRows.map((r) => '<tr>' + cells(r).map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
      ensure().html += h; continue;
    }
    if (/^>\s?/.test(l)) { const parts = []; while (i < lines.length && /^>\s?/.test(lines[i])) { parts.push(lines[i].replace(/^>\s?/, '')); i++; } ensure().html += `<div class="lg-note">${inline(parts.join(' '))}</div>`; continue; }
    const para = []; while (i < lines.length && lines[i].trim() && !/^(##|\s*[-*]\s|\s*\d+[.)]\s|>|\s*\|)/.test(lines[i])) { para.push(lines[i].trim()); i++; }
    if (!para.length) { para.push(l.trim()); i++; }
    ensure().html += `<p>${inline(para.join(' '))}</p>`;
  }
  return secs;
}
// 운영자가 채워야 하는 자리(【입력 필요…】)는 공개 기본 화면에는 "준비 중"으로 보여요.
const PLACEHOLDER = /【입력 필요[^】]*】/g;
function article(d0) {
  const d = { ...d0, body: d0.body.replace(PLACEHOLDER, '(표시 준비 중)') };
  let secs = sections(d.body); const titled = secs.filter((s) => s.title);
  let h = '<article class="lg-card">\n';
  if (d.tag) h += `    <span class="lg-tag">${esc(d.tag)}</span>\n`;
  h += `    <h1>${esc(d.title)}</h1>\n`;
  if (d.lead) h += `    <p class="lg-lead">${esc(d.lead)}</p>\n`;
  if (d.effective || d.updated) h += `    <div class="lg-meta">${d.effective ? `<span><b>시행일</b> ${esc(d.effective)}</span>` : ''}${d.updated ? `<span><b>최종 수정일</b> ${esc(d.updated)}</span>` : ''}</div>\n`;
  const intro = secs.length > 1 && !secs[0].title ? secs[0] : null; // 첫 ## 앞의 내용 = 핵심 요약
  if (intro) { h += `    <section class="lg-sec lg-sum">${intro.html}</section>\n`; secs = secs.slice(1); }
  if (titled.length > 1) h += '    <nav class="lg-toc" aria-label="목차"><ol>' + titled.map((s, n) => `<li><a href="#s${n + 1}">${esc(s.title)}</a></li>`).join('') + '</ol></nav>\n';
  let n = 0;
  for (const s of secs) { if (s.title) { n++; h += `    <section class="lg-sec" id="s${n}"><h2>${intro ? n + '. ' : ''}${esc(s.title)}</h2>${s.html}</section>\n`; } else h += `    <section class="lg-sec">${s.html}</section>\n`; }
  return h + '  </article>';
}
let bad = 0;
for (const id of ['terms', 'privacy', 'refund']) {
  const f = path.join(root, `site/${id}.html`); const src = fs.readFileSync(f, 'utf8');
  const a = src.indexOf('<article class="lg-card">'), b = src.indexOf('</article>', a);
  if (a < 0 || b < 0) throw new Error(`${f}: <article class="lg-card"> 를 찾지 못했어요`);
  const next = src.slice(0, a) + article(drafts[id]) + src.slice(b + '</article>'.length);
  if (next !== src) { bad++; if (!check) fs.writeFileSync(f, next); }
}
if (check && bad) { console.error(`legal-static: ${bad}개 페이지가 js/legal-drafts.json 과 달라요 (node scripts/build-legal-static.mjs 실행)`); process.exit(1); }
console.log(check ? 'legal-static: 최신 상태예요' : `legal-static: ${bad}개 페이지 갱신`);
