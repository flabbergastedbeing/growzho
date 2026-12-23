/* Runs before first paint: light by default, or the visitor's saved choice, so there is no flash. */
(function () {
  var d = document.documentElement, t = null;
  try { t = localStorage.getItem('gz-theme-v2'); } catch (e) {}
  if (t !== 'light' && t !== 'dark') t = 'light';   // light by default; a visitor's own choice is remembered
  d.setAttribute('data-gz', t);
  d.className += ' js';
  // preloader gate: home page, first visit this session, no reduced motion, no deep anchor, not automated.
  // pl-pending lays a --bg cover over the page (no flash); a CSS fail-safe lifts it after 4s if JS never runs.
  try {
    var path = location.pathname.replace(/index\.html$/, '');
    if ((path === '/' || d.hasAttribute('data-pl-any-path')) && (!location.hash || location.hash === '#top') &&
        !sessionStorage.getItem('gz-seen') && !navigator.webdriver &&
        !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) d.className += ' pl-pending';
  } catch (e) {}
  // safety net: if the main script never runs, show everything rather than leave content hidden
  setTimeout(function () { if (!window.GZ_MAIN) { d.classList.remove('js'); d.classList.add('ready'); } }, 4000);
})();
