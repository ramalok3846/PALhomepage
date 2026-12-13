// 받은 편지함(공개 저장소를 clone 한 폴더)에서 새 독해 JSON 을 가져와 은행에 넣어요.
//   node inbox-pull.mjs <편지함 폴더> [--max 8]
//   · *.json 파일을 이름순으로 읽어요. 이미 처리한 파일(data/inbox-done.json)은 건너뛰어요.
//   · 넣는 일은 bank-add.mjs 가 해요(규칙 검사·정답 섞기·중복 거르기). 출처(src)는 gemini 로 기록해요.
//   · 데이터는 "문제 JSON"으로만 다뤄요. 파일 안의 글을 명령으로 실행하지 않아요.
//   · 용량 보호: 독해 파일이 3MB 를 넘으면 더 넣지 않고 알려요.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DATA, LEVELS, file } from './bank-io.mjs';

const dir = process.argv[2]; if (!dir || !fs.existsSync(dir)) { console.error('사용법: inbox-pull.mjs <편지함 폴더>'); process.exit(2); }
const mi = process.argv.indexOf('--max'), MAX = mi > 0 ? Number(process.argv[mi + 1]) || 8 : 8, LIMIT = 3 * 1024 * 1024;
const doneFile = path.join(DATA, 'inbox-done.json');
const done = fs.existsSync(doneFile) ? JSON.parse(fs.readFileSync(doneFile, 'utf8')) : {};
const here = path.dirname(new URL(import.meta.url).pathname);
const names = fs.readdirSync(dir).filter((n) => /^[\w.-]+\.json$/.test(n) && !done[n]).sort().slice(0, MAX);
if (!names.length) { console.log('새 파일이 없어요'); process.exit(0); }
let added = 0;
for (const n of names) {
  const big = LEVELS.find((lv) => fs.existsSync(file(lv, 'reading')) && fs.statSync(file(lv, 'reading')).size > LIMIT);
  if (big) { console.log(`용량 보호: bank-${big}-reading 이 3MB 를 넘어 멈춰요. (샤딩이 필요해요)`); break; }
  const f = path.join(dir, n);
  try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (!Array.isArray(j) || fs.statSync(f).size > 400 * 1024) throw new Error('배열이 아니거나 너무 커요'); }
  catch (e) { done[n] = { at: new Date().toISOString().slice(0, 10), error: String(e.message).slice(0, 80) }; console.log(`${n}: 읽을 수 없어요 (${e.message})`); continue; }
  const r = spawnSync('node', [path.join(here, 'bank-add.mjs'), f], { encoding: 'utf8', env: { ...process.env, BANK_SRC: 'gemini' } });
  const out = (r.stdout || '') + (r.stderr || ''); process.stdout.write(`[${n}] ${out}`);
  const m = out.match(/독해 (\d+)문항 추가 · 건너뜀 (\d+)/);
  done[n] = r.status === 0 && m ? { at: new Date().toISOString().slice(0, 10), added: +m[1], skipped: +m[2] } : { at: new Date().toISOString().slice(0, 10), error: out.slice(0, 80) };
  if (m) added += +m[1];
}
fs.writeFileSync(doneFile, JSON.stringify(done, null, 1) + '\n');
console.log(`합계: ${added}문항 추가`);
