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

  // dist/404.html is the prerendered NotFound poster, and the host serves it
  // for every path without a file, including pages the app does route (/admin,
  // a blog post published after the last build). Its <meta name="tcg-app-routes">
  // holds the pattern of those paths (scripts/prerender.js writes it); on a path
  // it matches, the poster is hidden before first paint (src/index.css) until
  // the app renders the real page. No other page carries the meta.
  // The poster's own head tags (title "Page Not Found", noindex, its canonical:
  // the tags PageHead marks data-page-head) come after this script in <head>,
  // so each is taken out as the parser adds it and the tab never names the 404
  // on a page that exists. The watch ends when <body> opens, long before React
  // adds the page's own tags. src/main.tsx removes any that are left.
  function dropNotFoundHead() {
    if (!window.MutationObserver) return;
    var head = document.head;
    var parsing = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var added = records[i].target === head ? records[i].addedNodes : [];
        for (var j = 0; j < added.length; j++) {
          var tag = added[j];
          if (tag.nodeType === 1 && tag.hasAttribute('data-page-head') && tag.parentNode) {
            tag.parentNode.removeChild(tag);
          }
        }
      }
      if (document.body) parsing.disconnect();
    });
    parsing.observe(head, { childList: true });
    parsing.observe(root, { childList: true });
  }

  var routes = document.querySelector('meta[name="tcg-app-routes"]');
  if (routes) {
    try {
      if (new RegExp(routes.getAttribute('content'), 'i').test(window.location.pathname)) {
        root.classList.add('app-route');
        dropNotFoundHead();
      }
    } catch (e) {
      /* a malformed pattern leaves the poster showing, which is the 404 page */
    }
  }
})();
