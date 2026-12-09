// PurpleTalk 모듈 점검: (1) 각 .js 문법  (2) './x.js' 에서 가져오는 이름이 실제로 export 되는지  (3) 쓰지 않는 import 알림
//   (4) 정의되지 않은 이름(import 를 빠뜨린 경우: TS is not defined 같은 오류) — 외부 도구 없이 간단한 분석기로 찾아요
// 실행: node purpletalk/tools/check-modules.mjs   (npm run check 에서도 돌아요)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process'; import os from 'node:os';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'js'); let bad = 0, warn = 0;
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')); const src = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
// ---- 정의되지 않은 이름 점검기 (파일 단위, 범위는 따지지 않아 놓칠 수는 있어도 잘못 잡지는 않도록) ----
const GLOBALS = new Set(('Object Array String Number Boolean Math Date JSON Promise Set Map WeakMap WeakSet Symbol Error TypeError RegExp parseInt parseFloat isNaN isFinite NaN Infinity undefined null true false this arguments globalThis ' +
  'window document navigator location history localStorage sessionStorage fetch console setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame queueMicrotask URL URLSearchParams Blob File FileReader Image Audio AudioContext AudioWorkletNode MediaStream MediaRecorder ' +
  'Notification Event HashChangeEvent MutationObserver IntersectionObserver ResizeObserver matchMedia getComputedStyle atob btoa crypto performance Uint8Array Float32Array Int16Array Uint16Array structuredClone alert confirm prompt Element Node NodeFilter HTMLElement DocumentFragment ' +
  'encodeURIComponent decodeURIComponent encodeURI decodeURI escape unescape TextEncoder TextDecoder AbortController screen innerWidth innerHeight scrollTo SpeechRecognition webkitSpeechRecognition webkitAudioContext Intl PalSSO PalAnalytics ' +
  'new typeof instanceof delete void in of await async yield return if else for while do switch case break continue default try catch finally throw function class const let var import export from as static get set extends super with debugger').split(' '));
function lex(src) { // → [{t:'id'|'p', v}] (문자열·주석·정규식·숫자는 건너뜀, 템플릿의 ${} 안은 코드로 처리)
  const out = []; let i = 0; const n = src.length; const stack = []; // 템플릿 중첩 중괄호 깊이
  const prevSig = () => out[out.length - 1];
  const regexOk = () => { const p = prevSig(); if (!p) return true; if (p.t === 'id') return /^(return|typeof|case|in|of|delete|void|throw|new|else|do|yield|await)$/.test(p.v); return !/^[)\]}]$/.test(p.v) && !p.num; };
  const tpl = () => { // 템플릿 본문 읽기: ${ 를 만나면 코드 모드로 돌아가요
    while (i < n) { const c = src[i]; if (c === '\\') { i += 2; continue; } if (c === '`') { i++; return; } if (c === '$' && src[i + 1] === '{') { i += 2; stack.push(1); return 'code'; } i++; } };
  while (i < n) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
    if (c === '"' || c === "'") { i++; while (i < n && src[i] !== c) { if (src[i] === '\\') i++; i++; } i++; out.push({ t: 'p', v: 'STR', num: true }); continue; }
    if (c === '`') { i++; const r = tpl(); out.push({ t: 'p', v: 'STR', num: true }); if (r === 'code') out.push({ t: 'p', v: '(' }); continue; }
    if (c === '}' && stack.length && stack[stack.length - 1] === 1) { stack.pop(); out.push({ t: 'p', v: ')' }); const r = tpl(); if (r === 'code') out.push({ t: 'p', v: '(' }); continue; }
    if (c === '{' && stack.length) { stack[stack.length - 1]++; out.push({ t: 'p', v: c }); i++; continue; }
    if (c === '}' && stack.length) { stack[stack.length - 1]--; out.push({ t: 'p', v: c }); i++; continue; }
    if (c === '/' && regexOk()) { i++; let cls = false; while (i < n && (src[i] !== '/' || cls)) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; } i++; while (/[a-z]/i.test(src[i] || '')) i++; out.push({ t: 'p', v: 'RE', num: true }); continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) { while (/[0-9a-zA-Z_.]/.test(src[i] || '')) i++; out.push({ t: 'p', v: 'NUM', num: true }); continue; }
    if (/[A-Za-z_$\u00A0-\uFFFF]/.test(c)) { let j = i; while (j < n && /[A-Za-z0-9_$\u00A0-\uFFFF]/.test(src[j])) j++; out.push({ t: 'id', v: src.slice(i, j) }); i = j; continue; }
    if (src.startsWith('...', i)) { out.push({ t: 'p', v: '...' }); i += 3; continue; }
    if (src.startsWith('=>', i)) { out.push({ t: 'p', v: '=>' }); i += 2; continue; }
    out.push({ t: 'p', v: c }); i++;
  }
  return out;
}
function undefinedNames(src) {
  const T = lex(src), decl = new Set();
  const closeOf = (k) => { const open = T[k].v, close = { '(': ')', '{': '}', '[': ']' }[open]; let d = 0; for (let j = k; j < T.length; j++) { if (T[j].v === open) d++; else if (T[j].v === close) { d--; if (!d) return j; } } return T.length - 1; };
  const idsIn = (a, b) => { for (let j = a; j <= b; j++) if (T[j].t === 'id') decl.add(T[j].v); };
  for (let k = 0; k < T.length; k++) {
    const t = T[k];
    if (t.t === 'id' && /^(const|let|var)$/.test(t.v)) { // a = 1, { b, c } = x, d;  (최상위 쉼표로 구분된 선언들)
      let j = k + 1;
      for (;;) {
        if (!T[j]) break;
        if (T[j].v === '{' || T[j].v === '[') { const e = closeOf(j); idsIn(j, e); j = e + 1; } else if (T[j].t === 'id') { decl.add(T[j].v); j++; } else break;
        if (T[j] && T[j].v === '=') { j++; let d = 0; while (T[j]) { const v = T[j].v; if (/^[({[]$/.test(v)) d++; else if (/^[)}\]]$/.test(v)) { if (!d) break; d--; } else if (!d && (v === ',' || v === ';')) break; j++; } }
        if (T[j] && T[j].v === ',') { j++; continue; } break;
      }
    }
    if (t.t === 'id' && (t.v === 'function' || t.v === 'class')) { let j = k + 1; if (T[j] && T[j].v === '*') j++; if (T[j] && T[j].t === 'id') decl.add(T[j].v); if (t.v === 'function') { while (T[j] && T[j].v !== '(') j++; if (T[j]) idsIn(j, closeOf(j)); } }
    if (t.t === 'id' && t.v === 'catch' && T[k + 1] && T[k + 1].v === '(') idsIn(k + 1, closeOf(k + 1));
    if (t.t === 'id' && T[k + 1] && T[k + 1].v === '=>') decl.add(t.v);
    if (t.v === ')' && T[k + 1] && T[k + 1].v === '=>') { let d = 0, j = k; for (; j >= 0; j--) { if (T[j].v === ')') d++; else if (T[j].v === '(') { d--; if (!d) break; } } if (j >= 0) idsIn(j, k); }
    if (t.t === 'id' && t.v === 'import') { let j = k + 1; while (T[j] && T[j].v !== 'STR') { if (T[j].t === 'id') decl.add(T[j].v); j++; } }
    // 클래스 메서드 이름 · 객체 메서드 (이름(…) {…}) 은 호출이 아니라 선언일 수 있어 점검에서 제외하려고 별도 수집
    if (t.t === 'id' && T[k + 1] && T[k + 1].v === '(' && (!T[k - 1] || /^[{},;]$/.test(T[k - 1].v) || /^(async|static|get|set)$/.test(T[k - 1].v))) { const e = closeOf(k + 1); if (T[e + 1] && T[e + 1].v === '{') idsIn(k + 1, e); } // 메서드 정의의 매개변수
  }
  const skip = new Set(); // export { a, b } from './x.js' 는 이름을 만드는 것이 아니라 그대로 내보내기
  for (let k = 0; k < T.length; k++) if (T[k].v === 'export' && T[k + 1] && T[k + 1].v === '{') { const e = closeOf(k + 1); if (T[e + 1] && T[e + 1].v === 'from') for (let j = k + 2; j < e; j++) skip.add(j); }
  const bad = new Set();
  for (let k = 0; k < T.length; k++) {
    const t = T[k]; if (t.t !== 'id' || skip.has(k)) continue; const prev = T[k - 1], next = T[k + 1];
    if (prev && prev.v === '.') continue;                                            // 객체의 속성
    if (next && next.v === ':' && prev && /^[{,]$/.test(prev.v)) continue;           // 객체 키
    if (next && next.v === '(' && prev && /^[{},;]$/.test(prev.v)) { const e = closeOf(k + 1); if (T[e + 1] && T[e + 1].v === '{') continue; } // 메서드 정의
    if (prev && /^(get|set|static|async)$/.test(prev.v) && next && next.v === '(') continue;
    if (decl.has(t.v) || GLOBALS.has(t.v)) continue;
    bad.add(t.v);
  }
  return Array.from(bad);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ptchk-'));
function exportsOf(code) {
  const ex = new Set();
  for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z0-9_$]+)/g)) ex.add(m[1]);
  for (const m of code.matchAll(/export\s*\{([^}]*)\}/g)) m[1].split(',').forEach((x) => { const n = x.trim().split(/\s+as\s+/).pop(); if (n) ex.add(n); });
  return ex;
}
for (const f of files) {
  const t = path.join(tmp, f.replace(/\.js$/, '.mjs')); fs.writeFileSync(t, src[f]);
  try { execFileSync(process.execPath, ['--check', t], { stdio: 'pipe' }); } catch (e) { bad++; console.error('문법 오류 ' + f + '\n' + String(e.stderr || e.message).split('\n').slice(0, 6).join('\n')); }
  if (!f.startsWith('sw.')) for (const name of undefinedNames(src[f])) { bad++; console.error(`${f}: 정의되지 않은 이름 → ${name}  (import 를 빠뜨렸는지 확인하세요)`); }
  for (const m of src[f].matchAll(/import\s*\{([^}]*)\}\s*from\s*'\.\/([a-z-]+\.js)'/g)) {
    const target = m[2]; if (!src[target]) { bad++; console.error(`${f}: 없는 파일 ${target}`); continue; }
    const ex = exportsOf(src[target]);
    for (const raw of m[1].split(',')) { const name = raw.trim().split(/\s+as\s+/)[0].trim(); if (name && !ex.has(name)) { bad++; console.error(`${f}: './${target}' 에 export 가 없는 이름 → ${name}`); } }
  }
  for (const m of src[f].matchAll(/import\s*\{([^}]*)\}\s*from\s*'[^']+'/g)) for (const raw of m[1].split(',')) { const n = raw.trim().split(/\s+as\s+/).pop().trim(); if (!n) continue; const uses = (src[f].match(new RegExp('\\b' + n.replace('$', '\\$') + '\\b', 'g')) || []).length; if (uses < 2) { warn++; console.warn(`${f}: 쓰지 않는 import → ${n}`); } }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `PurpleTalk 모듈 점검 실패 (${bad}건)` : `PurpleTalk 모듈 점검 통과 (파일 ${files.length}개, 경고 ${warn}개)`); process.exit(bad ? 1 : 0);
