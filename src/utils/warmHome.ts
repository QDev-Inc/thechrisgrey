/**
 * Fetches the homepage's scripts while the visitor reads another page.
 *
 * Home is a chunk of its own, so a page does not pay for it at boot. The
 * wordmark on every page leads there, though, and a touch visitor never hovers
 * it, so on a slow connection the tap would wait on the loading fallback. The
 * crawl writes the files' addresses into every other page as this meta tag
 * (`writeHomeScripts` in scripts/prerender.js; the two names are held together
 * by warmHome.test.ts).
 *
 * `modulepreload` downloads a module without running it. That matters here:
 * running Home's imports would start GSAP's frame loop on pages without motion.
 */
export const HOME_SCRIPTS_META = 'tcg-home-scripts';

/** How long to wait after load where requestIdleCallback is missing (Safari). */
const IDLE_FALLBACK_MS = 2000;

type Connection = { saveData?: boolean; effectiveType?: string };

/** A visitor who asked for less data, or is on 2G, downloads Home only when they open it. */
function isConstrained(): boolean {
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  return connection?.saveData === true || /2g$/.test(connection?.effectiveType ?? '');
}

function addPreloads(): void {
  const meta = document.querySelector<HTMLMetaElement>(`meta[name="${HOME_SCRIPTS_META}"]`);
  for (const href of meta?.content.split(' ').filter(Boolean) ?? []) {
    if (document.querySelector(`link[rel="modulepreload"][href="${CSS.escape(href)}"]`)) continue;
    const link = document.createElement('link');
    link.rel = 'modulepreload';
    link.crossOrigin = '';
    link.setAttribute('fetchpriority', 'low');
    link.href = href;
    document.head.append(link);
  }
}

/** Call once at boot. Does nothing on the homepage, whose HTML carries no such tag. */
export function warmHome(): void {
  if (isConstrained()) return;
  const whenIdle = () => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(addPreloads);
    else setTimeout(addPreloads, IDLE_FALLBACK_MS);
  };
  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle, { once: true });
}
