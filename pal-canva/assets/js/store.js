// PAL Design - 디자인 저장/불러오기/공유 (Firebase Realtime Database)
//
// 데이터 구조
//   pal_canva/meta/{uid}/{designId}   : 목록용 가벼운 정보 (제목, 크기, 썸네일, 공유ID, 수정시각)
//   pal_canva/data/{uid}/{designId}   : 디자인 본문 (pages, assets)
//   pal_canva/shared/{shareId}        : 공유 링크용 공개 사본 (누구나 읽기, 주인만 쓰기)

import { db, ref, get, set, update, remove } from './firebase.js';
import { uid as makeId } from './shapes.js';

const P = 'pal_canva';
export const MAX_DOC_BYTES = 9.2 * 1024 * 1024; // Realtime Database 한 번에 쓸 수 있는 크기(10MB) 안쪽으로

export function newId() {
  return 'd' + makeId(6) + Date.now().toString(36);
}

export function newShareId() {
  return makeId(14);
}

// ---------------------------------------------------------------- 문서 정리
export function toArr(x) {
  if (!x) return [];
  if (Array.isArray(x)) return x.filter((v) => v !== null && v !== undefined);
  return Object.keys(x)
    .sort((a, b) => Number(a) - Number(b))
    .map((k) => x[k]);
}

export function blankPage() {
  return { id: 'p' + makeId(6), bg: { fill: '#ffffff' }, els: [] };
}

export function blankDoc(w = 1080, h = 1080, title = '제목 없는 디자인') {
  return { title, w, h, pages: [blankPage()], assets: {} };
}

export function normalizeDoc(raw) {
  raw = raw || {};
  const doc = {
    title: raw.title || '제목 없는 디자인',
    w: Number(raw.w) || 1080,
    h: Number(raw.h) || 1080,
    assets: raw.assets && typeof raw.assets === 'object' ? raw.assets : {},
    pages: toArr(raw.pages).map((p) => ({
      id: p.id || 'p' + makeId(6),
      bg: p.bg && typeof p.bg === 'object' ? p.bg : { fill: '#ffffff' },
      els: toArr(p.els).map((e) => ({ locked: false, hidden: false, rot: 0, opacity: 1, ...e })),
    })),
  };
  if (!doc.pages.length) doc.pages.push(blankPage());
  return doc;
}

/** 저장용으로 정리: 쓰지 않는 이미지 제거 + undefined 제거 */
export function cleanDoc(doc) {
  const used = new Set();
  doc.pages.forEach((p) => {
    if (p.bg && p.bg.img) used.add(p.bg.img);
    p.els.forEach((e) => {
      if (e.img) used.add(e.img);
      if (e.media) used.add(e.media);
    });
  });
  const assets = {};
  used.forEach((id) => {
    if (doc.assets[id]) assets[id] = doc.assets[id];
  });
  return JSON.parse(JSON.stringify({ title: doc.title, w: doc.w, h: doc.h, pages: doc.pages, assets, v: 1 }));
}

export function docBytes(clean) {
  return JSON.stringify(clean).length;
}

// ---------------------------------------------------------------- 내 디자인
export async function listDesigns(uid) {
  const snap = await get(ref(db, `${P}/meta/${uid}`));
  const val = snap.val() || {};
  return Object.entries(val)
    .map(([id, m]) => ({ id, ...m }))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function loadDesign(uid, id) {
  const [m, d] = await Promise.all([get(ref(db, `${P}/meta/${uid}/${id}`)), get(ref(db, `${P}/data/${uid}/${id}`))]);
  if (!m.exists() || !d.exists()) return null;
  const meta = m.val();
  const doc = normalizeDoc(d.val());
  doc.title = meta.title || doc.title;
  return { meta, doc };
}

function metaFields(clean, thumb) {
  return {
    title: clean.title,
    w: clean.w,
    h: clean.h,
    pageCount: clean.pages.length,
    updatedAt: Date.now(),
    ...(thumb ? { thumb } : {}),
  };
}

export async function createDesign(uid, doc, thumb) {
  const id = newId();
  const clean = cleanDoc(doc);
  const updates = {};
  updates[`${P}/data/${uid}/${id}`] = clean;
  const meta = metaFields(clean, thumb);
  meta.createdAt = Date.now();
  Object.entries(meta).forEach(([k, v]) => (updates[`${P}/meta/${uid}/${id}/${k}`] = v));
  await update(ref(db), updates);
  return id;
}

export async function saveDesign(uid, id, doc, thumb) {
  const clean = cleanDoc(doc);
  const bytes = docBytes(clean);
  if (bytes > MAX_DOC_BYTES) {
    const e = new Error('too-large');
    e.code = 'too-large';
    throw e;
  }
  const updates = {};
  updates[`${P}/data/${uid}/${id}`] = clean;
  Object.entries(metaFields(clean, thumb)).forEach(([k, v]) => (updates[`${P}/meta/${uid}/${id}/${k}`] = v));
  await update(ref(db), updates);
  return { clean, bytes };
}

export async function renameDesign(uid, id, title) {
  const updates = {};
  updates[`${P}/meta/${uid}/${id}/title`] = title;
  updates[`${P}/data/${uid}/${id}/title`] = title;
  updates[`${P}/meta/${uid}/${id}/updatedAt`] = Date.now();
  await update(ref(db), updates);
}

export async function deleteDesign(uid, id) {
  const m = await get(ref(db, `${P}/meta/${uid}/${id}`));
  const shareId = m.exists() && m.val().shareId;
  const updates = {};
  updates[`${P}/meta/${uid}/${id}`] = null;
  updates[`${P}/data/${uid}/${id}`] = null;
  if (shareId) updates[`${P}/shared/${shareId}`] = null;
  await update(ref(db), updates);
}

export async function duplicateDesign(uid, id) {
  const r = await loadDesign(uid, id);
  if (!r) throw new Error('not-found');
  const doc = r.doc;
  doc.title = (doc.title + ' 사본').slice(0, 60);
  return createDesign(uid, doc, r.meta.thumb);
}

// ---------------------------------------------------------------- 공유
export async function publishShare(uid, id, doc, existingShareId) {
  const clean = cleanDoc(doc);
  const shareId = existingShareId || newShareId();
  const payload = { ...clean, ownerUid: uid, designId: id, updatedAt: Date.now() };
  const updates = {};
  updates[`${P}/shared/${shareId}`] = payload;
  updates[`${P}/meta/${uid}/${id}/shareId`] = shareId;
  await update(ref(db), updates);
  return shareId;
}

export async function unpublishShare(uid, id, shareId) {
  const updates = {};
  if (shareId) updates[`${P}/shared/${shareId}`] = null;
  updates[`${P}/meta/${uid}/${id}/shareId`] = null;
  await update(ref(db), updates);
}

export async function loadShared(shareId) {
  const s = await get(ref(db, `${P}/shared/${shareId}`));
  if (!s.exists()) return null;
  const v = s.val();
  return { doc: normalizeDoc(v), ownerUid: v.ownerUid, updatedAt: v.updatedAt };
}

export function shareUrl(shareId) {
  return `${location.origin}/pal-canva/share/?id=${encodeURIComponent(shareId)}`;
}

// 공유된 디자인을 내 계정으로 복사
export async function copySharedToMe(uid, doc) {
  const copy = JSON.parse(JSON.stringify(doc));
  copy.title = (copy.title + ' (복사본)').slice(0, 60);
  return createDesign(uid, copy);
}
