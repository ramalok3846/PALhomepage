// 문제은행 파일 읽기/쓰기: 학교급별로 나눠 저장해요(data/bank-elementary.json · bank-middle.json · bank-high.json) — 화면이 필요한 것만 받아 가도록.
const fs = require('fs'), path = require('path');
const LEVELS = ['elementary', 'middle', 'high'];
const dataDir = process.env.PALMATH_DATA_DIR || path.join(__dirname, '../data'); // (시험에서 임시 폴더로 바꿀 수 있어요)
const file = (lv, dir) => path.join(dir || dataDir, `bank-${lv}.json`);
/** → { infos, entries(전체, 단원 번호는 합쳐진 infos 기준) } */
function readBank(dir) {
  const infos = [], idx = new Map(), entries = [];
  LEVELS.forEach((lv) => {
    const f = file(lv, dir); if (!fs.existsSync(f)) return;
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    d.entries.forEach((e) => { const x = d.infos[e[0]], k = x.join('|'); if (!idx.has(k)) { idx.set(k, infos.length); infos.push(x); } entries.push([idx.get(k)].concat(e.slice(1))); });
  });
  return { infos, entries };
}
function writeBank(bank, dir) {
  const built = new Date().toISOString().slice(0, 10);
  LEVELS.forEach((lv) => {
    const infos = [], idx = new Map(), entries = [];
    bank.entries.forEach((e) => { const x = bank.infos[e[0]]; if (x[0] !== lv) return; const k = x.join('|'); if (!idx.has(k)) { idx.set(k, infos.length); infos.push(x); } entries.push([idx.get(k)].concat(e.slice(1))); });
    fs.mkdirSync(dir || dataDir, { recursive: true });
    fs.writeFileSync(file(lv, dir), JSON.stringify({ v: 2, built, level: lv, note: 'entries=[infoIdx, seed, tier, kind, style, fp, conceptIdx, level(2=Python 독립 풀이 일치, 1=서술형 구조 검증)]', total: entries.length, infos, entries }));
  });
}
module.exports = { LEVELS, readBank, writeBank, dataDir };
