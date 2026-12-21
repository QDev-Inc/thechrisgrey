/* global window, document, location, requestAnimationFrame, getComputedStyle -- the evaluate() callbacks run inside the page. */
/**
 * Agent click gate for the homepage work index.
 *
 * Browser agents (Playwright, Puppeteer, computer-use tools) click a link the
 * way Playwright's click() does: scroll it into view with the CDP call
 * DOM.scrollIntoViewIfNeeded, wait until its box holds still, take the centre
 * of the part inside the viewport and check that a hit test at that point
 * lands on the link. The work index holds its panels in a sticky stage and
 * moves them sideways as the page scrolls, so a panel the travel has not
 * reached (or has passed) lies outside the viewport. Its scroller must let the
 * browser scroll it there, and WorkIndex must turn that scroll into the page
 * position that shows the panel (src/components/home/WorkIndex.tsx). With
 * `overflow: clip` the scroll did nothing and every panel past the first two
 * timed out in Playwright.
 *
 * This script serves dist/ the way Cloudflare Pages does, opens / in headless
 * Chrome at 1280x800 (desktop) and 390x844 (phone, touch) with motion allowed,
 * so the travel is on, and for each [data-work-link]:
 *   - runs that actionability check (Playwright's click({ trial: true })) on
 *     every link in order, then in reverse in the same page, since an agent
 *     reaches back for panels the travel has passed;
 *   - in a fresh page, runs the check again and clicks at the point it found,
 *     and fails unless the page navigates to the link's own path.
 * Requests to any other host are blocked.
 *
 * Usage: node scripts/verify-agent-clicks.mjs (after npm run build)
 */
import { existsSync } from 'fs';
import { join } from 'path';
import { DIST, startDistServer } from './lib/serve-dist.mjs';

const VIEWPORTS = [
  { name: 'desktop 1280x800', width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  { name: 'phone 390x844', width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
];

const LINK = '[data-work-link]';

// Playwright retries a failed check after scrolling with these alignments in
// turn; the first attempt is DOM.scrollIntoViewIfNeeded.
const ALIGNMENTS = [null, 'end', 'center', 'start'];

async function openHome(browser, base, viewport) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message.split('\n')[0]));
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (new URL(request.url()).hostname === '127.0.0.1') request.continue();
    else request.abort('blockedbyclient');
  });
  const { width, height, deviceScaleFactor, isMobile, hasTouch } = viewport;
  await page.setViewport({ width, height, deviceScaleFactor, isMobile, hasTouch });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  await page.goto(`${base}/`, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction('window.__PRERENDER_READY__ === true', { timeout: 15000 });
  // The travel switches on in WorkIndex's effect; without it this gate would
  // test the native scroller, which needs no help.
  await page.waitForSelector('[data-work-band][data-travel="on"]', { timeout: 10000 });
  await new Promise((r) => setTimeout(r, 500));
  return { page, errors };
}

// Waits until the element's box is the same in two animation frames in a row
// (Playwright's "stable"), then returns the centre of its part inside the
// viewport and whether a hit test there lands on it. Runs INSIDE the page.
function settleAndHitTest(el) {
  return new Promise((resolveCheck) => {
    const started = performance.now();
    let last = null;
    let same = 0;
    const frame = () => {
      const r = el.getBoundingClientRect();
      const key = `${r.left},${r.top},${r.width},${r.height}`;
      same = key === last ? same + 1 : 0;
      last = key;
      if (same < 2 && performance.now() - started < 2000) {
        requestAnimationFrame(frame);
        return;
      }
      if (same < 2) return resolveCheck({ ok: false, reason: 'its box never held still' });
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') {
        return resolveCheck({ ok: false, reason: 'it is not visible' });
      }
      const left = Math.max(r.left, 0);
      const right = Math.min(r.right, window.innerWidth);
      const top = Math.max(r.top, 0);
      const bottom = Math.min(r.bottom, window.innerHeight);
      if (right - left < 1 || bottom - top < 1) {
        return resolveCheck({ ok: false, reason: `it is outside the viewport (left ${Math.round(r.left)})` });
      }
      const x = (left + right) / 2;
      const y = (top + bottom) / 2;
      const hit = document.elementFromPoint(x, y);
      if (!hit || !el.contains(hit)) {
        const name = hit ? `${hit.tagName.toLowerCase()}${hit.id ? `#${hit.id}` : ''}` : 'nothing';
        return resolveCheck({ ok: false, reason: `${name} receives the click at its centre` });
      }
      resolveCheck({ ok: true, x, y });
    };
    requestAnimationFrame(frame);
  });
}

// Playwright's click({ trial: true }): every check, no click.
async function trial(page, index) {
  const handle = (await page.$$(LINK))[index];
  let last = 'it was not found';
  if (!handle) return { ok: false, reason: last };
  try {
    for (const block of ALIGNMENTS) {
      if (block === null) await handle.scrollIntoView();
      else await handle.evaluate((el, b) => el.scrollIntoView({ block: b, inline: b, behavior: 'instant' }), block);
      const result = await handle.evaluate(settleAndHitTest);
      if (result.ok) return result;
      last = result.reason;
    }
    return { ok: false, reason: last };
  } finally {
    await handle.dispose();
  }
}

async function linkLabels(page) {
  return page.$$eval(LINK, (links) =>
    links.map((a) => ({ title: a.textContent.trim(), path: new URL(a.href, location.href).pathname })),
  );
}

async function main() {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.error('[verify-agent-clicks] dist/index.html not found. Run `npm run build` first.');
    process.exit(1);
  }
  const { default: puppeteer } = await import('puppeteer');
  const { server, port } = await startDistServer();
  const base = `http://127.0.0.1:${port}`;
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const failures = [];
  try {
    for (const viewport of VIEWPORTS) {
      const { page, errors } = await openHome(browser, base, viewport);
      const links = await linkLabels(page);
      if (links.length === 0) failures.push(`${viewport.name}: the page has no ${LINK}`);
      const order = [...links.keys(), ...[...links.keys()].reverse()];
      for (const [step, index] of order.entries()) {
        const result = await trial(page, index);
        const pass = step < links.length ? 'in order' : 'in reverse';
        if (!result.ok)
          failures.push(`${viewport.name}: "${links[index].title}" (${pass}) is not clickable: ${result.reason}`);
      }
      await page.close();
      if (errors.length) failures.push(`${viewport.name}: the page threw: ${errors.join('; ')}`);
      console.log(`  checked ${links.length} work links (trial, both ways) at ${viewport.name}`);

      for (const [index, link] of links.entries()) {
        const fresh = await openHome(browser, base, viewport);
        try {
          const result = await trial(fresh.page, index);
          if (!result.ok) {
            failures.push(`${viewport.name}: "${link.title}" could not be clicked: ${result.reason}`);
            continue;
          }
          await fresh.page.mouse.click(result.x, result.y);
          await fresh.page
            .waitForFunction((path) => window.location.pathname === path, { timeout: 5000 }, link.path)
            .catch(() => failures.push(`${viewport.name}: clicking "${link.title}" did not open ${link.path}`));
        } finally {
          await fresh.page.close();
        }
      }
      console.log(`  clicked each work link at ${viewport.name}`);
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length) {
    console.error(`\n[verify-agent-clicks] ${failures.length} failure(s):\n  ${failures.join('\n  ')}`);
    console.error(
      '\nA browser agent scrolls a link into view (DOM.scrollIntoViewIfNeeded) and clicks its centre.' +
        ' The work index must let that scroll reach every panel and turn it into the page position' +
        ' that shows the panel (WorkIndex.tsx, the travel effect), and nothing may cover the link.',
    );
    process.exit(1);
  }
  console.log('[verify-agent-clicks] Every homepage work link passes the agent click checks at both viewports.');
}

main().catch((err) => {
  console.error('[verify-agent-clicks] failed:', err);
  process.exit(1);
});
