/*
 * /admin — sign in with the admin account, read / search / export / delete enquiries.
 * Talks to Supabase's REST API directly (no SDK). Who may read is decided by the database
 * (row-level security + admins table), not by this page.
 * Session tokens live in sessionStorage only (gone when the tab closes).
 * All submission data is inserted with textContent — never as HTML.
 */
(function () {
  'use strict';
  var cfg = window.GZ_CONFIG || {};
  var URL_ = String(cfg.SUPABASE_URL || '').replace(/\/+$/, ''), KEY = cfg.SUPABASE_ANON_KEY || '';
  var $ = function (id) { return document.getElementById(id); };
  var html = document.documentElement;
  var SERVICES = ['Social media management', 'Photography', 'Reels and videography', 'Content strategy', 'Branding and design', 'Paid ads', 'Website or landing page'];
  var SKEY = 'gz-admin-session';
  var session = null, rows = [], openId = null, confirmId = null;

  /* theme toggle (shared look with the site) */
  document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
    var lab = function () { var d = html.getAttribute('data-gz') === 'dark'; b.querySelector('.t-lbl').textContent = d ? 'Night' : 'Day'; };
    lab();
    b.addEventListener('click', function () {
      var n = html.getAttribute('data-gz') === 'dark' ? 'light' : 'dark';
      html.setAttribute('data-gz', n); try { localStorage.setItem('gz-theme-v2', n); } catch (e) {} lab();
    });
  });
  window.GZ_MAIN = true; html.classList.add('ready');

  function show(view) { ['v-setup', 'v-login', 'v-denied', 'v-dash'].forEach(function (v) { $(v).hidden = v !== view; }); $('ad-out').hidden = !(view === 'v-dash' || view === 'v-denied'); }

  function save(s) { session = s; try { if (s) sessionStorage.setItem(SKEY, JSON.stringify(s)); else sessionStorage.removeItem(SKEY); } catch (e) {} }
  function load() { try { return JSON.parse(sessionStorage.getItem(SKEY) || 'null'); } catch (e) { return null; } }

  function api(path, opts) {
    opts = opts || {};
    var h = { apikey: KEY, 'Content-Type': 'application/json' };
    if (session && session.access_token) h.Authorization = 'Bearer ' + session.access_token;
    for (var k in (opts.headers || {})) h[k] = opts.headers[k];
    return fetch(URL_ + path, { method: opts.method || 'GET', headers: h, body: opts.body, credentials: 'omit', cache: 'no-store' });
  }

  function tokenFrom(j) { return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, email: j.user && j.user.email }; }

  function fresh() {
    if (!session) return Promise.reject(new Error('no session'));
    if (Date.now() < session.expires_at - 60000) return Promise.resolve();
    return fetch(URL_ + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, credentials: 'omit',
      body: JSON.stringify({ refresh_token: session.refresh_token })
    }).then(function (r) { if (!r.ok) throw new Error('refresh'); return r.json(); })
      .then(function (j) { save(tokenFrom(j)); });
  }

  function signOut() {
    var t = session && session.access_token;
    save(null);
    if (t) fetch(URL_ + '/auth/v1/logout', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + t }, credentials: 'omit' }).catch(function () {});
    rows = []; $('ad-list').textContent = ''; $('ad-who').textContent = '';
    show('v-login');
  }
  $('ad-out').addEventListener('click', signOut);

  /* sign in */
  $('ad-login').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('ad-login-btn'); btn.disabled = true; $('ad-login-err').textContent = '';
    fetch(URL_ + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, credentials: 'omit',
      body: JSON.stringify({ email: $('ad-email').value.trim(), password: $('ad-pw').value })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        $('ad-pw').value = '';
        if (!res.ok) { $('ad-login-err').textContent = 'That email and password don’t match.'; return; }
        save(tokenFrom(res.j)); start();
      })
      .catch(function () { $('ad-login-err').textContent = 'Could not reach the server. Try again.'; })
      .then(function () { btn.disabled = false; });
  });

  /* access check + load */
  function start() {
    fresh().then(function () { return api('/rest/v1/rpc/is_admin', { method: 'POST', body: '{}' }); })
      .then(function (r) { return r.ok ? r.json() : false; })
      .then(function (isAdmin) {
        $('ad-who').textContent = session.email || '';
        if (isAdmin !== true) { show('v-denied'); return; }
        show('v-dash'); fetchRows();
      })
      .catch(function () { save(null); show('v-login'); });
  }

  function fetchRows() {
    $('ad-err').textContent = '';
    fresh().then(function () { return api('/rest/v1/submissions?select=*&order=created_at.desc&limit=5000'); })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { rows = Array.isArray(d) ? d : []; render(); })
      .catch(function () { $('ad-err').textContent = 'Could not load submissions. Sign in again or check your Supabase settings.'; });
  }
  $('ad-refresh').addEventListener('click', fetchRows);

  /* filters */
  var sel = $('ad-svc');
  SERVICES.forEach(function (s) { var o = document.createElement('option'); o.value = s; o.textContent = s; sel.appendChild(o); });
  $('ad-q').addEventListener('input', render); sel.addEventListener('change', render);

  function shown() {
    var q = $('ad-q').value.trim().toLowerCase(), s = sel.value;
    return rows.filter(function (r) {
      if (s && (r.services || []).indexOf(s) < 0) return false;
      if (!q) return true;
      return [r.full_name, r.email, r.phone, r.company, r.instagram, r.message].concat(r.services || [])
        .some(function (x) { return String(x || '').toLowerCase().indexOf(q) >= 0; });
    });
  }

  var fmt = function (iso) { try { return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return iso; } };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; }
  var IG = /^@[A-Za-z0-9._]{1,30}$/, MAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, PHONE = /^\+?[\d\s().-]{6,30}$/;

  function render() {
    var list = $('ad-list'), data = shown();
    list.textContent = '';
    $('ad-count').textContent = data.length + ' of ' + rows.length;
    if (!data.length) { list.appendChild(el('li', 'ad-empty', rows.length ? 'No submissions match.' : 'No submissions yet.')); return; }
    data.forEach(function (r) {
      var li = el('li', 'ad-row' + (openId === r.id ? ' open' : ''));
      var sum = el('button', 'ad-sum'); sum.type = 'button'; sum.setAttribute('aria-expanded', String(openId === r.id));
      sum.appendChild(el('span', 'mono muted', fmt(r.created_at)));
      var who = el('span', 'ad-who'); who.appendChild(el('b', null, r.full_name)); who.appendChild(el('em', null, r.company)); sum.appendChild(who);
      sum.appendChild(el('span', 'ad-mail', r.email));
      sum.appendChild(el('span', 'mono muted ad-svcs', (r.services || []).join(' · ') || '—'));
      sum.appendChild(el('span', 'ad-caret', openId === r.id ? '−' : '+'));
      sum.addEventListener('click', function () { openId = openId === r.id ? null : r.id; confirmId = null; render(); });
      li.appendChild(sum);
      if (openId === r.id) li.appendChild(detail(r));
      list.appendChild(li);
    });
  }

  function link(text, href) { var a = el('a', 'link', text); a.href = href; return a; }
  function detail(r) {
    var d = el('div', 'ad-detail'), dl = el('dl', 'facts');
    function row(k, v) { var w = el('div'); w.appendChild(el('dt', null, k)); var dd = el('dd'); if (v instanceof Node) dd.appendChild(v); else dd.textContent = v || '—'; w.appendChild(dd); dl.appendChild(w); }
    row('Name', r.full_name);
    row('Email', MAIL.test(r.email || '') ? link(r.email, 'mailto:' + r.email) : r.email);
    row('Phone', PHONE.test(r.phone || '') ? link(r.phone, 'tel:' + r.phone.replace(/[^\d+]/g, '')) : r.phone);
    row('Company', r.company);
    if (r.instagram && IG.test(r.instagram)) { var a = link(r.instagram + ' ↗', 'https://www.instagram.com/' + r.instagram.slice(1) + '/'); a.target = '_blank'; a.rel = 'noopener noreferrer'; row('Instagram', a); }
    else row('Instagram', r.instagram);
    row('Services', (r.services || []).join(', ') || 'None selected');
    row('Consent', r.consent_at ? fmt(r.consent_at) : '—');
    d.appendChild(dl);
    d.appendChild(el('p', 'ad-msg', r.message));
    var act = el('div', 'ad-act');
    if (confirmId === r.id) {
      act.appendChild(el('span', null, 'Delete this enquiry permanently?'));
      var yes = el('button', 'btn sm', 'Yes, delete'); yes.type = 'button'; yes.addEventListener('click', function () { del(r.id, yes); });
      var no = el('button', 'btn sm ghost', 'Cancel'); no.type = 'button'; no.addEventListener('click', function () { confirmId = null; render(); });
      act.appendChild(yes); act.appendChild(no);
    } else {
      var b = el('button', 'btn sm ghost', 'Delete'); b.type = 'button'; b.addEventListener('click', function () { confirmId = r.id; render(); });
      act.appendChild(b);
    }
    d.appendChild(act);
    return d;
  }

  function del(id, btn) {
    btn.disabled = true;
    fresh().then(function () { return api('/rest/v1/submissions?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=representation' } }); })
      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
      .then(function (d) {
        if (!d.length) throw new Error();
        rows = rows.filter(function (x) { return x.id !== id; }); openId = confirmId = null; render();
      })
      .catch(function () { $('ad-err').textContent = 'Could not delete that enquiry.'; btn.disabled = false; });
  }

  /* CSV that opens cleanly in Excel and can't run formulas */
  function cell(v, ok) { var s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s) && !(ok && ok.test(s))) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }
  $('ad-csv').addEventListener('click', function () {
    var data = shown(); if (!data.length) return;
    var head = ['Submitted', 'Name', 'Email', 'Phone / WhatsApp', 'Company / Brand', 'Instagram', 'Services', 'Message', 'Consent given'];
    var lines = data.map(function (r) {
      return [cell(fmt(r.created_at)), cell(r.full_name), cell(r.email), cell(r.phone, PHONE), cell(r.company), cell(r.instagram, IG), cell((r.services || []).join('; ')), cell(r.message), cell(r.consent_at ? fmt(r.consent_at) : '')].join(',');
    });
    var blob = new Blob(['﻿' + [head.map(function (h) { return cell(h); }).join(',')].concat(lines).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = 'growzho-enquiries-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
  });

  /* boot */
  if (!URL_ || !KEY || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(URL_)) { show('v-setup'); return; }
  session = load();
  if (session) start(); else show('v-login');
})();
