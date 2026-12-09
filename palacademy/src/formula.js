// 표 계산식: =SUM(A1:B3) 처럼 엑셀과 같은 식을 계산해요.
// 지원: + - * / ^ & % 비교(= <> < > <= >=), 셀·범위 참조($ 고정), 함수 SUM AVERAGE MIN MAX COUNT COUNTA IF AND OR NOT ROUND ROUNDUP ROUNDDOWN ABS INT MOD SQRT POWER LEN LEFT RIGHT MID CONCAT CONCATENATE UPPER LOWER TRIM IFERROR SUMIF COUNTIF AVERAGEIF RANK MEDIAN PRODUCT TODAY
export const colName = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
export const colIndex = (s) => [...s.toUpperCase()].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
export const refName = (r, c) => colName(c) + (r + 1);
export const parseRef = (s) => { const m = /^\$?([A-Za-z]{1,3})\$?(\d{1,6})$/.exec(String(s).trim()); return m ? { r: Number(m[2]) - 1, c: colIndex(m[1]) } : null; };
export const isNum = (v) => typeof v === 'number' && isFinite(v);
export const numLike = (s) => /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(String(s).trim());

class FErr { constructor(c) { this.code = c; } toString() { return this.code; } }
const E = (c) => new FErr(c);
export const isErr = (v) => v instanceof FErr;

const REF_RE = /(\$?)([A-Za-z]{1,3})(\$?)(\d{1,6})(?![\w(])/g;
/** 식 안의 참조를 바꾸기 (복사 · 행/열 끼우기) — fn(r, c, absR, absC) → [r, c] | null(#REF!) */
export function mapRefs(f, fn) {
  if (!f || f[0] !== '=') return f;
  let out = '', inStr = false, buf = '';
  const flush = () => { out += buf.replace(REF_RE, (m, d1, col, d2, row, off, all) => { const prev = all[off - 1]; if (prev && /[A-Za-z_]/.test(prev)) return m; const r = Number(row) - 1, c = colIndex(col); const nx = fn(r, c, !!d2, !!d1); if (!nx) return '#REF!'; if (nx[0] < 0 || nx[1] < 0) return '#REF!'; return d1 + colName(nx[1]) + d2 + (nx[0] + 1); }); buf = ''; };
  for (const ch of f) { if (ch === '"') { if (!inStr) { flush(); inStr = true; out += ch; } else { inStr = false; out += ch; } continue; } if (inStr) out += ch; else buf += ch; }
  flush(); return out;
}
export const shiftFormula = (f, dr, dc) => mapRefs(f, (r, c, aR, aC) => [aR ? r : r + dr, aC ? c : c + dc]);

/* ---------- 토큰 · 구문 ---------- */
function tokenize(s) {
  const t = []; let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '"') { let j = i + 1, v = ''; while (j < s.length) { if (s[j] === '"') { if (s[j + 1] === '"') { v += '"'; j += 2; continue; } break; } v += s[j++]; } t.push({ k: 'str', v }); i = j + 1; continue; }
    const num = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i.exec(s.slice(i)); if (num && !/^[A-Za-z]/.test(s.slice(i))) { t.push({ k: 'num', v: Number(num[0]) }); i += num[0].length; continue; }
    const rng = /^\$?[A-Za-z]{1,3}\$?\d{1,6}:\$?[A-Za-z]{1,3}\$?\d{1,6}/.exec(s.slice(i)); if (rng) { t.push({ k: 'range', v: rng[0] }); i += rng[0].length; continue; }
    const id = /^[A-Za-z_][A-Za-z0-9_.]*\$?\d*/.exec(s.slice(i)) || /^\$[A-Za-z]{1,3}\$?\d{1,6}/.exec(s.slice(i));
    if (id) { const w = id[0]; if (parseRef(w)) t.push({ k: 'ref', v: w }); else t.push({ k: 'id', v: w.toUpperCase() }); i += w.length; continue; }
    if (s.startsWith('#REF!', i)) { t.push({ k: 'err', v: '#REF!' }); i += 5; continue; }
    const op2 = s.slice(i, i + 2); if (['<=', '>=', '<>'].includes(op2)) { t.push({ k: 'op', v: op2 }); i += 2; continue; }
    if ('+-*/^&%=<>(),:;'.includes(ch)) { t.push({ k: 'op', v: ch === ';' ? ',' : ch }); i++; continue; }
    throw E('#NAME?');
  }
  return t;
}
function parse(tokens) {
  let p = 0; const peek = () => tokens[p], eat = (v) => { const t = tokens[p]; if (!t || (v && t.v !== v)) throw E('#VALUE!'); p++; return t; };
  const bin = (next, ops) => () => { let l = next(); while (peek() && peek().k === 'op' && ops.includes(peek().v)) { const o = eat().v; l = { t: 'bin', o, l, r: next() }; } return l; };
  const primary = () => {
    const t = peek(); if (!t) throw E('#VALUE!');
    if (t.k === 'num') { p++; return { t: 'num', v: t.v }; }
    if (t.k === 'str') { p++; return { t: 'str', v: t.v }; }
    if (t.k === 'err') { p++; return { t: 'err', v: t.v }; }
    if (t.k === 'ref') { p++; return { t: 'ref', v: parseRef(t.v) }; }
    if (t.k === 'range') { p++; const [a, b] = t.v.split(':').map(parseRef); return { t: 'range', a, b }; }
    if (t.k === 'id') {
      p++;
      if (t.v === 'TRUE' || t.v === 'FALSE') return { t: 'bool', v: t.v === 'TRUE' };
      if (peek() && peek().v === '(') { eat('('); const args = []; if (peek() && peek().v !== ')') { do { args.push(peek() && (peek().v === ',' || peek().v === ')') ? { t: 'empty' } : expr()); } while (peek() && peek().v === ',' && eat(',')); } eat(')'); return { t: 'fn', n: t.v, args }; }
      throw E('#NAME?');
    }
    if (t.v === '(') { eat('('); const e = expr(); eat(')'); return e; }
    if (t.v === '-' || t.v === '+') { p++; const e = unary(); return t.v === '-' ? { t: 'neg', e } : e; }
    throw E('#VALUE!');
  };
  const postfix = () => { let e = primary(); while (peek() && peek().v === '%') { p++; e = { t: 'bin', o: '/', l: e, r: { t: 'num', v: 100 } }; } return e; };
  const unary = () => { const t = peek(); if (t && t.k === 'op' && (t.v === '-' || t.v === '+')) { p++; const e = unary(); return t.v === '-' ? { t: 'neg', e } : e; } return postfix(); };
  const power = bin(unary, ['^']); const term = bin(power, ['*', '/']); const add = bin(term, ['+', '-']); const cat = bin(add, ['&']); const cmp = bin(cat, ['=', '<>', '<', '>', '<=', '>=']);
  const expr = cmp;
  const e = expr(); if (p < tokens.length) throw E('#VALUE!'); return e;
}

/* ---------- 계산 ---------- */
const toNum = (v) => { if (isErr(v)) throw v; if (v === '' || v == null) return 0; if (typeof v === 'boolean') return v ? 1 : 0; if (isNum(v)) return v; if (numLike(v)) return Number(v); throw E('#VALUE!'); };
const toStr = (v) => { if (isErr(v)) throw v; if (v == null) return ''; if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; return isNum(v) ? fmtNum(v) : String(v); };
const toBool = (v) => { if (isErr(v)) throw v; if (typeof v === 'boolean') return v; if (isNum(v)) return v !== 0; if (v === '' || v == null) return false; const s = String(v).toUpperCase(); if (s === 'TRUE') return true; if (s === 'FALSE') return false; throw E('#VALUE!'); };
const flat = (args) => args.flat(Infinity);
const nums = (args) => flat(args).filter((v) => { if (isErr(v)) throw v; return isNum(v); });
function crit(c) {
  const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(String(c)); const op = m[1] || '=', rhs = m[2];
  const n = numLike(rhs) ? Number(rhs) : null;
  return (v) => { const a = isNum(v) ? v : numLike(v) ? Number(v) : null; if (n !== null && a !== null) return op === '=' ? a === n : op === '<>' ? a !== n : op === '<' ? a < n : op === '>' ? a > n : op === '<=' ? a <= n : a >= n; const s = String(v == null ? '' : v).toLowerCase(), r = rhs.toLowerCase(); if (op === '=') return new RegExp('^' + r.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$').test(s); if (op === '<>') return s !== r; return false; };
}
const roundTo = (x, d, mode) => { const f = Math.pow(10, d); const v = x * f; const r = mode === 'up' ? (v < 0 ? -Math.ceil(-v - 1e-9) : Math.ceil(v - 1e-9)) : mode === 'down' ? Math.trunc(v) : Math.sign(v) * Math.round(Math.abs(v) + 1e-9); return r / f; };
const FN = {
  SUM: (a) => nums(a).reduce((s, x) => s + x, 0),
  AVERAGE: (a) => { const n = nums(a); if (!n.length) throw E('#DIV/0!'); return n.reduce((s, x) => s + x, 0) / n.length; },
  MIN: (a) => { const n = nums(a); return n.length ? Math.min(...n) : 0; }, MAX: (a) => { const n = nums(a); return n.length ? Math.max(...n) : 0; },
  COUNT: (a) => flat(a).filter(isNum).length, COUNTA: (a) => flat(a).filter((v) => v !== '' && v != null).length,
  MEDIAN: (a) => { const n = nums(a).sort((x, y) => x - y); if (!n.length) throw E('#NUM!'); const h = n.length >> 1; return n.length % 2 ? n[h] : (n[h - 1] + n[h]) / 2; },
  PRODUCT: (a) => nums(a).reduce((s, x) => s * x, 1),
  ROUND: ([x, d]) => roundTo(toNum(x), toNum(d || 0)), ROUNDUP: ([x, d]) => roundTo(toNum(x), toNum(d || 0), 'up'), ROUNDDOWN: ([x, d]) => roundTo(toNum(x), toNum(d || 0), 'down'),
  ABS: ([x]) => Math.abs(toNum(x)), INT: ([x]) => Math.floor(toNum(x)), MOD: ([x, y]) => { const b = toNum(y); if (!b) throw E('#DIV/0!'); const a = toNum(x); return a - b * Math.floor(a / b); },
  SQRT: ([x]) => { const v = toNum(x); if (v < 0) throw E('#NUM!'); return Math.sqrt(v); }, POWER: ([x, y]) => Math.pow(toNum(x), toNum(y)),
  LEN: ([s]) => toStr(s).length, LEFT: ([s, n]) => toStr(s).slice(0, n === undefined ? 1 : toNum(n)), RIGHT: ([s, n]) => { const t = toStr(s), k = n === undefined ? 1 : toNum(n); return k ? t.slice(-k) : ''; },
  MID: ([s, a, n]) => toStr(s).substr(toNum(a) - 1, toNum(n)), UPPER: ([s]) => toStr(s).toUpperCase(), LOWER: ([s]) => toStr(s).toLowerCase(), TRIM: ([s]) => toStr(s).trim().replace(/\s+/g, ' '),
  CONCAT: (a) => flat(a).map(toStr).join(''), CONCATENATE: (a) => flat(a).map(toStr).join(''),
  AND: (a) => flat(a).every(toBool), OR: (a) => flat(a).some(toBool), NOT: ([x]) => !toBool(x),
  SUMIF: ([rng, c, sr]) => { const r = flat([rng]), s = sr ? flat([sr]) : r, f = crit(c); return r.reduce((t, v, i) => t + (f(v) && isNum(s[i]) ? s[i] : 0), 0); },
  COUNTIF: ([rng, c]) => { const f = crit(c); return flat([rng]).filter(f).length; },
  AVERAGEIF: ([rng, c, sr]) => { const r = flat([rng]), s = sr ? flat([sr]) : r, f = crit(c); const v = r.map((x, i) => (f(x) && isNum(s[i]) ? s[i] : null)).filter((x) => x !== null); if (!v.length) throw E('#DIV/0!'); return v.reduce((a, b) => a + b, 0) / v.length; },
  RANK: ([x, rng, ord]) => { const v = toNum(x), n = nums([rng]); if (!n.includes(v)) throw E('#N/A'); return 1 + n.filter((y) => (ord && toNum(ord) ? y < v : y > v)).length; },
  TODAY: () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
};
const LAZY = {
  IF: (args, ev) => { const c = toBool(ev(args[0])); const pick = c ? args[1] : args[2]; return pick === undefined ? c : pick.t === 'empty' ? 0 : ev(pick); },
  IFERROR: (args, ev) => { try { const v = ev(args[0]); if (isErr(v)) return ev(args[1]); return v; } catch (e) { if (isErr(e)) return ev(args[1]); throw e; } },
};
export const FUNCS = Object.keys(FN).concat(Object.keys(LAZY)).sort();

export function fmtNum(v) { if (!isFinite(v)) return '#NUM!'; if (Number.isInteger(v)) return String(v); return String(Number(v.toPrecision(12))); }

/** 시트 전체 계산 → getter(r,c) */
export function makeCalc(cells) {
  const cache = new Map(), busy = new Set(), parsed = new Map();
  const raw = (r, c) => { const x = cells[r + ',' + c]; return x ? x.v : ''; };
  const value = (r, c) => {
    const k = r + ',' + c; if (cache.has(k)) return cache.get(k);
    const v0 = raw(r, c); let v;
    if (typeof v0 === 'string' && v0[0] === '=' && v0.length > 1) {
      if (busy.has(k)) return E('#CIRC!');
      busy.add(k);
      try { let ast = parsed.get(v0); if (!ast) { ast = parse(tokenize(v0.slice(1))); parsed.set(v0, ast); } v = ev(ast); if (Array.isArray(v)) v = v.flat(Infinity)[0]; if (v === undefined || v === null) v = 0; if (isNum(v) && !isFinite(v)) v = E('#NUM!'); }
      catch (e) { v = isErr(e) ? e : E('#VALUE!'); }
      busy.delete(k);
    } else v = v0 === '' || v0 == null ? '' : numLike(v0) ? Number(v0) : v0;
    cache.set(k, v); return v;
  };
  const ev = (n) => {
    switch (n.t) {
      case 'num': case 'str': case 'bool': return n.v;
      case 'err': throw E(n.v);
      case 'empty': return '';
      case 'ref': { const v = value(n.v.r, n.v.c); if (isErr(v)) throw v; return v; }
      case 'range': { const r0 = Math.min(n.a.r, n.b.r), r1 = Math.max(n.a.r, n.b.r), c0 = Math.min(n.a.c, n.b.c), c1 = Math.max(n.a.c, n.b.c); if ((r1 - r0 + 1) * (c1 - c0 + 1) > 200000) throw E('#REF!'); const out = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push(value(r, c)); return out; }
      case 'neg': return -toNum(ev(n.e));
      case 'fn': {
        if (LAZY[n.n]) return LAZY[n.n](n.args, ev);
        const f = FN[n.n]; if (!f) throw E('#NAME?');
        return f(n.args.map((a) => (a.t === 'range' ? ev(a) : ev(a))));
      }
      case 'bin': {
        const a = ev(n.l), b = ev(n.r);
        switch (n.o) {
          case '+': return toNum(a) + toNum(b); case '-': return toNum(a) - toNum(b); case '*': return toNum(a) * toNum(b);
          case '/': { const d = toNum(b); if (!d) throw E('#DIV/0!'); return toNum(a) / d; }
          case '^': return Math.pow(toNum(a), toNum(b)); case '&': return toStr(a) + toStr(b);
          default: { const x = isNum(a) || numLike(a) ? toNum(a) : String(a).toLowerCase(), y = isNum(b) || numLike(b) ? toNum(b) : String(b).toLowerCase(); return n.o === '=' ? x === y : n.o === '<>' ? x !== y : n.o === '<' ? x < y : n.o === '>' ? x > y : n.o === '<=' ? x <= y : x >= y; }
        }
      }
    }
    throw E('#VALUE!');
  };
  return value;
}
/** 화면에 보일 글자 */
export function display(v, s) {
  if (isErr(v)) return v.code;
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (isNum(v)) {
    const f = s && s.fmt;
    if (f === 'comma') return v.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
    if (f === 'won') return '₩' + Math.round(v).toLocaleString('ko-KR');
    if (f === 'pct') return fmtNum(Math.round(v * 10000) / 100) + '%';
    if (s && s.dec !== undefined) return v.toFixed(s.dec);
    return fmtNum(v);
  }
  return String(v);
}
