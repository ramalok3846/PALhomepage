/* PAL Edu Book — 스캔 뒤 작업(Web Worker): 찍은 그림을 받아 펴기 · 보정 · JPEG 만들기를 화면과 따로 해요.
 * 받는 것: { id, bmp: ImageBitmap, q: 네 모서리, mode, split, max, quality }
 * 보내는 것: { id, pages: [{ blob, w, h, thumb(Blob) }] } | { id, error } */
importScripts('scan-core.js?v=20261214d');
self.onmessage = async (e) => {
  const { id, bmp, q, mode, split, max, quality } = e.data;
  try {
    const sc = new OffscreenCanvas(bmp.width, bmp.height), sx = sc.getContext('2d', { willReadFrequently: true });
    sx.drawImage(bmp, 0, 0); bmp.close && bmp.close();
    const src = sx.getImageData(0, 0, sc.width, sc.height);
    const w = self.PEBImg.warpData(src.data, src.width, src.height, q, max || 1800);
    self.PEBImg.enhanceData(w.data, w.w, w.h, mode);
    const full = new OffscreenCanvas(w.w, w.h); full.getContext('2d').putImageData(new ImageData(w.data, w.w, w.h), 0, 0);
    const parts = [];
    if (split) { const hw = Math.floor(w.w / 2); parts.push([0, hw], [hw, w.w - hw]); } else parts.push([0, w.w]);
    const pages = [];
    for (const [x0, pw] of parts) {
      const c = new OffscreenCanvas(pw, w.h); c.getContext('2d').drawImage(full, -x0, 0);
      const k = Math.min(1, 180 / pw), t = new OffscreenCanvas(Math.round(pw * k), Math.round(w.h * k)); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
      pages.push({ blob: await c.convertToBlob({ type: 'image/jpeg', quality: quality || 0.84 }), thumb: await t.convertToBlob({ type: 'image/jpeg', quality: 0.62 }), w: pw, h: w.h });
    }
    self.postMessage({ id, pages });
  } catch (err) { self.postMessage({ id, error: String((err && err.message) || err) }); }
};
