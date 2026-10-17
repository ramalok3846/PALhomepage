import { onUser, authApi, authErrorMessage } from './firebase.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let mode = params.get('mode') === 'signup' ? 'up' : 'in';
let busy = false;

function nextUrl() {
  const n = params.get('next');
  return n && n.startsWith('/pal-canva/') && !n.startsWith('//') ? n : '/pal-canva/dashboard/';
}
function go() {
  location.replace(nextUrl());
}
function msg(t, ok) {
  const m = $('msg');
  m.textContent = t || '';
  m.className = 'auth-msg' + (ok ? ' ok' : '');
}
function render() {
  const up = mode === 'up';
  $('tabIn').classList.toggle('on', !up);
  $('tabUp').classList.toggle('on', up);
  $('nameWrap').hidden = !up;
  $('ttl').textContent = up ? 'PAL Design 시작하기' : '다시 오신 걸 환영해요';
  $('sub').textContent = up ? '계정을 만들면 디자인이 자동으로 저장돼요.' : '로그인하고 내 디자인을 이어서 만들어요.';
  $('submit').textContent = up ? '회원가입' : '로그인';
  $('pw').autocomplete = up ? 'new-password' : 'current-password';
  $('forgot').style.visibility = up ? 'hidden' : 'visible';
  msg('');
}
$('tabIn').onclick = () => ((mode = 'in'), render());
$('tabUp').onclick = () => ((mode = 'up'), render());

async function run(fn) {
  if (busy) return;
  busy = true;
  $('submit').disabled = true;
  msg('');
  try {
    await fn();
    go();
  } catch (e) {
    console.error(e);
    msg(authErrorMessage(e));
    busy = false;
    $('submit').disabled = false;
  }
}

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const email = $('email').value.trim();
  const pw = $('pw').value;
  if (!email) return msg('이메일을 입력해 주세요.');
  if (!pw) return msg('비밀번호를 입력해 주세요.');
  run(() => (mode === 'up' ? authApi.signUp(email, pw, $('name').value.trim()) : authApi.signIn(email, pw)));
});
$('gBtn').onclick = () => run(() => authApi.google());
$('forgot').onclick = async () => {
  const email = $('email').value.trim();
  if (!email) return msg('위에 이메일을 먼저 입력해 주세요.');
  try {
    await authApi.reset(email);
    msg('비밀번호 재설정 메일을 보냈어요. 메일함을 확인해 주세요.', true);
  } catch (e) {
    msg(authErrorMessage(e));
  }
};

onUser((u) => {
  if (u && !busy) go();
});
render();
