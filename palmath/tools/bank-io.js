// 문제은행 파일 읽기/쓰기: 학교급별로 나눠, 한 줄에 문제 하나씩(NDJSON) 저장해요 — data/bank-{elementary,middle,high}.ndjson
//  · 첫 줄: {"v":3,"level":..,"infos":[[학교급,학년,학기,개정,단원],...]}  · 둘째 줄부터: [단원번호, 시드, 난이도, 유형, 스타일, 지문해시, 개념번호, 검증수준]
//  · 새 문제는 파일 끝에 줄이 덧붙을 뿐이라 git 변경분이 작고(저장소가 부풀지 않고) 화면은 필요한 학교급만 받아 가요.
const fs = require('fs'), path = require('path');
const LEVELS = ['elementary', 'middle', 'high'];
const dataDir = process.env.PALMATH_DATA_DIR || path.join(__dirname, '../data'); // (시험에서 임시 폴더로 바꿀 수 있어요)
const file = (lv, dir, ext) => path.join(dir || dataDir, `bank-${lv}.${ext || 'ndjson'}`);
function readShard(lv, dir) {
  const nd = file(lv, dir);
  if (fs.existsSync(nd)) {
    const lines = fs.readFileSync(nd, 'utf8').split('\n'); const head = JSON.parse(lines[0]); const entries = [];
    for (let i = 1; i < lines.length; i++) if (lines[i]) entries.push(JSON.parse(lines[i]));
    return { infos: head.infos, entries };
  }
  const js = file(lv, dir, 'json'); // (옛 형식)
  return fs.existsSync(js) ? JSON.parse(fs.readFileSync(js, 'utf8')) : null;
}
/** → { infos, entries(전체, 단원 번호는 합쳐진 infos 기준) } */
function readBank(dir) {
  const infos = [], idx = new Map(), entries = [];
  LEVELS.forEach((lv) => {
    const d = readShard(lv, dir); if (!d) return;
    d.entries.forEach((e) => { const x = d.infos[e[0]], k = x.join('|'); if (!idx.has(k)) { idx.set(k, infos.length); infos.push(x); } entries.push([idx.get(k)].concat(e.slice(1))); });
  });
  return { infos, entries };
}
function writeBank(bank, dir) {
  fs.mkdirSync(dir || dataDir, { recursive: true });
  LEVELS.forEach((lv) => {
    const infos = [], idx = new Map(), entries = [];
    bank.entries.forEach((e) => { const x = bank.infos[e[0]]; if (x[0] !== lv) return; const k = x.join('|'); if (!idx.has(k)) { idx.set(k, infos.length); infos.push(x); } entries.push([idx.get(k)].concat(e.slice(1))); });
    const body = [JSON.stringify({ v: 3, level: lv, total: entries.length, infos })].concat(entries.map((e) => JSON.stringify(e))).join('\n') + '\n';
    fs.writeFileSync(file(lv, dir), body);
    const old = file(lv, dir, 'json'); if (fs.existsSync(old)) fs.unlinkSync(old);
  });
}
module.exports = { LEVELS, readBank, writeBank, dataDir };
