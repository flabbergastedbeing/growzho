/* Growzho — interactions. One entrance per section, no decoration. Respects prefers-reduced-motion. */
(function () {
  'use strict';
  window.GZ_MAIN = true;

  var html = document.documentElement;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var save = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };

  /* ---------- hero headline: the only line-mask reveal ---------- */
  var heroTitle = $('#hero-title');
  if (heroTitle) $$('.ln > span', heroTitle).forEach(function (s, i) { s.style.setProperty('--i', i); });
  // the hero entrance (and the hero gradient / reel) starts after the preloader opens, or right away without it
  var heroStarted = false;
  function startHero(fromPreloader) {
    if (heroStarted) return; heroStarted = true;
    if (fromPreloader) html.classList.add('from-pl');
    html.classList.add('ready');
    if (heroTitle) heroTitle.classList.add('in');
    var hgl = $('#hero-gl');
    if (hgl && window.GZGL) window.GZGL.plane(hgl);
    $$('video.reel-media').forEach(function (v) { if (!reduce) { var pr = v.play && v.play(); if (pr && pr.catch) pr.catch(function () {}); } });
  }
  if (html.classList.contains('pl-pending') && window.GZ_PRELOAD) {
    try { window.GZ_PRELOAD(function () { startHero(true); }); } catch (e) { html.classList.remove('pl-pending'); startHero(false); }
  } else {
    html.classList.remove('pl-pending');
    requestAnimationFrame(function () { requestAnimationFrame(function () { startHero(false); }); });
  }

  /* ---------- one entrance per section: 16px fade-up, 60ms stagger ---------- */
  var reveals = $$('[data-reveal]');
  reveals.forEach(function (el) {
    var sibs = $$(':scope > [data-reveal]', el.parentElement);
    if (sibs.length > 1) el.style.setProperty('--i', sibs.indexOf(el));
  });
  // children of [data-stagger] cascade; media slots wipe in sequence
  $$('[data-stagger]').forEach(function (g) { Array.prototype.forEach.call(g.children, function (ch, k) { ch.style.setProperty('--k', k); }); });
  $$('.sector-media').forEach(function (g) { $$('.shot-box', g).forEach(function (b, k) { b.style.setProperty('--k', k); }); });
  $$('[data-stagger]:not([data-reveal])').forEach(function (g) { if (!g.closest('[data-reveal]')) reveals.push(g); });
  if ('IntersectionObserver' in window && !reduce) {
    var ro = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    reveals.forEach(function (el) { ro.observe(el); });
  } else reveals.forEach(function (el) { el.classList.add('in'); });

  /* ---------- contact gradient, started when near ---------- */
  ['#panel-gl'].forEach(function (sel) {
    var pg = $(sel);
    if (!pg || !window.GZGL) return;
    var startPlane = function () { if (!pg.dataset.on) { pg.dataset.on = '1'; window.GZGL.plane(pg); } };
    if ('IntersectionObserver' in window) {
      var po = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { startPlane(); po.disconnect(); } }, { rootMargin: '400px' });
      po.observe(pg);
    } else startPlane();
  });

  /* ---------- Growzho card: tilt to the pointer, soft glare, click to flip ---------- */
  var holo = $('#holo'), hc = $('#holo-card');
  if (holo && hc) {
    var zoneH = $('.hero-side') || holo, reelFig = $('.reel');
    var tRX = 0, tRY = 0, rx = 0, ry = 0, tGX = 50, tGY = 30, gx = 50, gy = 30, hand = false;
    var flipT = 0, flip = 0, t0h = performance.now(), visibleH = true, rafH = 0;
    var clampN = function (v, a, b) { return v < a ? a : v > b ? b : v; };
    var fineH = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;   // tilt follows a mouse only; touch flips on tap
    if (fineH) zoneH.addEventListener('pointermove', function (e) {
      var r = hc.getBoundingClientRect();
      var px = clampN((e.clientX - r.left) / r.width, -0.4, 1.4), py = clampN((e.clientY - r.top) / r.height, -0.4, 1.4);
      tRY = (px - 0.5) * 30; tRX = (0.5 - py) * 24; tGX = px * 100; tGY = py * 100; hand = true; if (reelFig) reelFig.classList.add('used'); kickH();
    }, { passive: true });
    zoneH.addEventListener('pointerleave', function () { hand = false; kickH(); });
    var doFlip = function () { flipT += 180; hc.setAttribute('aria-pressed', String((flipT / 180) % 2 === 1)); if (reelFig) reelFig.classList.add('used'); kickH(); };
    hc.addEventListener('click', doFlip);
    function frameH(now) {
      rafH = 0;
      if (!hand && !reduce) {           // idle: a slow figure-of-eight drift
        var s = (now - t0h) / 1000;
        tRY = Math.sin(s * 0.55) * 14; tRX = Math.sin(s * 0.9 + 1) * 7;
        tGX = 50 + Math.sin(s * 0.55) * 38; tGY = 35 + Math.sin(s * 0.9 + 1) * 25;
      } else if (!hand) { tRY = tRX = 0; tGX = 50; tGY = 30; }
      var k = reduce ? 1 : 0.09;
      rx += (tRX - rx) * k; ry += (tRY - ry) * k; gx += (tGX - gx) * k; gy += (tGY - gy) * k;
      flip += (flipT - flip) * (reduce ? 1 : 0.085);
      if (Math.abs(flipT - flip) < 0.05) flip = flipT;
      hc.style.transform = 'rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + (ry + flip).toFixed(2) + 'deg)';
      hc.style.setProperty('--gx', gx.toFixed(1) + '%'); hc.style.setProperty('--gy', gy.toFixed(1) + '%');
      hc.style.setProperty('--glare', (0.25 + Math.min(1, Math.hypot(rx, ry) / 22) * 0.45).toFixed(3));
      holo.style.setProperty('--sx', (-ry * 0.6).toFixed(1) + 'px'); holo.style.setProperty('--ss', (1 - Math.abs(rx) / 120).toFixed(3));
      var settled = !hand && reduce && flip === flipT;
      if (visibleH && !document.hidden && !settled) rafH = requestAnimationFrame(frameH);
    }
    function kickH() { if (!rafH) rafH = requestAnimationFrame(frameH); }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visibleH = es[0].isIntersecting; if (visibleH) kickH(); }).observe(holo);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) kickH(); });
    kickH();
  }

  /* ---------- About camera: a quiet illustration that belongs to the headline ----------
     - the SVG viewBox is cropped to the drawing (every pose stays inside the rest pose's box, measured),
       so the frame hugs the tripod instead of a mostly empty 400x320 box
     - one tour the first time it is 40% in view, then still
     - desktop only (fine pointer): gentle following while the pointer is over the left About column,
       tilt capped at ~60% of its range, back to rest after 1.5s idle
     - reduced motion: static pose; touch: static after the single tour
     - decorative: aria-hidden, no role/label */
  var camEl = $('#about-cam');
  // built only when the About section is getting close, so it costs nothing during page load
  function initCam() {
    try {
      var HL = window.HL, fig = window.GZ_CAMERA;
      camEl.setAttribute('data-hairline', fig.name);
      camEl.setAttribute('aria-hidden', 'true');
      var csvg = HL.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true', focusable: 'false' }, camEl);
      var SWING = fig.range[1] * 0.6;                      // ~60% of the default tilt range
      fig.mount({ stage: camEl, svg: csvg, read: { set textContent(v) {} } }, SWING);
      // crop: rest-pose bbox + 6% padding
      // crop: rest-pose bbox + 6% padding, none below the feet, so the floor line is the box's bottom edge
      var bb = csvg.getBBox(), padX = bb.width * 0.06, padY = bb.height * 0.06;
      var vb = { x: bb.x - padX, y: bb.y - padY, w: bb.width + padX * 2, h: bb.height + padY };
      csvg.setAttribute('viewBox', vb.x.toFixed(1) + ' ' + vb.y.toFixed(1) + ' ' + vb.w.toFixed(1) + ' ' + vb.h.toFixed(1));
      camEl.style.setProperty('--cam-ar', (vb.w / vb.h).toFixed(4));
      camEl.style.setProperty('--cam-floor', '1px');

      // the engine reads pointers as if its stage were the full 400x320 box; map real pointer
      // positions into the cropped (and mirrored: it faces right) viewBox before handing them over
      var send = function (type, cx, cy) {
        var r = camEl.getBoundingClientRect();
        var fx = 1 - (cx - r.left) / r.width, fy = (cy - r.top) / r.height;
        var vx = vb.x + fx * vb.w, vy = vb.y + fy * vb.h;
        camEl.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', pointerId: 1, clientX: r.left + vx / 400 * r.width, clientY: r.top + vy / 320 * r.height }));
      };
      var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
      var zoneC = $('.about-head');
      if (!reduce && fine && zoneC) {
        var idle = 0;
        zoneC.addEventListener('pointermove', function (e) {
          if (e.pointerType !== 'mouse') return;
          send('pointermove', e.clientX, e.clientY);
          clearTimeout(idle); idle = setTimeout(function () { send('pointerleave', 0, 0); }, 1500);
        });
        zoneC.addEventListener('pointerleave', function () { clearTimeout(idle); send('pointerleave', 0, 0); });
      }
      if (!reduce && 'IntersectionObserver' in window) {
        var tourIO = new IntersectionObserver(function (es) {
          if (es[0].isIntersecting) { HL.tour(camEl, fig.tour, function () {}); tourIO.disconnect(); }
        }, { threshold: 0.4 });
        tourIO.observe(camEl);
      }
    } catch (e) { camEl.hidden = true; }
  }
  /* ---------- café sector: hairline cup and saucer (same engine as the camera), built when near ---------- */
  var cupEl = $('#cafe-cup');
  function initCup() {
    try {
      var HL = window.HL, fig = window.GZ_CUP;
      cupEl.setAttribute('data-hairline', fig.name);
      var svg = HL.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true', focusable: 'false' }, cupEl);
      fig.mount({ stage: cupEl, svg: svg, read: { set textContent(v) {} } });
      var bb = svg.getBBox(), px = bb.width * 0.08, py = bb.height * 0.08;
      var vb = { x: bb.x - px, y: bb.y - py, w: bb.width + px * 2, h: bb.height + py + 2 };   // no padding under the saucer
      svg.setAttribute('viewBox', vb.x.toFixed(1) + ' ' + vb.y.toFixed(1) + ' ' + vb.w.toFixed(1) + ' ' + vb.h.toFixed(1));
      cupEl.style.setProperty('--cup-ar', (vb.w / vb.h).toFixed(4));
      // map pointers over the whole sector into the engine's 400x320 box (x across the sector drives the handle)
      var sector = cupEl.closest('.sector'), fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
      var send = function (type, cx) {
        var r = sector.getBoundingClientRect(), c = cupEl.getBoundingClientRect();
        var vx = 40 + ((cx - r.left) / r.width) * 320;
        cupEl.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', pointerId: 1, clientX: c.left + vx / 400 * c.width, clientY: c.top + c.height / 2 }));
      };
      if (!reduce && fine && sector) {
        sector.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') send('pointermove', e.clientX); });
        sector.addEventListener('pointerleave', function () { send('pointerleave', 0); });
      }
      if (!reduce && 'IntersectionObserver' in window) {
        var tio = new IntersectionObserver(function (es) {
          if (es[0].isIntersecting) { HL.tour(cupEl, fig.tour, function () {}); tio.disconnect(); }
        }, { threshold: 0.5 });
        tio.observe(cupEl);
      }
    } catch (e) { cupEl.hidden = true; }
  }
  if (cupEl && window.HL && window.GZ_CUP) {
    if ('IntersectionObserver' in window) {
      var cupIO = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { cupIO.disconnect(); initCup(); } }, { rootMargin: '900px 0px' });
      cupIO.observe(cupEl);
    } else initCup();
  }

  if (camEl && window.HL && window.GZ_CAMERA) {
    if ('IntersectionObserver' in window) {
      var camIO = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { camIO.disconnect(); initCam(); } }, { rootMargin: '900px 0px' });
      camIO.observe(camEl);
    } else initCam();
  }

  /* ---------- showreel: pause for reduced motion ---------- */
  $$('video.reel-media').forEach(function (v) {
    if (reduce) { v.removeAttribute('autoplay'); v.pause(); v.controls = true; }
  });

  /* ---------- REC timecode (framing for the reel only) ---------- */
  var rec = $('#rec-time');
  if (rec && !reduce) {
    var t0 = Date.now(), pad = function (n) { return (n < 10 ? '0' : '') + n; };
    setInterval(function () {
      if (document.hidden) return;
      var s = Math.floor((Date.now() - t0) / 1000);
      rec.textContent = pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
    }, 1000);
  }

  /* ---------- theme: light by default; the visitor's choice is remembered ---------- */
  function themeLabels() {
    var dark = html.getAttribute('data-gz') === 'dark';
    $$('[data-theme-toggle]').forEach(function (b) { b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode'); var l = b.querySelector('.t-lbl'); if (l) l.textContent = dark ? 'Night' : 'Day'; });
  }
  themeLabels();
  function setTheme(next) { html.setAttribute('data-gz', next); save('gz-theme-v2', next); themeLabels(); }
  // switching: the new theme spreads out in a circle from the button that was pressed
  // (View Transitions where supported; elsewhere a short colour cross-fade; instant with reduced motion)
  var themeBusy = false;
  $$('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (themeBusy) return;
      var next = html.getAttribute('data-gz') === 'dark' ? 'light' : 'dark';
      html.classList.add('theme-anim');
      if (reduce) { setTheme(next); return; }
      if (!document.startViewTransition) {
        html.classList.add('theme-fade'); setTheme(next);
        setTimeout(function () { html.classList.remove('theme-fade'); }, 520);
        return;
      }
      var r = btn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      var end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      themeBusy = true;
      var vt = document.startViewTransition(function () { setTheme(next); });
      vt.ready.then(function () {
        html.animate({ clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + end + 'px at ' + x + 'px ' + y + 'px)'] },
          { duration: 700, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' });
      }).catch(function () {});
      vt.finished.then(function () { themeBusy = false; }, function () { themeBusy = false; });
    });
  });

  /* ---------- nav: hide on scroll down, mark the active section ---------- */
  var nav = $('#nav'), lastY = scrollY, menuOpen = false, ticking = false;
  var links = $$('.nav-links a'), secs = links.map(function (a) { return $(a.getAttribute('href')); });
  var steps = $('#steps'), stepItems = steps ? $$('.step', steps) : [];
  function onScroll() {
    ticking = false;
    var y = scrollY;
    if (nav) {
      nav.classList.toggle('scrolled', y > 8);
      if (!menuOpen) nav.classList.toggle('hide', y > lastY && y > innerHeight * 0.6);
    }
    lastY = y;
    var line = innerHeight * 0.35, cur = -1;
    secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top <= line) cur = i; });
    links.forEach(function (a, i) { a.classList.toggle('on', i === cur); if (i === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    if (steps) {
      var r = steps.getBoundingClientRect();
      var p = reduce ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.3)));
      steps.style.setProperty('--p', p.toFixed(3));
      stepItems.forEach(function (s, i) { s.classList.toggle('lit', p >= (i + 0.15) / stepItems.length); });
    }
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  window.addEventListener('resize', function () { requestAnimationFrame(onScroll); }, { passive: true });
  onScroll();

  /* ---------- mobile menu ---------- */
  var burger = $('.burger'), mm = $('#mmenu');
  function setMenu(open) {
    menuOpen = open;
    html.classList.toggle('menu-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
    if (burger) { burger.setAttribute('aria-expanded', String(open)); burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); }
    if (open && nav) nav.classList.remove('hide');
    if (mm) mm.inert = !open;
  }
  if (mm) mm.inert = true;
  // keep focus inside the open menu (burger + menu links)
  document.addEventListener('keydown', function (e) {
    if (!menuOpen || e.key !== 'Tab' || !mm) return;
    var f = [burger].concat($$('a, button', mm)).filter(Boolean);
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  if (burger) burger.addEventListener('click', function () { setMenu(!menuOpen); });
  $$('#mmenu a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menuOpen) { setMenu(false); if (burger) burger.focus(); } });
  window.addEventListener('resize', function () { if (innerWidth > 900 && menuOpen) setMenu(false); });

  /* ---------- FAQ: one open at a time ---------- */
  $$('.faq details').forEach(function (d) {
    d.addEventListener('toggle', function () { if (d.open) $$('.faq details').forEach(function (o) { if (o !== d) o.open = false; }); });
  });
})();
