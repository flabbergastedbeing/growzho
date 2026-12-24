/* Runs before first paint: light by default, or the visitor's saved choice, so there is no flash. */
(function () {
  var d = document.documentElement, t = null;
  try { t = localStorage.getItem('gz-theme-v2'); } catch (e) {}
  if (t !== 'light' && t !== 'dark') t = 'light';   // light by default; a visitor's own choice is remembered
  d.setAttribute('data-gz', t);
  d.className += ' js';
  // safety net: if the main script never runs, show everything rather than leave content hidden
  setTimeout(function () { if (!window.GZ_MAIN) { d.classList.remove('js'); d.classList.add('ready'); } }, 4000);
})();
