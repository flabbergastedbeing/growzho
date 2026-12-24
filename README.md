# Growzho website

Static site (no build step) plus one serverless function. Its only runtime dependency is nodemailer.

```
public/              everything visitors download
  index.html         home page
  privacy.html       privacy policy (fill in the highlighted [brackets])
  .well-known/security.txt  how to report a security problem
  404.html
  assets/css/site.css
  assets/js/theme-init.js   sets light/dark before first paint
  assets/js/main.js         reveals, theme switch, nav, process line, menu, FAQ, REC timecode
  assets/js/gl.js           WebGL drifting gradient (re-creation of the old ShaderGradient): hero stage + contact panel
  assets/js/contact.js      form → /api/contact
  assets/js/config.js       PUBLIC settings only
  assets/fonts/             self-hosted Inter, Inter Display, Crimson Text, Space Mono (all SIL OFL)
api/contact.js       server function: validates, checks Turnstile, stores with the service key
reference/admin/     the old /admin dashboard, switched off (see Security notes to turn it back on)
supabase/schema.sql  tables, row-level security, admins, flood limits (upgrades the old database too)
vercel.json          security headers (CSP, HSTS, etc.), clean URLs
```

## Run it locally

Front end only (the form will show its error state because there is no API):

    npx serve public        # or: python3 -m http.server -d public 8080

Full stack, including the form: put the team's local `.env` (testing bot-check key, your own Gmail app password)
in the project folder and run `npx vercel dev`, then open http://localhost:3000.
On localhost the form uses Cloudflare's public testing site key by itself (`1x00000000000000000000AA`), and the
`.env` uses the matching testing secret (`1x0000000000000000000000000000000AA`), so the check always passes.
The live site refuses a testing secret (it answers "not configured"), so it can't be switched off by mistake.

## Responsive check (dev only)

    npm i && npx playwright install chromium
    npx serve public -l 8080        # in another terminal
    npm run check:responsive

Checks 320–1920px plus a landscape phone, in both themes: no sideways scroll, no text under 11px,
body text ≥ 16px, touch targets ≥ 44px; saves full-page screenshots to `scripts/out/`.
Breakpoints are documented at the top of `site.css` (base / sm 600 / md 900 / lg 1200 / xl 1600).

## Preloader

Removed: the home page now shows the hero straight away, which is better for loading speed (the loading screen
covered the main content, so the browser counted the page as loaded only after it lifted). The last version is kept
in `reference/preloader/` for reading only; it is not deployed.

## Set up (one time)

1. **Supabase** (optional backup and the /admin list; skip it if email alone is enough): open SQL Editor and run
   `supabase/schema.sql`. It works on the old database too.
   - Create your admin user (Authentication → Users → Add user, "Auto confirm").
   - Turn **off** "Allow new users to sign up".
   - Run the `insert into public.admins …` line from the bottom of the schema with your email.
   - Optional but recommended: enable `pg_cron` and schedule the 12-month clean-up (also in the schema).
2. **Cloudflare Turnstile**: create a widget for `growzho.in` (dashboard → Turnstile). You get a site key and a secret key.
3. **public/assets/js/config.js**: paste the Turnstile **site** key and your Supabase URL + **anon** key.
   These are public by design. Never put the service-role key or Turnstile secret here.
4. **Email (SMTP)**: every enquiry is emailed to the company inbox. Pick the mailbox that sends it (ideally a
   dedicated one such as `website@growzho.in`) and get its SMTP details:
   | Provider | SMTP_HOST | SMTP_PORT | SMTP_PASS |
   |---|---|---|---|
   | Google Workspace / Gmail | `smtp.gmail.com` | `465` | an **app password** (Google Account → Security → 2-Step Verification → App passwords), not the normal password |
   | Zoho Mail (India) | `smtp.zoho.in` | `465` | the account password, or an app-specific password if 2FA is on |
   | Microsoft 365 / Outlook | `smtp.office365.com` | `587` | the account password; SMTP AUTH must be enabled for that mailbox by the admin |
   | Hostinger | `smtp.hostinger.com` | `465` | the mailbox password |
   `MAIL_TO` is where enquiries arrive (comma-separate for more than one). `MAIL_FROM` is optional and must be an
   address the account may send as. The email comes **from** your own mailbox with the enquirer as **Reply-To**,
   so pressing Reply answers them, and it isn't marked as spoofed.
5. **Vercel**: import the repo. Set the env vars from `.env.example` (SMTP password, service-role key and Turnstile
   **secret** go here only). `vercel.json` already sets the output folder and security headers. Vercel installs
   `nodemailer` from `package.json` automatically.

## Launch checklist

- [ ] Privacy policy: fill in the Supabase region and the grievance officer's name (highlighted in the page).
- [ ] Written permission from Herb Infinity and Bajar Yuvak Mandal to show their names, handles and words.
- [ ] Footer: add a real phone number and social links (`index.html`, "Studio" column). Placeholders were removed on purpose.
- [ ] Supply the photos, showreel and metrics listed in `TODO-ASSETS.md`.
- [ ] Old Supabase setup: after running the new schema, confirm the "anyone can submit" policy is gone.
- [ ] Test the live form once: check the email arrives (and isn't in spam), press Reply to check it goes to the
      sender.
- [ ] Email deliverability: make sure the sending domain has SPF, DKIM and DMARC set up (your email provider's
      setup guide covers it), or enquiries may land in spam.
- [ ] Check headers at https://securityheaders.com and the CSP in the browser console (no red errors).

## Security notes

- The browser never writes to the database or talks to the mail server. `/api/contact` checks origin, fields, a
  honeypot and a Turnstile token, then saves a backup copy (if Supabase is set up) and emails the enquiry over SMTP
  with TLS (certificates verified; port 587 must upgrade with STARTTLS). It fails closed if any secret is missing.
- Mail safety: every value is validated, header values can't contain line breaks (no header injection), the HTML
  email escapes everything the visitor typed, and mail only ever goes to `MAIL_TO`, never to an address the visitor
  enters. If sending fails but the backup saved it, the visitor still sees success and nothing is lost.
- Only plain email addresses are accepted (no quotes, comments, brackets or commas), and invisible or control
  characters are removed from every field, so disguised text and unusual address syntax never reach the mail library.
- The Turnstile token must come from our widget (action `contact`) on an address listed in `ALLOWED_ORIGINS`.
- Limits per server instance: 6 enquiries per visitor IP per 10 minutes, 3 per email address per day. Every outside
  call (Cloudflare, Supabase, SMTP) has a timeout.
- Run `npm run test:api` to check the form endpoint (46 tests with fake Cloudflare, Supabase and SMTP; no network).
- The database independently limits floods (3 per email per day, 60 per hour) and only admins (by user ID) can read or delete.
- Strict Content-Security-Policy: no inline scripts or styles, no third-party code except Cloudflare Turnstile.
  Fonts and the WebGL gradient are local, so no visitor data goes to font or CDN hosts.
- No script builds HTML from text (`innerHTML` is not used anywhere), and inline event handlers are blocked by CSP.
- Extra headers: Cross-Origin-Resource-Policy, Origin-Agent-Cluster, a Permissions-Policy that switches off every
  device feature the site doesn't use, and a locked-down CSP on `/api/` responses.
- `/admin` is switched off: the site emails enquiries, so the dashboard isn't needed. `vercel.json` sends `/admin` to
  the home page even if old copies of the files are still in the repository. To turn it back on, move the files in
  `reference/admin/` back to `public/` and `public/assets/js/`, add the Supabase URL and anon key to `config.js`,
  add `https://*.supabase.co` to `connect-src` and remove the three `/admin` redirects in `vercel.json`.

### Account and dashboard settings (no code)

- Turn on two-step sign-in for GitHub, Vercel, Cloudflare and the Gmail account. Anyone who gets into one of them can
  change the site or read enquiries.
- Vercel → Project → Firewall: add one rate-limit rule (free plans allow one): path `/api/contact`, 10 requests per
  10 minutes per IP, action Deny. This is a hard limit across all servers, in front of the function.
- Vercel → Project → Settings → Deployment Protection: keep Vercel Authentication on for preview deployments.
- Vercel → Environment Variables: `SMTP_PASS`, `TURNSTILE_SECRET_KEY` (and `SUPABASE_SERVICE_ROLE_KEY` if used) marked
  Sensitive. If one ever leaks, make a new one (new Gmail app password / rotate the Turnstile secret) and redeploy.
- Cloudflare Turnstile → Hostnames: only the site's own addresses.
- Once growzho.in is live: if nobody sends email from @growzho.in, add DNS records that stop others faking it:
  TXT `@` `v=spf1 -all` and TXT `_dmarc` `v=DMARC1; p=reject`. If @growzho.in email is used, follow that email
  provider's SPF/DKIM/DMARC guide instead.

## Editing

- Colours: top of `site.css` (`--ink`, `--ember`, `--rust`, `--oxide`, `--fog`). Light and dark neutrals are tints of these.
- Copy: plain HTML in `index.html`.
- Gradient look: `gl.js` → `plane()` shader (hero stage + contact panel); speed is the `uT * 0.036` line.
- Hero card: `assets/img/card.webp` (front), `card-back.webp` (back); tilt strength and idle drift are in the card block of `main.js`.
- Design rules: red only for actions, active states and one accent phrase per viewport; 4px radius on controls, 8px on cards and media; hairline borders, no shadows; one entrance animation per section.
- Real photos and video: see `TODO-ASSETS.md` and search for `REPLACE` / `TODO` in `index.html`.
- All motion respects "Reduce motion" in the visitor's OS settings.
