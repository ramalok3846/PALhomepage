'use strict';
// 안내방송 대본 템플릿. 플레이어(브라우저)와 음성 팩 생성기(Node)가 같은 문장을 쓰도록 한 곳에 둡니다.
(function (root) {
  const sp = k => k.replace(/\(.*\)/, '');
  const TYPE_EN = { '무궁화호': 'Mugunghwa', '새마을호': 'Saemaeul', '누리로': 'Nuriro', 'ITX-새마을': 'ITX-Saemaeul', 'ITX-마음': 'ITX-Maum', 'ITX-청춘': 'ITX-Cheongchun' };
  const TYPE_ZH = { '무궁화호': '无穷花号', '새마을호': '新村号', '누리로': 'Nuriro号', 'ITX-새마을': 'ITX-新村号', 'ITX-마음': 'ITX-Maum号', 'ITX-청춘': 'ITX-青春号' };
  const TYPE_JA = { '무궁화호': 'ムグンファ号', '새마을호': 'セマウル号', '누리로': 'ヌリロ号', 'ITX-새마을': 'ITXセマウル号', 'ITX-마음': 'ITXマウム号', 'ITX-청춘': 'ITX青春号' };
  // 테마·관광열차: line = 이 열차 화면을 볼 때 빌려 쓰는 일반열차 시간표 노선
  const THEMES = [
    { type: '서해금빛열차', line: '장항선', en: 'West Gold', zh: '西海金光列车', ja: '西海金光列車' },
    { type: '정선아리랑열차', line: '태백선', en: 'Jeongseon Arirang', zh: '旌善阿里郎列车', ja: '旌善アリラン列車' },
    { type: '남도해양열차', line: '경전선', en: 'South Coast', zh: '南道海洋列车', ja: '南道海洋列車' },
    { type: '백두대간협곡열차', line: '영동선', en: 'Baekdudaegan Canyon', zh: '白头大干峡谷列车', ja: '白頭大幹峡谷列車' },
    { type: '동해산타열차', line: '영동선', en: 'East Sea Santa Village', zh: '东海圣诞老人列车', ja: '東海サンタ列車' },
    { type: '국악와인열차', line: '경부선', en: 'Gugak Wine', zh: '国乐红酒列车', ja: '国楽ワイン列車' },
    { type: '팔도장터열차', line: '경부선', en: 'Traditional Market', zh: '八道集市列车', ja: '八道市場列車' },
    { type: '에코레일', line: '경부선', en: 'Eco Rail', zh: '生态铁路列车', ja: 'エコレール' },
    { type: '교육열차', line: '경부선', en: 'Education', zh: '教育列车', ja: '教育列車' }
  ];
  THEMES.forEach(t => { TYPE_EN[t.type] = t.en; TYPE_ZH[t.type] = t.zh; TYPE_JA[t.type] = t.ja; });
  const ro = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; if (c < 0 || c > 11171) return '로'; const f = c % 28; return f && f !== 8 ? '으로' : '로'; };   // ~로 / ~으로
  // 한글 → 가타카나 음차(일본어 역명 자료가 없는 역에만 사용하는 근사 표기)
  const CHO = ['k','kk','n','t','tt','r','m','p','pp','s','ss','','ch','jj','ch','k','t','p','h'];
  const JUNG = ['a','e','ya','ye','o','e','yo','ye','o','wa','we','we','yo','u','wo','we','wi','yu','u','ui','i'];
  const JONG = ['','k','k','k','n','n','n','t','l','k','m','l','l','l','p','l','m','p','p','t','t','ng','t','t','k','t','p','t'];
  const KANA = { a:'ア',i:'イ',u:'ウ',e:'エ',o:'オ', ka:'カ',ki:'キ',ku:'ク',ke:'ケ',ko:'コ', ga:'ガ',gi:'ギ',gu:'グ',ge:'ゲ',go:'ゴ', na:'ナ',ni:'ニ',nu:'ヌ',ne:'ネ',no:'ノ', ta:'タ',ti:'ティ',tu:'トゥ',te:'テ',to:'ト', da:'ダ',di:'ディ',du:'ドゥ',de:'デ',do:'ド', ra:'ラ',ri:'リ',ru:'ル',re:'レ',ro:'ロ', ma:'マ',mi:'ミ',mu:'ム',me:'メ',mo:'モ', pa:'パ',pi:'ピ',pu:'プ',pe:'ペ',po:'ポ', ba:'バ',bi:'ビ',bu:'ブ',be:'ベ',bo:'ボ', sa:'サ',si:'シ',su:'ス',se:'セ',so:'ソ', cha:'チャ',chi:'チ',chu:'チュ',che:'チェ',cho:'チョ', ja:'ジャ',ji:'ジ',ju:'ジュ',je:'ジェ',jo:'ジョ', ha:'ハ',hi:'ヒ',hu:'フ',he:'ヘ',ho:'ホ' };
  function kana(cons, vow, first) {
    let c = cons; if (!first) { if (c === 'k') c = 'g'; else if (c === 't') c = 'd'; else if (c === 'p') c = 'b'; else if (c === 'ch') c = 'j'; }
    c = c.replace('kk', 'k').replace('tt', 't').replace('pp', 'p').replace('ss', 's').replace('jj', 'ch');
    const y = vow.startsWith('y') ? vow.slice(1) : null, w = vow.startsWith('w') ? vow.slice(1) : null;
    if (c === '') { if (vow.startsWith('y')) return { a: 'ヤ', u: 'ユ', o: 'ヨ', e: 'イェ' }[y]; if (vow === 'ui') return 'ウィ'; if (w) return { a: 'ワ', e: 'ウェ', i: 'ウィ', o: 'ウォ' }[w]; return KANA[vow]; }
    if (y) return (KANA[c + 'i'] || KANA[c + 'a'] || '') .charAt(0) + ({ a: 'ャ', u: 'ュ', o: 'ョ', e: 'ェ' }[y] || '');
    if (w) return (KANA[c + 'u'] || '') + ({ a: 'ァ', e: 'ェ', i: 'ィ', o: 'ォ' }[w] || '');
    if (vow === 'ui') return KANA[c + 'i'] || '';
    return KANA[c + vow] || KANA[c + 'a'] || '';
  }
  function hangulKana(str) {
    let out = '', first = true;
    for (const ch of sp(str)) {
      const code = ch.charCodeAt(0) - 0xac00; if (code < 0 || code > 11171) { out += ch; continue; }
      const a = Math.floor(code / 588), b = Math.floor((code % 588) / 28), c = code % 28;
      out += kana(CHO[a], JUNG[b], first); first = false;
      const f = JONG[c]; if (f) out += { k: 'ク', n: 'ン', t: 'ッ', l: 'ル', m: 'ム', p: 'プ', ng: 'ン' }[f];
    }
    return out;
  }
  // kind: 'origin' | 'mid' | 'terminal'.  s: 해당 역(한글), dest: 종착역(한글), N: {en(k), zh(k), ja(k)} 역명 변환
  function build(kind, s, dest, N, opt) {
    if (opt && opt.gen) {   // 일반열차(ITX·새마을·무궁화·누리로): 원본 방송은 한국어·영어(중국어·일본어는 설정에서 선택). 한·영 문구는 무궁화호 객실 방송 녹음 기반 재현 영상을 따름
      const S_ = sp(s), E_ = sp(N.en(s)), dK = sp(dest), dE = sp(N.en(dest)), ty = opt.type || '일반', tyE = TYPE_EN[ty] || ty;
      const Z_ = sp(N.zh(s)), J_ = sp(N.ja(s)), dZ = sp(N.zh(dest)), dJ = sp(N.ja(dest)), tyZ = TYPE_ZH[ty] || ty, tyJ = TYPE_JA[ty] || ty;
      if (kind === 'origin') return { ko: `우리 열차는 ${dK}${ro(dK)} 가는 ${ty}${/(열차|레일)$/.test(ty) ? '' : ' 열차'}입니다. 열차가 곧 출발합니다.`, en: `Welcome aboard the ${tyE} train departing for ${dE}. The train will soon be departing.`, zh: `各位旅客，大家好。本次列车是开往${dZ}站的${tyZ}列车。列车即将发车。`, ja: `この列車は${dJ}行きの${tyJ}です。まもなく発車いたします。` };
      if (kind === 'terminal') return { ko: `우리 열차는 잠시 후 마지막 역인 ${S_}역에 도착합니다. 미리 준비하시기 바랍니다. 오늘도 코레일과 함께해 주신 고객 여러분 고맙습니다. 안녕히 가십시오.`, en: `We will soon be arriving at ${E_} station, the final destination of this train. Please make sure you have all your belongings with you when leaving the train.`, zh: `各位旅客，本次列车即将到达终点站${Z_}站。请大家提前做好下车准备。感谢您的乘坐，再见。`, ja: `この列車はまもなく終点の${J_}駅に到着いたします。お降りの準備をお願いいたします。ご利用ありがとうございました。` };
      return { ko: `우리 열차는 잠시 후 ${S_}, ${S_}역에 도착합니다. 미리 준비하시기 바랍니다. 고맙습니다.`, en: `We will soon be arriving at ${E_} station. Please make sure you have all your belongings with you when leaving the train.`, zh: `各位旅客，本次列车即将到达${Z_}站。请提前做好下车准备，谢谢。`, ja: `この列車はまもなく${J_}駅に到着いたします。お降りの準備をお願いいたします。ありがとうございます。` };
    }
    const S_ = sp(s), E_ = sp(N.en(s)), Z_ = sp(N.zh(s)), J_ = sp(N.ja(s)), dE = sp(N.en(dest)), dZ = sp(N.zh(dest)), dJ = sp(N.ja(dest)), dK = sp(dest);
    if (kind === 'origin') return {
      ko: `고객 여러분 안녕하십니까? 우리 열차는 ${dK}역까지 가는 고속열차입니다. 편안한 여행이 되시도록 정성을 다해 모시겠습니다.`,
      en: `Welcome aboard the KTX bound for ${dE}. We will do our best to make your journey as comfortable as possible.`,
      zh: `各位旅客，大家好。本次列车是开往${dZ}站的高速列车。我们将竭诚为您服务，祝您旅途愉快。`,
      ja: `ご乗車ありがとうございます。この列車は${dJ}行きの高速鉄道です。快適な旅をお届けできるよう努めてまいります。` };
    if (kind === 'terminal') return {
      ko: `우리 열차는 잠시 후 마지막 역인 ${S_}역에 도착합니다. 미리 준비하시기 바랍니다. 오늘도 빠르고 편안한 KTX를 이용해 주셔서 감사합니다.`,
      en: `We will soon be arriving at ${E_} Station, the final destination of this train. Please make sure you have all your belongings with you. Thank you for riding KTX.`,
      zh: `各位旅客，本次列车即将到达终点站: ${Z_}站。请大家提前做好下车准备。感谢您乘坐KTX。`,
      ja: `この列車はまもなく終点${J_}駅に到着いたします。お忘れ物のないようご注意ください。ご利用ありがとうございました。` };
    return {
      ko: `우리 열차는 잠시 후 ${S_}역에 도착하겠습니다. 미리 준비하시기 바랍니다. 고맙습니다.`,
      en: `We will soon be arriving at ${E_} Station. Please make sure you have all your belongings with you when leaving the train.`,
      zh: `各位旅客，本次列车即将到达${Z_}站。各位旅客请提前做好下车准备，谢谢。`,
      ja: `この列車はまもなく${J_}駅に到着いたします。お忘れ物のないようご注意ください。ありがとうございました。` };
  }
  const api = { build, sp, hangulKana, TYPE_EN, THEMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KTXTexts = api;
})(typeof window !== 'undefined' ? window : globalThis);
