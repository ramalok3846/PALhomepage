// 문제은행 파일 읽기/쓰기: 학교급·학년별로 나눠, 한 줄에 문제 하나씩(NDJSON) 저장해요 — data/bank-{학교급}-{학년}.ndjson (예: bank-elementary-3.ndjson)
//  · 첫 줄: {"v":3,"level":..,"grade":..,"infos":[[학교급,학년,학기,개정,단원],...]}  · 둘째 줄부터: [단원번호, 시드, 난이도, 유형, 스타일, 지문해시, 개념번호, 검증수준]
//  · 새 문제는 파일 끝에 줄이 덧붙을 뿐이라 git 변경분이 작고, 화면은 고른 학년의 조각만 받아 가서 문제가 수십만 개여도 가벼워요.
const fs = require('fs'), path = require('path');
const GRADES = { elementary: 6, middle: 3, high: 3 };
const LEVELS = Object.keys(GRADES);
const dataDir = process.env.PALMATH_DATA_DIR || path.join(__dirname, '../data'); // (시험에서 임시 폴더로 바꿀 수 있어요)
const shardName = (lv, g) => `bank-${lv}-${g}.ndjson`;
const isShard = (f) => /^bank-(elementary|middle|high)(-\d)?\.ndjson$/.test(f);
function readFile(p) {
  const lines = fs.readFileSync(p, 'utf8').split('\n'); const head = JSON.parse(lines[0]); const entries = [];
  for (let i = 1; i < lines.length; i++) if (lines[i]) entries.push(JSON.parse(lines[i]));
  return { infos: head.infos, entries };
}
/** → { infos, entries(전체, 단원 번호는 합쳐진 infos 기준) } */
function readBank(dir) {
  const d0 = dir || dataDir; const infos = [], idx = new Map(), entries = [];
  const files = fs.existsSync(d0) ? fs.readdirSync(d0).filter(isShard).sort() : [];
  files.forEach((f) => {
    const d = readFile(path.join(d0, f));
    d.entries.forEach((e) => { const x = d.infos[e[0]], k = x.join('|'); if (!idx.has(k)) { idx.set(k, infos.length); infos.push(x); } entries.push([idx.get(k)].concat(e.slice(1))); });
  });
  return { infos, entries };
}
function writeBank(bank, dir) {
  const d0 = dir || dataDir; fs.mkdirSync(d0, { recursive: true });
  const groups = {};
  bank.entries.forEach((e) => { const x = bank.infos[e[0]]; (groups[`${x[0]}-${x[1]}`] = groups[`${x[0]}-${x[1]}`] || []).push(e); });
  const written = new Set();
  Object.keys(groups).forEach((key) => {
    const [lv, g] = key.split('-'), infos = [], idx = new Map(), entries = [];
    groups[key].forEach((e) => { const x = bank.infos[e[0]], k = x.join('|'); if (!idx.has(k)) { idx.set(k, infos.length); infos.push(x); } entries.push([idx.get(k)].concat(e.slice(1))); });
    const f = shardName(lv, g); written.add(f);
    fs.writeFileSync(path.join(d0, f), [JSON.stringify({ v: 3, level: lv, grade: Number(g), total: entries.length, infos })].concat(entries.map((e) => JSON.stringify(e))).join('\n') + '\n');
  });
  fs.readdirSync(d0).filter(isShard).forEach((f) => { if (!written.has(f)) fs.unlinkSync(path.join(d0, f)); }); // 옛 조각 정리
}
module.exports = { LEVELS, GRADES, readBank, writeBank, dataDir, shardName, isShard };
