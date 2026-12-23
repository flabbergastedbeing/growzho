/*
 * Builds and sends the enquiry email over SMTP (nodemailer).
 * Files in api/ that start with "_" are not deployed as their own endpoints.
 *
 * Environment variables (hosting dashboard only, never in code):
 *   SMTP_HOST   e.g. smtp.gmail.com, smtp.zoho.in, smtp.office365.com, smtp.hostinger.com
 *   SMTP_PORT   465 (TLS from the start) or 587 (STARTTLS, TLS is still required). Default 465.
 *   SMTP_USER   the mailbox that sends, e.g. growzho@gmail.com
 *   SMTP_PASS   its password or app password (secret)
 *   MAIL_TO     where enquiries go, e.g. growzho@gmail.com (comma-separate for more than one)
 *   MAIL_FROM   optional, defaults to SMTP_USER. Must be an address the SMTP account may send as.
 */

export function mailConfigured(env) {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.MAIL_TO);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const oneLine = (s) => String(s).replace(/[\r\n\t]+/g, ' ').trim();   // header-safe, belt and braces

// v is the validated, cleaned submission from clean() in contact.js
export function buildMessage(v, env, now = new Date()) {
  const when = now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) + ' IST';
  const rows = [
    ['Name', v.full_name],
    ['Company / brand', v.company],
    ['Email', v.email],
    ['Phone / WhatsApp', v.phone],
    ['Instagram', v.instagram || '—'],
    ['Interested in', v.services.length ? v.services.join(', ') : '—'],
    ['Received', when]
  ];
  const digits = v.phone.replace(/[^\d+]/g, '');
  const text =
    rows.map(([k, val]) => `${k}: ${val}`).join('\n') +
    `\n\nMessage:\n${v.message}\n\n— Sent from the contact form on growzho.in. Reply to this email to answer ${v.full_name} directly.\n`;

  const td = 'padding:8px 12px;border-bottom:1px solid #e6e4dd;vertical-align:top;font:14px/1.5 Arial,sans-serif;';
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f3ef;">
<table role="presentation" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;margin:0 auto;background:#ffffff;border:1px solid #e6e4dd;border-radius:8px;">
<tr><td style="padding:20px 24px;border-bottom:3px solid #E8380D;font:600 18px/1.3 Arial,sans-serif;color:#151515;">New enquiry from the website</td></tr>
<tr><td style="padding:8px 12px 16px;"><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;">
${rows.map(([k, val]) => `<tr><td style="${td}color:#6b6a65;width:160px;">${esc(k)}</td><td style="${td}color:#151515;">${
    k === 'Email' ? `<a href="mailto:${esc(v.email)}" style="color:#151515;">${esc(val)}</a>` :
    k === 'Phone / WhatsApp' ? `<a href="tel:${esc(digits)}" style="color:#151515;">${esc(val)}</a>` : esc(val)}</td></tr>`).join('\n')}
</table></td></tr>
<tr><td style="padding:0 24px 8px;font:600 13px/1.4 Arial,sans-serif;color:#6b6a65;text-transform:uppercase;letter-spacing:.06em;">Message</td></tr>
<tr><td style="padding:0 24px 24px;font:15px/1.6 Arial,sans-serif;color:#151515;white-space:pre-wrap;">${esc(v.message)}</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #e6e4dd;font:12px/1.5 Arial,sans-serif;color:#6b6a65;">Sent from the contact form on growzho.in. Reply to this email to answer ${esc(v.full_name)} directly.</td></tr>
</table></body></html>`;

  const from = oneLine(env.MAIL_FROM || env.SMTP_USER);
  return {
    // From is always our own mailbox (so SPF/DKIM pass and the mail isn't treated as spoofed);
    // the enquirer goes in Reply-To, so pressing Reply answers them.
    from: { name: 'Growzho website', address: from },
    to: String(env.MAIL_TO).split(',').map((s) => s.trim()).filter(Boolean),
    replyTo: { name: oneLine(v.full_name), address: v.email },
    subject: oneLine(`New enquiry: ${v.full_name} — ${v.company}`).slice(0, 200),
    text,
    html,
    headers: { 'X-Growzho-Source': 'contact-form' }
  };
}

let cached;
export async function sendEnquiry(v, env, deps = {}) {
  const transport = deps.transport || (cached ||= await makeTransport(env));
  return transport.sendMail(buildMessage(v, env));
}

async function makeTransport(env) {
  const { default: nodemailer } = await import('nodemailer');
  const port = Number(env.SMTP_PORT || 465);
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,          // 465: TLS from the first byte
    requireTLS: port !== 465,      // 587: must upgrade with STARTTLS, never send in the clear
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    tls: { minVersion: 'TLSv1.2' }, // certificates are always verified (nodemailer's default)
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000
  });
}
