// PAL PurpleTalk — 공통 설정
export const BASE = '/purpletalk/';
export const VERSION = '3.0.0';
export const BUILD = '20261201b';
export const DB_URL = 'https://pal-inte-db-default-rtdb.asia-southeast1.firebasedatabase.app';

// 요금제별 한도 (화면 안내용 + 기능 제한. 데이터 크기 상한은 Firebase 규칙이 따로 지켜요)
export const LIMITS = {
  free: { spaces: 3, groups: 5, open: 2, fileKB: 400, imgPx: 1280, members: 50, callVoice: 6, callVideo: 4 },
  plus: { spaces: 20, groups: 30, open: 10, fileKB: 1000, imgPx: 1600, members: 300, callVoice: 8, callVideo: 6 }
};
export const EMOJIS = ['👍', '❤️', '😂', '🎉', '😮', '😢', '🙏', '🔥'];
export const EMOJI_PICK = '😀 😁 😂 🤣 😊 😍 😘 😎 🤔 😅 😭 😡 😴 🥳 🤗 🙄 👍 👎 👏 🙌 🙏 💪 ✌️ 👌 ❤️ 💜 💛 💙 🔥 ✨ 🎉 🎂 📚 ✏️ ⭐ ✅ ❌ ❓ ❗ 💬 📞 🎵 🍀 🌈 ☀️ 🌙'.split(' ');
export const DEFAULT_BADWORDS = ['씨발', '시발', '병신', '개새', '좆', '존나', '지랄', 'ㅅㅂ', 'ㅂㅅ', '닥쳐', '꺼져', '디져', '멍청이'];
export const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

// 화면 모드: m.* 주소(모바일 전용)이거나 ?view=m 이거나 좁은 화면이면 모바일 배치
export function viewMode() {
  const h = location.hostname, q = new URLSearchParams(location.search).get('view');
  const onM = /^m\./.test(h) || h === 'mpalhomepage.vercel.app';
  const forced = q === 'm' ? 'm' : q === 'pc' ? 'pc' : onM ? 'm' : '';
  const narrow = matchMedia('(max-width: 820px)').matches;
  return { forced, onM, mobile: forced ? forced === 'm' : narrow };
}
