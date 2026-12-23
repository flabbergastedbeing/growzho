/*
 * Public settings. Everything here ends up in the browser, so never put a secret in this file.
 * Secrets (Supabase service-role key, Turnstile secret) live only in your host's environment variables.
 */
window.GZ_CONFIG = Object.freeze({
  // Cloudflare Turnstile site key (public). Leave empty only for local front-end work.
  TURNSTILE_SITE_KEY: '0x4AAAAAAG8e-PPuh_VHJXll',
  // Used by /admin only: your Supabase project URL and its public anon key.
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  CONTACT_EMAIL: 'growzho@gmail.com'
});
