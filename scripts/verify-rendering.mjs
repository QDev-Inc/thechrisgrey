/* global window, document, location, requestAnimationFrame, getComputedStyle, Node -- the evaluate() callbacks run inside the page. */
/**
 * Rendering gate: what a visitor sees and jsdom cannot.
 *
 * Unit tests have no layout, no computed colour through a custom property, no
 * scrolling and no print engine, so each of these shipped with green tests:
 *
 *   outline     every other credential in the homepage marquee was blank: its
 *               outline was drawn in currentColor, which is the transparent
 *               fill. Every `.type-outline` on / must compute a stroke that is
 *               not transparent, in the dark and the light theme.
 *   episodes    the "All episodes" rows on /podcast cut their titles off. No
 *               row title may be clipped at 390, 768, 1024 or 1440 wide, and
 *               a row's transcript link is never drawn over the chat launcher
 *               as it passes the corner (it took the launcher's tap).
 *   launcher    the chat launcher sat on top of form fields as a phone scrolled
 *               /contact, the newsletter row and the /blog search. Scrolling
 *               /contact, /altivum and /blog in steps at 390x844 (and /blog at
 *               360x640), it is never drawn over a control of any form in
 *               <main>, and it is back wherever no reserved region is near it.
 *               Tab also parked links in that corner, under the launcher and
 *               with their focus ring behind it: tabbing through /podcast at
 *               390x844, the first transcript link the browser scrolls into
 *               the corner is not under a drawn launcher. A link stretched
 *               over its card is ringed round the card, and the launcher sat
 *               on the end of the row while the title stood clear: tabbing
 *               through /links, the first row whose card reaches the corner
 *               is not under a drawn launcher either.
 *   consent     the consent strip waits for the first scroll, and for a
 *               keyboard visitor that scroll is Tab bringing a control up to
 *               the bottom edge: the strip came up over it and hid it whole.
 *               Tabbing through /podcast, /blog and /links at 390x844, the
 *               control that has focus when the strip arrives is clear of it.
 *   contact     "Discuss a project" opened /contact at the hero, a screen and
 *               more above the form. The click lands the form's heading on the
 *               anchor line with the intent chosen: with motion, and with
 *               reduced motion while the page's chunk is still loading (the
 *               location then commits on the loading fallback, which the visit
 *               asserts, and ScrollToTop lands the heading when the page
 *               renders). A direct load of the same URL lands there too, and
 *               so does the prefilled link llms.txt gives AI agents as its
 *               example, with its subject and message in the fields. A
 *               fragment added to /contact once it is open (location.hash, or
 *               a goto of the same URL) was scrolled straight back to the
 *               top: it lands the heading on the line as well.
 *   print       a printed page came out with the nav bar, the chat launcher,
 *               black bands and content still waiting for its scroll reveal.
 *               With print media, on an essay, /about, /podcast, /altivum and
 *               /aws in the dark theme: nav, footer and chat are not
 *               displayed, the page is ink on white, no text is the colour of
 *               what it sits on, and nothing in <main> that holds text is
 *               transparent or hidden. A sheet narrower than a tablet (A5)
 *               printed /altivum's timeline clipped under a "Show full
 *               timeline" button nobody can press on paper, and /aws printed
 *               the toggle of its diagram's text version without the text:
 *               the timeline prints whole with no button, and the text
 *               version prints its content.
 *
 * It serves dist/ the way Cloudflare Pages does and blocks every other host.
 *
 * Usage: node scripts/verify-rendering.mjs [--only=outline,episodes,...]
 *        (after npm run build)
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { DIST, startDistServer } from './lib/serve-dist.mjs';

const PHONE = { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const SMALL_PHONE = { ...PHONE, width: 360, height: 640 };
const DESKTOP = { width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
/** US Letter at 96dpi, the sheet a print preview lays out. */
const SHEET = { width: 816, height: 1056, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
/** A5 at 96dpi: a sheet narrower than the `md` breakpoint, like a phone. */
const SMALL_SHEET = { ...SHEET, width: 559, height: 794 };

const LAUNCHER = 'button[aria-label="Open chat with Alti"]';
const CONTACT_CTA = 'Discuss a project';
const CONTACT_FORM_ID = 'send-a-message';
const CONTACT_URL = `/contact?intent=project#${CONTACT_FORM_ID}`;
const TRANSCRIPT_LINK = 'article[data-row-reveal] a[type="text/plain"]';
/** A link stretched over its card (index.css): its focus ring is drawn round the card. */
const CARD_LINK = 'main a.stretched-link';
const CONSENT_STRIP = '[role="region"][aria-label="Analytics consent"]';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A tab limited to this server. `delay` holds matching requests back, as a slow connection would. */
async function openTab(browser, { viewport, theme = 'dark', reducedMotion = false, delay = null }) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message.split('\n')[0]));
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const { hostname, pathname } = new URL(request.url());
    if (hostname !== '127.0.0.1') request.abort('blockedbyclient');
    else if (delay && delay.test(pathname)) setTimeout(() => request.continue().catch(() => {}), delay.ms);
    else request.continue();
  });
  await page.setViewport(viewport);
  await page.emulateMediaFeatures([
    { name: 'prefers-color-scheme', value: theme },
    { name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' },
  ]);
  return { page, errors };
}

async function open(page, url) {
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction('window.__PRERENDER_READY__ === true', { timeout: 15000 });
  // Effects, Lenis and the chat launcher's first measurement.
  await wait(600);
}

/* ── outline ─────────────────────────────────────────────────────────────── */

// Runs INSIDE the page: every outlined element whose stroke would not draw.
function unstrokedOutlines() {
  // "rgba(0, 0, 0, 0)", "rgb(244, 243, 239)", "color(srgb 0.45 0.45 0.44 / 0.5)".
  const alpha = (color) => {
    if (color === 'transparent') return 0;
    const slash = color.match(/\/\s*([\d.]+%?)\s*\)$/);
    if (slash) return slash[1].endsWith('%') ? parseFloat(slash[1]) / 100 : parseFloat(slash[1]);
    const parts = color.match(/^rgba?\(([^)]+)\)$/)?.[1].split(',');
    return parts && parts.length === 4 ? parseFloat(parts[3]) : 1;
  };
  const outlined = [...document.querySelectorAll('.type-outline')];
  const blank = outlined
    .map((el) => {
      const style = getComputedStyle(el);
      return {
        text: el.textContent.trim().slice(0, 40),
        color: style.webkitTextStrokeColor,
        width: parseFloat(style.webkitTextStrokeWidth),
      };
    })
    .filter(({ color, width }) => !(alpha(color) > 0) || !(width > 0));
  return { count: outlined.length, blank };
}

async function checkOutline(browser, base) {
  const failures = [];
  for (const theme of ['dark', 'light']) {
    const { page, errors } = await openTab(browser, { viewport: DESKTOP, theme });
    await open(page, `${base}/`);
    const applied = await page.evaluate(() => document.documentElement.dataset.theme);
    if (applied !== theme) failures.push(`${theme}: the page opened in the ${applied} theme`);
    const { count, blank } = await page.evaluate(unstrokedOutlines);
    // The marquee's outlined credentials and the work index's numerals.
    if (count < 8) failures.push(`${theme}: only ${count} .type-outline elements on /, expected the marquee's`);
    for (const { text, color, width } of blank) {
      failures.push(`${theme}: "${text}" is outlined in ${color} at ${width}px, which draws nothing`);
    }
    if (errors.length) failures.push(`${theme}: the page threw: ${errors.join('; ')}`);
    await page.close();
  }
  return failures;
}

/* ── episodes ────────────────────────────────────────────────────────────── */

// Runs INSIDE the page: the row titles that do not show all of their text.
function clippedRowTitles() {
  const titles = [...document.querySelectorAll('article[data-row-reveal] h3')];
  const clipped = titles
    .filter((h3) => h3.scrollHeight > h3.clientHeight + 1 || h3.scrollWidth > h3.clientWidth + 1)
    .map(
      (h3) =>
        `"${h3.textContent.trim().slice(0, 60)}" (${h3.clientWidth}x${h3.clientHeight} box, ${h3.scrollWidth}x${h3.scrollHeight} text)`,
    );
  const page = document.documentElement;
  return { count: titles.length, clipped, overflow: page.scrollWidth - page.clientWidth };
}

// Runs INSIDE the page: brings each row's transcript link level with the chat
// launcher and, where the two overlap while the launcher is drawn, reads which
// of them a tap there reaches. The link is lifted above its row's button
// (z-index), and once drew over the launcher too. Read once the row's reveal
// has ended: while it fades in, the row is a stacking context of its own and
// holds the link under the launcher whatever the page's levels are.
async function transcriptLinksOverLauncher(launcherSelector, linkSelector) {
  const frames = (count) =>
    new Promise((resolve) => {
      const tick = () => (count-- > 0 ? requestAnimationFrame(tick) : resolve());
      tick();
    });
  const launcher = document.querySelector(launcherSelector);
  const links = [...document.querySelectorAll(linkSelector)];
  if (!launcher) return { links: links.length, over: ['(the chat launcher is not on the page)'] };
  const over = [];
  for (const link of links) {
    const corner = launcher.getBoundingClientRect();
    const box = link.getBoundingClientRect();
    const level = box.top + box.height / 2 - (corner.top + corner.height / 2);
    window.scrollTo({ top: window.scrollY + level, left: 0, behavior: 'instant' });
    await frames(4);
    // Side by side with the launcher (from lg) there is nothing to read.
    const beside = link.getBoundingClientRect();
    if (beside.right <= corner.left || beside.left >= corner.right) continue;
    const reveal = link.closest('article')?.getAnimations({ subtree: true }) ?? [];
    await Promise.all(reveal.map((animation) => animation.finished.catch(() => {})));
    await frames(2);
    const a = launcher.getBoundingClientRect();
    const b = link.getBoundingClientRect();
    const left = Math.max(a.left, b.left);
    const right = Math.min(a.right, b.right);
    const top = Math.max(a.top, b.top);
    const bottom = Math.min(a.bottom, b.bottom);
    if (right - left < 2 || bottom - top < 2 || getComputedStyle(launcher).visibility === 'hidden') continue;
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    if (!hit || !launcher.contains(hit)) over.push(link.getAttribute('aria-label'));
  }
  return { links: links.length, over };
}

async function checkEpisodes(browser, base) {
  const failures = [];
  // The first width is the tab's own: changing a tab's touch or mobile flags
  // reloads the page, and the rows would be read on a page still loading.
  const widths = [390, 768, 1024, 1440];
  const viewport = (width) => ({ ...DESKTOP, width, height: 900 });
  const { page, errors } = await openTab(browser, { viewport: viewport(widths[0]) });
  await open(page, `${base}/podcast`);
  for (const width of widths) {
    await page.setViewport(viewport(width));
    await wait(150);
    const { count, clipped, overflow } = await page.evaluate(clippedRowTitles);
    if (count === 0) failures.push(`${width}px: /podcast has no episode rows`);
    for (const title of clipped) failures.push(`${width}px: the row title ${title} is cut off`);
    if (overflow > 1) failures.push(`${width}px: /podcast scrolls sideways by ${overflow}px`);
    const { links, over } = await page.evaluate(transcriptLinksOverLauncher, LAUNCHER, TRANSCRIPT_LINK);
    if (links === 0) failures.push(`${width}px: no episode row on /podcast links a transcript`);
    for (const name of over) failures.push(`${width}px: "${name}" is drawn over the chat launcher`);
  }
  if (errors.length) failures.push(`the page threw: ${errors.join('; ')}`);
  await page.close();
  return failures;
}

/* ── launcher ────────────────────────────────────────────────────────────── */

// Runs INSIDE the page: scrolls it from top to bottom and, at each stop, reads
// whether the launcher is drawn, whether its box is over a control of a form
// in <main> (any form: one that does not reserve the corner is the bug), and
// whether any reserved region is within `gap` pixels of it. Stops are `step` pixels apart wherever a reserved region is
// passing through the launcher's corner, and a screen apart elsewhere.
async function scanLauncher(launcherSelector, step, gap) {
  const frames = (count) =>
    new Promise((resolve) => {
      const tick = () => (count-- > 0 ? requestAnimationFrame(tick) : resolve());
      tick();
    });
  const launcher = document.querySelector(launcherSelector);
  if (!launcher) return { missing: true };
  const drawn = () => getComputedStyle(launcher).visibility !== 'hidden';
  const overlaps = (a, b, margin = 0) =>
    b.width > 0 &&
    b.height > 0 &&
    b.left < a.right + margin &&
    b.right > a.left - margin &&
    b.top < a.bottom + margin &&
    b.bottom > a.top - margin;
  const read = () => {
    const box = launcher.getBoundingClientRect();
    const controls = [...document.querySelectorAll('main form :is(input, select, textarea, button)')].filter(
      (control) => getComputedStyle(control).visibility !== 'hidden',
    );
    const covered = controls.find((control) => overlaps(box, control.getBoundingClientRect()));
    const near = [...document.querySelectorAll('[data-launcher-clearance]')].some((region) =>
      overlaps(box, region.getBoundingClientRect(), gap),
    );
    return {
      y: Math.round(window.scrollY),
      drawn: drawn(),
      covered: covered
        ? covered.getAttribute('aria-label') || covered.name || covered.id || covered.textContent.trim().slice(0, 30)
        : null,
      near,
    };
  };
  const stops = [];
  const end = document.documentElement.scrollHeight - window.innerHeight;
  // The scroll positions at which each region crosses the launcher's corner.
  const corner = launcher.getBoundingClientRect();
  const passes = [...document.querySelectorAll('[data-launcher-clearance]')]
    .map((region) => region.getBoundingClientRect())
    .filter((box) => box.width > 0 && box.height > 0)
    .map((box) => ({
      from: box.top + window.scrollY - corner.bottom - 3 * step,
      to: box.bottom + window.scrollY - corner.top + 3 * step,
    }));
  const positions = [];
  for (let y = 0; y <= end; y += step) {
    const fine = passes.some(({ from, to }) => y >= from && y <= to);
    if (fine || y % (step * 20) === 0) positions.push(y);
  }
  for (const y of positions) {
    window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    await frames(2);
    let stop = read();
    // The launcher measures in the frame after a scroll and React commits a
    // moment later: a wrong-looking stop is read again once that has settled.
    if ((stop.drawn && stop.covered) || (!stop.drawn && !stop.near)) {
      await frames(6);
      stop = read();
    }
    stops.push(stop);
  }
  return {
    stops,
    forms: document.querySelectorAll('form[data-launcher-clearance]').length,
  };
}

async function checkLauncher(browser, base) {
  const failures = [];
  // /blog's search field sits in the corner on the first screen of a 390x844
  // phone and crosses it within a few hundred pixels on a shorter one.
  const visits = [
    { path: '/contact', viewport: PHONE },
    { path: '/altivum', viewport: PHONE },
    { path: '/blog', viewport: PHONE },
    { path: '/blog', viewport: SMALL_PHONE },
  ];
  for (const { path, viewport } of visits) {
    const route = `${path} at ${viewport.width}x${viewport.height}`;
    const { page, errors } = await openTab(browser, { viewport });
    await open(page, `${base}${path}`);
    const scan = await page.evaluate(scanLauncher, LAUNCHER, 40, 8);
    if (scan.missing) {
      failures.push(`${route}: the chat launcher is not on the page`);
    } else {
      const { stops, forms } = scan;
      const range = (list) => (list.length ? `${list[0].y}-${list.at(-1).y}` : 'none');
      const over = stops.filter((stop) => stop.drawn && stop.covered);
      const absent = stops.filter((stop) => !stop.drawn && !stop.near);
      const hidden = stops.filter((stop) => !stop.drawn);
      if (forms === 0) failures.push(`${route}: no form reserves the launcher's corner`);
      if (over.length) {
        failures.push(
          `${route}: the launcher is drawn over "${over[0].covered}" at scrollY ${range(over)} (${over.length} stops)`,
        );
      }
      if (absent.length) {
        failures.push(`${route}: the launcher is hidden with nothing near it at scrollY ${range(absent)}`);
      }
      // The form passes through the corner on a phone, so the launcher must
      // have stepped aside somewhere; a scan where it never did saw no form.
      if (!hidden.length) failures.push(`${route}: the launcher never stepped aside for the form`);
      // /contact opens on a hero with nothing in the corner (the poster hero
      // of /altivum reserves it for its own actions).
      if (path === '/contact' && !stops[0]?.drawn) {
        failures.push(`${route}: the launcher is hidden at the top of the page`);
      }
      if (!stops.some((stop) => stop.drawn)) failures.push(`${route}: the launcher is never drawn`);
    }
    if (errors.length) failures.push(`${route}: the page threw: ${errors.join('; ')}`);
    await page.close();
  }
  failures.push(...(await checkFocusedLink(browser, base)));
  return failures;
}

// Runs INSIDE the page, after a Tab: whether the keyboard is on a link (one
// matching `linkSelector`) that the browser has scrolled into the launcher's
// corner, and if so whether the launcher is drawn there. The link's box is the
// one its focus ring is drawn round: its card, for a link stretched over one
// (`title` then says whether the link's own box, the title, is in the corner
// too). Read once the launcher has measured (the frame after focus moves) and
// the link's row has risen into place.
async function focusedLinkUnderLauncher(launcherSelector, linkSelector) {
  const frames = (count) =>
    new Promise((resolve) => {
      const tick = () => (count-- > 0 ? requestAnimationFrame(tick) : resolve());
      tick();
    });
  await frames(2);
  const active = document.activeElement;
  if (!active || active === document.body) return { end: true };
  const launcher = document.querySelector(launcherSelector);
  if (!launcher) return { missing: true };
  if (!active.matches(linkSelector)) return { parked: false };
  const ringed = active.classList.contains('stretched-link') ? (active.offsetParent ?? active) : active;
  const reveal = (active.closest('article') ?? ringed).getAnimations({ subtree: true });
  await Promise.all(reveal.map((animation) => animation.finished.catch(() => {})));
  await frames(4);
  const a = launcher.getBoundingClientRect();
  const b = ringed.getBoundingClientRect();
  const left = Math.max(a.left, b.left);
  const right = Math.min(a.right, b.right);
  const top = Math.max(a.top, b.top);
  const bottom = Math.min(a.bottom, b.bottom);
  if (right - left < 2 || bottom - top < 2) return { parked: false };
  const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
  const own = active.getBoundingClientRect();
  return {
    parked: true,
    title: own.left < a.right && own.right > a.left && own.top < a.bottom && own.bottom > a.top,
    name: active.getAttribute('aria-label') || active.textContent.trim(),
    ring: active.matches(':focus-visible'),
    drawn: getComputedStyle(launcher).visibility !== 'hidden',
    onTop: !!hit && launcher.contains(hit),
  };
}

// Tab scrolls the control it reaches just into view, which on a phone is the
// bottom edge: a transcript link, at the right of its row, comes to rest in
// the launcher's corner, and so does the end of a /links row, whose link is
// ringed round the whole row. No page reserves the corner for them, so the
// launcher has to step aside for the focused control itself.
async function checkFocusedLink(browser, base) {
  const failures = [];
  // `cardOnly`: the walk goes on until a row whose card reaches the corner
  // while its title stands clear of it, the case that measuring the link's
  // own box could not see.
  const walks = [
    { path: '/podcast', selector: TRANSCRIPT_LINK, what: 'transcript link', cardOnly: false },
    { path: '/links', selector: CARD_LINK, what: 'row', cardOnly: true },
  ];
  for (const { path, selector, what, cardOnly } of walks) {
    const route = `${path} at ${PHONE.width}x${PHONE.height}, by keyboard`;
    const { page, errors } = await openTab(browser, { viewport: PHONE });
    await open(page, `${base}${path}`);
    let found = false;
    let missing = false;
    let presses = 0;
    // Every stop of the page is well under this; the walk ends at the first
    // link parked the way it is looking for, or when focus leaves the document.
    while (!found && presses < 200) {
      await page.keyboard.press('Tab');
      presses += 1;
      const stop = await page.evaluate(focusedLinkUnderLauncher, LAUNCHER, selector);
      if (stop.missing) {
        missing = true;
        failures.push(`${route}: the chat launcher is not on the page`);
      }
      if (stop.missing || stop.end) break;
      if (!stop.parked) continue;
      if (!stop.ring) failures.push(`${route}: "${stop.name}" took focus without a focus ring: not a keyboard stop`);
      if (stop.drawn || stop.onTop) {
        failures.push(`${route}: the launcher is drawn over the focused ${what} "${stop.name}" (Tab ${presses})`);
      }
      found = !cardOnly || !stop.title;
    }
    if (!missing && !found) {
      failures.push(
        cardOnly
          ? `${route}: ${presses} Tab presses parked no ${what} in the launcher's corner with its title clear of it: the walk tested nothing`
          : `${route}: ${presses} Tab presses parked no ${what} in the launcher's corner: the walk tested nothing`,
      );
    }
    if (errors.length) failures.push(`${route}: the page threw: ${errors.join('; ')}`);
    await page.close();
  }
  return failures;
}

/* ── consent ─────────────────────────────────────────────────────────────── */

// Runs INSIDE the page, after a Tab: whether the consent strip is up and, if
// so, how much of the focused control it covers. The strip is asked for by the
// scroll that Tab caused and renders a moment later, so a page that has moved
// is given time to show it; the box is read once the strip's own scroll, if
// any, has settled. The control's box is the one its focus ring is drawn round.
async function focusedControlUnderStrip(stripSelector, scrolledFrom) {
  const frames = (count) =>
    new Promise((resolve) => {
      const tick = () => (count-- > 0 ? requestAnimationFrame(tick) : resolve());
      tick();
    });
  await frames(2);
  const active = document.activeElement;
  if (!active || active === document.body) return { end: true };
  const moved = Math.round(window.scrollY) !== scrolledFrom;
  for (let waited = 0; moved && waited < 60 && !document.querySelector(stripSelector); waited += 1) await frames(1);
  const strip = document.querySelector(stripSelector);
  if (!strip) return { up: false };
  await frames(6);
  const ringed = active.classList.contains('stretched-link') ? (active.offsetParent ?? active) : active;
  const box = ringed.getBoundingClientRect();
  const cover = strip.getBoundingClientRect();
  return {
    up: true,
    own: strip.contains(active),
    name: active.getAttribute('aria-label') || active.textContent.trim().replace(/\s+/g, ' ').slice(0, 60),
    ring: active.matches(':focus-visible'),
    height: Math.round(box.height),
    covered: Math.max(0, Math.round(Math.min(box.bottom, cover.bottom) - Math.max(box.top, cover.top))),
  };
}

// The first Tab that has to scroll the page is also the page's first scroll,
// which is what the strip waits for: the browser has just set the control on
// the bottom edge, with no scroll padding yet, and the strip lands on it.
async function checkConsent(browser, base) {
  const failures = [];
  for (const path of ['/podcast', '/blog', '/links']) {
    const route = `${path} at ${PHONE.width}x${PHONE.height}, by keyboard`;
    const { page, errors } = await openTab(browser, { viewport: PHONE });
    await open(page, `${base}${path}`);
    let arrival = null;
    let presses = 0;
    if (await page.$(CONSENT_STRIP)) {
      failures.push(`${route}: the consent strip was up before the keyboard moved the page: the walk tested nothing`);
    } else {
      // The strip is up within the first screen of stops, or after 6s anyway.
      while (!arrival && presses < 200) {
        const scrolledFrom = await page.evaluate(() => Math.round(window.scrollY));
        await page.keyboard.press('Tab');
        presses += 1;
        const stop = await page.evaluate(focusedControlUnderStrip, CONSENT_STRIP, scrolledFrom);
        if (stop.end) break;
        if (stop.up) arrival = stop;
      }
      if (!arrival) {
        failures.push(`${route}: ${presses} Tab presses never brought the consent strip up: the walk tested nothing`);
      } else if (!arrival.own) {
        if (!arrival.ring) {
          failures.push(`${route}: "${arrival.name}" took focus without a focus ring: not a keyboard stop`);
        }
        // A pixel of rounding is not cover.
        if (arrival.covered > 1) {
          failures.push(
            `${route}: the consent strip came up over the focused "${arrival.name}", hiding ${arrival.covered}px of its ${arrival.height}px (Tab ${presses})`,
          );
        }
      }
    }
    if (errors.length) failures.push(`${route}: the page threw: ${errors.join('; ')}`);
    await page.close();
  }
  return failures;
}

/* ── contact ─────────────────────────────────────────────────────────────── */

// Runs INSIDE the page: where the /contact form's heading stands.
function contactLanding(formId) {
  const heading = document.getElementById(formId);
  const nav = document.querySelector('nav[data-vt-persist="navigation"]');
  return {
    url: `${location.pathname}${location.search}${location.hash}`,
    headingTop: heading ? heading.getBoundingClientRect().top : null,
    navBottom: nav ? nav.getBoundingClientRect().bottom : 0,
    anchorLine: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0,
    intent: document.getElementById('intent')?.value ?? null,
    subject: document.getElementById('subject')?.value ?? null,
    message: document.getElementById('message')?.value ?? null,
    viewport: window.innerHeight,
  };
}

function landingFailures(label, landing, expected = { url: CONTACT_URL, intent: 'project' }) {
  const failures = [];
  const { url, headingTop, navBottom, anchorLine, intent, viewport } = landing;
  if (url !== expected.url) failures.push(`${label}: the URL is ${url}, expected ${expected.url}`);
  if (headingTop === null) {
    failures.push(`${label}: /contact has no #${CONTACT_FORM_ID} heading`);
  } else if (headingTop < navBottom - 1 || headingTop > viewport / 2 || Math.abs(headingTop - anchorLine) > 3) {
    failures.push(
      `${label}: the form's heading is at ${Math.round(headingTop)}px, expected the anchor line at ${Math.round(anchorLine)}px (nav ends at ${Math.round(navBottom)}px)`,
    );
  }
  if (intent !== expected.intent) {
    failures.push(`${label}: the intent select reads "${intent}", expected "${expected.intent}"`);
  }
  return failures;
}

// Clicks the hero's link as a visitor does: at its centre, once it is what a
// hit test finds there. Resolves to a failure message, or null.
async function clickContactCta(page) {
  const handle = await page.evaluateHandle(
    (name) => [...document.querySelectorAll('[data-hero-root] a')].find((a) => a.textContent.trim() === name) ?? null,
    CONTACT_CTA,
  );
  const link = handle.asElement();
  if (!link) return `the homepage hero has no "${CONTACT_CTA}" link`;
  try {
    await link.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    // The scroll brings the consent strip up and the launcher steps aside for
    // the hero's actions: read the link's place once both have settled.
    await wait(500);
    const point = await link.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const hit = document.elementFromPoint(x, y);
      return { x, y, cover: hit && el.contains(hit) ? null : (hit?.tagName.toLowerCase() ?? 'nothing') };
    });
    if (point.cover) return `<${point.cover}> covers the "${CONTACT_CTA}" link`;
    await page.mouse.click(point.x, point.y);
    return null;
  } finally {
    await link.dispose();
  }
}

async function checkContact(browser, base) {
  const failures = [];
  // The reduced-motion visit holds the page's chunk back past the click, so
  // the location commits before the form exists.
  const chunk = readdirSync(join(DIST, 'assets')).some((file) => /^Contact-.*\.js$/.test(file));
  if (!chunk) failures.push('no Contact-*.js chunk in dist/assets: the slow-chunk visit would test nothing');
  const visits = [
    { label: 'click, phone, motion', viewport: PHONE },
    {
      label: 'click, desktop, reduced motion, slow chunk',
      viewport: DESKTOP,
      reducedMotion: true,
      delay: { test: (pathname) => /^\/assets\/Contact-.*\.js$/.test(pathname), ms: 700 },
      commitsBeforeForm: true,
    },
  ];
  for (const { label, commitsBeforeForm = false, ...profile } of visits) {
    const { page, errors } = await openTab(browser, profile);
    await open(page, `${base}/`);
    const blocked = await clickContactCta(page);
    if (blocked) {
      failures.push(`${label}: ${blocked}`);
    } else {
      // The location alone, and in the same reading whether the form is
      // there: the slow-chunk visit is only worth its name if it is not.
      const committed = await page
        .waitForFunction(
          (formId) => location.pathname === '/contact' && { form: document.getElementById(formId) !== null },
          { timeout: 6000 },
          CONTACT_FORM_ID,
        )
        .then(
          (handle) => handle.jsonValue(),
          () => null,
        );
      if (!committed) {
        failures.push(`${label}: the click did not open /contact`);
      } else if (commitsBeforeForm && committed.form) {
        failures.push(`${label}: the form was already rendered at commit: the slow-chunk visit tested nothing`);
      }
      const arrived =
        committed &&
        (await page
          .waitForFunction((formId) => document.getElementById(formId), { timeout: 6000 }, CONTACT_FORM_ID)
          .then(
            () => true,
            () => false,
          ));
      if (committed && !arrived) failures.push(`${label}: the click did not open /contact's form`);
      await wait(700);
      failures.push(...landingFailures(label, await page.evaluate(contactLanding, CONTACT_FORM_ID)));
    }
    if (errors.length) failures.push(`${label}: the page threw: ${errors.join('; ')}`);
    await page.close();
  }

  const { page, errors } = await openTab(browser, { viewport: PHONE });
  await open(page, `${base}${CONTACT_URL}`);
  failures.push(...landingFailures('direct load, phone', await page.evaluate(contactLanding, CONTACT_FORM_ID)));
  if (errors.length) failures.push(`direct load: the page threw: ${errors.join('; ')}`);
  await page.close();

  // The example link in the published agent manual, followed as written: an
  // agent hands a person one like it. The form drops the draft from the URL
  // once it holds it, which is a navigation of its own that must not move the
  // page off the form.
  const example = readFileSync(join(DIST, 'llms.txt'), 'utf8').match(/\(for example (https:\S+\/contact\?\S+)\)/)?.[1];
  if (!example) {
    failures.push('dist/llms.txt gives no example of a prefilled contact link: the visit tested nothing');
  } else {
    const link = new URL(example);
    const label = "llms.txt's prefilled link, phone";
    const tab = await openTab(browser, { viewport: PHONE });
    await open(tab.page, `${base}${link.pathname}${link.search}${link.hash}`);
    const landing = await tab.page.evaluate(contactLanding, CONTACT_FORM_ID);
    failures.push(
      ...landingFailures(label, landing, {
        url: `/contact#${CONTACT_FORM_ID}`,
        intent: link.searchParams.get('intent'),
      }),
    );
    for (const field of ['subject', 'message']) {
      const sent = link.searchParams.get(field);
      if (!sent || landing[field] !== sent) {
        failures.push(`${label}: the ${field} field reads "${landing[field]}", expected "${sent}"`);
      }
    }
    if (tab.errors.length) failures.push(`${label}: the page threw: ${tab.errors.join('; ')}`);
    await tab.page.close();
  }

  // The fragment added to the page already open: the browser's own navigation
  // (a new history entry and a jump to the target), which this app handles no
  // click for. ScrollToTop once took it for a return to the first entry and
  // scrolled back to the top.
  const fragmentUrl = `/contact#${CONTACT_FORM_ID}`;
  const additions = [
    { by: 'location.hash', add: (tab) => tab.evaluate((id) => void (location.hash = id), CONTACT_FORM_ID) },
    { by: 'a goto of the same URL', add: (tab) => tab.goto(`${base}${fragmentUrl}`, { timeout: 10000 }) },
  ];
  for (const { by, add } of additions) {
    const label = `fragment added to the open page by ${by}, phone`;
    const tab = await openTab(browser, { viewport: PHONE });
    await open(tab.page, `${base}/contact`);
    const before = await tab.page.evaluate(contactLanding, CONTACT_FORM_ID);
    if (before.headingTop === null || before.headingTop < before.viewport) {
      failures.push(`${label}: the form's heading is on the first screen of /contact: the visit tested nothing`);
    }
    await add(tab.page);
    // Long enough for a scroll back to the top to have happened.
    await wait(500);
    failures.push(
      ...landingFailures(label, await tab.page.evaluate(contactLanding, CONTACT_FORM_ID), {
        url: fragmentUrl,
        intent: before.intent,
      }),
    );
    if (tab.errors.length) failures.push(`${label}: the page threw: ${tab.errors.join('; ')}`);
    await tab.page.close();
  }
  return failures;
}

/* ── print ───────────────────────────────────────────────────────────────── */

// Runs INSIDE the page, with print media emulated.
function printAudit() {
  // The browser resolves every colour: computed values come as rgb(), as
  // color(srgb ...) and, for Tailwind's alpha tints, as oklab(), and a pattern
  // that knew only some of them read the rest as black. The colour is painted
  // on one canvas pixel and read back as sRGB; one the canvas refuses is
  // reported, never guessed.
  const pixel = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const unread = new Set();
  const resolved = new Map();
  const channels = (color) => {
    if (!resolved.has(color)) {
      const SENTINEL = '#010203';
      pixel.fillStyle = SENTINEL;
      pixel.fillStyle = color;
      if (pixel.fillStyle === SENTINEL && color.replace(/\s/g, '') !== 'rgb(1,2,3)') unread.add(color);
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
      resolved.set(color, [r, g, b, a / 255]);
    }
    return resolved.get(color);
  };
  const WHITE = [255, 255, 255, 1];
  /** `color` as it is seen over `under`: a tint at 85% is not the tint. */
  const over = (color, under) => {
    const [r, g, b, a] = channels(color);
    return [r * a + under[0] * (1 - a), g * a + under[1] * (1 - a), b * a + under[2] * (1 - a), 1];
  };
  const luminance = (rgb) => {
    const [r, g, b] = rgb.slice(0, 3).map((value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const describe = (el) => `<${el.tagName.toLowerCase()}> "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 50)}"`;
  const displayed = (selector) =>
    [...document.querySelectorAll(selector)].filter((el) => getComputedStyle(el).display !== 'none').length;

  // What the text sits on: the nearest painted background (over the sheet),
  // else the sheet. Null over a picture or a gradient, where a colour cannot
  // be read.
  const groundOf = (el) => {
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none') return null;
      if (channels(style.backgroundColor)[3] > 0.5) return over(style.backgroundColor, WHITE);
      if (style.position === 'absolute' && node.parentElement?.querySelector('img, picture')) return null;
    }
    return WHITE;
  };

  const main = document.querySelector('main');
  const holders = main
    ? [...main.querySelectorAll('*')].filter(
        (el) =>
          [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim()) &&
          // Laid out at all: not display:none, not in a closed <details> or an until-found panel.
          el.checkVisibility() &&
          !el.closest('.sr-only, [aria-hidden="true"]'),
      )
    : [];
  const unseen = [];
  const sameAsGround = [];
  let dark = 0;
  for (const el of holders) {
    const style = getComputedStyle(el);
    let opacity = 1;
    for (let node = el; node && node !== main; node = node.parentElement) {
      opacity = Math.min(opacity, parseFloat(getComputedStyle(node).opacity));
    }
    if (style.visibility === 'hidden' || opacity < 0.05) {
      unseen.push(`${describe(el)} (visibility ${style.visibility}, opacity ${opacity})`);
      continue;
    }
    const ground = groundOf(el);
    const text = luminance(over(style.color, ground ?? WHITE));
    if (text < 0.2) dark += 1;
    if (ground !== null && Math.abs(luminance(ground) - text) < 0.25) {
      sameAsGround.push(
        `${describe(el)} is ${style.color} (luminance ${text.toFixed(2)}) on a ground of luminance ${luminance(ground).toFixed(2)}`,
      );
    }
  }
  const body = getComputedStyle(document.body);
  const sheet = over(body.backgroundColor, WHITE);
  return {
    theme: document.documentElement.dataset.theme,
    nav: displayed('nav[data-vt-persist="navigation"]'),
    footer: displayed('footer[data-vt-persist="footer"]'),
    // The print rules are a stylesheet of their own, off the render path.
    stylesheet: document.querySelectorAll('link[rel="stylesheet"][media="print"]').length,
    // A descendant of a display:none landmark still computes its own display.
    chat: [...document.querySelectorAll('[data-chat-landmark], [data-chat-landmark] button')].filter((el) =>
      el.checkVisibility(),
    ).length,
    forms: displayed('form'),
    pinned: [...document.querySelectorAll('body *')].filter((el) => {
      const { position, display } = getComputedStyle(el);
      return display !== 'none' && (position === 'fixed' || position === 'sticky') && el.checkVisibility();
    }).length,
    sheet: luminance(sheet),
    ink: luminance(over(body.color, sheet)),
    holders: holders.length,
    dark,
    unseen,
    sameAsGround,
    unread: [...unread],
  };
}

// Runs INSIDE the page, on screen and again with print media: what a screen
// cuts short or keeps closed. A MobileCollapse box (clipped below md behind a
// "show more" button) and a diagram's text version (a closed <details>).
function heldBack() {
  const text = (el) => el.textContent.trim().replace(/\s+/g, ' ');
  return {
    collapses: [...document.querySelectorAll('[data-mobile-collapse]')].map((box) => {
      const button = document.querySelector(`button[aria-controls="${box.id}"]`);
      return {
        clipped: box.scrollHeight > box.clientHeight + 1 && getComputedStyle(box).overflowY !== 'visible',
        chars: text(box).length,
        button: button?.checkVisibility() ? text(button) : null,
      };
    }),
    diagrams: [...document.querySelectorAll('details[data-diagram-text]')].map((details) => {
      const toggle = details.querySelector(':scope > summary');
      const content = [...details.children].filter((child) => child !== toggle);
      return {
        open: details.open,
        toggle: toggle?.checkVisibility() ? text(toggle) : null,
        chars: content.reduce((sum, el) => sum + text(el).length, 0),
        // Laid out and with a height: a closed <details> skips its content.
        shown: content.length > 0 && content.every((el) => el.checkVisibility() && el.offsetHeight > 0),
      };
    }),
  };
}

function heldBackFailures(onScreen, onPaper, { collapse = false, diagram = false }) {
  const failures = [];
  if (collapse) {
    // Nothing to print whole unless the screen at this width clips something.
    if (!onScreen.collapses.some(({ clipped, button }) => clipped && button)) {
      failures.push('no collapsed box is clipped behind a button on a screen this wide: the visit tested nothing');
    }
    for (const { clipped, chars, button } of onPaper.collapses) {
      if (button) failures.push(`the "${button}" button is printed`);
      if (clipped) failures.push(`a collapsed box of ${chars} characters is printed clipped`);
    }
  }
  if (diagram) {
    if (onScreen.diagrams.length === 0) failures.push('the page has no text version of its diagram');
    if (onScreen.diagrams.some(({ open, shown }) => open || shown)) {
      failures.push("the diagram's text version is open on screen: the visit tested nothing");
    }
    for (const { toggle, chars, shown } of onPaper.diagrams) {
      if (chars < 500) failures.push(`the diagram's text version holds only ${chars} characters`);
      if (!shown) failures.push("the diagram's text version is not printed");
      if (shown && toggle) failures.push(`the "${toggle}" toggle is printed with the text it opens`);
    }
  }
  return failures;
}

async function checkPrint(browser, base) {
  const failures = [];
  const essay = readdirSync(join(DIST, 'blog'))
    .filter((file) => file.endsWith('.html'))
    .sort()[0];
  if (!essay) failures.push('dist/blog holds no prerendered essay to print');
  const visits = [
    { route: '/about' },
    // For its episode rows, the reveal that fades text in.
    { route: '/podcast' },
    ...(essay ? [{ route: `/blog/${essay.replace(/\.html$/, '')}` }] : []),
    // A sheet narrower than md, where the timeline is behind "Show full timeline".
    { route: '/altivum', viewport: SMALL_SHEET, collapse: true },
    { route: '/aws', diagram: true },
  ];
  for (const { route, viewport = SHEET, ...held } of visits) {
    // Motion allowed and no scrolling: the reveals below the first screen are
    // still armed, which is the state a visitor prints from.
    const { page, errors } = await openTab(browser, { viewport, theme: 'dark' });
    await open(page, `${base}${route}`);
    const onScreen = await page.evaluate(heldBack);
    await page.emulateMediaType('print');
    await wait(200);
    const audit = await page.evaluate(printAudit);
    const fail = (message) => failures.push(`${route}: ${message}`);
    heldBackFailures(onScreen, await page.evaluate(heldBack), held).forEach(fail);
    if (audit.theme !== 'dark') fail(`opened in the ${audit.theme} theme, so the dark theme was not printed`);
    if (audit.stylesheet !== 1) fail(`${audit.stylesheet} media="print" stylesheets are linked, expected one`);
    if (audit.nav) fail('the navigation bar is displayed in print');
    // Its copyright line cannot be held to the page's last block, and printed alone on a last sheet.
    if (audit.footer) fail('the footer is displayed in print');
    if (audit.chat) fail('the chat launcher is displayed in print');
    if (audit.forms) fail(`${audit.forms} form(s) are displayed in print`);
    if (audit.pinned) fail(`${audit.pinned} element(s) are still fixed or sticky in print`);
    if (audit.sheet < 0.9) fail(`the sheet's background has luminance ${audit.sheet.toFixed(2)}, expected white`);
    if (audit.ink > 0.1) fail(`body text has luminance ${audit.ink.toFixed(2)}, expected ink`);
    if (audit.holders < 20) fail(`only ${audit.holders} elements in <main> hold text: the page did not render`);
    if (audit.dark < audit.holders * 0.85) {
      fail(`only ${audit.dark} of ${audit.holders} text elements are dark on paper`);
    }
    for (const item of audit.unseen.slice(0, 5)) fail(`${item} is in the print but cannot be seen`);
    if (audit.unseen.length > 5) fail(`...and ${audit.unseen.length - 5} more unseen elements`);
    for (const item of audit.sameAsGround.slice(0, 5)) fail(`${item}: it would not be read`);
    if (audit.sameAsGround.length > 5) fail(`...and ${audit.sameAsGround.length - 5} more unreadable elements`);
    for (const color of audit.unread) fail(`the check could not read the colour ${color}`);
    if (errors.length) fail(`the page threw: ${errors.join('; ')}`);
    await page.close();
  }
  return failures;
}

/* ── run ─────────────────────────────────────────────────────────────────── */

const CHECKS = {
  outline: checkOutline,
  episodes: checkEpisodes,
  launcher: checkLauncher,
  consent: checkConsent,
  contact: checkContact,
  print: checkPrint,
};

async function main() {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.error('[verify-rendering] dist/index.html not found. Run `npm run build` first.');
    process.exit(1);
  }
  const only = process.argv
    .find((arg) => arg.startsWith('--only='))
    ?.slice('--only='.length)
    .split(',');
  const unknown = (only ?? []).filter((name) => !(name in CHECKS));
  if (unknown.length) {
    console.error(`[verify-rendering] unknown check: ${unknown.join(', ')} (have ${Object.keys(CHECKS).join(', ')})`);
    process.exit(1);
  }
  const { default: puppeteer } = await import('puppeteer');
  const { server, port } = await startDistServer();
  const base = `http://127.0.0.1:${port}`;
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const failures = [];
  try {
    for (const [name, check] of Object.entries(CHECKS)) {
      if (only && !only.includes(name)) continue;
      const started = Date.now();
      const found = await check(browser, base);
      failures.push(...found.map((failure) => `${name}: ${failure}`));
      console.log(`  ${found.length ? 'FAIL' : 'ok  '} ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length) {
    console.error(`\n[verify-rendering] ${failures.length} failure(s):\n  ${failures.join('\n  ')}`);
    process.exit(1);
  }
  console.log(
    '[verify-rendering] Outlines, episode titles, launcher clearance, the consent strip, the contact landing and print all hold.',
  );
}

main().catch((err) => {
  console.error('[verify-rendering] failed:', err);
  process.exit(1);
});
