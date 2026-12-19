// Runs before first paint: sets the colour theme so the page never flashes the
// wrong one, and allows the CSS hero entrances. Loaded as a classic blocking
// script from <head>; kept external because the CSP allows no inline scripts.
// The theme half mirrors src/utils/theme.ts.
(function () {
  var root = document.documentElement;
  var theme = null;
  try {
    theme = localStorage.getItem('tcg-theme');
  } catch (e) {
    /* storage blocked: fall through to the system setting */
  }
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  root.setAttribute('data-theme', theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f3f2ee' : '#0a0a0a');

  // The load-time hero entrances in src/index.css run only under .motion-ok.
  // The build-time prerender crawl (any ?prerender parameter, as isPrerender()
  // in src/utils/prerender.ts reads it) must save the final composition, so it
  // never gets the class. Reduced motion is gated in the CSS itself, where a
  // change to the setting applies at once.
  if (!/[?&]prerender(?:[=&]|$)/.test(window.location.search)) root.classList.add('motion-ok');
})();
