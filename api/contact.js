/*
 * POST /api/contact — receives the contact form and emails it to the company inbox over SMTP.
 *
 * 1. Accepts JSON from our own origin only.
 * 2. Validates every field again (never trust the browser).
 * 3. Verifies the Cloudflare Turnstile token with Cloudflare (blocks bots and scripted spam).
 * 4. Optional backup: if Supabase is configured, saves a copy with the service-role key (server only);
 *    the database also throttles repeat submissions.
 * 5. Emails the enquiry to MAIL_TO over SMTP (see _mail.js). From is our own mailbox; Reply-To is the
 *    enquirer, so replying from the inbox answers them.
 *
 * Success means the enquiry reached the inbox, or at least was saved in the backup.
 * Fails closed: if a required secret is missing, nothing is accepted.
 * Logs never include personal data.
 *
 * Environment variables (set in your hosting dashboard, never in code):
 *   TURNSTILE_SECRET_KEY        required, secret
 *   ALLOWED_ORIGINS             required, e.g. https://growzho.in,https://www.growzho.in
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_TO, MAIL_FROM   required (MAIL_FROM optional), see _mail.js
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY                           optional backup copy
 */

import { mailConfigured, sendEnquiry } from './_mail.js';

const SERVICES = new Set([
  'Social media management', 'Photography', 'Reels and videography', 'Content strategy',
  'Branding and design', 'Paid ads', 'Website or landing page'
]);

const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const str = (v) => (typeof v === 'string' ? v : '');

export function clean(body) {
  const b = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const v = {
    full_name: squash(str(b.name)),
    company: squash(str(b.company)),
    email: str(b.email).trim().toLowerCase(),
    phone: str(b.phone).trim(),
    instagram: str(b.instagram).trim(),
    services: Array.isArray(b.services) ? b.services.filter((s) => typeof s === 'string') : [],
    message: str(b.message).replace(/\r\n/g, '\n').trim(),
    consent: b.consent === true,
    website: str(b.website),
    token: str(b.token)
  };
  const e = {};
  if (v.full_name.length < 2 || v.full_name.length > 120) e.name = 'Please enter your name.';
  if (!v.company || v.company.length > 160) e.company = 'Please enter your company or brand.';
  if (v.email.length > 254 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(v.email)) e.email = 'Please enter a valid email.';
  const digits = v.phone.replace(/\D/g, '');
  if (v.phone.length > 30 || !/^[+\d][\d\s().-]*$/.test(v.phone) || digits.length < 7 || digits.length > 15) e.phone = 'Please enter a valid phone number.';
  if (v.instagram) {
    const h = v.instagram.replace(/^@+/, '');
    if (!/^[A-Za-z0-9._]{1,30}$/.test(h)) e.instagram = 'Please enter a valid Instagram handle.';
    else v.instagram = '@' + h;
  }
  if (v.services.length > SERVICES.size || v.services.some((s) => !SERVICES.has(s))) e.services = 'Unknown service.';
  v.services = [...new Set(v.services)];
  if (v.message.length < 10 || v.message.length > 4000) e.message = 'Please write between 10 and 4,000 characters.';
  if (!v.consent) e.consent = 'Consent is required.';
  return { v, e };
}

// Best-effort burst limit per server instance (the database enforces the real limits).
const hits = new Map();
function burst(ip) {
  const now = Date.now(), win = 10 * 60 * 1000, max = 6;
  const list = (hits.get(ip) || []).filter((t) => now - t < win);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > max;
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 20000) throw new Error('too large'); }
  return JSON.parse(raw || '{}');
}

export default async function handler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const doFetch = deps.fetch || fetch;

  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { error: 'method' }); }

  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.origin || '';
  if (!allowed.length || !allowed.includes(origin)) return send(res, 403, { error: 'origin' });
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) return send(res, 415, { error: 'type' });
  if (Number(req.headers['content-length'] || 0) > 20000) return send(res, 413, { error: 'size' });

  const useDb = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
  if (!env.TURNSTILE_SECRET_KEY || !mailConfigured(env)) {
    console.error('contact: server not configured');
    return send(res, 503, { error: 'config' });
  }

  let body;
  try { body = await readJson(req); } catch { return send(res, 400, { error: 'json' }); }

  const { v, e } = clean(body);
  if (v.website) return send(res, 200, { ok: true });            // honeypot: pretend success, store nothing
  if (Object.keys(e).length) return send(res, 400, { error: 'fields', fields: e });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || '';
  if (burst(ip)) return send(res, 429, { error: 'rate' });

  // Turnstile
  if (!v.token || v.token.length > 2048) return send(res, 403, { error: 'captcha' });
  try {
    const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: v.token });
    if (ip) form.set('remoteip', ip);
    const r = await doFetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const out = await r.json();
    const hosts = allowed.map((o) => { try { return new URL(o).hostname; } catch { return ''; } });
    if (!out.success || (out.action && out.action !== 'contact') || (out.hostname && !hosts.includes(out.hostname))) {
      return send(res, 403, { error: 'captcha' });
    }
  } catch {
    console.error('contact: turnstile check failed');
    return send(res, 502, { error: 'captcha-upstream' });
  }

  // Optional backup copy, with the service-role key (server only). Its rate limit still applies.
  let stored = false;
  if (useDb) try {
    const url = env.SUPABASE_URL.replace(/\/+$/, '') + '/rest/v1/submissions';
    const r = await doFetch(url, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({
        full_name: v.full_name, company: v.company, email: v.email, phone: v.phone,
        instagram: v.instagram || null, services: v.services, message: v.message,
        consent_at: new Date().toISOString()
      })
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      if (err && /rate_limited/.test(String(err.message || ''))) return send(res, 429, { error: 'rate' });
      console.error('contact: insert failed', r.status, err && err.code);   // carry on: the email matters most
    } else stored = true;
  } catch {
    console.error('contact: insert threw');
  }

  // Email it to the company inbox
  try {
    await sendEnquiry(v, env, { transport: deps.transport });
  } catch (err) {
    console.error('contact: smtp send failed', err && (err.code || err.responseCode || err.name));
    // saved in the backup: the enquiry isn't lost, so the visitor still gets a success message
    return stored ? send(res, 200, { ok: true }) : send(res, 502, { error: 'mail' });
  }
  return send(res, 200, { ok: true });
}
