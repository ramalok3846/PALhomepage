// 엑셀(.xlsx) · 파워포인트(.pptx) 파일 만들기 — 압축은 AC.office.zip 을 써요.
import { colName, display, isErr, isNum, makeCalc } from './formula.js';
import { html2plain } from './lib.js';

const xe = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const zip = (files) => window.AC.office.zip(files);
const tex2txt = (s) => window.AC.office.tex2txt(s);
const CT = 'http://schemas.openxmlformats.org/package/2006/content-types', RELNS = 'http://schemas.openxmlformats.org/package/2006/relationships', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (list) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${RELNS}">${list.map(([id, t, target]) => `<Relationship Id="${id}" Type="${t.startsWith('http') ? t : R + '/' + t}" Target="${target}"/>`).join('')}</Relationships>`;
const core = (title, app) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(title)}</dc:title><dc:creator>${xe(app)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`;

/* ================= 엑셀 =================
 * book = { sheets:[{ name, cells:{'r,c':{v, s}}, cw:{c:px}, rh:{r:px}, merges:[{r,c,rs,cs}] }] } */
export function xlsx(book, title) {
  const fonts = ['<font><sz val="11"/><color theme="1"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font>'];
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  const numFmts = []; const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const idx = (arr, x) => { let i = arr.indexOf(x); if (i < 0) { arr.push(x); i = arr.length - 1; } return i; };
  const keyOf = {};
  const side = (n, v) => (v ? `<${n} style="${v === 'thick' ? 'medium' : 'thin'}"><color rgb="FF000000"/></${n}>` : `<${n}/>`);
  const fmtId = (s) => { if (s.fmt === 'comma') return 3; if (s.fmt === 'pct') return 10; if (s.fmt === 'won') { const code = '"₩"#,##0'; let i = numFmts.findIndex((x) => x.code === code); if (i < 0) { numFmts.push({ id: 164 + numFmts.length, code }); i = numFmts.length - 1; } return numFmts[i].id; } if (s.dec !== undefined) { const code = s.dec ? '0.' + '0'.repeat(s.dec) : '0'; let i = numFmts.findIndex((x) => x.code === code); if (i < 0) { numFmts.push({ id: 164 + numFmts.length, code }); i = numFmts.length - 1; } return numFmts[i].id; } return 0; };
  const style = (s) => {
    if (!s || !Object.keys(s).length) return 0;
    const k = JSON.stringify(s); if (keyOf[k] !== undefined) return keyOf[k];
    const f = idx(fonts, `<font>${s.b ? '<b/>' : ''}${s.i ? '<i/>' : ''}${s.u ? '<u/>' : ''}<sz val="${s.sz || 11}"/>${s.color ? `<color rgb="FF${s.color}"/>` : '<color theme="1"/>'}<name val="맑은 고딕"/><family val="3"/><charset val="129"/></font>`);
    const fl = s.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const bd = s.bd ? idx(borders, `<border>${side('left', s.bd.l)}${side('right', s.bd.r)}${side('top', s.bd.t)}${side('bottom', s.bd.b)}<diagonal/></border>`) : 0;
    const nf = fmtId(s);
    const al = s.align || s.va || s.wrap ? `<alignment${s.align ? ` horizontal="${s.align}"` : ''} vertical="${s.va === 'top' ? 'top' : s.va === 'bottom' ? 'bottom' : 'center'}"${s.wrap ? ' wrapText="1"' : ''}/>` : '<alignment vertical="center"/>';
    xfs.push(`<xf numFmtId="${nf}" fontId="${f}" fillId="${fl}" borderId="${bd}" xfId="0"${nf ? ' applyNumberFormat="1"' : ''} applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al}</xf>`);
    return (keyOf[k] = xfs.length - 1);
  };
  const sheetsX = book.sheets.map((sh) => {
    const calc = makeCalc(sh.cells || {});
    const byRow = {};
    Object.keys(sh.cells || {}).forEach((k) => { const [r, c] = k.split(',').map(Number); (byRow[r] = byRow[r] || []).push(c); });
    // 병합 영역 안 빈 칸에도 테두리 스타일을 이어 줘요
    (sh.merges || []).forEach((m) => { const st = (sh.cells[m.r + ',' + m.c] || {}).s; if (!st || !st.bd) return; for (let r = m.r; r < m.r + m.rs; r++) for (let c = m.c; c < m.c + m.cs; c++) if (!sh.cells[r + ',' + c]) { (byRow[r] = byRow[r] || []).push(c); } });
    const rowsIdx = new Set(Object.keys(byRow).map(Number).concat(Object.keys(sh.rh || {}).map(Number)));
    const rowsX = [...rowsIdx].sort((a, b) => a - b).map((r) => {
      const cs = (byRow[r] || []).sort((a, b) => a - b);
      const ht = sh.rh && sh.rh[r] ? ` ht="${(sh.rh[r] * 0.75).toFixed(2)}" customHeight="1"` : '';
      return `<row r="${r + 1}"${ht}>${cs.map((c) => {
        const cell = sh.cells[r + ',' + c]; const ref = colName(c) + (r + 1);
        const mg = (sh.merges || []).find((m) => r >= m.r && r < m.r + m.rs && c >= m.c && c < m.c + m.cs);
        let s = cell ? cell.s : null;
        if (!cell && mg) { const o = (sh.cells[mg.r + ',' + mg.c] || {}).s || {}; s = { bd: o.bd, fill: o.fill }; }
        const st = style(s);
        const raw = cell ? cell.v : '';
        if (raw === '' || raw == null) return `<c r="${ref}" s="${st}"/>`;
        if (typeof raw === 'string' && raw[0] === '=' && raw.length > 1) {
          const v = calc(r, c); const f = `<f>${xe(raw.slice(1))}</f>`;
          if (isErr(v)) return `<c r="${ref}" s="${st}" t="e">${f}<v>${xe(v.code)}</v></c>`;
          if (typeof v === 'boolean') return `<c r="${ref}" s="${st}" t="b">${f}<v>${v ? 1 : 0}</v></c>`;
          if (isNum(v)) return `<c r="${ref}" s="${st}">${f}<v>${v}</v></c>`;
          return `<c r="${ref}" s="${st}" t="str">${f}<v>${xe(v)}</v></c>`;
        }
        const v = calc(r, c);
        if (isNum(v)) return `<c r="${ref}" s="${st}"><v>${v}</v></c>`;
        return `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xe(raw)}</t></is></c>`;
      }).join('')}</row>`;
    }).join('');
    const cols = Object.keys(sh.cw || {}).map(Number).sort((a, b) => a - b).map((c) => `<col min="${c + 1}" max="${c + 1}" width="${Math.max(1, (sh.cw[c] - 5) / 7).toFixed(2)}" customWidth="1"/>`).join('');
    const merges = (sh.merges || []).filter((m) => m.rs > 1 || m.cs > 1).map((m) => `<mergeCell ref="${colName(m.c)}${m.r + 1}:${colName(m.c + m.cs - 1)}${m.r + m.rs}"/>`);
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheetViews><sheetView workbookViewId="0"${sh.grid === false ? ' showGridLines="0"' : ''}/></sheetViews><sheetFormatPr defaultRowHeight="16.5"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${rowsX}</sheetData>${merges.length ? `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>` : ''}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sh.landscape ? 'landscape' : 'portrait'}"/></worksheet>`;
  });
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.map((n) => `<numFmt numFmtId="${n.id}" formatCode="${xe(n.code)}"/>`).join('')}</numFmts>` : ''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="표준" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const names = []; const sname = (n, i) => { let s = String(n || 'Sheet' + (i + 1)).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Sheet' + (i + 1); while (names.includes(s.toLowerCase())) s = (s.slice(0, 28) + ' ' + (i + 1)); names.push(s.toLowerCase()); return s; };
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${CT}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheetsX.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: rels([['rId1', 'officeDocument', 'xl/workbook.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml']]) },
    { name: 'docProps/core.xml', data: core(title || '통합 문서', 'PAL 아카데미') },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><bookViews><workbookView activeTab="${Math.min(book.active || 0, sheetsX.length - 1)}"/></bookViews><sheets>${book.sheets.map((s, i) => `<sheet name="${xe(sname(s.name, i))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: rels(sheetsX.map((_, i) => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]).concat([[`rId${sheetsX.length + 1}`, 'styles', 'styles.xml']])) },
    { name: 'xl/styles.xml', data: styles },
  ];
  sheetsX.forEach((x, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: x }));
  return zip(files);
}
/** 엑셀 파일 읽기 → 시트들 (값 · 식 · 병합 · 열 너비 · 굵게/채우기 일부) */
export async function readXlsx(file) {
  const AC = window.AC; const files = await AC.office.unzip(await file.arrayBuffer()); const dec = new TextDecoder();
  const xml = async (n) => (files[n] ? new DOMParser().parseFromString(dec.decode(await files[n]()), 'application/xml') : null);
  const byTag = (d, t) => (d ? Array.from(d.getElementsByTagName('*')).filter((x) => x.localName === t) : []);
  const ssDoc = await xml('xl/sharedStrings.xml');
  const ss = byTag(ssDoc, 'si').map((si) => byTag(si, 't').map((t) => t.textContent).join(''));
  const st = await xml('xl/styles.xml');
  const fontsX = byTag(st, 'fonts')[0] ? byTag(byTag(st, 'fonts')[0], 'font') : [];
  const fillsX = byTag(st, 'fills')[0] ? byTag(byTag(st, 'fills')[0], 'fill') : [];
  const xfsX = byTag(st, 'cellXfs')[0] ? byTag(byTag(st, 'cellXfs')[0], 'xf') : [];
  const styleOf = (i) => { const xf = xfsX[i]; if (!xf) return null; const s = {}; const f = fontsX[Number(xf.getAttribute('fontId'))]; if (f) { if (byTag(f, 'b').length) s.b = true; if (byTag(f, 'i').length) s.i = true; if (byTag(f, 'u').length) s.u = true; const sz = byTag(f, 'sz')[0]; if (sz && Number(sz.getAttribute('val')) !== 11) s.sz = Number(sz.getAttribute('val')); const col = byTag(f, 'color')[0]; if (col && col.getAttribute('rgb')) { const c = col.getAttribute('rgb').slice(-6); if (c !== '000000') s.color = c; } } const fl = fillsX[Number(xf.getAttribute('fillId'))]; if (fl) { const fg = byTag(fl, 'fgColor')[0]; if (fg && fg.getAttribute('rgb')) s.fill = fg.getAttribute('rgb').slice(-6); } const al = byTag(xf, 'alignment')[0]; if (al) { const h = al.getAttribute('horizontal'); if (h && h !== 'general') s.align = h === 'centerContinuous' ? 'center' : h; if (al.getAttribute('wrapText') === '1') s.wrap = true; const v = al.getAttribute('vertical'); if (v === 'top' || v === 'bottom') s.va = v; } if (Number(xf.getAttribute('borderId')) > 0) s.bd = { t: 'thin', r: 'thin', b: 'thin', l: 'thin' }; return Object.keys(s).length ? s : null; };
  const wb = await xml('xl/workbook.xml'); const wbr = await xml('xl/_rels/workbook.xml.rels');
  const relMap = {}; byTag(wbr, 'Relationship').forEach((r) => { relMap[r.getAttribute('Id')] = r.getAttribute('Target'); });
  const out = [];
  for (const sh of byTag(wb, 'sheet')) {
    const rid = sh.getAttribute('r:id') || sh.getAttributeNS(R, 'id'); let target = relMap[rid] || ''; target = target.replace(/^\/?xl\//, ''); const doc = await xml('xl/' + target); if (!doc) continue;
    const cells = {}, cw = {}, merges = [];
    byTag(doc, 'c').forEach((c) => {
      const m = /^([A-Z]+)(\d+)$/.exec(c.getAttribute('r') || ''); if (!m) return;
      const col = [...m[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1, row = Number(m[2]) - 1; const t = c.getAttribute('t');
      const f = byTag(c, 'f')[0], v = byTag(c, 'v')[0];
      let val = f && f.textContent ? '=' + f.textContent : t === 's' ? ss[Number(v && v.textContent)] : t === 'inlineStr' ? byTag(c, 't').map((x) => x.textContent).join('') : t === 'b' ? (v && v.textContent === '1' ? 'TRUE' : 'FALSE') : v ? v.textContent : '';
      const s = styleOf(Number(c.getAttribute('s') || 0));
      if ((val !== '' && val != null) || s) cells[row + ',' + col] = s ? { v: val || '', s } : { v: val };
    });
    byTag(doc, 'col').forEach((c) => { const a = Number(c.getAttribute('min')) - 1, b = Number(c.getAttribute('max')) - 1, w = Number(c.getAttribute('width')); if (b - a < 60) for (let i = a; i <= b; i++) cw[i] = Math.round(w * 7 + 5); });
    byTag(doc, 'mergeCell').forEach((mc) => { const [a, b] = (mc.getAttribute('ref') || '').split(':'); const pa = /^([A-Z]+)(\d+)$/.exec(a || ''), pb = /^([A-Z]+)(\d+)$/.exec(b || ''); if (!pa || !pb) return; const ci = (s) => [...s].reduce((x, ch) => x * 26 + ch.charCodeAt(0) - 64, 0) - 1; const r0 = Number(pa[2]) - 1, c0 = ci(pa[1]); merges.push({ r: r0, c: c0, rs: Number(pb[2]) - r0, cs: ci(pb[1]) - c0 + 1 }); });
    out.push({ name: sh.getAttribute('name') || 'Sheet' + (out.length + 1), cells, cw, rh: {}, merges });
  }
  return out;
}

/* ================= 파워포인트 =================
 * deck = { title, slides:[{ bg, els:[{t:'text'|'rect'|'ellipse'|'line'|'image', x,y,w,h, html, st:{sz,color,fill,line,lw,align,va,bullet,b,i,u}, src, flip}] }] }
 * 화면 좌표 960×540 (1 = 1pt = 12700 EMU) */
const EMU = 12700;
const e = (n) => Math.round(n * EMU);
function runsOf(html, st) {
  // 문단 = <br> 로 나눔, 굵게·기울임·밑줄·위/아래첨자·글자색
  const paras = []; let cur = []; const stack = [];
  const tpl = document.createElement('template'); tpl.innerHTML = html || '';
  const style = () => { const o = { b: !!st.b, i: !!st.i, u: !!st.u, color: st.color, base: 0 }; stack.forEach((t) => { if (t.tag === 'b') o.b = true; if (t.tag === 'i') o.i = true; if (t.tag === 'u') o.u = true; if (t.tag === 'sup') o.base = 30000; if (t.tag === 'sub') o.base = -25000; if (t.color) o.color = t.color.replace('#', ''); }); return o; };
  const walk = (n) => n.childNodes.forEach((c) => {
    if (c.nodeType === 3) { if (c.nodeValue) cur.push(Object.assign({ t: c.nodeValue }, style())); return; }
    if (c.nodeType !== 1) return; const tag = c.tagName.toLowerCase();
    if (tag === 'br') { paras.push(cur); cur = []; return; }
    stack.push({ tag, color: c.style && c.style.color ? (/^#/.test(c.style.color) ? c.style.color : rgbHex(c.style.color)) : '' }); walk(c); stack.pop();
  });
  walk(tpl.content); paras.push(cur);
  return paras;
}
const rgbHex = (c) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c); return m ? '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('') : ''; };
function txBody(el) {
  const st = el.st || {}; const sz = Math.round((st.sz || 18) * 100);
  const paras = runsOf(el.html || '', st);
  const algn = { left: 'l', center: 'ctr', right: 'r', justify: 'just' }[st.align || 'left'];
  const pX = paras.map((runs) => {
    const rX = runs.map((r) => `<a:r><a:rPr lang="ko-KR" altLang="en-US" sz="${sz}"${r.b ? ' b="1"' : ''}${r.i ? ' i="1"' : ''}${r.u ? ' u="sng"' : ''}${r.base ? ` baseline="${r.base}"` : ''} dirty="0"><a:solidFill><a:srgbClr val="${(r.color || '000000').replace('#', '').toUpperCase()}"/></a:solidFill><a:latin typeface="${xe(st.font || '맑은 고딕')}"/><a:ea typeface="${xe(st.font || '맑은 고딕')}"/></a:rPr><a:t>${xe(tex2txt(r.t).replace(/​/g, ''))}</a:t></a:r>`).join('');
    const bu = st.bullet ? `<a:buFont typeface="Arial"/><a:buChar char="•"/>` : '<a:buNone/>';
    return `<a:p><a:pPr algn="${algn}"${st.bullet ? ' marL="285750" indent="-285750"' : ''}><a:lnSpc><a:spcPct val="${Math.round((st.lh || 1.15) * 100000)}"/></a:lnSpc>${st.bullet ? '<a:spcBef><a:spcPts val="600"/></a:spcBef>' : ''}${bu}</a:pPr>${rX}<a:endParaRPr lang="ko-KR" sz="${sz}"/></a:p>`;
  }).join('');
  const anchor = { top: 't', middle: 'ctr', bottom: 'b' }[st.va || 'top'];
  return `<p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="${anchor}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${pX}</p:txBody>`;
}
export function pptx(deck) {
  const slides = deck.slides || []; const media = [];
  const slideX = slides.map((s, si) => {
    let id = 2; const rl = [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']];
    const inner = (s.els || []).map((el0) => {
      // 동영상: PowerPoint 에서는 주소가 적힌 검은 상자로 (누르면 열리게 주소를 남겨요)
      const vurl = el0.t === 'video' && el0.v ? (el0.v.kind === 'yt' ? 'https://youtu.be/' + el0.v.id + (el0.v.start ? '?t=' + el0.v.start : '') : el0.v.url || '') : '';
      const el = el0.t === 'video' ? Object.assign({}, el0, { t: 'rect', html: '▶ 동영상<br>' + String(vurl).replace(/&/g, '&amp;').replace(/</g, '&lt;'), st: { fill: '16181C', color: 'FFFFFF', sz: 14, align: 'center', va: 'middle', lh: 1.3 } }) : el0;
      const st = el.st || {}; const off = `<a:xfrm${el.flip ? ' flipV="1"' : ''}><a:off x="${e(el.x)}" y="${e(el.y)}"/><a:ext cx="${e(Math.max(1, el.w))}" cy="${e(Math.max(1, el.h))}"/></a:xfrm>`;
      const fill = st.fill ? `<a:solidFill><a:srgbClr val="${st.fill}"/></a:solidFill>` : '<a:noFill/>';
      const ln = st.line ? `<a:ln w="${Math.round((st.lw || 1) * EMU)}"><a:solidFill><a:srgbClr val="${st.line}"/></a:solidFill></a:ln>` : '<a:ln><a:noFill/></a:ln>';
      if (el.t === 'image' && el.src) {
        const m = /^data:image\/(png|jpe?g|gif);base64,(.+)$/.exec(el.src); if (!m) return '';
        const ext = m[1] === 'jpeg' ? 'jpg' : m[1]; const n = media.length + 1; const bin = Uint8Array.from(atob(m[2]), (ch) => ch.charCodeAt(0));
        media.push({ name: `ppt/media/image${n}.${ext}`, data: bin, ext }); const rid = 'rId' + (rl.length + 1); rl.push([rid, 'image', `../media/image${n}.${ext}`]);
        return `<p:pic><p:nvPicPr><p:cNvPr id="${id++}" name="그림 ${id}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${off}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
      }
      if (el.t === 'line') return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id++}" name="직선 ${id}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>${off}<a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="${Math.round((st.lw || 2) * EMU)}"><a:solidFill><a:srgbClr val="${st.line || '000000'}"/></a:solidFill></a:ln></p:spPr></p:cxnSp>`;
      const geom = el.t === 'ellipse' ? 'ellipse' : st.rad ? 'roundRect' : 'rect';
      const av = geom === 'roundRect' ? `<a:gd name="adj" fmla="val ${Math.min(50000, Math.round((st.rad / Math.max(1, Math.min(el.w, el.h))) * 100000))}"/>` : '';
      return `<p:sp><p:nvSpPr><p:cNvPr id="${id++}" name="${el.t === 'text' ? '텍스트 상자' : '도형'} ${id}"/><p:cNvSpPr${el.t === 'text' ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr><p:spPr>${off}<a:prstGeom prst="${geom}"><a:avLst>${av}</a:avLst></a:prstGeom>${fill}${ln}</p:spPr>${txBody(el)}</p:sp>`;
    }).join('');
    const bg = s.bg ? `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${s.bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>` : '';
    return { xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld ${NS}><p:cSld>${bg}${tree(inner)}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`, rels: rels(rl) };
  });
  const exts = [...new Set(media.map((m) => m.ext))];
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${CT}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${exts.map((x) => `<Default Extension="${x}" ContentType="image/${x === 'jpg' ? 'jpeg' : x}"/>`).join('')}<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${slideX.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml']]) },
    { name: 'docProps/core.xml', data: core(deck.title || '프레젠테이션', 'PAL 아카데미') },
    { name: 'ppt/presentation.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slideX.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 10}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${e((deck.size && deck.size.w) || 960)}" cy="${e((deck.size && deck.size.h) || 540)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>` },
    { name: 'ppt/_rels/presentation.xml.rels', data: rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml']].concat(slideX.map((_, i) => [`rId${i + 10}`, 'slide', `slides/slide${i + 1}.xml`]))) },
    { name: 'ppt/theme/theme1.xml', data: THEME },
    { name: 'ppt/slideMasters/slideMaster1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>${tree('')}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>` },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]) },
    { name: 'ppt/slideLayouts/slideLayout1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="빈 화면">${tree('')}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]) },
  ];
  slideX.forEach((s, i) => { files.push({ name: `ppt/slides/slide${i + 1}.xml`, data: s.xml }); files.push({ name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, data: s.rels }); });
  media.forEach((m) => files.push({ name: m.name, data: m.data }));
  return zip(files);
}
const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${R}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
const tree = (inner) => `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${inner}</p:spTree>`;
const THEME = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="기본"><a:themeElements><a:clrScheme name="기본"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="기본"><a:majorFont><a:latin typeface="맑은 고딕"/><a:ea typeface="맑은 고딕"/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="맑은 고딕"/><a:ea typeface="맑은 고딕"/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="기본"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
export { display, html2plain };
