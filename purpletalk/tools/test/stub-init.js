import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
export const app = initializeApp({ apiKey: 'fake', projectId: 'demo-pt', authDomain: 'localhost', databaseURL: 'http://127.0.0.1:9199/?ns=demo-pt-default-rtdb' });
const auth = getAuth(app); connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
const who = (window.__TEST_USER__ || JSON.parse(localStorage.getItem('test_user') || 'null'));
window.palAuth = { reauthenticateWithPassword: async (pw) => { await signInWithEmailAndPassword(auth, auth.currentUser.email, pw); }, reauthenticateWithGoogle: async () => { throw Object.assign(new Error('no google in test'), { code: 'auth/popup-closed-by-user' }); }, currentUser: () => auth.currentUser, onAuthStateChanged: (cb) => onAuthStateChanged(auth, cb), getIdToken: (f) => auth.currentUser.getIdToken(!!f), signOut: () => auth.signOut() };
(async () => {
  if (who) {
    try { await signInWithEmailAndPassword(auth, who.email, 'pw123456'); }
    catch (e) { const c = await createUserWithEmailAndPassword(auth, who.email, 'pw123456'); await updateProfile(c.user, { displayName: who.name }); await auth.currentUser.reload(); }
  }
  window.dispatchEvent(new Event('pal-firebase-ready'));
})();
