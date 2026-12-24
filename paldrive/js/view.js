/* PAL Drive 미리보기 — 내 드라이브(app.js)와 공유 링크(share.js)가 같이 써요. 파일 내용은 태그의 src 나 textContent 로만 넣어요.
 *   PalDriveView(box, { kind, url, name, size }) */
(function (g) {
  'use strict';
  const MAX_TEXT_FILE = 20 * 1048576;
  const node = (tag, props) => { const n = document.createElement(tag); Object.entries(props || {}).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
  const note = (text) => { const p = node('p'); p.textContent = text; return p; };
  const u16 = (b, o) => b[o] | (b[o + 1] << 8), u32 = (b, o) => (u16(b, o) | (u16(b, o + 2) << 16)) >>> 0;

  /** 옛 워드(.doc): OLE 안의 조각표(piece table)를 따라 본문 글만 읽어요 */
  function docText(u8) {
    let c; try { c = g.PalFileText._t.cfbOpen(u8); } catch (e) { throw new Error('워드(.doc) 파일 형식이 아니에요.'); }
    const top = c.kids(0).map((i) => c.ents[i]), find = (n) => top.find((e) => e.name === n);
    const main = find('WordDocument'); if (!main) throw new Error('워드 본문을 찾지 못했어요.');
    const w = c.read(main), flags = u16(w, 10);
    if (flags & 0x0100) throw new Error('암호가 걸린 문서는 볼 수 없어요.');
    const te = find(flags & 0x0200 ? '1Table' : '0Table'); if (!te) throw new Error('워드 본문을 찾지 못했어요.');
    const t = c.read(te), ccp = u32(w, 0x4c); let p = u32(w, 0x1a2); const end = p + u32(w, 0x1a6);
    while (p < end && t[p] === 1) p += 3 + u16(t, p + 1);
    if (t[p] !== 2) throw new Error('이 .doc 은 읽지 못해요.');
    const n = Math.floor((u32(t, p + 1) - 4) / 12), cp = p + 5, pcd = cp + (n + 1) * 4;
    const wide = new TextDecoder('utf-16le'), narrow = new TextDecoder('windows-1252');
    let out = '';
    for (let k = 0; k < n && out.length < 200000; k++) {
      const from = u32(t, cp + k * 4), len = Math.min(u32(t, cp + k * 4 + 4), ccp) - from; if (len <= 0) continue;
      const fc = u32(t, pcd + k * 8 + 2), packed = fc & 0x40000000, at = packed ? (fc & 0x3fffffff) / 2 : fc & 0x3fffffff;
      out += (packed ? narrow : wide).decode(w.subarray(at, at + (packed ? len : len * 2)));
    }
    return out.replace(/\x13[^\x13\x14\x15]*\x14?/g, '').replace(/\x15/g, '').replace(/\x07/g, '\t').replace(/[\r\x0b\x0c]/g, '\n').replace(/[\x00-\x08\x0e-\x1f]/g, '').trim();
  }

  async function readText(o) {
    if (o.size > MAX_TEXT_FILE) throw new Error('20MB가 넘는 문서는 내려받아서 열어 주세요.');
    let r;
    try { r = await fetch(o.url); } catch (e) { throw new Error('저장소에서 읽지 못했어요. 내려받아서 열어 주세요.'); }
    if (!r.ok) throw new Error('저장소에서 읽지 못했어요.');
    const blob = await r.blob();
    if (/\.doc$/i.test(o.name)) return docText(new Uint8Array(await blob.arrayBuffer()));
    return (await g.PalFileText.extract(new File([blob], o.name))).text;
  }

  async function view(box, o) {
    if (o.kind === 'image') return box.replaceChildren(node('img', { src: o.url, alt: o.name }));
    if (o.kind === 'pdf') return box.replaceChildren(node('iframe', { src: o.url, title: o.name }));
    if (o.kind === 'video' || o.kind === 'audio') {
      const m = node(o.kind, { src: o.url, controls: '', preload: 'metadata', ...(o.kind === 'video' ? { playsinline: '' } : {}) });
      m.addEventListener('error', () => box.replaceChildren(note('이 브라우저에서는 재생할 수 없는 형식이에요. 내려받아서 열어 주세요.')));
      return box.replaceChildren(m);
    }
    box.replaceChildren(note('읽는 중이에요…'));
    try {
      const pre = node('pre'); pre.textContent = (await readText(o)) || '(내용이 없어요)';
      box.replaceChildren(pre, ...(o.kind === 'doc' ? [note('글만 보여 줘요. 원래 모양은 내려받아서 확인하세요.')] : []));
    } catch (e) { box.replaceChildren(note(e.message)); }
  }
  view.docText = docText;
  g.PalDriveView = view;
})(window);
