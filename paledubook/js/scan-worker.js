/* PAL Edu Book — 스캔 뒤 작업(Web Worker): 찍은 그림을 받아 펴기 · 보정 · JPEG 만들기를 화면과 따로 해요.
 * 받는 것: { id, bmp: ImageBitmap, q: 네 모서리, mode, split('auto'|'one'|'two'), max, quality }
 * 보내는 것: { id, pages: [{ blob, w, h, thumb(Blob) }] } | { id, error } */
importScripts('scan-core.js?v=20261215b');
self.onmessage = async (e) => {
  const { id, bmp, q, mode, split, max, quality } = e.data;
  try {
    const sc = new OffscreenCanvas(bmp.width, bmp.height), sx = sc.getContext('2d', { willReadFrequently: true });
    sx.drawImage(bmp, 0, 0); bmp.close && bmp.close();
    const src = sx.getImageData(0, 0, sc.width, sc.height);
    const outs = self.PEBImg.pagesData(src.data, src.width, src.height, q, max || 1800, mode, split === true ? 'two' : split || 'auto');
    const pages = [];
    for (const o of outs) {
      const c = new OffscreenCanvas(o.w, o.h); c.getContext('2d').putImageData(new ImageData(o.data, o.w, o.h), 0, 0);
      const k = Math.min(1, 180 / o.w), t = new OffscreenCanvas(Math.max(1, Math.round(o.w * k)), Math.max(1, Math.round(o.h * k))); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
      pages.push({ blob: await c.convertToBlob({ type: 'image/jpeg', quality: quality || 0.84 }), thumb: await t.convertToBlob({ type: 'image/jpeg', quality: 0.62 }), w: o.w, h: o.h, bend: o.bend || 0 });
    }
    self.postMessage({ id, pages });
  } catch (err) { self.postMessage({ id, error: String((err && err.message) || err) }); }
};
