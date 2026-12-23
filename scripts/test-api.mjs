// Tests for api/contact.js with fake Cloudflare, Supabase and SMTP (no network). Run: npm run test:api
import handler, { clean } from '../api/contact.js';
import { buildMessage } from '../api/_mail.js';
const env = { SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'srk', TURNSTILE_SECRET_KEY: 'tsk', ALLOWED_ORIGINS: 'https://growzho.in',
  SMTP_HOST: 'smtp.example.com', SMTP_PORT: '465', SMTP_USER: 'website@growzho.in', SMTP_PASS: 'pw', MAIL_TO: 'hello@growzho.in' };
const envNoDb = { ...env, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' };
function mkMail({ fail = false } = {}) { const sent = []; return { sent, sendMail: async (m) => { if (fail) { const e = new Error('smtp down'); e.code = 'ECONNECTION'; throw e; } sent.push(m); return { messageId: 'x' }; } }; }
const good = { name: 'Asha Patel', company: 'Café Nine', email: 'Asha@Example.com', phone: '+91 98765 43210', instagram: 'cafe.nine', services: ['Photography'], message: 'We need menu photos and reels.', consent: true, website: '', token: 'tok' };
function mkRes() { return { headers: {}, statusCode: 0, body: '', setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } }; }
function mkReq(body, o = {}) { return { method: o.method || 'POST', headers: { origin: o.origin ?? 'https://growzho.in', 'content-type': 'application/json', 'x-forwarded-for': o.ip || '1.2.3.4' }, body }; }
function mkFetch({ ts = { success: true, action: 'contact', hostname: 'growzho.in' }, db = { ok: true, status: 201, json: {} } } = {}) {
  const calls = [];
  const f = async (url, init) => { calls.push({ url, init }); if (url.includes('turnstile')) return { ok: true, json: async () => ts }; return { ok: db.ok, status: db.status, json: async () => db.json }; };
  f.calls = calls; return f;
}
let pass = 0, fail = 0;
async function t(name, req, deps, expect, check) {
  const res = mkRes(); await handler(req, res, { env, transport: mkMail(), ...deps });
  const ok = res.statusCode === expect && (!check || check(res, deps));
  ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + ' -> ' + res.statusCode + ' ' + res.body);
}
let f = mkFetch(); let m = mkMail();
await t('valid submission stored + emailed', mkReq(good, { ip: '9.9.9.1' }), { fetch: f, transport: m }, 200, (r) => {
  if (m.sent.length !== 1) return false;
  const ins = f.calls.find(c => c.url.includes('/rest/v1/submissions')); const b = JSON.parse(ins.init.body);
  return b.email === 'asha@example.com' && b.instagram === '@cafe.nine' && b.consent_at && ins.init.headers.Authorization === 'Bearer srk';
});
await t('GET rejected', mkReq(good, { method: 'GET' }), { fetch: mkFetch() }, 405);
await t('foreign origin rejected', mkReq(good, { origin: 'https://evil.example' }), { fetch: mkFetch() }, 403);
await t('no origin rejected', mkReq(good, { origin: '' }), { fetch: mkFetch() }, 403);
await t('missing secret fails closed', mkReq(good), { fetch: mkFetch(), env: { ...env, TURNSTILE_SECRET_KEY: '' } }, 503);
await t('bad fields', mkReq({ ...good, email: 'nope', services: ['Hacking'], consent: false }, { ip: '9.9.9.2' }), { fetch: mkFetch() }, 400, (r) => { const j = JSON.parse(r.body); return j.fields.email && j.fields.services && j.fields.consent; });
f = mkFetch();
await t('honeypot: fake success, nothing stored', mkReq({ ...good, website: 'http://spam' }, { ip: '9.9.9.3' }), { fetch: f }, 200, () => f.calls.length === 0);
await t('missing captcha token', mkReq({ ...good, token: '' }, { ip: '9.9.9.4' }), { fetch: mkFetch() }, 403);
await t('captcha failed', mkReq(good, { ip: '9.9.9.5' }), { fetch: mkFetch({ ts: { success: false } }) }, 403);
await t('captcha from other host', mkReq(good, { ip: '9.9.9.6' }), { fetch: mkFetch({ ts: { success: true, action: 'contact', hostname: 'evil.example' } }) }, 403);
await t('db rate limit -> 429', mkReq(good, { ip: '9.9.9.7' }), { fetch: mkFetch({ db: { ok: false, status: 400, json: { code: 'P0001', message: 'rate_limited' } } }) }, 429);
await t('array body rejected', mkReq([1, 2], { ip: '9.9.9.9' }), { fetch: mkFetch() }, 400);
for (let i = 0; i < 6; i++) await handler(mkReq(good, { ip: '7.7.7.7' }), mkRes(), { env, fetch: mkFetch(), transport: mkMail() });
await t('burst limit per IP', mkReq(good, { ip: '7.7.7.7' }), { fetch: mkFetch() }, 429);

// --- email ---
m = mkMail();
await t('no database: emailed only', mkReq(good, { ip: '8.8.8.1' }), { fetch: mkFetch(), env: envNoDb, transport: m }, 200, () => m.sent.length === 1);
await t('SMTP not configured fails closed', mkReq(good, { ip: '8.8.8.2' }), { fetch: mkFetch(), env: { ...env, SMTP_PASS: '' } }, 503);
await t('SMTP down, saved in backup -> still ok', mkReq(good, { ip: '8.8.8.3' }), { fetch: mkFetch(), transport: mkMail({ fail: true }) }, 200);
await t('SMTP down, no backup -> 502', mkReq(good, { ip: '8.8.8.4' }), { fetch: mkFetch(), env: envNoDb, transport: mkMail({ fail: true }) }, 502);
m = mkMail();
await t('database error, email still sent', mkReq(good, { ip: '8.8.8.5' }), { fetch: mkFetch({ db: { ok: false, status: 500, json: {} } }), transport: m }, 200, () => m.sent.length === 1);
m = mkMail();
await t('honeypot sends no email', mkReq({ ...good, website: 'x' }, { ip: '8.8.8.6' }), { fetch: mkFetch(), transport: m }, 200, () => m.sent.length === 0);
m = mkMail();
await t('failed captcha sends no email', mkReq(good, { ip: '8.8.8.7' }), { fetch: mkFetch({ ts: { success: false } }), transport: m }, 403, () => m.sent.length === 0);

{ // message content and injection safety
  const { v } = clean({ ...good, name: 'Eve <script>alert(1)</script>', company: 'X\r\nBcc: victim@example.com', message: 'Hi <b>there</b> & "you"\nline two' });
  const msg = buildMessage(v, env);
  const checks = {
    'from is our own mailbox': msg.from.address === 'website@growzho.in',
    'to is the company inbox': msg.to.join() === 'hello@growzho.in',
    'reply-to is the enquirer': msg.replyTo.address === 'asha@example.com',
    'no line breaks in subject': !/[\r\n]/.test(msg.subject),
    'html is escaped': !msg.html.includes('<script>') && msg.html.includes('&lt;script&gt;') && msg.html.includes('&lt;b&gt;there'),
    'text has the message': msg.text.includes('line two') && msg.text.includes('Photography')
  };
  for (const [k, ok] of Object.entries(checks)) { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + 'mail: ' + k); }
  const bad = clean({ ...good, email: 'a@b.com\r\nBcc: x@y.com' }); const ok = !!bad.e.email; ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + 'mail: email with a line break is rejected');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
