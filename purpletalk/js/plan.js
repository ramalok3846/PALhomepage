// PAL PurpleTalk — 요금제 인정 규칙 (소개 페이지 · 앱 · 관리자가 같이 써요. Firebase 를 불러오지 않아요)
//  요금제의 혜택(perks) 문구 중 **한 줄에 「PurpleTalk」 과 「혜택」 두 단어가 모두** 들어 있어야 PurpleTalk 포함 요금제로 인정해요.
//  인정되지 않는 요금제는 PurpleTalk 화면에서 숨겨지고, 그 요금제를 가진 회원도 PurpleTalk 한도가 늘지 않아요.
const lines = (p) => (!p ? [] : Array.isArray(p.perks) ? p.perks : Object.values(p.perks || {})).map((x) => String(x));
export const isPurpleTalkPlan = (p) => lines(p).some((l) => /purpletalk/i.test(l) && l.includes('혜택'));
/** 판매 중(visible !== false)이면서 인정되는 요금제 id 목록 (표시 순서대로) */
export const purpleTalkPlans = (pl) => Object.keys(pl || {}).filter((k) => pl[k] && pl[k].visible !== false && isPurpleTalkPlan(pl[k])).sort((a, b) => (pl[a].order || 0) - (pl[b].order || 0));
