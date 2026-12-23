/*
 * Contact form. Checks fields in the browser for a quick answer, then posts JSON to /api/contact,
 * which checks everything again, verifies the Cloudflare Turnstile token and writes to the database.
 * The browser never talks to the database directly and never holds a secret.
 */
(function () {
  'use strict';
  var form = document.getElementById('cform');
  if (!form) return;
  var cfg = window.GZ_CONFIG || {};
  var email = cfg.CONTACT_EMAIL || 'growzho@gmail.com';
  var statusEl = document.getElementById('f-status');
  var submitBtn = document.getElementById('f-submit');
  var tsBox = document.getElementById('ts-box');
  var tsToken = '', tsWidget = null, sending = false;

  var squash = function (s) { return String(s || '').replace(/\s+/g, ' ').trim(); };
  function handleOf(raw) {
    var s = String(raw || '').trim();
    var m = s.match(/instagram\.com\/([^/?#\s]+)/i);
    if (m) s = m[1];
    return s.replace(/^@+/, '');
  }

  function read() {
    var fd = new FormData(form);
    return {
      name: squash(fd.get('name')),
      company: squash(fd.get('company')),
      email: String(fd.get('email') || '').trim().toLowerCase(),
      phone: String(fd.get('phone') || '').trim(),
      instagram: handleOf(fd.get('instagram')),
      services: fd.getAll('services').map(String),
      message: String(fd.get('message') || '').trim(),
      consent: fd.get('consent') === 'on',
      website: String(fd.get('website') || '')
    };
  }

  function validate(v) {
    var e = {};
    if (v.name.length < 2) e.name = 'Please enter your name.';
    else if (v.name.length > 120) e.name = 'That name is too long.';
    if (!v.company) e.company = 'Please enter your company or brand.';
    else if (v.company.length > 160) e.company = 'That name is too long.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email) || v.email.length > 254) e.email = 'Please enter a valid email, like you@company.com.';
    var digits = v.phone.replace(/\D/g, '');
    if (!/^[+\d][\d\s().-]*$/.test(v.phone) || digits.length < 7 || digits.length > 15) e.phone = 'Please enter a phone or WhatsApp number (7–15 digits).';
    if (v.instagram && !/^[A-Za-z0-9._]{1,30}$/.test(v.instagram)) e.instagram = 'That doesn’t look like an Instagram handle, e.g. @yourbrand.';
    if (v.message.length < 10) e.message = 'Please tell us a little more (at least 10 characters).';
    else if (v.message.length > 4000) e.message = 'Please keep it under 4,000 characters.';
    if (!v.consent) e.consent = 'Please agree so we can store your details and reply.';
    return e;
  }

  var FIELDS = ['name', 'company', 'email', 'phone', 'instagram', 'message', 'consent'];
  function showErrors(e) {
    FIELDS.forEach(function (k) {
      var input = document.getElementById('f-' + k), err = document.getElementById('f-' + k + '-err');
      if (!input || !err) return;
      var box = input.closest('.f');
      err.textContent = e[k] || '';
      if (e[k]) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'f-' + k + '-err'); }
      else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
      if (box) box.classList.toggle('bad', !!e[k]);
    });
  }
  function setStatus(msg, bad) { statusEl.textContent = msg || ''; statusEl.classList.toggle('bad', !!bad); }

  // re-check a field when the visitor leaves it, clear its error while typing
  FIELDS.forEach(function (k) {
    var input = document.getElementById('f-' + k);
    if (!input) return;
    input.addEventListener('blur', function () {
      if (k === 'consent' || !input.value) return;
      showErrorsFor(k, validate(read()));
    });
    input.addEventListener('input', function () { showErrorsFor(k, {}); });
    input.addEventListener('change', function () { if (k === 'consent') showErrorsFor(k, {}); });
  });
  function showErrorsFor(k, e) {
    var input = document.getElementById('f-' + k), err = document.getElementById('f-' + k + '-err');
    if (!input || !err) return;
    err.textContent = e[k] || '';
    var box = input.closest('.f'); if (box) box.classList.toggle('bad', !!e[k]);
    if (e[k]) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  }

  /* ---------- Cloudflare Turnstile, loaded only when the form is near ---------- */
  function loadTurnstile() {
    if (!cfg.TURNSTILE_SITE_KEY || loadTurnstile.done) return;
    loadTurnstile.done = true;
    window.gzTurnstileReady = function () {
      try {
        tsWidget = window.turnstile.render(tsBox, {
          sitekey: cfg.TURNSTILE_SITE_KEY,
          theme: document.documentElement.getAttribute('data-gz') === 'light' ? 'light' : 'dark',
          action: 'contact',
          callback: function (t) { tsToken = t; },
          'expired-callback': function () { tsToken = ''; },
          'error-callback': function () { tsToken = ''; }
        });
      } catch (e) { /* shown on submit */ }
    };
    var s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=gzTurnstileReady';
    s.async = true; s.defer = true;
    document.head.appendChild(s);
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { loadTurnstile(); io.disconnect(); } }, { rootMargin: '800px' });
    io.observe(form);
  } else loadTurnstile();
  form.addEventListener('focusin', loadTurnstile);
  function resetTurnstile() { tsToken = ''; if (window.turnstile && tsWidget !== null) try { window.turnstile.reset(tsWidget); } catch (e) {} }

  /* ---------- submit ---------- */
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (sending) return;
    var v = read(), e = validate(v);
    showErrors(e);
    var first = FIELDS.filter(function (k) { return e[k]; })[0];
    if (first) { setStatus('Please check the highlighted fields.', true); document.getElementById('f-' + first).focus(); return; }
    if (v.website) { done(v.name); return; } // a bot filled the hidden field: look successful, send nothing
    if (cfg.TURNSTILE_SITE_KEY && !tsToken) { setStatus('Please complete the quick verification above the button.', true); return; }

    sending = true; submitBtn.disabled = true; setStatus('Sending…');
    var ctl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 25000);
    fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        name: v.name, company: v.company, email: v.email, phone: v.phone,
        instagram: v.instagram ? '@' + v.instagram : '', services: v.services, message: v.message,
        consent: v.consent, website: v.website, token: tsToken
      }),
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j }; });
    }).then(function (res) {
      if (res.ok) { done(v.name); return; }
      if (res.status === 400 && res.j && res.j.fields) { showErrors(res.j.fields); setStatus('Please check the highlighted fields.', true); }
      else if (res.status === 429) setStatus('You’ve sent a few requests already. Please try again later, or email us at ' + email + '.', true);
      else if (res.status === 403 && res.j && res.j.error === 'origin') setStatus('This web address isn’t set up to send enquiries yet. Please email us at ' + email + '.', true);
      else if (res.status === 403) setStatus('We couldn’t verify that request. Please complete the verification again.', true);
      else setStatus('Sorry, that didn’t go through. Please try again, or email us at ' + email + '.', true);
      resetTurnstile();
    }).catch(function () {
      setStatus('Sorry, that didn’t go through. Please check your connection, or email us at ' + email + '.', true);
      resetTurnstile();
    }).then(function () { clearTimeout(timer); sending = false; submitBtn.disabled = false; });
  });

  function done(name) {
    var first = squash(name).split(' ')[0] || '';
    var box = document.createElement('div');
    box.className = 'done'; box.setAttribute('role', 'status'); box.tabIndex = -1;
    var lab = document.createElement('p'); lab.className = 'label'; lab.textContent = 'Request received';
    var h = document.createElement('h3'); h.className = 'h2';
    h.appendChild(document.createTextNode('Thank you' + (first ? ', ' + first : '') + '. '));
    var em = document.createElement('span'); em.className = 'em'; em.textContent = 'Talk soon.'; h.appendChild(em);
    var p = document.createElement('p'); p.className = 'muted';
    p.textContent = 'We have your details and will get back to you using the email or number you shared.';
    var again = document.createElement('button');
    again.type = 'button'; again.className = 'btn done-again';
    again.innerHTML = 'Send another enquiry <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
    again.addEventListener('click', function () {
      // back to an empty form: fields cleared, errors and status cleared, a fresh verification
      box.remove(); form.classList.remove('is-done');
      form.reset(); showErrors({}); setStatus(''); resetTurnstile();
      var first = form.querySelector('input:not([type=hidden]):not([tabindex="-1"])');
      if (first) first.focus({ preventScroll: true });
      form.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
    box.appendChild(lab); box.appendChild(h); box.appendChild(p); box.appendChild(again);
    // keep the form (and its verification widget) in place, just hidden, so it can be used again
    form.classList.add('is-done'); form.appendChild(box); box.focus();
  }
})();
