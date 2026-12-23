/*
 * Growzho preloader: "your channels, composed by one studio".
 * Six platform glyphs draw in as hairlines while the page really loads, gather into the centre,
 * and resolve into the Growzho G. Then the page opens and the hero continues the motion.
 *
 *   Assemble  >= 700ms, paced by real loading (fonts 25% / load 50% / first paint 25%), hard cap 2.4s
 *   Compose   650ms   tiles slide in and fade; the G draws its outline, then fills ember
 *   Open      700ms   the stage lifts; onOpen() fires 200ms before the end so the hero reveal overlaps it
 *   Cached page: row shown drawn, then Compose + Open (~1.35s). Any click, tap, scroll or key: straight to Open.
 *
 * Runs only when theme-init.js set html.pl-pending (home page, first visit this session, no reduced motion,
 * no deep anchor, not automated). DOM calls only, no inline styles: CSP-safe.
 * Original (reference only, not shipped): reference/original-preloader/.
 */
(function () {
  'use strict';
  var GLYPHS = [   // Instagram, YouTube, Facebook, WhatsApp, Meta, Telegram: [optical centre x, y, path in a 100x100 box]
    [50, 50, 'M34 18H66Q82 18 82 34V66Q82 82 66 82H34Q18 82 18 66V34Q18 18 34 18ZM50 36A14 14 0 1 0 50.01 36ZM67 27A2.5 2.5 0 1 0 67.01 27Z'],
    [50, 50, 'M26 25C16 25 14 29 14 50C14 71 16 75 26 75H74C84 75 86 71 86 50C86 29 84 25 74 25ZM42 37L65 50L42 63Z'],
    [51, 52, 'M57 20C49 20 44 24 42 31C41 34 41 38 41 43H32V54H41V84H56V54H68L70 43H56V37C56 34 57 32 61 32H70V20H57Z'],
    [50, 50, 'M50 16A34 34 0 1 1 33.8 79.7L17 84L21 67.8A34 34 0 0 1 50 16ZM38 33Q31 36 32 46Q35 62 54 70Q64 73 69 66L62 57L56 60Q46 55 43 45L46 39Z'],
    [56, 53, 'M56 53C50 43 45 36 37 36A17 17 0 0 0 37 70C45 70 50 63 56 53C62 43 67 36 75 36A17 17 0 0 1 75 70C67 70 62 63 56 53Z'],
    [49, 50, 'M50 14A36 36 0 1 0 50.01 14ZM27 50L71 32L62 71L48 61L40 69V57L63 39L36 54Z']
  ];
  var NS = 'http://www.w3.org/2000/svg', html = document.documentElement;
  var HARD = 3600, MIN = 700, CAP = 2400, COMPOSE = 650, OPEN = 700, OVERLAP = 200;

  function el(tag, cls, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
  function sv(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function curve(t) { return t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3); }

  window.GZ_PRELOAD = function (onOpen) {
    if (!html.classList.contains('pl-pending')) { onOpen(); return; }
    // slow connection: if we couldn't even start before the cap, step aside and show the page now
    if (performance.now() > HARD - COMPOSE - OPEN - 300) { html.classList.remove('pl-pending'); onOpen(); return; }
    try { sessionStorage.setItem('gz-seen', '1'); } catch (e) {}
    var main = document.getElementById('main'); if (main) main.setAttribute('aria-busy', 'true');
    // cached repeat visit (new session): the document body wasn't downloaded, or everything is already in
    // cached repeat visit: the stylesheet and scripts came from the HTTP cache (transferSize 0) or were revalidated with a 304
    var res = performance.getEntriesByType ? performance.getEntriesByType('resource').filter(function (r) { return /\.(css|js)(\?|$)/.test(r.name); }) : [];
    var cached = document.readyState === 'complete' || (res.length > 1 && res.every(function (r) { return r.transferSize === 0 || (r.encodedBodySize > 0 && r.transferSize < r.encodedBodySize); }));

    // ---- build ----
    var root = el('div', 'pl', document.body); root.setAttribute('aria-hidden', 'true');
    var lab = el('p', 'pl-label meta', root); el('i', 'pl-dot', lab); lab.appendChild(document.createTextNode('Growzho'));
    var stage = el('div', 'pl-stage', root), row = el('div', 'pl-row', stage), tiles = [], inks = [];
    GLYPHS.forEach(function (g, i) {
      var t = el('span', 'pl-tile', row); t.style.setProperty('--i', i);
      var s = sv('svg', { viewBox: '0 0 100 100' }, t);
      var p = sv('path', { d: g[2], pathLength: 1, transform: 'translate(50 50) scale(.6) translate(' + (-g[0]) + ' ' + (-g[1]) + ')' }, s);
      tiles.push(t); inks.push(p);
    });
    var mark = el('span', 'pl-mark', stage), msv = sv('svg', { viewBox: '0 0 100 100' }, mark), mpath = sv('path', { pathLength: 1 }, msv);
    var inl = document.querySelector('#gz path');   // sprite already in the page (preview bundle), else fetch the cached file
    if (inl) mpath.setAttribute('d', inl.getAttribute('d')); else fetch('/assets/img/mark.svg').then(function (r) { return r.text(); }).then(function (t) { var m = t.match(/id="gz"[\s\S]*? d="([^"]+)"/); if (m) mpath.setAttribute('d', m[1]); }).catch(function () {});
    var foot = el('div', 'pl-foot', root), track = el('span', 'pl-track', foot), fill = el('span', 'pl-fill', track), count = el('span', 'pl-count meta', foot);
    count.textContent = '000';

    // ---- real loading progress ----
    var real = 0, done = {}, W = { fonts: .25, load: .5, paint: .25 };
    function mark1(k) { if (done[k]) return; done[k] = 1; real = 0; for (var key in done) real += W[key]; }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { mark1('fonts'); }, function () { mark1('fonts'); }); else mark1('fonts');
    function onLoad() { mark1('load'); requestAnimationFrame(function () { requestAnimationFrame(function () { mark1('paint'); }); }); }
    if (document.readyState === 'complete') onLoad(); else window.addEventListener('load', onLoad);

    // ---- timeline ----
    var t0 = 0, shown = 0,   // timings count from navigation start (performance.now() origin)
    last = -1, raf = 0, timers = [], phase = 'assemble';
    function set(v) {
      root.style.setProperty('--p', v.toFixed(4));
      inks.forEach(function (p, i) { p.style.setProperty('--d', (1 - Math.min(1, Math.max(0, v * 6 - i))).toFixed(3)); });
      var n = Math.round(v * 100); if (n !== last) { last = n; count.textContent = ('00' + n).slice(-3); }
    }
    function step(now) {
      var el_ = now - t0;
      var target = el_ >= CAP ? 1 : Math.min(curve(el_ / MIN), real + 0.08);
      shown += (target - shown) * (el_ >= CAP ? 0.35 : 0.25);
      if (target - shown < 0.01) shown = target;
      set(shown);
      if (shown >= 1 && el_ >= MIN) return compose();
      raf = requestAnimationFrame(step);
    }
    function compose() {
      if (phase !== 'assemble') return; phase = 'compose'; set(1);
      var sr = stage.getBoundingClientRect(), cx = sr.left + sr.width / 2, cy = sr.top + sr.height / 2;
      tiles.forEach(function (t) { var r = t.getBoundingClientRect(); t.style.setProperty('--dx', (cx - r.left - r.width / 2).toFixed(1) + 'px'); t.style.setProperty('--dy', (cy - r.top - r.height / 2).toFixed(1) + 'px'); });
      root.classList.add('compose');
      timers.push(setTimeout(open, COMPOSE));
    }
    function open() {
      if (phase === 'open' || phase === 'gone') return; phase = 'open';
      cancelAnimationFrame(raf); timers.forEach(clearTimeout); timers = [];
      html.classList.remove('pl-pending');               // the page is visible underneath now (keydown: before focus moves)
      root.classList.add('open');
      timers.push(setTimeout(function () { if (main) main.removeAttribute('aria-busy'); onOpen(); }, OPEN - OVERLAP));
      timers.push(setTimeout(cleanup, OPEN + 60));
      off();
    }
    function cleanup() {
      phase = 'gone'; cancelAnimationFrame(raf); timers.forEach(clearTimeout); timers = []; off();
      window.removeEventListener('load', onLoad);
      html.classList.remove('pl-pending'); if (main) main.removeAttribute('aria-busy');
      root.remove();
    }
    // ---- skip: click, tap, scroll or any key goes straight to Open ----
    var EV = ['pointerdown', 'wheel', 'touchmove', 'keydown'];
    function skip() { if (phase === 'assemble' || phase === 'compose') { set(1); open(); } }
    function persisted(e) { if (e.persisted) { cleanup(); onOpen(); } }
    function off() { EV.forEach(function (n) { window.removeEventListener(n, skip, true); }); window.removeEventListener('pageshow', persisted); }
    EV.forEach(function (n) { window.addEventListener(n, skip, { capture: true, passive: true }); });
    window.addEventListener('pageshow', persisted);

    if (cached) { set(1); root.classList.add('cached'); timers.push(setTimeout(compose, 120)); }
    else raf = requestAnimationFrame(step);
  };
})();
