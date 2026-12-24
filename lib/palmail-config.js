// PAL Mail 운영 설정 — 저장: palmail/config (PAL Drive 관리 화면의 "PAL Mail" 탭). 동의 버전은 약관(palmail/terms.html)을 바꾸면 함께 올려요.
const TERMS_VERSION = '2026-12-25';
const DEFAULTS = { external: true, intDay: 50, extDay: 10, extTotal: 90, inDay: 100, to: 10 };
const BOUNDS = { intDay: [1, 1000], extDay: [0, 500], extTotal: [0, 50000], inDay: [1, 2000], to: [1, 20] };

function normalize(raw, env) {
  const o = raw || {}, base = { ...DEFAULTS, extTotal: Number(env && env.PALMAIL_EXTERNAL_DAILY) || DEFAULTS.extTotal };
  const out = { external: !(o.external === false || o.external === 'false') };
  for (const [k, [lo, hi]] of Object.entries(BOUNDS)) { const n = Number(o[k]); out[k] = o[k] !== '' && o[k] !== null && Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : base[k]; }
  return out;
}

module.exports = { TERMS_VERSION, DEFAULTS, BOUNDS, normalize };
