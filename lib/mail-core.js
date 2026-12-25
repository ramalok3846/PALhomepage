// 메일 발송 API 의 핵심 로직 (POST /api/mail) — Vercel 함수(api/mail.js)와 Cloudflare Worker 가 같이 써요.
// 관리자(통합 공지 권한)만 쓸 수 있고, 회원이 계정에서 정한 알림 설정(profiles/{uid}/prefs)과
// 소식 메일 동의(users/{uid}/consent), 만 14세 미만 여부(minors/{uid})를 확인해서 받을 사람만 골라 보내요.
//
// 필요한 환경변수 (Vercel · Cloudflare 의 환경변수, 코드에 넣지 않아요)
//   FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY   (다른 API 와 같아요)
//   SENDGRID_API_KEY SendGrid(https://sendgrid.com) API 키 — 둘 중 하나만 있으면 돼요 (둘 다 있으면 SendGrid 를 써요)
//   RESEND_API_KEY   Resend(https://resend.com) API 키
//   MAIL_FROM        (선택) 보내는 사람. 없으면 PAL <noreply@ramalok.kr> (메일 서비스에서 인증한 주소·도메인이어야 해요)
//
// 호출: POST /api/admin-accounts  본문: { action: 'mail.status' | 'mail.preview' | 'mail.test' | 'mail.count' | 'mail.send', message:{cat,title,subject,heading,body,button,url}, confirm?:'보내기' }
const Roles = require('../js/pal-roles.js');
const Mail = require('../js/mail-render.js');

const DEFAULT_FROM = 'PAL <noreply@ramalok.kr>'; // MAIL_FROM 을 안 넣었을 때 보내는 사람
const fromOf = (env) => env.MAIL_FROM || DEFAULT_FROM;
const RUN_SIZE = 60;        // 한 번 부를 때 보내는 수 (Vercel 실행 시간 안에 끝나게)
const MAX_SCAN = 5000;      // 한 번에 살펴볼 회원 수
class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function missingEnv(env) { return ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'].filter((k) => !env[k]); }
function mailEnv(env) { const miss = []; if (!env.SENDGRID_API_KEY && !env.RESEND_API_KEY) miss.push('SENDGRID_API_KEY'); return miss; }

// 이 회원이 이 종류의 메일을 받아도 되는지 (이유를 함께 돌려줘요)
function decide(cat, user, prefs, consent, minor) {
  const c = Mail.CATS[cat];
  if (!user.email || user.disabled) return { ok: false, why: 'noEmail' };
  if (c.required) return { ok: true, to: user.email }; // 약관·보안 필수 안내: 알림 설정·수신 동의와 상관없이 가입 이메일로
  const to = prefs && typeof prefs.notifyEmail === 'string' && EMAIL_RE.test(prefs.notifyEmail) ? prefs.notifyEmail : user.email;
  if (!user.emailVerified && to === user.email) return { ok: false, why: 'unverified' };
  const isMinor = !!((consent && consent.minor === true) || minor);
  if (isMinor && !c.minorOk) return { ok: false, why: 'minor' };
  const v = prefs && typeof prefs[c.pref] === 'boolean' ? prefs[c.pref] : c.def;
  if (!v) return { ok: false, why: 'prefOff' };
  if (c.needConsent && !(consent && consent.marketing === true)) return { ok: false, why: 'noConsent' };
  return { ok: true, to };
}

async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

async function audience(auth, db, cat) {
  const tally = { scanned: 0, eligible: 0, skipped: { prefOff: 0, noConsent: 0, minor: 0, unverified: 0, noEmail: 0 } };
  const targets = []; let token;
  do {
    const r = await auth.listUsers(1000, token);
    const users = r.users || [];
    token = r.pageToken;
    const room = MAX_SCAN - tally.scanned;
    const part = users.slice(0, Math.max(0, room));
    tally.scanned += part.length;
    const rd = async (p) => { try { return (await db.ref(p).get()).val(); } catch (e) { return null; } };
    const rows = await pool(part, 20, async (u) => {
      const [prefs, consent, minor] = await Promise.all([rd(`profiles/${u.uid}/prefs`), rd(`users/${u.uid}/consent`), rd(`minors/${u.uid}`)]);
      return { u, d: decide(cat, u, prefs, consent, minor), name: (u.displayName || '').slice(0, 40) };
    });
    rows.forEach((x) => { if (x.d.ok) { tally.eligible++; targets.push({ uid: x.u.uid, to: x.d.to, name: x.name }); } else tally.skipped[x.d.why]++; });
    if (tally.scanned >= MAX_SCAN) { tally.truncated = !!token; break; }
  } while (token);
  return { tally, targets };
}

// 메일 한 통 보내기 — SendGrid(우선) 또는 Resend
function parseFrom(f) { const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(String(f || '')); return m ? { name: m[1].replace(/^"|"$/g, ''), email: m[2] } : { name: '', email: String(f || '').trim() }; }
async function sendOne(env, mail) {
  let r;
  if (env.SENDGRID_API_KEY) {
    const f = parseFrom(mail.from);
    const body = { personalizations: [{ to: [{ email: mail.to[0] }] }], from: f.name ? { email: f.email, name: f.name } : { email: f.email }, subject: mail.subject, content: [{ type: 'text/plain', value: mail.text }, { type: 'text/html', value: mail.html }], headers: mail.headers };
    if (mail.reply_to) body.reply_to = { email: mail.reply_to };
    r = await fetch('https://api.sendgrid.com/v3/mail/send', { method: 'POST', headers: { Authorization: 'Bearer ' + env.SENDGRID_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } else {
    r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(mail) });
  }
  if (!r.ok) { let t = ''; try { t = (await r.text()).slice(0, 200); } catch (e) {} throw new Error((env.SENDGRID_API_KEY ? 'sendgrid_' : 'resend_') + r.status + ' ' + t); }
}
const payload = (env, layout, rendered, to, required) => {
  const m = { from: fromOf(env), to: [to], subject: rendered.subject, html: rendered.html, text: rendered.text, headers: { 'List-Unsubscribe': '<https://www.ramalok.kr/account#notify>' } };
  if (required) delete m.headers; // 필수 안내에는 수신 거부 머리글을 붙이지 않아요
  if (layout.replyTo) m.reply_to = layout.replyTo;
  return m;
};

function createHandler(getAdmin, getEnv) {
  const envOf = getEnv || (() => process.env);
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const send = (s, b) => res.status(s).json(b);
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
      const env = envOf();
      const missing = missingEnv(env);
      if (missing.length) { send(500, { error: 'server_misconfigured', missing }); return; }
      const m = /^Bearer (.+)$/.exec((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
      if (!m) throw new HttpError(401, 'missing_token');
      const admin = getAdmin(env), auth = admin.auth(), db = admin.database();
      let caller;
      try { caller = await auth.verifyIdToken(m[1], true); } catch (e) { throw new HttpError(401, 'invalid_token'); }
      if ((await db.ref(`admins/${caller.uid}`).get()).val() !== true) throw new HttpError(403, 'not_admin');
      const me = Roles.resolve((await db.ref(`adminRoles/${caller.uid}`).get()).val() || null);
      if (!me.perms.notice) throw new HttpError(403, 'forbidden', '메일을 보낼 권한이 없어요.');

      const b = req.body && typeof req.body === 'object' ? req.body : {};
      const action = String(b.action || '').replace(/^mail\./, '');
      const layout = Mail.normLayout((await db.ref('settings/mail/layout').get()).val());
      const msg = Mail.normMsg(b.message);
      const need = mailEnv(env);

      if (action === 'status') { send(200, { ok: true, configured: !need.length, missing: need, from: need.length ? '' : String(fromOf(env)).replace(/^.*</, '').replace(/>.*$/, '') }); return; }
      if (action === 'preview') { send(200, { ok: true, ...Mail.render(layout, msg, { name: '회원' }) }); return; }
      if (!['test', 'count', 'send', 'run'].includes(action)) throw new HttpError(400, 'unknown_action');
      if (action !== 'run' && (msg.mode === 'text' ? !msg.body.trim() && !msg.heading.trim() : !msg.html.trim())) throw new HttpError(400, 'empty_message', '제목이나 본문을 적어 주세요.');

      if (action === 'count') {
        const a = await audience(auth, db, msg.cat);
        send(200, { ok: true, ...a.tally, configured: !need.length }); return;
      }
      if ((action === 'send') && /【[^】]*】/.test([msg.subject, msg.heading, msg.body, msg.html].join(' '))) throw new HttpError(400, 'unfilled', '【 】 로 표시된 칸을 먼저 채워 주세요.');
      if (need.length) { send(500, { error: 'mail_not_configured', missing: need }); return; }

      if (action === 'test') {
        if (!caller.email || !EMAIL_RE.test(caller.email)) throw new HttpError(400, 'no_email', '내 계정에 이메일이 없어요.');
        await sendOne(env, payload(env, layout, Mail.render(layout, msg, { name: caller.name || '회원' }), caller.email, Mail.CATS[msg.cat].required));
        send(200, { ok: true, to: caller.email }); return;
      }

      // 보내기는 두 단계예요 (Vercel 은 한 번의 실행 시간이 짧아서 나눠서 보내요)
      //  1) send: 받을 사람을 골라 Firebase(mailJobs · mailJobTargets)에 저장하고 작업 번호를 돌려줘요
      //  2) run : 작업의 다음 묶음(RUN_SIZE 명)을 보내고 진행 상황을 Firebase 에 기록해요. 끝날 때까지 화면이 되풀이해서 불러요.
      if (action === 'send') {
        if (String(b.confirm || '') !== '보내기') throw new HttpError(400, 'confirm_required', '확인 문구가 필요해요.');
        const { tally, targets } = await audience(auth, db, msg.cat);
        if (!targets.length) throw new HttpError(400, 'no_recipients', '받을 회원이 없어요.');
        const ref = db.ref('mailJobs').push();
        const id = ref.key;
        const job = { ts: Date.now(), by: caller.email || caller.uid, uid: caller.uid, cat: msg.cat, msg, subject: Mail.render(layout, msg, {}).subject.slice(0, 150), total: targets.length, next: 0, sent: 0, failed: 0, scanned: tally.scanned, skipped: tally.skipped, status: 'running' };
        await db.ref(`mailJobTargets/${id}`).set(targets);
        await ref.set(job);
        send(200, { ok: true, jobId: id, total: job.total, skipped: tally.skipped }); return;
      }
      if (action === 'run') {
        const id = String(b.jobId || '').replace(/[^\w-]/g, '');
        if (!id) throw new HttpError(400, 'bad_job');
        const job = (await db.ref(`mailJobs/${id}`).get()).val();
        if (!job) throw new HttpError(404, 'job_not_found');
        if (job.status === 'done') { send(200, { ok: true, done: true, total: job.total, sent: job.sent, failed: job.failed, next: job.next }); return; }
        const all = (await db.ref(`mailJobTargets/${id}`).get()).val() || [];
        const list = Array.isArray(all) ? all : Object.values(all);
        const slice = list.slice(job.next, job.next + RUN_SIZE);
        let sent = 0, failed = 0, lastError = '';
        const jl = Mail.normLayout(layout);
        await pool(slice, 8, async (t) => {
          try {
            await sendOne(env, payload(env, jl, Mail.render(jl, job.msg, { name: t.name || '회원' }), t.to, !!(Mail.CATS[job.cat] || {}).required)); sent++;
          }
          catch (e) { failed++; lastError = String(e && e.message || e).slice(0, 160); }
        });
        const next = job.next + slice.length, done = next >= list.length;
        const upd = { next, sent: (job.sent || 0) + sent, failed: (job.failed || 0) + failed, status: done ? 'done' : 'running', updatedAt: Date.now() };
        if (lastError) upd.lastError = lastError;
        await db.ref(`mailJobs/${id}`).update(upd);
        if (done) {
          try { await db.ref(`mailJobTargets/${id}`).remove(); } catch (e) {}
          const rec = { ts: job.ts, by: job.by, cat: job.cat, subject: job.subject, eligible: job.total, sent: upd.sent, failed: upd.failed, scanned: job.scanned };
          try { await db.ref('mailLog').push(rec); } catch (e) {}
          try { await db.ref('auditLog').push({ ts: Date.now(), by: job.by, uid: job.uid, action: 'mail.send', target: job.cat, detail: `${upd.sent}명 발송 · 실패 ${upd.failed}`, src: 'server' }); } catch (e) {}
        }
        send(200, { ok: true, done, total: job.total, sent: upd.sent, failed: upd.failed, next, error: lastError || undefined }); return;
      }
    } catch (err) {
      if (err instanceof HttpError) { send(err.status, { error: err.code, message: err.message === err.code ? undefined : err.message }); return; }
      console.error('mail error:', err && err.message);
      send(500, { error: 'server_error', detail: String((err && err.message) || '').slice(0, 300) });
    }
  };
}

// Vercel 무료 요금제는 서버 함수가 12개까지라서, 메일 API 는 새 함수를 만들지 않고 /api/admin-accounts 에 "mail." 로 시작하는 action 으로 붙였어요.
function withMail(accountsFactory) {
  return (getAdmin, getEnv) => {
    const accounts = accountsFactory(getAdmin, getEnv), mail = createHandler(getAdmin, getEnv);
    return (req, res) => (/^mail\./.test(String((req && req.body && req.body.action) || '')) ? mail(req, res) : accounts(req, res));
  };
}

module.exports = { withMail, createHandler, decide, audience, missingEnv, mailEnv };
