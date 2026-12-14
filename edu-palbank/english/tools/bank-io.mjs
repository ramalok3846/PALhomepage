// PALEnglishBank 데이터 입출력 — data/bank-{학교급}-{유형}.ndjson (한 줄에 문제 한 개), data/bank-quarantine.json(숨길 문제), data/bank-meta.json(화면용 집계)
// 문제 한 줄: { id, lv, ty, tp, d, s, c[], a, why, w?, p?, src, at, v }
//   lv: elementary|middle|high   ty: vocab|grammar|reading   tp: 영역   d: 난이도 1~3
//   s: 문제(빈칸은 _____)  c: 보기(2~4개)  a: 정답 번호  x: 같이 인정할 보기 번호들(복수 정답, 선택)  why: 해설  w: 정답 단어  p: 독해 지문
//   src: 출처(tatoeba:{id} · claude · seed)  at: 추가한 날(YYYY-MM-DD)  v: 1=자동 생성(검수 전) 2=검수 통과
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = path.join(ROOT, 'data');
export const LEVELS = ['elementary', 'middle', 'high'];
export const TYPES = ['vocab', 'grammar', 'reading'];
export const TOPICS = {
  vocab: ['v-cloze'],
  grammar: ['g-be', 'g-have', 'g-pron', 'g-art', 'g-prep', 'g-modal', 'g-do', 'g-conj', 'g-wh', 'g-tense', 'g-plural', 'g-compare', 'g-pos', 'g-basic'],
  reading: ['r-story', 'r-info', 'r-dialog', 'r-essay']
};
export const file = (lv, ty) => path.join(DATA, `bank-${lv}-${ty}.ndjson`);
export const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜

export const fp = (q) => crypto.createHash('sha1').update([q.ty, q.s, q.c[q.a], q.p || ''].join('\u0001')).digest('hex').slice(0, 16);

export function readFile(lv, ty) {
  const f = file(lv, ty);
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l, i) => { try { return JSON.parse(l); } catch (e) { throw new Error(`${path.basename(f)} ${i + 1}번째 줄이 JSON 이 아니에요`); } });
}
export function writeFile(lv, ty, rows) {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(file(lv, ty), rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
}
export function readAll() {
  const out = [];
  for (const lv of LEVELS) for (const ty of TYPES) out.push(...readFile(lv, ty));
  return out;
}
export function append(rows) {
  const by = {};
  rows.forEach((r) => ((by[r.lv + '|' + r.ty] ||= []).push(r)));
  for (const k of Object.keys(by)) { const [lv, ty] = k.split('|'); writeFile(lv, ty, readFile(lv, ty).concat(by[k])); }
}
export const quarantineFile = path.join(DATA, 'bank-quarantine.json');
export function readQuarantine() { try { return JSON.parse(fs.readFileSync(quarantineFile, 'utf8')); } catch (e) { return { ids: {} }; } }
export function writeQuarantine(q) { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(quarantineFile, JSON.stringify(q, null, 1) + '\n'); }

export function writeMeta() {
  const rows = readAll(), qr = readQuarantine().ids, live = rows.filter((r) => !qr[r.id]);
  const count = (f) => live.filter(f).length;
  const meta = { updatedAt: new Date().toISOString(), total: live.length, reviewed: count((r) => r.v >= 2), quarantined: Object.keys(qr).length, byLevel: {}, byTopic: {}, days: {} };
  for (const lv of LEVELS) { meta.byLevel[lv] = {}; for (const ty of TYPES) meta.byLevel[lv][ty] = count((r) => r.lv === lv && r.ty === ty); }
  for (const r of live) { const k = r.lv + '|' + r.tp; meta.byTopic[k] = (meta.byTopic[k] || 0) + 1; meta.days[r.at] = (meta.days[r.at] || 0) + 1; }
  const keep = Object.keys(meta.days).sort().slice(-30); const d2 = {}; keep.forEach((k) => (d2[k] = meta.days[k])); meta.days = d2;
  fs.writeFileSync(path.join(DATA, 'bank-meta.json'), JSON.stringify(meta, null, 1) + '\n');
  return meta;
}

/** 문제 한 개가 규칙에 맞는지 검사 → 문제점 목록 */
export function problems(q) {
  const e = [];
  if (!/^[0-9a-f]{16}$/.test(q.id || '')) e.push('id');
  if (!LEVELS.includes(q.lv)) e.push('lv'); if (!TYPES.includes(q.ty)) e.push('ty');
  if (!(TOPICS[q.ty] || []).includes(q.tp)) e.push('tp');
  if (![1, 2, 3].includes(q.d)) e.push('d'); if (![1, 2, 3].includes(q.v)) e.push('v');
  if (typeof q.s !== 'string' || q.s.length < 5 || q.s.length > 400) e.push('s');
  if (!Array.isArray(q.c) || q.c.length < 2 || q.c.length > 4 || q.c.some((x) => typeof x !== 'string' || !x.trim() || x.length > 160)) e.push('c');
  else {
    if (new Set(q.c.map((x) => x.trim().toLowerCase())).size !== q.c.length) e.push('c-dup');
    if (!Number.isInteger(q.a) || q.a < 0 || q.a >= q.c.length) e.push('a');
    // x: 정답으로 같이 인정하는 보기 번호(복수 정답, 없어도 돼요). 정답과 겹치지 않게, 오답이 하나는 남게 최대 2개까지
    if (q.x !== undefined && (!Array.isArray(q.x) || !q.x.length || q.x.length > 2 || q.x.length > q.c.length - 2 || new Set(q.x).size !== q.x.length || q.x.some((i) => !Number.isInteger(i) || i < 0 || i >= q.c.length || i === q.a))) e.push('x');
  }
  if ((q.ty === 'vocab' || (q.ty === 'grammar' && q.tp !== 'g-basic' && q.tp !== 'g-pos')) && !String(q.s).includes('_____')) e.push('blank');
  if (q.ty === 'reading' && (typeof q.p !== 'string' || q.p.length < 60 || q.p.length > 3600)) e.push('p');
  if (typeof q.why !== 'string' || !q.why.trim()) e.push('why');
  if (!/^\d{4}-\d\d-\d\d$/.test(q.at || '')) e.push('at'); if (!q.src) e.push('src');
  return e;
}
