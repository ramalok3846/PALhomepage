// 실시간 피드(RTDB palmath/bankx) 도구 — 서버(GitHub Actions)가 몇 분마다 검증된 새 문제를 올리면 화면이 곧바로 받아 가요.
//   pull [--list 목록.json]   피드의 문제를 다시 만들어 보고(지문 해시 일치) 같은 것만 data/bank-*.json 에 합쳐요
//   snapshot <out.json>        지금 은행의 지문 목록 저장
//   publish <snapshot.json>    스냅샷에 없던(새로 검증된) 문제를 피드에 올려요 (관리자 권한: FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY)
//   clear <목록.json>          목록에 있는 문제를 피드에서 지워요(은행 파일에 커밋된 뒤)
//   count                      피드에 있는 문제 수
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path';
const require = createRequire(import.meta.url);
const jsDir = path.join(path.dirname(new URL(import.meta.url).pathname), '../js');
['core', 'figures', 'engine', 'curriculum', 'topics-elem1', 'topics-elem2', 'topics-mid', 'topics-high1', 'topics-high2', 'bank'].forEach((f) => require(path.join(jsDir, f + '.js')));
const io = require('./bank-io.js'), SIG = require('./bank-sig.js'); const PAL = globalThis.PAL;
const DB = process.env.FIREBASE_DATABASE_URL || 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';
const [cmd, arg] = process.argv.slice(2); const opt = {}; process.argv.slice(2).forEach((x, i, a) => { if (x.startsWith('--')) opt[x.slice(2)] = a[i + 1]; });
const MAXLIVE = Number(process.env.MAXLIVE || 4000);

async function readFeed() {
  if (process.env.PALMATH_FEED_FILE) return fs.existsSync(process.env.PALMATH_FEED_FILE) ? JSON.parse(fs.readFileSync(process.env.PALMATH_FEED_FILE, 'utf8')) : {}; // 시험용
  try { const r = await fetch(`${DB}/palmath/bankx.json`); if (!r.ok) throw new Error('HTTP ' + r.status); return (await r.json()) || {}; }
  catch (e) { console.log(`::warning::실시간 피드를 읽지 못했어요(${e.message}) — 규칙(palmath/bankx)을 게시했는지 확인하세요`); return {}; }
}
function admin() {
  const { FIREBASE_PROJECT_ID: p, FIREBASE_CLIENT_EMAIL: c, FIREBASE_PRIVATE_KEY: k } = process.env;
  if (!p || !c || !k) return null;
  return require('../../lib/firebase-admin-node.js').realAdmin(process.env);
}
// 피드 항목: [level, grade, semester, revision, chapter, seed, tier, kind, style, conceptIdx, lvl]
if (cmd === 'pull') {
  const feed = await readFeed(), bank = io.readBank(), have = new Set(bank.entries.map((e) => e[5])), idx = new Map(bank.infos.map((x, i) => [x.join('|'), i]));
  let add = 0, bad = 0; const pulled = [];
  for (const [id, v] of Object.entries(feed)) {
    pulled.push(id); if (have.has(id)) continue;
    const info = { level: v[0], grade: v[1], semester: v[2], revision: v[3], chapter: v[4] };
    let q = null; try { q = PAL.engine.make1(info, { seed: v[5], tier: v[6], kind: v[7], style: v[8] }); } catch (e) { q = null; }
    if (!q || PAL.bank.fp(q) !== id) { bad++; continue; }
    const k = v.slice(0, 5).join('|'); if (!idx.has(k)) { idx.set(k, bank.infos.length); bank.infos.push(v.slice(0, 5)); }
    bank.entries.push([idx.get(k), v[5], v[6], v[7], v[8], id, v[9], v[10], SIG.pack(q)]); have.add(id); add++;
  }
  io.writeBank(bank);
  if (opt.list) fs.writeFileSync(opt.list, JSON.stringify(pulled));
  console.log(`피드 ${pulled.length}개 중 새로 합친 문제 ${add}개 (불일치로 버림 ${bad})`);
} else if (cmd === 'snapshot') {
  fs.writeFileSync(arg, JSON.stringify(io.readBank().entries.map((e) => e[5]))); console.log('스냅샷 저장');
} else if (cmd === 'publish') {
  const before = new Set(JSON.parse(fs.readFileSync(arg, 'utf8'))), bank = io.readBank(), out = {};
  bank.entries.forEach((e) => { if (!before.has(e[5])) out[e[5]] = bank.infos[e[0]].concat([e[1], e[2], e[3], e[4], e[6], e[7]]); });
  const n = Object.keys(out).length; if (!n) { console.log('올릴 새 문제가 없어요'); process.exit(0); }
  const a = process.env.PALMATH_FEED_FILE ? { database: () => ({ ref: () => ({ update: async (u) => { const f = process.env.PALMATH_FEED_FILE, c = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; Object.keys(u).forEach((k) => { if (u[k] === null) delete c[k]; else c[k] = u[k]; }); fs.writeFileSync(f, JSON.stringify(c)); } }) }) } : admin(); if (!a) { console.log(`::notice::FIREBASE_* 비밀값이 없어 새 문제 ${n}개를 실시간 피드에 올리지 못했어요 (6시간마다 은행 파일에 합쳐져요)`); process.exit(0); }
  const cur = (await readFeed().catch(() => ({}))) || {}, room = Math.max(0, MAXLIVE - Object.keys(cur).length);
  const keys = Object.keys(out).slice(0, room); if (!keys.length) { console.log(`피드가 가득 찼어요(${MAXLIVE}) — 다음 합치기를 기다려요`); process.exit(0); }
  const upd = {}; keys.forEach((k) => { upd[k] = out[k]; });
  await a.database().ref('palmath/bankx').update(upd); console.log(`실시간 피드에 ${keys.length}개 올렸어요 (피드 ${Object.keys(cur).length + keys.length}/${MAXLIVE})`); process.exit(0);
} else if (cmd === 'clear') {
  const ids = JSON.parse(fs.readFileSync(arg, 'utf8')); if (!ids.length) { console.log('지울 것이 없어요'); process.exit(0); }
  const a = process.env.PALMATH_FEED_FILE ? { database: () => ({ ref: () => ({ update: async (u) => { const f = process.env.PALMATH_FEED_FILE, c = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; Object.keys(u).forEach((k) => { delete c[k]; }); fs.writeFileSync(f, JSON.stringify(c)); } }) }) } : admin(); if (!a) { console.log('FIREBASE_* 비밀값이 없어 피드를 지우지 못했어요'); process.exit(0); }
  const upd = {}; ids.forEach((k) => { upd[k] = null; }); await a.database().ref('palmath/bankx').update(upd); console.log(`피드에서 ${ids.length}개 정리`); process.exit(0);
} else if (cmd === 'count') {
  console.log(Object.keys(await readFeed()).length);
} else { console.log('사용: pull | snapshot <out> | publish <snapshot> | clear <list> | count'); process.exit(1); }
