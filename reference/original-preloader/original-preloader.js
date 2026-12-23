/* Growzho preloader — from the original site (src/preloader), rebuilt as a classic script. */
(function () {
  'use strict';
// Glyph data for the preloader. All paths live in a 100 x 100 box and are drawn as hairlines (stroke only, no fill).
// c = the optical centre of the path, used to centre it on its tile.
var GLYPHS = [
  { label: 'YouTube', c: [50, 50], d: 'M26 25 C16 25 14 29 14 50 C14 71 16 75 26 75 H74 C84 75 86 71 86 50 C86 29 84 25 74 25 Z M42 37 L65 50 L42 63 Z' },
  { label: 'Instagram', c: [50, 50], d: 'M34 16 H66 C79 16 84 21 84 34 V66 C84 79 79 84 66 84 H34 C21 84 16 79 16 66 V34 C16 21 21 16 34 16 Z M35 23 C24 23 23 24 23 35 V65 C23 76 24 77 35 77 H65 C76 77 77 76 77 65 V35 C77 24 76 23 65 23 Z M50 33 A17 17 0 1 0 50.01 33 Z M50 40 A10 10 0 1 1 49.99 40 Z M69 27.5 A3.5 3.5 0 1 0 69.01 27.5 Z' },
  { label: 'Facebook', c: [51, 52], d: 'M57 20 C49 20 44 24 42 31 C41 34 41 38 41 43 H32 V54 H41 V84 H56 V54 H68 L70 43 H56 V37 C56 34 57 32 61 32 H70 V20 H57 Z' },
  { label: 'WhatsApp', c: [50, 50], d: 'M50 16 C31.2 16 16 31.2 16 50 C16 56.5 17.8 62.6 21 67.8 L17 84 L33.8 79.7 C38.6 82.4 44.1 84 50 84 C68.8 84 84 68.8 84 50 C84 31.2 68.8 16 50 16 Z M38.5 34 C37.5 34 36 34.5 35 36.5 C33.8 38.8 31 43.5 31 48 C31 54.5 36 62 41.5 66.5 C47.5 71.5 54 73 59 73 C63 73 67 69.5 69 67 C70.2 65.5 70.2 64.2 69.5 63.5 L63.5 57.5 C62.8 56.8 61.5 56.8 60.5 57.5 L58 59.5 C57.2 60.1 56 60.1 54.5 59.2 C52 57.8 46.5 52.8 45 50 C44 48.5 44 47.5 44.8 46.8 L47.5 44 C48.5 43 48.5 41.8 47.8 41 L41.8 35 C41 34.2 39.5 34 38.5 34 Z' },
  { label: 'Meta', c: [56, 52.5], d: 'M73.5 31 C67 31 61.5 35 56 42.5 C50.5 35 45 31 38.5 31 C26 31 16 41 16 53 C16 65 25 74 36.5 74 C44 74 50.5 69 56 60.5 C61.5 69 68 74 75.5 74 C87 74 96 65 96 53 C96 41 86 31 73.5 31 Z M36.5 65 C29.5 65 24 59.5 24 53 C24 46.5 29.5 39.5 36.5 39.5 C41.5 39.5 46.5 44 51.5 53 C46.5 61 41.5 65 36.5 65 Z M75.5 65 C70.5 65 65.5 61 60.5 53 C65.5 44 70.5 39.5 75.5 39.5 C82.5 39.5 88 46.5 88 53 C88 59.5 82.5 65 75.5 65 Z' },
  { label: 'Telegram', c: [50, 50], d: 'M50 14 C30.1 14 14 30.1 14 50 C14 69.9 30.1 86 50 86 C69.9 86 86 69.9 86 50 C86 30.1 69.9 14 50 14 Z M69.5 33.5 L61.5 71 C60.9 73.7 59.3 74.3 57 73 L45 64.2 L39.2 69.8 C38.6 70.4 38 71 36.8 71 L37.7 58.8 L59.8 38.8 C60.8 37.9 59.6 37.4 58.3 38.3 L31 55.5 L19.2 51.8 C16.6 51 16.6 49.2 19.8 47.9 L65.8 30.2 C67.9 29.4 69.8 30.7 69.5 33.5 Z' },
]

// The Growzho "G" with its rocket, traced from public/cloth-logo.jpg (white shapes only; the tagline and wordmark are left out).
  /* ------------------------------------------------------------------------------------------
   * Growzho preloader — the original site's hairline preloader, rebuilt without a framework.
   *
   *   load    six social-media tiles orbit in 3D and draw in as the page REALLY loads
   *           (fonts, window load, first paint), paced by a smooth curve so it never jumps
   *   forge   the tiles fold into the centre; the Growzho tile turns over and the mark draws itself
   *   reveal  the wordmark and "Scale your story" come in
   *   lift    the stage wipes upward onto the hero
   *
   * Built with DOM calls only (no inline style attributes), so it runs under a strict CSP.
   * Click, tap or press any key to skip. Not shown for reduced motion.
   * ------------------------------------------------------------------------------------------ */
  var NS = 'http://www.w3.org/2000/svg';
  var CAPTION = 'Scale your story';
  var T = { min: 1400, max: 5000, forge: 1650, reveal: 1500, lift: 950 };
  var ROT = [[18, -24, -12], [-12, 28, 9], [22, 16, -4], [-20, -18, 14], [12, 24, -16], [-10, -14, 7]];
  var CURVE = [[0, 0], [0.24, 0.31], [0.34, 0.34], [0.62, 0.72], [0.71, 0.74], [1, 1]];
  var clamp01 = function (v) { return v <= 0 ? 0 : v >= 1 ? 1 : v; };
  function curve(t) {
    if (t <= 0) return 0; if (t >= 1) return 1;
    for (var i = 0; i < CURVE.length - 1; i++) {
      var a = CURVE[i], b = CURVE[i + 1];
      if (t <= b[0]) return a[1] + (b[1] - a[1]) * (1 - Math.pow(1 - (t - a[0]) / (b[0] - a[0]), 3));
    }
    return 1;
  }
  function el(tag, cls, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
  function sv(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function css(e, props) { for (var k in props) e.style.setProperty(k, props[k]); return e; }

  function face(glyph, scale, hero) {
    var s = sv('svg', { 'class': 'pl-svg', viewBox: '0 0 100 100', 'aria-hidden': 'true' });
    sv('rect', { 'class': 'pl-edge dim', x: .6, y: .6, width: 98.8, height: 98.8, rx: 20 }, s);
    sv('rect', { 'class': 'pl-edge bright', x: .6, y: .6, width: 98.8, height: 98.8, rx: 20 }, s);
    sv('rect', { 'class': 'pl-dash', x: 9, y: 9, width: 82, height: 82, rx: 13 }, s);
    sv('path', { 'class': 'pl-tick', d: 'M50 .6V6M99.4 50H94M50 99.4V94M.6 50H6' }, s);
    var g = sv('g', { transform: 'translate(50 50) scale(' + scale + ') translate(' + (-glyph.c[0]) + ' ' + (-glyph.c[1]) + ')' }, s);
    sv('path', { 'class': 'pl-ghost', d: glyph.d }, g);
    sv('path', { 'class': 'pl-ink' + (hero ? ' hero' : ''), d: glyph.d, pathLength: 1 }, g);
    return s;
  }
  function layers(parent, n) { for (var i = 0; i < n; i++) css(el('span', 'pl-layer', parent), { '--k': ((i + 1) / n).toFixed(3) }); }

  function trackReal(onChange) {
    var w = { fonts: 0.25, load: 0.5, paint: 0.25 }, done = {};
    var mark = function (k) { if (!done[k]) { done[k] = true; var s = 0; for (var key in w) if (done[key]) s += w[key]; onChange(s); } };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { mark('fonts'); }, function () { mark('fonts'); });
    else mark('fonts');
    var onLoad = function () { mark('load'); requestAnimationFrame(function () { requestAnimationFrame(function () { mark('paint'); }); }); };
    if (document.readyState === 'complete') onLoad(); else window.addEventListener('load', onLoad, { once: true });
  }

  window.GZ_PRELOAD = function (onLift) {
    var n = GLYPHS.length, html = document.documentElement;
    html.classList.add('preloading');

    var root = el('div', 'pl', document.body);
    root.setAttribute('role', 'progressbar'); root.setAttribute('aria-label', 'Growzho is loading');
    root.setAttribute('aria-valuemin', '0'); root.setAttribute('aria-valuemax', '100'); root.setAttribute('aria-valuenow', '0');
    root.setAttribute('data-phase', 'load');

    var cam = el('div', 'pl-cam', root); cam.setAttribute('aria-hidden', 'true');
    var rig = el('div', 'pl-rig', cam), ring = el('div', 'pl-ring', rig), tiles = [];
    GLYPHS.forEach(function (g, i) {
      var a = (-90 + (360 / n) * i) * Math.PI / 180, r = ROT[i % ROT.length];
      var slot = css(el('div', 'pl-slot', ring), { '--x': Math.cos(a).toFixed(4), '--y': Math.sin(a).toFixed(4), '--i': i });
      var counter = el('div', 'pl-counter', slot);
      var bob = el('div', 'pl-bob', counter); bob.style.animationDelay = (-i * 1.3) + 's'; bob.style.animationDuration = (4.6 + (i % 3) * 0.9) + 's';
      var tile = css(el('div', 'pl-tile', bob), { '--rx': r[0] + 'deg', '--ry': r[1] + 'deg', '--rz': r[2] + 'deg' });
      var leaf = css(el('div', 'pl-leaf', tile), { '--i': i });
      layers(leaf, 6);
      el('span', 'pl-face', leaf).appendChild(face(g, 0.6, false));
      tiles.push(tile);
    });
    // centrepiece: the Growzho card itself (same as the hero), plain paper back first, turning to the chrome front
    var hero = el('div', 'pl-hero', rig), hb = el('div', 'pl-hero-bob', hero), ht = el('div', 'pl-hero-turn', hb);
    var cardFront = el('span', 'pl-cardface front', ht), cardBack = el('span', 'pl-cardface back', ht);
    var fi = el('img', null, cardFront); fi.src = '/assets/img/card.webp'; fi.alt = ''; fi.decoding = 'async';
    var bi = el('img', null, cardBack); bi.src = '/assets/img/card-back-paper.webp'; bi.alt = ''; bi.decoding = 'async';
    el('i', 'pl-sheen', cardFront);
    el('i', 'pl-cardshadow', hero);

    var title = el('div', 'pl-title', root); title.setAttribute('aria-hidden', 'true');
    var wmw = el('div', 'pl-wm', title);
    var wsv = sv('svg', { viewBox: '0 0 654 67', 'aria-hidden': 'true' }, wmw);
    sv('use', { href: '/assets/img/mark.svg#wm' }, wsv);
    el('p', 'pl-caption', title).textContent = CAPTION;

    var top = el('div', 'pl-bar pl-bar-top', root); top.setAttribute('aria-hidden', 'true');
    var tl = el('span', null, top); el('i', 'pl-dot', tl); el('b', null, tl).textContent = 'Growzho';
    var status = el('span', 'pl-sm', tl);
    var tr = el('span', null, top), trLabel = el('span', 'pl-sm', tr), trCount = el('span', null, tr);
    var bot = el('div', 'pl-bar pl-bar-bot', root); bot.setAttribute('aria-hidden', 'true');
    el('span', 'pl-sm', bot).textContent = 'Click to skip';
    var track = el('span', 'pl-track', bot); el('span', 'pl-fill', track);
    var ticks = el('span', 'pl-ticks', track); for (var k = 0; k <= n; k++) el('i', null, ticks);
    var pctEl = el('span', 'pl-pct', bot), pctB = el('b', null, pctEl); pctEl.appendChild(document.createTextNode(' %'));

    var phase = 'load', real = 0, shown = 0, last = -1, t0 = performance.now(), prevT = t0, raf = 0, lifted = false;
    function setPhase(p) {
      phase = p; root.setAttribute('data-phase', p);
      status.textContent = p === 'load' ? ' — Assembling' : p === 'forge' ? ' — Composing' : ' — Ready';
      if (p !== 'load') { trLabel.textContent = ''; trCount.textContent = 'Scale your story'; root.setAttribute('aria-valuenow', '100'); }
    }
    setPhase('load');
    trackReal(function (v) { real = v; });

    function apply(v) {
      root.style.setProperty('--pl-p', v.toFixed(4));
      tiles.forEach(function (tile, i) {
        var lit = clamp01(v * n - i);
        tile.style.setProperty('--lit', (1 - Math.pow(1 - lit, 2)).toFixed(3));
        tile.setAttribute('data-lit', lit >= 1 ? '1' : '0');
      });
      var p = Math.round(v * 100);
      if (p !== last) {
        last = p; pctB.textContent = ('00' + p).slice(-3); root.setAttribute('aria-valuenow', String(p));
        var idx = Math.min(n, Math.floor(v * n + 1e-9));
        trLabel.textContent = GLYPHS[Math.min(n - 1, idx)].label + ' · ';
        trCount.textContent = ('0' + idx).slice(-2) + ' / ' + ('0' + n).slice(-2);
      }
    }
    function step(now) {
      var dt = Math.min(64, now - prevT); prevT = now;
      var elapsed = now - t0, target = elapsed > T.max ? 1 : Math.min(curve(elapsed / T.min), real + 0.08);
      shown += (target - shown) * Math.min(1, 0.16 * (dt / 16.7));
      if (target - shown < 0.002) shown = target;
      apply(shown);
      if (shown >= 1) { forge(); return; }
      raf = requestAnimationFrame(step);
    }
    var timers = [];
    function forge() { setPhase('forge'); timers.push(setTimeout(reveal, T.forge)); }
    function reveal() { setPhase('reveal'); timers.push(setTimeout(lift, T.reveal)); }
    function lift() {
      if (lifted) return; lifted = true;
      cancelAnimationFrame(raf); timers.forEach(clearTimeout);
      setPhase('lift'); html.classList.remove('preloading');
      window.removeEventListener('pointermove', move);
      setTimeout(onLift, 260);
      setTimeout(function () { cancelAnimationFrame(sway); root.remove(); }, T.lift + 150);
    }
    raf = requestAnimationFrame(step);

    // skip: click, tap or any key
    root.addEventListener('click', lift);
    var key = function () { lift(); window.removeEventListener('keydown', key); };
    window.addEventListener('keydown', key);

    // the rig sways on its own and leans toward the pointer
    var mx = 0, my = 0, tx = 0, ty = 0, hand = false, sway = 0;
    function move(e) { if (e.pointerType === 'touch') return; hand = true; tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; }
    window.addEventListener('pointermove', move, { passive: true });
    (function loop(now) {
      if (!hand) { var s = (now - t0) / 1000; tx = Math.sin(s * 0.45) * 0.5; ty = Math.sin(s * 0.31 + 1.2) * 0.32; }
      mx += (tx - mx) * 0.07; my += (ty - my) * 0.07;
      rig.style.setProperty('--pl-mx', mx.toFixed(4)); rig.style.setProperty('--pl-my', my.toFixed(4));
      sway = requestAnimationFrame(loop);
    })(t0);
  };
})();
