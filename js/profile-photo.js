// 프로필 사진 공용 처리 (내 계정 · 관리자 화면 · 앞으로의 PAL 서비스가 같이 써요)
//
// 프로필 사진의 "원본"은 로그인 계정(Firebase Auth)의 photoURL 하나예요. 그래서 홈·관리자·콘솔·다른 서비스(통합 로그인)에 모두 똑같이 보여요.
//   · Google 로그인: 기본은 Google 프로필 사진(가입할 때 자동으로 들어와요)
//   · 이미지 올리기: 192px 정사각 JPEG 로 줄여 profiles/{uid}/photo 에 저장하고, 주소(/api/avatar?u=uid&v=시각)를 photoURL 로 써요
//   · 이미지 주소: https:// 주소를 그대로 photoURL 로 써요 (주소로 불러와지는 이미지인지 확인해요)
//   · 기본으로: 올린 사진을 지우고 Google 사진(있다면)으로 돌려놔요
// 이름은 같은 방식으로 Auth displayName 하나를 써요 (P.updateDisplayName).

export const MAX_DATA = 38000;

export function resizePhoto(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return reject(new Error('PNG · JPG · WEBP 이미지만 올릴 수 있어요.'));
    if (file.size > 8 * 1024 * 1024) return reject(new Error('8MB 이하 이미지만 올릴 수 있어요.'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const S = 192, c = document.createElement('canvas'); c.width = c.height = S;
      const k = Math.max(S / img.width, S / img.height), w = img.width * k, h = img.height * k;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); x.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
      let q = 0.86, out = c.toDataURL('image/jpeg', q);
      while (out.length > MAX_DATA && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      out.length > MAX_DATA ? reject(new Error('사진을 더 줄이지 못했어요. 다른 사진을 써 주세요.')) : resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지를 읽지 못했어요.')); };
    img.src = url;
  });
}

/** 우리 서버가 내보내는 프로필 사진 주소 (허브 주소 기준이라 어느 서브도메인에서든 같아요) */
export function avatarUrl(uid) {
  const hub = (window.PalSSO && window.PalSSO.hub) || location.origin;
  return `${hub}/api/avatar?u=${encodeURIComponent(uid)}&v=${Date.now()}`;
}
export const isAvatarUrl = (u) => typeof u === 'string' && /\/api\/avatar\?u=/.test(u);
export const googlePhoto = (user) => { const p = (user.providerData || []).find((x) => x.providerId === 'google.com'); return (p && p.photoURL) || ''; };

/** 파일 올리기: dep = { P, db, ref, set } */
export async function uploadPhoto(dep, file) {
  const user = dep.P.currentUser(); if (!user) throw new Error('로그인 상태가 아니에요.');
  const data = await resizePhoto(file);
  await dep.set(dep.ref(dep.db, `profiles/${user.uid}/photo`), data);
  await dep.P.updatePhotoURL(avatarUrl(user.uid));
}

/** 이미지 주소로 정하기 */
export async function useImageUrl(dep, raw) {
  const user = dep.P.currentUser(); if (!user) throw new Error('로그인 상태가 아니에요.');
  const url = String(raw || '').trim();
  if (!/^https:\/\/[^\s]+$/i.test(url) || url.length > 1000) throw new Error('https:// 로 시작하는 이미지 주소를 넣어 주세요.');
  await new Promise((res, rej) => { const i = new Image(); const t = setTimeout(() => rej(new Error('이미지를 불러오지 못했어요. 주소를 확인해 주세요.')), 8000); i.onload = () => { clearTimeout(t); res(); }; i.onerror = () => { clearTimeout(t); rej(new Error('이 주소는 이미지로 불러올 수 없어요.')); }; i.referrerPolicy = 'no-referrer'; i.src = url; });
  await dep.P.updatePhotoURL(url);
  await dep.set(dep.ref(dep.db, `profiles/${user.uid}/photo`), null).catch(() => {}); // 올린 사진은 더 쓰지 않으니 지워요
}

/** 기본으로 되돌리기: 올린 사진을 지우고 Google 사진(있다면)으로 */
export async function resetPhoto(dep) {
  const user = dep.P.currentUser(); if (!user) throw new Error('로그인 상태가 아니에요.');
  await dep.set(dep.ref(dep.db, `profiles/${user.uid}/photo`), null).catch(() => {});
  await dep.P.updatePhotoURL(googlePhoto(user) || '');
}
