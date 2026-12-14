/* PAL 아카데미 — 워드(DOCX) 문서 보기 · 고치기
 * 읽기: mammoth(palacademy/vendor/mammoth, 내장) → 바로 고칠 수 있는 화면 · 저장: 이 파일 안의 DOCX 작성기(AC.wordDocx) — 외부 서버 · API 없이 브라우저 안에서만 처리해요.
 * 지원: 제목 · 굵게 · 기울임 · 밑줄 · 취소선 · 글자색 · 형광펜 · 글자 크기 · 정렬 · 목록 · 표(행 · 열 추가) · 그림 · 찾아 바꾸기.
 * 한계(솔직하게): 머리글 · 쪽 번호 · 도형 · 수식 · 변경 추적 같은 고급 서식은 열 때 사라질 수 있어요(원본은 폴더에 따로 두세요).
 * 라우트: #/word/{파일id} · #/word/new */
(function (g) {
  'use strict';
  const AC = g.AC, { el, mount, toast, confirmBox, db, P } = AC;
  const MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const BASE = '/palacademy/vendor/mammoth/';

  let mmP = null;
  const mammoth = () => g.mammoth ? Promise.resolve(g.mammoth) : mmP || (mmP = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = BASE + 'mammoth.browser.min.js';
    s.onload = () => (g.mammoth ? res(g.mammoth) : rej(new Error('워드 읽기 도구를 불러오지 못했어요.')));
    s.onerror = () => { mmP = null; s.remove(); rej(new Error('워드 읽기 도구를 불러오지 못했어요. 새로고침해 주세요.')); };
    document.head.appendChild(s);
  }));

  /* ---------- 안전하게 걸러서 편집 칸에 넣기 ---------- */
  const OKTAG = new Set(['P', 'BR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'STRIKE', 'DEL', 'SUB', 'SUP', 'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'IMG', 'SPAN', 'DIV', 'A', 'BLOCKQUOTE', 'FONT', 'HR', 'COLGROUP', 'COL']);
  const OKSTYLE = /^(color|background-color|font-size|font-weight|font-style|text-decoration|text-align|font-family|width|height|margin-left|line-height|text-indent|vertical-align)$/;
  function clean(root) {
    Array.from(root.querySelectorAll('*')).forEach((n) => {
      if (!OKTAG.has(n.tagName)) { if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|FORM|INPUT|BUTTON|SVG)$/.test(n.tagName)) { n.remove(); return; } n.replaceWith(...Array.from(n.childNodes)); return; }
      Array.from(n.attributes).forEach((a) => {
        const k = a.name.toLowerCase();
        if (k === 'style') { const keep = []; n.style && Array.from(n.style).forEach((p) => { if (OKSTYLE.test(p) && !/url\(|expression/i.test(n.style.getPropertyValue(p))) keep.push(p + ':' + n.style.getPropertyValue(p)); }); if (keep.length) n.setAttribute('style', keep.join(';')); else n.removeAttribute('style'); }
        else if (n.tagName === 'IMG' && k === 'src') { if (!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(a.value)) n.remove(); }
        else if (n.tagName === 'A' && k === 'href') { if (!/^(https?:|mailto:)/i.test(a.value)) n.removeAttribute('href'); }
        else if (!/^(colspan|rowspan|align|alt|size|color|width|height|face|data-pb)$/.test(k) && !(n.tagName === 'IMG' && k === 'src')) n.removeAttribute(a.name);
      });
    });
    return root;
  }

  /* ---------- HTML → DOCX ---------- */
  const xe = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const hex = (c) => { const s = String(c || '').trim(); let m = /^#([0-9a-f]{6})$/i.exec(s); if (m) return m[1].toUpperCase(); m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s); if (m) return (m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toUpperCase(); m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(s); if (m) return [m[1], m[2], m[3]].map((x) => Math.max(0, Math.min(255, Number(x))).toString(16).padStart(2, '0')).join('').toUpperCase(); return ''; };
  const b64u8 = (b) => { const bin = atob(b); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const HSZ = { H1: 40, H2: 32, H3: 28, H4: 26, H5: 24, H6: 22 };

  /** root(편집 칸 DOM) → Blob(.docx) */
  function htmlToDocx(root, title, opt) {
    opt = opt || {};
    const media = [], rels = []; let relN = 0, numN = 2; const nums = [];
    const body = [];
    const imgRel = (src) => {
      const m = /^data:image\/(png|jpe?g|gif|webp);base64,(.+)$/i.exec(src); if (!m) return null;
      let ext = m[1].toLowerCase().replace('jpeg', 'jpg'); if (ext === 'webp') return null;
      const id = 'rIdImg' + ++relN, name = 'image' + (media.length + 1) + '.' + ext; media.push({ name: 'word/media/' + name, data: b64u8(m[2]) }); rels.push(`<Relationship Id="${id}" Type="${R}/image" Target="media/${name}"/>`); return id;
    };
    const rpr = (st) => `${st.font ? `<w:rFonts w:ascii="${xe(st.font)}" w:hAnsi="${xe(st.font)}" w:eastAsia="${xe(st.font)}" w:cs="${xe(st.font)}"/>` : ''}${st.b ? '<w:b/>' : ''}${st.i ? '<w:i/>' : ''}${st.u ? '<w:u w:val="single"/>' : ''}${st.s ? '<w:strike/>' : ''}${st.color ? `<w:color w:val="${st.color}"/>` : ''}${st.sz ? `<w:sz w:val="${st.sz}"/><w:szCs w:val="${st.sz}"/>` : ''}${st.bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${st.bg}"/>` : ''}${st.sub ? '<w:vertAlign w:val="subscript"/>' : st.sup ? '<w:vertAlign w:val="superscript"/>' : ''}`;
    const styleOf = (n, st) => {
      const o = Object.assign({}, st), t = n.tagName, sy = n.style || {};
      if (t === 'B' || t === 'STRONG' || /^(bold|[6-9]00)$/.test(sy.fontWeight || '')) o.b = true;
      if (t === 'I' || t === 'EM' || sy.fontStyle === 'italic') o.i = true;
      if (t === 'U' || /underline/.test(sy.textDecoration || '')) o.u = true;
      if (t === 'S' || t === 'STRIKE' || t === 'DEL' || /line-through/.test(sy.textDecoration || '')) o.s = true;
      if (t === 'SUB') o.sub = true; if (t === 'SUP') o.sup = true;
      if (sy.color || (t === 'FONT' && n.getAttribute('color'))) o.color = hex(sy.color || n.getAttribute('color')) || o.color;
      if (sy.fontFamily) { const ff = sy.fontFamily.split(',')[0].replace(/["']/g, '').trim(); if (ff) o.font = ff; } else if (t === 'FONT' && n.getAttribute('face')) o.font = n.getAttribute('face');
      if (/super/.test(sy.verticalAlign || '')) o.sup = true; if (/^sub/.test(sy.verticalAlign || '')) o.sub = true;
      if (sy.backgroundColor) o.bg = hex(sy.backgroundColor) || o.bg;
      const fs = /^([\d.]+)px$/.exec(sy.fontSize || ''), pt = /^([\d.]+)pt$/.exec(sy.fontSize || '');
      if (fs) o.sz = Math.round(Number(fs[1]) * 1.5); else if (pt) o.sz = Math.round(Number(pt[1]) * 2);
      else if (t === 'FONT' && n.getAttribute('size')) o.sz = ({ 1: 16, 2: 20, 3: 24, 4: 28, 5: 36, 6: 48, 7: 72 })[n.getAttribute('size')] || o.sz;
      return o;
    };
    /** 한 문단 안의 글 · 그림 · 줄바꿈 → <w:r> 들 */
    function runs(node, st, out) {
      node.childNodes.forEach((c) => {
        if (c.nodeType === 3) { const tx = c.nodeValue.replace(/[\r\n]+/g, ' '); if (tx) out.push(`<w:r>${st0(st)}<w:t xml:space="preserve">${xe(tx)}</w:t></w:r>`); return; }
        if (c.nodeType !== 1) return;
        const t = c.tagName;
        if (t === 'BR') { out.push('<w:r><w:br/></w:r>'); return; }
        if (t === 'IMG') {
          const id = imgRel(c.getAttribute('src') || ''); if (!id) return;
          let w = Number(c.getAttribute('width')) || c.naturalWidth || 300, h = Number(c.getAttribute('height')) || c.naturalHeight || 200;
          if (w > 576) { h = (h * 576) / w; w = 576; } const cx = Math.round(w * 9525), cy = Math.round(h * 9525), n = ++relN;
          out.push(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="그림 ${n}" descr="${xe(c.getAttribute('alt') || '')}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="image${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`);
          return;
        }
        if (/^(P|DIV|H[1-6]|UL|OL|LI|TABLE|BLOCKQUOTE)$/.test(t)) { runs(c, st, out); return; }
        runs(c, styleOf(c, st), out);
      });
    }
    const st0 = (st) => { const r = rpr(st); return r ? `<w:rPr>${r}</w:rPr>` : ''; };
    const alignOf = (n) => { const a = (n.style && n.style.textAlign) || n.getAttribute('align') || ''; return ({ left: 'left', center: 'center', right: 'right', justify: 'both' })[a] || ''; };
    const para = (n, st, extra) => {
      const out = []; runs(n, st, out);
      const al = alignOf(n), ml = n.style && /^([\d.]+)px$/.exec(n.style.marginLeft || ''), lh = n.style && Number(n.style.lineHeight), ti = n.style && /^(-?[\d.]+)px$/.exec(n.style.textIndent || '');
      const ppr = `${extra && extra.style ? `<w:pStyle w:val="${extra.style}"/>` : ''}${extra && extra.num ? `<w:numPr><w:ilvl w:val="${extra.lvl || 0}"/><w:numId w:val="${extra.num}"/></w:numPr>` : ''}${lh > 0 && lh < 6 ? `<w:spacing w:line="${Math.round(lh * 240)}" w:lineRule="auto"/>` : ''}${al ? `<w:jc w:val="${al}"/>` : ''}${ml || ti ? `<w:ind w:left="${ml ? Math.round(Number(ml[1]) * 15) : 0}"${ti ? (Number(ti[1]) < 0 ? ` w:hanging="${Math.round(-Number(ti[1]) * 15)}"` : ` w:firstLine="${Math.round(Number(ti[1]) * 15)}"`) : ''}/>` : ''}`;
      return `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${out.join('')}</w:p>`;
    };
    function table(t, st) {
      const rows = Array.from(t.querySelectorAll(':scope > tr, :scope > thead > tr, :scope > tbody > tr'));
      const ncol = Math.max(1, ...rows.map((r) => Array.from(r.children).reduce((a, c) => a + (Number(c.getAttribute('colspan')) || 1), 0)));
      const cw = Math.floor(9300 / ncol);
      const span = {}; // 세로 병합 자리
      let x = `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="888888"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${Array.from({ length: ncol }, () => `<w:gridCol w:w="${cw}"/>`).join('')}</w:tblGrid>`;
      rows.forEach((r, ri) => {
        x += '<w:tr>'; let col = 0;
        const cells = Array.from(r.children).filter((c) => /^(TD|TH)$/.test(c.tagName));
        const put = (c) => {
          while (span[col + ',' + ri]) { x += `<w:tc><w:tcPr><w:tcW w:w="${cw}" w:type="dxa"/><w:vMerge/></w:tcPr><w:p/></w:tc>`; col++; }
          const cs = Number(c.getAttribute('colspan')) || 1, rs = Number(c.getAttribute('rowspan')) || 1;
          for (let k = 1; k < rs; k++) span[col + ',' + (ri + k)] = true;
          const bg = c.style && hex(c.style.backgroundColor);
          const inner = blocks(c, c.tagName === 'TH' ? Object.assign({}, st, { b: true }) : st);
          x += `<w:tc><w:tcPr><w:tcW w:w="${cw * cs}" w:type="dxa"/>${cs > 1 ? `<w:gridSpan w:val="${cs}"/>` : ''}${rs > 1 ? '<w:vMerge w:val="restart"/>' : ''}${bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${bg}"/>` : ''}</w:tcPr>${inner || '<w:p/>'}</w:tc>`; col += cs;
        };
        cells.forEach(put);
        while (span[col + ',' + ri]) { x += `<w:tc><w:tcPr><w:tcW w:w="${cw}" w:type="dxa"/><w:vMerge/></w:tcPr><w:p/></w:tc>`; col++; }
        x += '</w:tr>';
      });
      return x + '</w:tbl><w:p/>';
    }
    function list(n, st, lvl, numId) {
      let x = ''; const ordered = n.tagName === 'OL';
      if (lvl === 0) { if (ordered) { numId = ++numN; nums.push(numId); } else numId = 1; }
      else if (ordered && n.tagName === 'OL' && !numId) numId = 2;
      Array.from(n.children).forEach((li) => {
        if (li.tagName !== 'LI') return;
        const cp = li.cloneNode(true); const subs = Array.from(cp.querySelectorAll(':scope > ul, :scope > ol')); subs.forEach((s) => s.remove());
        x += para(cp, st, { num: ordered ? numId : 1, lvl: Math.min(lvl, 2) });
        subs.forEach((s) => { x += list(s, st, lvl + 1, s.tagName === 'OL' ? numId : 1); });
      });
      return x;
    }
    /** 블록 요소들 → XML */
    function blocks(root, st) {
      let x = ''; let loose = null;
      const flush = () => { if (loose) { x += para(loose, st); loose = null; } };
      root.childNodes.forEach((c) => {
        if (c.nodeType === 3) { if (c.nodeValue.trim()) { loose = loose || document.createElement('p'); loose.appendChild(c.cloneNode()); } return; }
        if (c.nodeType !== 1) return;
        const t = c.tagName;
        if (/^(P|H[1-6]|BLOCKQUOTE)$/.test(t)) { flush(); x += para(c, /^H/.test(t) ? Object.assign({}, st, { b: true, sz: (st.sz || 0) || HSZ[t] }) : st, /^H[1-3]$/.test(t) ? { style: 'Heading' + t[1] } : null); return; }
        if (t === 'UL' || t === 'OL') { flush(); x += list(c, st, 0); return; }
        if (t === 'TABLE') { flush(); x += table(c, st); return; }
        if (t === 'HR') { flush(); x += c.getAttribute('data-pb') ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="888888"/></w:pBdr></w:pPr></w:p>'; return; }
        if (t === 'DIV' && Array.from(c.children).some((k) => /^(P|DIV|H[1-6]|UL|OL|TABLE|BLOCKQUOTE)$/.test(k.tagName))) { flush(); x += blocks(c, styleOf(c, st)); return; }
        if (t === 'DIV') { flush(); x += para(c, styleOf(c, st)); return; }
        loose = loose || document.createElement('p'); loose.appendChild(c.cloneNode(true));
      });
      flush(); return x;
    }
    body.push(blocks(root, {}));
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body.join('') || '<w:p/>'}<w:sectPr>${opt.pageNo ? '<w:footerReference w:type="default" r:id="rIdFt"/>' : ''}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const lvl = (f, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${f}"/><w:lvlText w:val="${f === 'bullet' ? ['•', '○', '▪'][i] : '%' + (i + 1) + '.'}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 360}" w:hanging="360"/></w:pPr>${f === 'bullet' ? '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:hint="default"/></w:rPr>' : ''}</w:lvl>`;
    const numbering = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${[0, 1, 2].map((i) => lvl('bullet', i)).join('')}</w:abstractNum><w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="hybridMultilevel"/>${[0, 1, 2].map((i) => lvl('decimal', i)).join('')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num>${nums.map((n) => `<w:num w:numId="${n}"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="맑은 고딕" w:hAnsi="맑은 고딕" w:eastAsia="맑은 고딕" w:cs="맑은 고딕"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="ko-KR" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${[1, 2, 3].map((i) => `<w:style w:type="paragraph" w:styleId="Heading${i}"><w:name w:val="heading ${i}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="${i - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${[40, 32, 28][i - 1]}"/></w:rPr></w:style>`).join('')}</w:styles>`;
    const files = [
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>${opt.pageNo ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : ''}<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
      { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(title || '')}</dc:title><dc:creator>PAL 아카데미</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>` },
      { name: 'word/document.xml', data: doc }, ...(opt.pageNo ? [{ name: 'word/footer1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="${W}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>` }] : []), { name: 'word/styles.xml', data: styles }, { name: 'word/numbering.xml', data: numbering },
      { name: 'word/_rels/document.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdSt" Type="${R}/styles" Target="styles.xml"/>${opt.pageNo ? `<Relationship Id="rIdFt" Type="${R}/footer" Target="footer1.xml"/>` : ''}<Relationship Id="rIdNum" Type="${R}/numbering" Target="numbering.xml"/>${rels.join('')}</Relationships>` },
    ].concat(media);
    return AC.office.zip(files);
  }
  AC.wordDocx = htmlToDocx; AC.wordClean = clean;

  /* ---------- 편집 화면 ---------- */
  async function editor(main, f, html, isNew) {
    let dirty = !!isNew, alive = true;
    const prevUnload = g.onbeforeunload; g.onbeforeunload = () => (dirty ? '저장하지 않은 변경이 있어요.' : undefined);
    AC.onLeave(() => { alive = false; g.onbeforeunload = prevUnload; });
    const page = el('div', { class: 'wd-page', contenteditable: 'true', spellcheck: 'false' });
    page.innerHTML = html || '<h1>제목</h1><p>여기에 내용을 쓰세요.</p>';
    const stat = el('span', { class: 'hwp-stat' }, '저장됨');
    const setDirty = (v) => { dirty = v; stat.textContent = dirty ? '저장 안 됨' : '저장됨'; stat.className = 'hwp-stat' + (dirty ? ' dirty' : ''); };
    page.addEventListener('input', () => setDirty(true));
    // 창 · 선택 상자를 눌러도 커서 자리를 잃지 않게 마지막 커서 위치를 기억해요
    let last = null;
    const onSel = () => { const sl = g.getSelection(); if (sl && sl.rangeCount && page.contains(sl.anchorNode)) last = sl.getRangeAt(0).cloneRange(); };
    document.addEventListener('selectionchange', onSel); AC.onLeave(() => document.removeEventListener('selectionchange', onSel));
    const cmd = (c, v) => { page.focus(); if (last) { const sl = g.getSelection(); sl.removeAllRanges(); sl.addRange(last); } document.execCommand(c, false, v); setDirty(true); onSel(); };
    const btn = (label, title, fn, cls) => el('button', { type: 'button', class: 'btn btn-ghost btn-xs ' + (cls || ''), title, onmousedown: (e) => e.preventDefault(), onclick: fn }, label);
    const inCell = () => { const s = g.getSelection(); let n = s && s.anchorNode; while (n && n !== page) { if (n.nodeType === 1 && /^(TD|TH)$/.test(n.tagName)) return n; n = n.parentNode; } return null; };
    const tableOp = (op) => {
      const c = inCell(); if (!c) return toast('표 안의 칸을 먼저 누르세요', 'err');
      const tr = c.parentElement, tb = tr.closest('table'), idx = Array.from(tr.children).indexOf(c);
      if (op === 'row') { const nr = tr.cloneNode(true); nr.querySelectorAll('td,th').forEach((x) => { x.innerHTML = '<br>'; x.removeAttribute('rowspan'); }); tr.after(nr); }
      if (op === 'col') tb.querySelectorAll('tr').forEach((r) => { const cc = r.children[idx]; if (cc) { const n = cc.cloneNode(false); n.innerHTML = '<br>'; cc.after(n); } });
      if (op === 'delrow') { if (tb.querySelectorAll('tr').length < 2) tb.remove(); else tr.remove(); }
      if (op === 'delcol') tb.querySelectorAll('tr').forEach((r) => { if (r.children[idx]) r.children[idx].remove(); });
      if (op === 'merge') { const nx = c.nextElementSibling; if (!nx) return toast('오른쪽에 합칠 칸이 없어요', 'err'); const sp = (Number(c.getAttribute('colspan')) || 1) + (Number(nx.getAttribute('colspan')) || 1); if (nx.textContent.trim()) c.innerHTML += '<br>' + nx.innerHTML; c.setAttribute('colspan', sp); nx.remove(); }
      if (op === 'split') { const sp = Number(c.getAttribute('colspan')) || 1; if (sp < 2) return toast('합친 칸이 아니에요', 'err'); c.removeAttribute('colspan'); for (let q = 1; q < sp; q++) { const n = c.cloneNode(false); n.removeAttribute('colspan'); n.innerHTML = '<br>'; c.after(n); } }
      if (op === 'deltable') tb.remove();
      setDirty(true);
    };
    const insertTable = async () => {
      const r = el('input', { type: 'number', min: 1, max: 30, value: 3 }), c = el('input', { type: 'number', min: 1, max: 12, value: 3 });
      const v = await AC.modal('표 넣기', el('div', { class: 'grid g2' }, AC.fld('줄 수', r), AC.fld('칸 수', c)), [{ label: '취소' }, { label: '넣기', primary: true }]); if (v !== '넣기') return;
      const nr = Math.min(30, Math.max(1, Number(r.value) || 3)), nc = Math.min(12, Math.max(1, Number(c.value) || 3));
      cmd('insertHTML', '<table>' + '<tr>' + '<td><br></td>'.repeat(nc) + '</tr>'.repeat(1) + ('<tr>' + '<td><br></td>'.repeat(nc) + '</tr>').repeat(nr - 1) + '</table><p><br></p>');
    };
    const fileIn = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
      const fl = e.target.files[0]; e.target.value = ''; if (!fl) return;
      try { const url = await new Promise((ok, no) => { const rd = new FileReader(); rd.onload = () => ok(rd.result); rd.onerror = no; rd.readAsDataURL(fl); });
        const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
        const k = Math.min(1, 1000 / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
        const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, 0, 0, cv.width, cv.height);
        cmd('insertImage', fl.type === 'image/png' && cv.toDataURL('image/png').length < 400000 ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.85));
      } catch (err) { toast('그림을 넣지 못했어요', 'err'); } } });
    const colorIn = el('input', { type: 'color', value: '#c0392b', title: '글자색', class: 'wd-color', oninput: (e) => cmd('foreColor', e.target.value) });
    const hiIn = el('input', { type: 'color', value: '#fff200', title: '형광펜', class: 'wd-color', oninput: (e) => cmd('hiliteColor', e.target.value) });
    const size = el('select', { title: '글자 크기', onmousedown: (e) => e.stopPropagation(), onchange: (e) => { if (e.target.value) { cmd('fontSize', e.target.value); e.target.value = ''; } } }, el('option', { value: '' }, '크기'), ...[['2', '작게'], ['3', '보통'], ['4', '조금 크게'], ['5', '크게'], ['6', '아주 크게'], ['7', '제일 크게']].map(([v, t]) => el('option', { value: v }, t)));
    const block = el('select', { title: '문단 모양', onchange: (e) => { if (e.target.value) { cmd('formatBlock', e.target.value); e.target.value = ''; } } }, el('option', { value: '' }, '문단'), ...[['<h1>', '제목 1'], ['<h2>', '제목 2'], ['<h3>', '제목 3'], ['<p>', '본문']].map(([v, t]) => el('option', { value: v }, t)));
    const findIn = el('input', { type: 'text', class: 'hwp-fi', placeholder: '찾을 글' }), repIn = el('input', { type: 'text', class: 'hwp-fi', placeholder: '바꿀 글' });
    const find = el('div', { class: 'hwp-find', hidden: true }, findIn, repIn, el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => {
      const q = findIn.value; if (!q) return; let n = 0; const w = document.createTreeWalker(page, NodeFilter.SHOW_TEXT), list = [];
      while (w.nextNode()) list.push(w.currentNode);
      list.forEach((t) => { if (t.nodeValue.includes(q)) { n += t.nodeValue.split(q).length - 1; t.nodeValue = t.nodeValue.split(q).join(repIn.value); } });
      toast(n ? `${n}곳을 바꿨어요` : '찾는 글이 없어요', n ? 'ok' : 'err'); if (n) setDirty(true);
    } }, '모두 바꾸기'));
    const FONTS = ['맑은 고딕', '함초롬바탕', '함초롬돋움', '나눔고딕', '나눔명조', '바탕', '돋움', '굴림', '궁서', 'Arial', 'Times New Roman'];
    const fontSel = el('select', { title: '글꼴', onchange: (e) => { if (e.target.value) { cmd('fontName', e.target.value); e.target.value = ''; } } }, el('option', { value: '' }, '글꼴'), ...FONTS.map((n) => el('option', { value: n }, n)));
    const sizePt = el('select', { title: '글자 크기(pt)', onchange: (e) => { const v = Number(e.target.value); e.target.value = ''; if (!v) return; cmd('fontSize', '7'); page.querySelectorAll('font[size="7"]').forEach((f2) => { f2.removeAttribute('size'); f2.style.fontSize = v + 'pt'; }); setDirty(true); } }, el('option', { value: '' }, '크기'), ...[8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72].map((n) => el('option', { value: n }, n + 'pt')));
    const BLK = /^(P|H[1-6]|LI|DIV|BLOCKQUOTE|TD|TH)$/;
    const blocksInSel = () => {
      const sl = g.getSelection(); if (last) { sl.removeAllRanges(); sl.addRange(last); } if (!sl.rangeCount) return [];
      const r = sl.getRangeAt(0), out = new Set();
      const up = (n) => { while (n && n !== page) { if (n.nodeType === 1 && BLK.test(n.tagName) && !(n.tagName === 'DIV' && n.querySelector('p,div,h1,h2,h3,li,table'))) return n; n = n.parentNode; } return null; };
      const a = up(r.startContainer), b = up(r.endContainer); if (a) out.add(a); if (b) out.add(b);
      page.querySelectorAll('p,h1,h2,h3,h4,li,div').forEach((n) => { if (r.intersectsNode(n) && !n.querySelector('p,div,h1,h2,h3,li,table')) out.add(n); });
      return [...out].filter((n) => !/^(TD|TH)$/.test(n.tagName));
    };
    const lineSel = el('select', { title: '줄 간격', onchange: (e) => { const v = Number(e.target.value); e.target.value = ''; if (!v) return; blocksInSel().forEach((n) => { n.style.lineHeight = String(v); }); setDirty(true); } }, el('option', { value: '' }, '줄 간격'), ...[1, 1.15, 1.3, 1.5, 1.6, 1.8, 2, 2.5, 3].map((n) => el('option', { value: n }, String(n))));
    const indent = (px) => { blocksInSel().forEach((n) => { const cur = parseFloat(n.style.marginLeft) || 0; const v = Math.max(0, cur + px); n.style.marginLeft = v ? v + 'px' : ''; }); setDirty(true); };
    const firstLine = () => { const bl = blocksInSel(); if (!bl.length) return; const on = !!bl[0].style.textIndent; bl.forEach((n) => { n.style.textIndent = on ? '' : '20px'; }); setDirty(true); };
    let selImg = null;
    page.addEventListener('click', (e) => { page.querySelectorAll('img.sel').forEach((i) => i.classList.remove('sel')); selImg = e.target.tagName === 'IMG' ? e.target : null; if (selImg) selImg.classList.add('sel'); });
    const imgSize = (k) => { if (!selImg || !page.contains(selImg)) return toast('크기를 바꿀 그림을 먼저 누르세요', 'err'); const w = Math.max(30, Math.min(700, Math.round((selImg.getBoundingClientRect().width || 200) * k))); selImg.setAttribute('width', w); selImg.removeAttribute('height'); selImg.style.width = w + 'px'; selImg.style.height = 'auto'; setDirty(true); };
    const cellIn = el('input', { type: 'color', value: '#fff2cc', oninput: (e) => { const c = inCell(); if (!c) return toast('표 안의 칸을 먼저 누르세요', 'err'); c.style.backgroundColor = e.target.value; setDirty(true); } });
    const pageNoIn = el('input', { type: 'checkbox', onchange: () => setDirty(true) });
    const count = el('span');
    const recount = () => { const t = page.innerText || ''; count.textContent = `${t.replace(/\s/g, '').length}자`; };
    page.addEventListener('input', recount); setTimeout(recount, 50);
    function openFind() { find.hidden = false; findIn.focus(); }
    page.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); openFind(); } });
    const base = f.name.replace(/\.docx$/i, '');
    async function save() {
      try {
        const blob = htmlToDocx(page, base, { pageNo: pageNoIn.checked }), bytes = new Uint8Array(await blob.arrayBuffer());
        if (isNew && !f.id) {
          const ids = await AC.fileStore.upload([new File([bytes], f.name, { type: MIME })], f.folder || await AC.fileStore.ensureFolder('한글 · 워드 문서'));
          if (!ids[0]) return; f.id = ids[0]; isNew = false; history.replaceState(null, '', location.pathname + location.search + '#/word/' + f.id);
        } else await AC.fileStore.replace(f, bytes, MIME);
        toast('저장했어요', 'ok'); setDirty(false);
      } catch (e) { toast('저장하지 못했어요: ' + (e.message || e), 'err'); }
    }
    const printIt = () => {
      const w = g.open('', '_blank'); if (!w) return toast('팝업을 허용해 주세요', 'err');
      w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${AC.esc(base)}</title><style>@page{size:A4;margin:18mm}body{font-family:'Malgun Gothic',sans-serif;font-size:11pt;line-height:1.6;color:#000}table{border-collapse:collapse;width:100%}td,th{border:1px solid #888;padding:4px 6px;vertical-align:top}img{max-width:100%}</style></head><body>${page.innerHTML}</body></html>`);
      w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 400);
    };
    const back = f.folder ? '#/folders/' + f.folder : '#/library/docs';
    mount(main, AC.head('워드 문서', f.name, el('a', { class: 'btn btn-ghost btn-sm', href: back, onclick: async (e) => { if (dirty && !(await confirmBox('나가기', '저장하지 않은 변경이 있어요. 그래도 나갈까요?', '나가기', true))) e.preventDefault(); } }, '목록')),
      el('div', { class: 'hwp-ribbon wd-bar' },
        el('div', { class: 'hwp-row' },
          btn('되돌리기', '되돌리기 (Ctrl+Z)', () => cmd('undo')), btn('다시', '다시 (Ctrl+Y)', () => cmd('redo')), el('span', { class: 'hwp-sep' }), block, fontSel, sizePt,
          btn('굵게', '굵게 (Ctrl+B)', () => cmd('bold'), 'b'), btn('기울임', '기울임 (Ctrl+I)', () => cmd('italic'), 'i'), btn('밑줄', '밑줄 (Ctrl+U)', () => cmd('underline'), 'u'), btn('취소선', '취소선', () => cmd('strikeThrough')),
          btn('위 첨자', '위 첨자', () => cmd('superscript')), btn('아래 첨자', '아래 첨자', () => cmd('subscript')),
          el('label', { class: 'hwp-cl', title: '글자색' }, 'A', colorIn), el('label', { class: 'hwp-cl hl', title: '형광펜' }, '▮', hiIn), btn('서식 지우기', '선택한 글의 서식 지우기', () => cmd('removeFormat'))),
        el('div', { class: 'hwp-row' },
          btn('왼쪽', '왼쪽 맞춤', () => cmd('justifyLeft')), btn('가운데', '가운데 맞춤', () => cmd('justifyCenter')), btn('오른쪽', '오른쪽 맞춤', () => cmd('justifyRight')), btn('양쪽', '양쪽 맞춤', () => cmd('justifyFull')), lineSel,
          btn('들여쓰기', '문단 들여쓰기', () => indent(24)), btn('내어쓰기', '문단 내어쓰기', () => indent(-24)), btn('첫 줄 들여쓰기', '첫 줄만 들여쓰기 켜고 끄기', firstLine),
          el('span', { class: 'hwp-sep' }), btn('• 목록', '글머리 목록', () => cmd('insertUnorderedList')), btn('1. 목록', '번호 목록', () => cmd('insertOrderedList')),
          el('span', { class: 'hwp-sep' }), btn('그림', '그림 넣기', () => fileIn.click()), fileIn, btn('그림 크게', '눌러 고른 그림 키우기', () => imgSize(1.15)), btn('그림 작게', '눌러 고른 그림 줄이기', () => imgSize(0.87)),
          btn('쪽 나누기', '여기서 쪽 나누기', () => cmd('insertHTML', '<hr data-pb="1"><p><br></p>')), btn('가로선', '가로선 넣기', () => cmd('insertHorizontalRule')), btn('찾아 바꾸기', '찾기 · 바꾸기 (Ctrl+F)', openFind)),
        el('div', { class: 'hwp-row' },
          btn('표', '표 넣기', insertTable), btn('+ 줄', '표에 줄 넣기', () => tableOp('row')), btn('+ 칸', '표에 칸 넣기', () => tableOp('col')), btn('− 줄', '표에서 줄 빼기', () => tableOp('delrow')), btn('− 칸', '표에서 칸 빼기', () => tableOp('delcol')),
          btn('칸 합치기', '오른쪽 칸과 합치기', () => tableOp('merge')), btn('칸 나누기', '합친 칸 나누기', () => tableOp('split')), el('label', { class: 'hwp-cl', title: '칸 배경색' }, '▦', cellIn), btn('표 지움', '이 표 지우기', () => tableOp('deltable'), 'del'),
          el('span', { class: 'grow' }), el('label', { class: 'chk', title: 'DOCX로 저장 · 받을 때 아래쪽에 쪽 번호를 넣어요' }, pageNoIn, ' 쪽 번호'), el('span', { class: 'faint' }, count), stat,
          btn('인쇄', '', printIt),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: '내 컴퓨터로 받기', onclick: () => AC.download(base + '.docx', htmlToDocx(page, base, { pageNo: pageNoIn.checked })) }, 'DOCX 받기'),
          el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: save }, '저장'),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm del', title: '이 문서 파일을 지워요', onclick: async () => { if (!f.id) { if (await confirmBox('버리기', '저장하지 않은 새 문서를 버릴까요?', '버리기', true)) { dirty = false; AC.go(back); } return; } if (await AC.fileStore.remove(f)) { dirty = false; AC.go(back); } } }, '삭제'))),
      find, el('div', { class: 'wd-wrap' }, page),
      el('p', { class: 'faint fd-foot' }, '워드 문서를 이 브라우저 안에서 직접 읽고 고쳐요 (외부로 보내지 않아요). 머리글 · 쪽 번호 · 도형 · 수식 같은 고급 서식은 열 때 사라질 수 있으니 원본은 따로 보관하세요.'));
    if (isNew) save();
  }

  const legacy = AC.wordLegacy = async (main, [fid]) => {
    const qs = new URLSearchParams(location.hash.split('?')[1] || '');
    mount(main, AC.head('워드 문서', fid === 'new' ? '새 워드 문서' : '불러오는 중'), el('div', { class: 'card empty' }, el('p', { class: 'muted' }, '불러오는 중…')));
    let alive = true; AC.onLeave(() => { alive = false; });
    try {
      if (fid === 'new') return editor(main, { name: '새 워드 문서.docx', folder: qs.get('f') || '' }, '', true);
      const raw = await db().get(P('files/' + fid));
      if (!raw || raw.link || !AC.fileStore.isWord(raw)) return mount(main, el('div', { class: 'card empty' }, '없는 워드 파일이에요. 옛 .doc 파일은 워드에서 .docx 로 저장해 올려 주세요. ', el('a', { href: '#/folders' }, '폴더로 가기')));
      const f = Object.assign({ id: fid }, raw);
      const [mm, blob] = await Promise.all([mammoth(), AC.fileStore.blobOf(f)]); if (!alive) return;
      const res = await mm.convertToHtml({ arrayBuffer: await blob.arrayBuffer() }, { convertImage: mm.images.dataUri, styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh", "u => u"] });
      const box = document.createElement('div'); box.innerHTML = res.value; clean(box);
      return editor(main, f, box.innerHTML, false);
    } catch (e) {
      mount(main, AC.head('워드 문서', '열지 못했어요'), el('div', { class: 'card empty' }, el('b', {}, '워드 파일을 열지 못했어요'), el('p', { class: 'muted' }, String((e && e.message) || e))));
    }
  };
  AC.route('word', legacy);
})(window);
