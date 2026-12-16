// Sets the colour theme before first paint so the page never flashes the wrong
// one. Loaded as a classic blocking script from <head>; kept external because
// the CSP allows no inline scripts. Mirrors src/utils/theme.ts.
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem('tcg-theme');
  } catch (e) {
    /* storage blocked: fall through to the system setting */
  }
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  document.documentElement.setAttribute('data-theme', theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f4f0e6' : '#0b110e');
})();
