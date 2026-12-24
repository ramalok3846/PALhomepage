// 기존 주소(www.ramalok.kr/paldrive · /palmail) → 서비스 서브도메인 이동 설정. 저장: paldrive/redirects (관리 화면: PAL Drive 관리 → 주소 이동)
const SERVICES = ['drive', 'mail'];
const MODES = ['auto', 'on', 'off'];
const HOSTS = ['www', 'apex', 'm'];
const PAGES = { drive: ['home', 'share', 'admin'], mail: ['home'] };
const flags = (keys, v, def) => Object.fromEntries(keys.map((k) => [k, v && v[k] !== undefined ? !(v[k] === false || v[k] === 'false') : def(k)]));

function normalize(raw) {
  return Object.fromEntries(SERVICES.map((s) => {
    const o = (raw && raw[s]) || {};
    return [s, {
      mode: MODES.includes(o.mode) ? o.mode : 'auto',
      from: flags(HOSTS, o.from, () => true),
      pages: flags(PAGES[s], o.pages, (k) => k !== 'admin'),
      keepQuery: !(o.keepQuery === false || o.keepQuery === 'false'),
      keepHash: !(o.keepHash === false || o.keepHash === 'false'),
    }];
  }));
}

module.exports = { normalize, SERVICES, MODES, HOSTS, PAGES };
