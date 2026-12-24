/* 약관·정책 문서 렌더러 — 공개 페이지(이용약관·개인정보처리방침·요금/환불)와 관리자 미리보기가 같이 써요.
 *
 * 관리자가 쓰는 "간단 서식"(마크다운 비슷, 아래 규칙만 지원). HTML 은 쓸 수 없고 모두 글자로만 그려서 안전해요.
 *   ## 제목            → 조항 제목(목차가 자동으로 만들어져요)      ### 소제목
 *   - 항목 / 1. 항목   → 목록
 *   | 칸 | 칸 |        → 표 (둘째 줄 |---|---| 위쪽이 머리글)
 *   > 안내 문구        → 안내 상자
 *   **굵게**   [글자](https://주소 또는 /경로)   (빈 줄로 문단 구분)
 *
 * 문서 모양(legal/{id}): { title, tag, lead, effective, updated, body, enabled, updatedAt, by }
 */
(function (g) {
  'use strict';

  function safeUrl(u) {
    u = String(u || '').trim();
    return (/^\/(?!\/)/.test(u) || /^https:\/\//i.test(u) || /^mailto:[^\s]+$/i.test(u) || /^#[\w-]+$/.test(u)) ? u : '';
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // 한 줄 안의 **굵게** · [링크](주소) 를 DOM 으로
  function inline(parent, text) {
    var re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g, last = 0, m;
    text = String(text);
    while ((m = re.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[1] != null) parent.appendChild(el('strong', null, m[1]));
      else {
        var u = safeUrl(m[3]);
        if (u) { var a = el('a', null, m[2]); a.href = u; if (/^https:/i.test(u)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } parent.appendChild(a); }
        else parent.appendChild(document.createTextNode(m[2]));
      }
      last = re.lastIndex;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  var isRow = function (l) { return /^\s*\|.*\|\s*$/.test(l); };
  var cells = function (l) { return l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); };

  // 본문(간단 서식) → [{ title, nodes:[DOM...] }]
  function parseBody(body) {
    var lines = String(body || '').replace(/\r\n?/g, '\n').split('\n');
    var secs = [], cur = null, i = 0;
    function ensure() { if (!cur) { cur = { title: '', nodes: [] }; secs.push(cur); } return cur; }
    while (i < lines.length) {
      var l = lines[i];
      if (!l.trim()) { i++; continue; }
      var h2 = /^##\s+(.+)$/.exec(l);
      if (h2 && !/^###/.test(l)) { cur = { title: h2[1].trim(), nodes: [] }; secs.push(cur); i++; continue; }
      var h3 = /^###\s+(.+)$/.exec(l);
      if (h3) { var h = el('h3', null); inline(h, h3[1].trim()); ensure().nodes.push(h); i++; continue; }
      if (/^\s*[-*]\s+/.test(l) || /^\s*\d+[.)]\s+/.test(l)) {
        var ordered = /^\s*\d+[.)]\s+/.test(l), list = el(ordered ? 'ol' : 'ul', ordered ? 'lg-ol' : null);
        while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/.test(lines[i]) : /^\s*[-*]\s+/.test(lines[i]))) {
          var li = el('li'); inline(li, lines[i].replace(/^\s*(?:[-*]|\d+[.)])\s+/, '')); list.appendChild(li); i++;
        }
        ensure().nodes.push(list); continue;
      }
      if (isRow(l)) {
        var rows = [];
        while (i < lines.length && isRow(lines[i])) { rows.push(lines[i]); i++; }
        var tbl = el('table', 'lg-table'), head = null, bodyRows = rows;
        if (rows.length > 1 && /^\s*\|?[\s:|-]+\|?\s*$/.test(rows[1]) && /-/.test(rows[1])) { head = cells(rows[0]); bodyRows = rows.slice(2); }
        if (head) { var thd = el('thead'), tr = el('tr'); head.forEach(function (c) { var th = el('th'); inline(th, c); tr.appendChild(th); }); thd.appendChild(tr); tbl.appendChild(thd); }
        var tb = el('tbody');
        bodyRows.forEach(function (r) { var tr2 = el('tr'); cells(r).forEach(function (c) { var td = el('td'); inline(td, c); tr2.appendChild(td); }); tb.appendChild(tr2); });
        tbl.appendChild(tb); ensure().nodes.push(tbl); continue;
      }
      if (/^>\s?/.test(l)) {
        var note = el('div', 'lg-note'), parts = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) { parts.push(lines[i].replace(/^>\s?/, '')); i++; }
        inline(note, parts.join(' ')); ensure().nodes.push(note); continue;
      }
      var para = [];
      while (i < lines.length && lines[i].trim() && !/^(##|\s*[-*]\s|\s*\d+[.)]\s|>|\s*\|)/.test(lines[i])) { para.push(lines[i].trim()); i++; }
      if (!para.length) { para.push(l.trim()); i++; }
      var p = el('p'); inline(p, para.join(' ')); ensure().nodes.push(p);
    }
    return secs;
  }

  // 문서를 .lg-card(<article>) 안에 그려요.
  function renderInto(card, doc) {
    var secs = parseBody(doc.body);
    card.textContent = '';
    if (doc.tag) card.appendChild(el('span', 'lg-tag', doc.tag));
    card.appendChild(el('h1', null, doc.title || ''));
    if (doc.lead) card.appendChild(el('p', 'lg-lead', doc.lead));
    if (doc.effective || doc.updated) {
      var meta = el('div', 'lg-meta');
      if (doc.effective) { var s1 = el('span'); s1.appendChild(el('b', null, '시행일')); s1.appendChild(document.createTextNode(' ' + doc.effective)); meta.appendChild(s1); }
      if (doc.updated) { var s2 = el('span'); s2.appendChild(el('b', null, '최종 수정일')); s2.appendChild(document.createTextNode(' ' + doc.updated)); meta.appendChild(s2); }
      card.appendChild(meta);
    }
    var titled = secs.filter(function (s) { return s.title; });
    var intro = secs.length > 1 && !secs[0].title ? secs[0] : null; // 첫 ## 앞의 내용 = 핵심 요약
    if (intro) { var top = el('section', 'lg-sec lg-sum'); intro.nodes.forEach(function (x) { top.appendChild(x); }); card.appendChild(top); secs = secs.slice(1); }
    if (titled.length > 1) {
      var nav = el('nav', 'lg-toc'); nav.setAttribute('aria-label', '목차');
      var ol = el('ol'); titled.forEach(function (s, n) { var li = el('li'), a = el('a', null, s.title); a.href = '#s' + (n + 1); li.appendChild(a); ol.appendChild(li); });
      nav.appendChild(ol); card.appendChild(nav);
    }
    var n = 0;
    secs.forEach(function (s) {
      var sec = el('section', 'lg-sec');
      if (s.title) { n++; sec.id = 's' + n; sec.appendChild(el('h2', null, (intro ? n + '. ' : '') + s.title)); }
      s.nodes.forEach(function (x) { sec.appendChild(x); });
      card.appendChild(sec);
    });
  }

  // ---- 기존 공개 페이지(.lg-card) → 간단 서식 (관리자 "현재 내용 불러오기") ----
  function inlineMd(node) {
    var out = '';
    node.childNodes.forEach(function (c) {
      if (c.nodeType === 3) out += c.textContent;
      else if (c.nodeType === 1) {
        var t = c.tagName.toLowerCase();
        if (t === 'strong' || t === 'b') out += '**' + c.textContent.trim() + '**';
        else if (t === 'a') { var u = c.getAttribute('href') || ''; out += safeUrl(u) ? '[' + c.textContent.trim() + '](' + u + ')' : c.textContent; }
        else if (t === 'br') out += ' ';
        else out += inlineMd(c);
      }
    });
    return out.replace(/\s+/g, ' ').trim();
  }
  function fromArticle(card) {
    var d = { tag: '', title: '', lead: '', effective: '', updated: '', body: '' };
    var t = card.querySelector('.lg-tag'), h1 = card.querySelector('h1'), lead = card.querySelector('.lg-lead');
    d.tag = t ? t.textContent.trim() : ''; d.title = h1 ? h1.textContent.trim() : ''; d.lead = lead ? lead.textContent.trim() : '';
    card.querySelectorAll('.lg-meta span').forEach(function (s) {
      var b = s.querySelector('b'), label = b ? b.textContent.trim() : '', v = s.textContent.replace(label, '').trim();
      if (label === '시행일') d.effective = v; else if (/수정/.test(label)) d.updated = v;
    });
    var out = [];
    card.querySelectorAll('section.lg-sec').forEach(function (sec) {
      Array.prototype.forEach.call(sec.children, function (c) {
        var tag = c.tagName.toLowerCase();
        if (tag === 'h2') out.push('', '## ' + c.textContent.trim().replace(/^\d+\.\s+/, ''), '');
        else if (tag === 'h3') out.push('', '### ' + inlineMd(c), '');
        else if (tag === 'p') out.push(inlineMd(c), '');
        else if (tag === 'ul' || tag === 'ol') { Array.prototype.forEach.call(c.children, function (li, i) { out.push((tag === 'ol' ? (i + 1) + '. ' : '- ') + inlineMd(li)); }); out.push(''); }
        else if (tag === 'table') {
          var rows = c.querySelectorAll('tr'), n = 0;
          rows.forEach(function (tr) {
            var cs = Array.prototype.map.call(tr.children, function (x) { return inlineMd(x).replace(/\|/g, '/'); });
            out.push('| ' + cs.join(' | ') + ' |');
            if (n === 0 && tr.querySelector('th')) out.push('|' + cs.map(function () { return '---'; }).join('|') + '|');
            n++;
          });
          out.push('');
        } else if (c.classList.contains('lg-note')) out.push('> ' + inlineMd(c), '');
        else if (c.textContent.trim()) out.push(inlineMd(c), '');
      });
    });
    d.body = out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
    return d;
  }

  g.PalLegal = { renderInto: renderInto, fromArticle: fromArticle, parseBody: parseBody, safeUrl: safeUrl };
})(window);
