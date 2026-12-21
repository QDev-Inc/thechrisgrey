# CLAUDE.md

## Project Overview

Personal website for Christian Perez (@thechrisgrey) - Founder & CEO of Altivum Inc., former Green Beret (18D), host of The Vector Podcast, author of "Beyond the Assessment". React 19 + TypeScript + Vite + Tailwind CSS, hosted on Cloudflare Pages with its Lambda backends on AWS (see Deployment).

Check `docs/ideas-to-consider.md` for pending feature ideas.

## Code quality is the standing priority

Quality, correct, secure code is **always** the priority — never "whatever solves the issue the fastest." Unless the user explicitly asks for a quick fix, a spike, or a throwaway prototype, default to the highest-quality implementation: sound architecture, secure by default, well-tested, accessible, and consistent with the patterns already in this codebase. Speed is never a reason to ship something fragile, insecure, or hacky. When the fast path and the clean path diverge, take the clean path — or surface the tradeoff and let the user choose. Never silently optimize for speed at the expense of quality.

## Verification — run the real thing, always

**Green tests are NOT proof a feature works.** Before claiming anything works — and especially for anything that touches an external service (AWS/Bedrock, deploys, streaming, APIs, auth) — exercise the REAL deployed path with a real request, not just mocks and unit tests.

- **Distrust fakes:** confirm the live SDK/API actually behaves the way the mock assumes. (A mock that _rejected_ on abort hid a real bug where the live `ConverseStream` _ended gracefully_ — the test stayed green while the behavior was broken.)
- This repo shipped a Bedrock guardrail with 1,000+ green tests that **never once fired in production** (wrong API signal, an invalid enum value, output false-blocking) — only signed requests to the live endpoint surfaced it.
- **Report honestly:** say "tests pass" for passing tests; reserve "it works" for behavior you have watched work end-to-end.

## Shared lessons — the hive-mind vault

The cross-project lessons vault is at `/Users/cperez/dev/hive-mind`. Before
making a non-trivial infrastructure, build, security, or tooling decision,
read its `CONVENTIONS.md` and consult relevant notes in `Lessons/`. Add only
new, project-agnostic lessons there, following its conventions; retain
project-specific facts in this repository's documentation.

## Commands

```bash
npm run dev          # Dev server at localhost:5173
npm run build        # Full pipeline: env validation → podcast episodes → Claude changelog → lint → tsc → vite build → sitemap → RSS
npm run preview      # Preview production build
npm run lint         # ESLint
npm run knip         # Dead code (a CI warning); CI also runs knip --production, which fails on a module only its test imports
```

**Deployment:** The frontend is hosted on Cloudflare Pages (project `thechrisgrey`, Cloudflare account `c9c4e10b030e0df45d3b1876f7fcef05`), which serves `thechrisgrey.com` and `www`. `.github/workflows/deploy-pages.yml` builds and deploys every commit to `main` after CI passes, then smoke-tests the deployment and the live domain; it needs the `CLOUDFLARE_API_TOKEN` repository secret (Pages: Edit). Hosting moved off AWS Amplify on 2026-11-29 because AWS blocked account `973662476023` from Amplify ("not allowlisted"); the Lambda backends stay on AWS. `npm run deploy:frontend:personal` and `amplify.yml` remain for a possible return to Amplify and do not work while that block stands. Do not change DNS without explicit user direction.

**AWS account: always explicit.** The site's target account is Christian Perez - Personal Account `973662476023` (profile `qdev-personal`). The reproducible durable foundation lives in `infra/personal-account-foundation.yaml`; it owns the source and artifact buckets, DynamoDB tables, S3 Vectors indexes, Bedrock Knowledge Bases, guardrail, and Cognito admin pool. Interactive shells may export any `AWS_PROFILE`, so never run a bare `aws` command for this repo: use `--profile qdev-personal`. The AWS scripts pin that profile through `scripts/lib/aws-preflight.sh` and refuse to run unless the caller account is `973662476023`. Historical IDs in `docs/migration-execution-plan.md` describe retired-account work and must not be used for deployment.

**Lambda deploy pattern:** Use the verified script — never hand-build `function.zip` (the manual `zip` glob omits sibling modules each handler imports and ships a crash-on-cold-start artifact).

```bash
npm run deploy:personal -- --dry-run          # package + validate every service, no uploads or resource writes
npm run deploy:personal                        # full stack-managed deploy to qdev-personal / 973662476023
npm run deploy:frontend:personal               # Amplify deploy, blocked while AWS denies the account Amplify (see Deployment)
npm run deploy:lambda -- <name> --dry-run     # build + verify one module graph, no upload
```

`scripts/deploy-personal-account.sh` runs the same verified packaging for all services, writes versioned artifacts to the private foundation bucket, and updates `thechrisgrey-services`. It reads provider values from ignored `infra/personal-account.env`; generated signing keys are stored in Secrets Manager. `scripts/deploy-lambda.sh` remains a targeted break-glass updater after the service stack exists.

## Architecture

### Routing

- React Router v7, layout: `App.tsx` → ScrollToTop → Navigation → Suspense → Routes → Footer
- All routes except Home use `React.lazy()`. Home is static (critical path).
- **17 routes:** `/`, `/about`, `/altivum`, `/foundation`, `/podcast`, `/beyond-the-assessment`, `/aws`, `/claude`, `/blog`, `/blog/:slug`, `/links`, `/contact`, `/chat`, `/privacy`, `/admin`, `/blueprint`, catch-all 404
- **Single source of truth:** `src/routes.ts` exports the canonical `ROUTES` table (path + lazy importer + Alti grounding context + starter suggestions + `noPrefetch` flag + `heroTone` + `fullscreen`). `routeManifest.ts` derives hover-prefetch from it; `pageContext.ts` derives `ROUTE_CONTEXT_MAP` + `PAGE_SUGGESTIONS` from it. App.tsx still has explicit `<Route>` JSX (readable). A drift test in `src/routes.test.ts` asserts the two stay in sync.
- Footer + chat widget hidden on fullscreen pages (`/chat`, `/admin`): the routes flagged `fullscreen` in `routes.ts`, read through `isFullscreenPath()` by App.tsx and the consent banner
- Top-level `<ErrorBoundary>` is keyed by `location.pathname` so a render-time throw (e.g. a stale lazy chunk) clears on client-side navigation instead of trapping the user until a full reload.
- **Prerender and hydration:** `scripts/prerender.js` crawls every route with `?prerender=1`, then renders the same app again in that page with `react-dom/server` (`src/ssr/renderStatic.tsx`, a prerender-only chunk) and saves that markup with `data-ssr="hydrate"` and `data-ssr-path` on `#root`. A route whose server render lacks any heading or more than 1% of the client render's main words (fetched content: blog posts) keeps its client snapshot instead. A blog post keeps its client snapshot and boots with `createRoot`, so the crawl also embeds the fetched post after `#root` as `<script type="application/json" id="__post-data" data-slug>` (`src/sanity/embeddedPost.ts` owns the format and escaping; `scripts/prerender.js` writes it). BlogPost's first render reads it (`useBlogPost` in `src/hooks/useBlogPost.ts`, which owns the post's fetch, cache and revalidation), so the article stays on screen, and Sanity revalidates in the background. A visit that boots with `createRoot` over prerendered hero markup keeps that markup's CSS entrances going instead of replaying them (`src/utils/continueBootAnimations.ts`). `src/main.tsx` first awaits the page chunk (`lazyPage`/`preloadPage` in `src/utils/lazyPage.ts`, built from `ROUTES` importers) so the page renders in one pass, then hydrates only when `data-ssr-path` matches the URL, the query holds nothing but tracking parameters and there is no router state. Everything else boots with `createRoot`, which renders the page without suspending into the full-page loading fallback over the prerendered snapshot. `dist/404.html` is the prerendered NotFound page (the crawl visits `/404`, `NOT_FOUND_SENTINEL` in `prerender.js`, and keeps the client snapshot with no `data-ssr`, since its URL is never `/404`), so it always boots with `createRoot`; a failed crawl keeps the bare shell. The host serves that file for every path without one, which includes pages the app routes (`/admin`, never prerendered; a blog post published after the last build), so the crawl marks the snapshot's top-level nodes `data-not-found-snapshot` and writes `<meta name="tcg-app-routes">` (`appRoutePatternSource()` in `routes.ts`) ahead of `theme-init.js`, which sets `html.app-route` before first paint on a matching path; the CSS then takes the poster out (`display: none`: a descendant set `visible`, such as the chat launcher, paints through `visibility: hidden`) until React's first commit replaces it, so those pages open on the bare shell, never on "Page Not Found". `pageImporterForPath()` in `routes.ts` gives main.tsx the chunk to await: the matching route's, none for Home, `NOT_FOUND_ROUTE.importer` for anything unmatched. NotFound prints the requested path only after hydration and never in the crawl (`useHydrated() && !isPrerender()`), so the saved page names no path. `validate-prerender-seo.mjs` reports a 404.html without its title, `noindex` or one `<h1>`, and fails the build (whatever `STRICT_*` says) on one with `data-ssr` or without the app-route meta and marks (a bare shell passes). `react-dom/server` must stay in the prerender-only `renderStatic` chunk: the `vendor` group in `vite.config.ts` excludes it, and `vite-plugins/server-renderer-guard.ts` fails the build if any chunk a visitor can load contains it or imports `renderStatic` other than through main.tsx's prerender-mode dynamic import. The crawl's own import of that chunk must not leave a modulepreload link in the saved HTML: `build.modulePreload.resolveDependencies` (`skipPrerenderChunkPreload`) lists no preload dependencies for it, and `scripts/validate-prerender-seo.mjs` fails the build (whatever `STRICT_*` says) if any `dist/**/*.html` references it.
- **Hydration rule:** a component's first render must not read browser-only state (matchMedia, storage, `isMotionDisabled()`, WebGL, `window.location`, the clock). Use `useSyncExternalStore` with a server snapshot (`useMediaQuery`, `useMotionDisabled`, `useHydrated`, `useSessionStorage`) or read it in an effect. `npm run verify:hydration` (run in CI after the build) opens every hydratable page under 6 visitor profiles and fails on a mismatch; `--all-profiles` runs 16, `--verbose` keeps React's diff (build with `NODE_ENV=development` for a readable one). `src/hooks/hydration.test.tsx` covers the hooks.
- The chat Lambda mirrors the route table: `VALID_PATHS` (`lambda/chat-stream/validation.mjs`) + the `navigate_to` tool description list the navigable paths; `validation-drift.test.mjs` asserts `VALID_PATHS` stays a superset of `routes.ts` (parsed as text — the Lambda can't import the TS table).

### Design System

**Colors** (`@theme` block in `src/index.css`, Tailwind v4 CSS-first config): three colours only, ink black `#0a0a0a`, paper `#f3f2ee` and signal red. Colour tokens are roles, never raw hexes: `canvas` (page), `surface`, `raised`, `edge` (hairlines), `muted` (secondary text), `ink` (primary text), `accent` (links/actions/focus, `#ff3120` on ink, `#cc1709` on paper; small text in `accent` meets 4.5:1 on `canvas` and `surface` but not on `raised`; on `band-signal` the black accent is 4.14:1, so small text there uses `ink`), `on-accent` (text on an accent fill). Dark theme is the default; light theme is `:root[data-theme='light']`. Pages are built from colour-blocked **bands** that re-declare the role tokens for everything inside them: `band-ink`, `band-paper`, `band-inverse` (the opposite of the current theme) and `band-signal` (red field, white text, black accent). `tone-ink` / `tone-signal` set the same tokens without painting a background (the band classes are unlayered CSS, so their background beats Tailwind utilities). All theme radii are 0: corners are square, and `rounded-full` is for genuinely circular things only. `public/theme-init.js` sets `data-theme` before first paint (saved choice, else the system setting); `ThemeToggle` in the nav flips it via `src/utils/theme.ts`. Text over photographs uses literal `text-white` / `bg-black/..`. Photographs are shown black-and-white (`grayscale contrast-[1.08]`); badges and certificates (AWS Community Builder, AWS Partner, Anthropic certificates) keep their issuer colours (`PhotoFrame color`). WebGL/canvas code reads resolved values through `useThemeColors()`. Tailwind's default palette (`red-400`, `gray-*`, ...) is off-system: `src/designSystem.test.ts` fails on it outside the admin console (exemptions carry a reason), and checks that every theme radius stays 0.

**Typography** (`src/utils/typography.ts`): one family, Archivo Variable (width + weight axes), in three voices, plus JetBrains Mono for captions and Instrument Serif italic as a rare accent, all self-hosted via fontsource, fluid `clamp()` sizing. Archivo ships as `src/fonts/archivo-latin-wdth62-100-normal.woff2`, fontsource's latin file cut to the widths the site sets (62-100%; nothing asks for more), 63 KB instead of 90 KB with the same advances and vertical metrics; the regeneration command is beside its `@font-face`, and `src/fonts/archivoInstance.test.ts` fails when a fontsource update changes the axes, metrics or glyph set until it is re-cut. A `font-stretch` above 100% on Archivo would be clamped. Each webfont has a metric-matched fallback family in `src/index.css` (`Archivo Fallback` on Arial, `Archivo Fallback Android` on Roboto, plus serif and mono), sized per font-stretch/weight band so text does not reflow when the webfont arrives; keep them in the font stacks (index.css and `typography.ts`) and re-measure their `size-adjust` and `unicode-range` if the font files or the display stretches change. 8 styles: sectionHeader, cardTitleLarge, cardTitleSmall, subtitle, leadText (page summaries, max 20px), readingText (long-form prose: biography and blog bodies, 17-19px), bodyText (UI copy), smallText. Usage: `<h2 style={typography.sectionHeader}>`. CSS utilities in `index.css`: `type-display` (condensed 800 uppercase, for poster-scale headings), sized from the display scale in the `@theme` block, `text-display-2xl` (page titles) through `text-display-xl`, `-lg`, `-md`, `-sm` (the sectionHeader size), `-xs` and `-2xs` (numbered questions), each a font size only, so the heading keeps `type-display`'s line height; take a rung before writing a one-off `text-[clamp(...)]` (`designSystem.test.ts` fails on an arbitrary clamp that repeats a rung), `type-outline`, `label-mono` (tiny uppercase mono caption/eyebrow/button label), `vertical-label` (rotated edge label), `plus-grid` (plus-mark dot grid). NEVER use Google Fonts.

**Icons:** `<Icon name="arrow_forward" />` (`src/components/icons/Icon.tsx`), inline SVG drawn from the Material Icons glyphs the source uses (`materialIconPaths.ts`, regenerated by `scripts/scan-material-icons.mjs` and `scripts/build-material-icon-paths.mjs`); no icon font or CDN. A new glyph name needs the path map regenerated. Brand logos = inline SVG.

**Animations** (`@theme` block in `src/index.css`): `animate-fade-in` (1.2s), `animate-widget-open` (250ms), `animate-shimmer` (skeletons). Motion is also disabled at the component level via `isMotionDisabled()` (`src/utils/motion.ts`) which combines `prefers-reduced-motion` and the build-time prerender flag, so reveal components render their final state in the prerendered HTML.

**Load-time hero entrances** (`HomeHero`; every `PageHero`, which is a `HeroIntro` of its own; `HeroIntro` around the custom heroes of `/foundation` and `/blog`) are CSS keyframes in `src/index.css`, not GSAP: they run under `@media (prefers-reduced-motion: no-preference)` and `html.motion-ok`, which `public/theme-init.js` sets before first paint on every visit except the prerender crawl (`?prerender`). They start with the first paint of the prerendered HTML, and hydration keeps the nodes, so they never replay; a client-side navigation plays them on the new nodes. Order is the inline `--i` from `staggerStyle()` (`src/utils/motion.ts`); in a `HeroIntro` the summary is 0, so give each `data-intro` element 1, 2, ... Never start a `gsap.from()` on page load for markup that is prerendered: it runs after hydration, so it hides content the visitor has already seen. Never point a GSAP tween at an element that runs one of these keyframes: on its first tween of an element, GSAP's CSSPlugin folds the computed `translate`/`scale` into the inline `transform` it writes, so a tween begun mid-entrance freezes the entrance's offset for good. Put scroll drift and pointer parallax on a wrapper (HomeHero moves `[data-hero-figure]`, not the `[data-hero-portrait]` image inside it). Focus inside a hero forces its fading copy opaque (an `!important` opacity, which outranks the animation without restarting it), so keyboard focus never lands on an invisible CTA.

**Smooth Scroll:** Lenis (`src/hooks/useLenis.ts`, `src/components/LenisProvider.tsx`) provides momentum-based inertial scrolling site-wide. Configured at `lerp: 0.1` desktop / `0.07` touch. Disabled entirely when `prefers-reduced-motion: reduce`. Lenis is a dynamic import in `useLenisInstance` (its own 5 KB chunk, off the boot path): native scroll and the instant anchor jump work until it attaches, and HomeHero/PosterHero drift reads ScrollTrigger, which keeps working either way. Scrollable sub-containers (chat panel) use `data-lenis-prevent`. **In-page anchors:** `html { scroll-padding-top }` in `index.css` is the line every fragment target lands on: 0.75rem below the fixed nav at every breakpoint, derived from `--nav-height` (the token Navigation's bar is sized with). Give targets no `scroll-mt-*` and `lenis.scrollTo(element)` no nav `offset`, since both add to it; the one exception is `SectionHeading`, whose heading's `scroll-mt-7` equals its eyebrow row, so the eyebrow lands on the line instead of under the nav. `useLenisInstance` takes over clicks on same-page hash links (Lenis smooth scroll, or an instant `scrollIntoView` under reduced motion), writes the hash with `history.replaceState` and moves focus to the target. The browser's own jump must stay cancelled: its `popstate` reaches React Router as a POP to a new key, and ScrollToTop then restores that key's remembered position instead of the target. `ScrollToTop` lands a URL that arrives with a fragment (a reload, a shared link, a link from another page) on the same line, instantly; back and forward restore the remembered position instead.

**View Transitions:** `src/hooks/useViewTransitionNavigate.ts` + `src/components/ViewTransitionLink.tsx` wrap React Router navigations in `document.startViewTransition()`. Before starting, a click waits for the target page's chunk (`preloadPage`, at most 400ms) so the new snapshot is the page, not the Suspense fallback, and the update callback resolves when App's `useRouteCommitSignal()` sees the new location commit (React Router updates in `startTransition`, so `flushSync` cannot do this). Hover/focus prefetch (`prefetchRoute`) also goes through `preloadPage`, so a prefetched page does not wait at all. With reduced motion or no View Transitions support it navigates at once. Persistent elements (nav, footer, chat widget) use `data-vt-persist` attribute to exclude from crossfade. CSS keyframes in `index.css` (`vt-fade-out`/`vt-fade-in`, 150-200ms). Use `<ViewTransitionLink>` instead of `<Link>` for all internal navigation (except error boundaries).

**Page primitive motion:** the inner pages' motion lives in the primitives (`src/components/page/`), so a page gets it by using them. `PageHero` plays the hero entrance (copy, actions, footnote, the red block behind the picture and the `below` row rise in turn; the picture stays put from the first paint because it is usually the page's largest paint). Do not mark its slots, or anything passed into them, `data-intro`: a `data-intro` inside another rising `data-intro` (or inside the summary) rises twice. Do not wrap it in an outer `HeroIntro`: that adds nothing to PageHero's own entrance (nested `[data-hero-intro]` set the same animations once); `HeroIntro` is for a custom hero, as on `/foundation` and `/blog`. **Poster variant:** `PageHero variant="poster"` (`PosterHero.tsx`) is for the flagship pages only, `/about`, `/podcast` and `/altivum`; every other page keeps the compact hero. It is a `band-signal` band at least the viewport's height (`min-h-svh`, the black introduction growing to fill it below lg; from lg the viewport's height between a 38rem floor and a 62rem ceiling, growing rather than clipping a taller column) with the title in two `type-display` lines (`poster.breakAfter` words in the first), the first behind the page's `IMAGERY` picture and the second in front of it, as on the homepage, and the eyebrow, summary and actions on black (a block under it on phones, a column down its right edge from lg). Every size is CSS (the "Poster hero" block in `src/index.css`), nothing is measured: each line is sized from its character count and the stage's container width, capped by svh (24svh/20svh below lg, 30svh/26svh from lg). The picture's frame is `--poster-width`, which `POSTER_FRAMES` (`posterLayout.ts`) states in `sizes` (`photo` 64vw on phones, 52vw from sm, 34vw from lg, 544px from 100rem; `artwork` 64vw up to 248px for the 500px podcast cover; `imagery.test.ts` holds both to the 2x rule). It is drawn at that width or narrower, never wider: `--poster-picture` takes `--poster-room`, the height the first screen has left once the nav, the lines and the start of the black block are reserved, but never less than 40svh (a landscape phone gives its first screen to the poster) nor less than `--poster-floor`, the 0.544 back + 0.4 front (+0.5rem) that keeps the two lines apart at rest and through the back line's scroll drift (yPercent 28; change the two together); the composition is built on the larger of picture and floor, so the lines never collide at any viewport. The guarantee: the summary starts (eyebrow and two lines) on the first screen of portrait phones down to 360x640 (360x640, 390x664, 393x659; a 320x480 screen is shorter than the 40svh picture minimum allows), where the picture is still drawn full size, whatever the summary's length; it is whole on the first screen at 390x844 and from lg (1024x600, 1280x600, 1366x657, 1440x900) only up to `POSTER_SUMMARY_MAX_CHARS`, which a PosterHero test holds every poster page's summary to. On a landscape phone the summary starts below the fold. Below lg the picture stands across the end of the shorter line (right of centre on a portrait phone); from lg the composition is centred in the first screen's share of the stage beside the black column, so a small picture (the /podcast artwork) leaves an even margin of red above and below it. Its lines rise in their masks (`[data-poster-word]`) in place of the h1 wipe, the rest as above, and the picture (eager, `fetchPriority` high) stays put. Its only GSAP is HomeHero's scroll drift on the wrappers (`[data-poster-back]`, `[data-poster-front]`, `[data-poster-figure]`), skipped while `useMotionDisabled()`. Its summary and actions register launcher clearance. A page using it sets `heroTone: 'signal'` in `routes.ts`. `PhotoFrame` wipes in once on scroll (`reveal`, on by default, off by default for `color` badges and certificates; only the frame opens inside a `Parallax`, which owns the image transform; nothing is added inside a `Reveal`). `SectionHeading` draws a `RuleDraw` hairline beside its eyebrow. These reveals are CSS transitions, not GSAP: `useScrollReveal` (`scrollReveal.ts`, one shared IntersectionObserver, line at 85% of the viewport) sets `data-enter="armed"` only on an element that starts below the viewport and `"shown"` when it crosses, so nothing on screen at load is hidden or replayed, and the prerender crawl and reduced motion never arm anything. The CSS is the "Scroll reveals for the page primitives" block in `src/index.css`. Components outside the primitives reuse the same contract: `/podcast`'s guest portraits (`GuestCard`, Sanity images, so not a `PhotoFrame`) carry `data-frame-reveal="wipe"`, and its episode rows (`EpisodeCard` compact) rise in through `data-row-reveal`. Each row's toggle is a transparent button laid over the row and named by its h3 title (`aria-labelledby`), never a button around the heading; the row floods on `group-hover` and `group-has-focus-visible`.

**Inner-page endings and question bands:** the chapter pages (`/about`, `/altivum`, `/foundation`, `/beyond-the-assessment`, `/aws`, `/claude`, `/podcast`) end, after their FAQ, with one red `NextChapter` band (`src/components/page/NextChapter.tsx`): a compact newsletter row (`NewsletterForm`, the page's own heading, blurb and `source`), then a full-width `ViewTransitionLink` to the next page at display scale, then a short "Also" list of related pages. The reading order is `CHAPTERS` in `routes.ts`: the About menu's open pages (no `badge`) in menu order, then `/podcast`, the last wrapping to the first; `routes.test.ts` fails unless exactly those pages render `<NextChapter from="<own path>"`. The next page's `IMAGERY` primary sits behind its title, darkened, and wipes in with PhotoFrame's reveal, only when it is a black-and-white photograph (`backdropFor` in `nextChapterTarget.ts`: no colour issuer art, no cover art); its `sizes` is the width `object-cover` draws it at in the square frame (`backdropSizes`, so a 4:3 master is asked for a third wider), and `imagery.test.ts` holds each backdrop master to twice that. With no picture the title is set in the band's `text-ink`. The forward link is not a heading, so the outline gains nothing. Home, Blog, BlogPost, Links and Contact keep their own endings. A band whose heading is a question takes a `keyword` (`SectionHeading`, and `NumberedQA` for numbered question rows): one short aria-hidden poster word at display scale over the question, which drops to sectionHeader size (a smaller display size in a row) and keeps its text, level and slug id. The word never wraps and is capped to its column (container units, `--keyword-chars`); the heading's scroll margin covers the word, so an anchor lands the word on the anchor line. The CSS is the "Poster keywords" block in `src/index.css`.

**About chapter story:** the `/about` biography is `ChapterStory` (`src/components/about/`), built on `PhotoFrame` and `SectionHeading`. Its markup is always the in-flow version (each photo above its chapter on phones, beside it from md), which is what reduced motion, print, the prerender crawl and narrow screens get. From lg with `html.motion-ok` and motion allowed, the "ChapterStory" CSS block in `src/index.css` turns it into a pinned story: the chapter wrappers become `display: contents`, every photo (or a photo-less chapter's panel) sticks in column 1 under the fixed nav (sized from `--nav-height` and `--consent-bottom`), and the chapter whose text has crossed 55% of the viewport shows its photo on top (an incoming photo wipes up over the current one), with a mono marker and a progress rail. The active chapter is recomputed from geometry on every scroll, resize and layout change (`chapterProgress.ts`, stateless), so anchors (`#boston`), jumps and back/forward land right; the first render always names chapter one. A chapter without a `photo` (Boston, until its licensed photograph arrives) shows its title in type on a `band-signal` panel from md and its text alone on phones; to add the photograph, put it in `SUPPORTING_IMAGERY` (`src/data/imagery.ts`) and give the chapter a `photo`.

**ScrollTrigger Text Reveals:** `src/components/SplitReveal.tsx` plays a line in word by word, once (no scrub, no reverse on scroll-up): each word rises (`yPercent`) inside its own overflow mask when the line's top crosses `triggerStart` (default `top 80%`); `follow` keeps a line a beat behind one that just started (it plays at once when it arrives alone), and `stagger` orders the words. The word markup is identical in every render (server, prerender, hydration, reduced motion), resting in its final state, so hydration never re-lays out the text; screen readers get one sr-only copy and the words are `aria-hidden`. A line already on screen, or above it, when the effect runs is never hidden. For blocks and rows use the `ScrollMotion` primitives (`src/components/page/ScrollMotion.tsx`). Mock GSAP in jsdom tests.

**Micro-interactions:**

- Buttons: the `BUTTON_SOLID` / `BUTTON_OUTLINE` / `BUTTON_QUIET` class strings in `src/components/page/PagePrimitives.tsx`
- Card hover: `hover:-translate-y-0.5` with a hairline or fill change
- Button press: `active:scale-[0.98]`
- Arrow nudge: `group-hover:translate-x-1`
- Animated underlines: the `link-underline` utility in `index.css`

### Home Page Scroll

`src/pages/Home.tsx`: `HomeHero` (red `band-signal` poster: the name set at viewport scale with "Christian" behind and "Perez" in front of a black-and-white cutout portrait, vertical edge labels, black intro block; the `<h1>` carries an sr-only full name and `aria-hidden` artwork words; the portrait, the LCP image, is a `<picture>` of AVIF/WebP from `portrait-cutout-1200.webp?responsive` with `fetchPriority="high"`, falling back to that cutout's transparent PNG if a source fails; `scripts/check-critical-images.mjs` checks all three are transparent, black and white and within size) → `CredentialMarquee` (scroll-driven speed that eases back to 1x when scrolling stops; paused off screen, under a resting mouse, while keyboard focus rests on its `aria-pressed` Pause toggle and by pressing that toggle, whose choice supersedes the focus hold, WCAG 2.2.2; static under reduced motion) → profile statement on paper (the visible `DirectAnswerSummary`, which must stay ahead of the first `<h2>`: one `<p>` whose `lead` clause, `HOME_SUMMARY_LEAD` in `aeoSummaries.ts`, is set at display size and the rest in a nested lead-text span) → `QdevBand` (ink band, the whole band links to QDEV INC; lazy raw three.js `InterferenceField` mounted by IntersectionObserver, SVG rings fallback when WebGL or motion is off) → `WorkIndex` (the `#work` band and its heading: eight type-only panels, each one `ViewTransitionLink` holding an outline number, the title in `type-display`, the role and an arrow, in an `<ol>` inside a native horizontal scroller with scroll snap, which sits with the cue in `[data-work-row]` after the heading. That markup is what the server render, the prerender crawl, reduced motion, a phone on its side (any screen too short for the hold) and a page without JavaScript get, and it needs no script. Under `WORK_TRAVEL_QUERY` (`workTravel.ts`: motion allowed and tall enough for what holds; desktops, tablets and upright phones, below 48rem wide from 32rem tall) the "Work index" CSS in `index.css` makes the band taller than the screen by the track's travel, which it computes from `--work-panel`, `--work-gutter` and `--work-count`, plus a rest (`--work-rest`), and holds part of it with `position: sticky`, so the page has its final height before any script; WorkIndex then sets `data-travel` (the scroller becomes `overflow: clip`) and scrubs the track's `x` with one GSAP ScrollTrigger (`scrub: true`), so scrolling down moves the panels right to left. From 48rem wide the whole stage holds (heading, row and cue). On a phone the heading scrolls away and only `[data-work-row]` holds, under the nav: panels are 78vw wide (`--work-panel-ideal`) and up to 2.2 times as tall (`--work-rise`, which on a phone is all the room above the cue), so the screen is one whole panel, a peek of the next and the cue, one foot row whose count sits on the chat launcher's line; a panel under 20.5rem tall (a small phone with the consent strip up) swaps its outline numeral for a caption-size number. The phone's rest is 10svh and its hold about 2.5 screens on a tall phone; because the travel is one pixel per pixel, a short phone (16:9, or a tall one with its browser bars up) narrows its panels to about 72-75vw so the hold stays under 3 screens (the third term of the phone's `--work-panel`: `count * panel + 2 gutters - 100vw + rest <= 295svh`, never below 15rem; `workTravel.test.ts` holds the listed phone sizes to it). `--work-panel` is never wider than the screen between the gutters, so a zoomed phone can still show a panel whole. The row's height never depends on `--consent-bottom` (the strip takes padding inside it), so the page below does not move when the strip comes or goes, and every height is svh, so a phone browser's sliding bars do not resize the hold. The trigger's start and end are page positions from `travelStretch`, given the hold `measureHold` reads from the layout (the stage from the band's top, or the phone's row from where it sticks once the heading has gone): the travel runs for exactly the measured distance (one pixel per pixel scrolled) and the rest is split before and after it, so panel 01 is still when the hold begins and panel 08 stays whole before it lets go; a `ResizeObserver` on `<body>` and the window's `resize` compare the trigger with the layout (`outOfStep`, start and end) and refresh it when they differ. On a touch screen a sideways swipe on the held row scrolls the page through the same travel (`touch-action: pan-y pinch-zoom` on the row, so a pinch still zooms), stopping at its ends; leaving the travel resets the native scroller to panel 01. Panels are sized so the titles lead (`--work-panel`: one whole panel and a peek on a phone, one or two whole panels and most of another on wider screens, never a sliver); every title is one size, the panel's column divided by `--work-measure` (`titleMeasure`: only "thechrisgrey" asks for more), and every role row is two caption lines tall, so hairlines and titles line up across the row. The titles carry no ids: a fragment cannot land on a panel in a travelling track. Keep the CSS media query identical to `WORK_TRAVEL_QUERY` (`workTravel.test.ts` holds them together). Focus from the keyboard on a panel that is not wholly on screen scrolls the page to the point of the travel that shows it, or the native scroller to the same place (`travelToReveal`; a browser scrolls to a focused element only when none of it shows), and a focused panel always has the stage held around it. The cue under the track (`01 / 08` and a rail) is `aria-hidden`; while the band holds, its row is the chat launcher's corner, so the launcher never covers a panel, and in the swipeable track the last panel is a `data-launcher-clearance` region (the launcher hears a nested scroller's scroll in the capture phase). Keyboard focus floods a panel with `ink`; a pointer does only while nothing scrolls (the band is `data-moving` from any page or track scroll until the pointer next moves), so a resting mouse does not light each panel that passes under it. The flood's colours are custom properties of `[data-work-link]` in the same CSS block. Red is only the heading's ampersand, the cue's number and the focus ring. No pictures) → `LatestBand` (`band-inverse`: the newest essay and the newest Vector Podcast episode, from build-time `src/data/generatedHomeLatest.json` only, so it is prerendered and hydrates without a fetch; the titles are the links, the episode's to its row in the `/podcast` episode list (`episodeHref` in `src/utils/episodeAnchor.ts`, `/podcast#episode-N`, as in the `/contact` success dialog); the essay cover is a ready-made Sanity CDN `srcset` and the episode shows the self-hosted podcast cover art, never a YouTube thumbnail, both lazy, black and white and decorative; it imports no Sanity client) → testimonials (none render until real, permission-cleared quotes exist) → FAQ → red connect/newsletter band. QDEV INC leads every company reference on the page. three.js must stay out of the homepage's initial transfer. GSAP must be mocked in jsdom tests of these components (its `from()` tweens never tick there and leave elements hidden).

### Navigation

`src/components/Navigation.tsx`: text wordmark (CHRISTIAN / PEREZ), `label-mono` links, "About" dropdown (numbered sub-items, `NAVIGATION_CONFIG.aboutDropdown`), closes on outside click. Its entries are `NAVIGATION_CONFIG` in `routes.ts` (drift-checked against `ROUTES` in `routes.test.ts`): top level Home, About, Podcast, Blog, Alti, Links, Contact, then QDEV INC, the one outbound entry (new tab, `north_east` arrow); every surface lists the top level before the About entries, so QDEV INC comes before Altivum. An entry can carry a `badge` (`'Soon'` on Blueprint), rendered by `NavBadge` in the dropdown, the mobile sheet, the footer and the homepage `WorkIndex` panel (`navigationBadgeForPath()`). The footer's Site and About columns are built from the same config and its Connect column from `FOOTER_SOCIALS` (keys into `SOCIAL_LINKS`), so none of them drift. In the dropdown only the current page has the red fill; a mouse click leaves focus on the button, and keyboard focus is the focus ring over a faint ink wash. Current-page links carry `aria-current="page"`. Mobile: hamburger (`aria-controls="mobile-menu"`) opening a full sheet of `type-display` links with inline expanded About; while it is open `useFocusTrap` keeps Tab in the bar and the sheet, Escape closes it and returns focus to the button, `<main>`, the footer and the chat `<aside>` landmark are `inert` and Lenis is stopped. The sheet belongs to the path it was opened on: a navigation or a resize to the desktop bar closes it. Transparent with `tone-signal` over a red hero, solid after 20px scroll. Which pages open on a red hero is route data: `heroTone: 'signal'` on `HOME_CONTEXT`, `NOT_FOUND_ROUTE` and the poster-hero pages (`/about`, `/podcast`, `/altivum`) in `routes.ts`, read through `heroToneForPath()`; set it on any `ROUTES` entry whose first band is red.

### SEO

`src/components/SEO.tsx`: react-helmet-async, appends "| Christian Perez", JSON-LD `@graph` (Person + Organization + WebSite). Props: title, description, keywords, faq, breadcrumbs, structuredData.

`src/utils/schemas.ts`: buildPersonSchema, buildOrganizationSchema, buildFAQSchema, buildBreadcrumbSchema, buildPodcastSeriesSchema, buildBookSchema, buildServiceSchema, buildWebPageSchema, buildProfilePageSchema, buildContactPageSchema.

**Crawlers:** `public/robots.txt` is one group (RFC 9309: a crawler obeys only the most specific group naming it, so every named agent shares the `*` rules) listing the search and AI agents by their current tokens (Googlebot, Bingbot, GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, PerplexityBot, ...; `Claude-Web` and `anthropic-ai` are retired); `scripts/validate-robots.test.mjs` parses it. `scripts/generate-llms.js` (after the sitemap) writes `dist/llms.txt` (llmstxt.org: the home summary, every page with its `AEO_SUMMARIES` summary under its `ROUTES` title, every essay from the sitemap's Sanity query) and `dist/llms-full.txt` (adds each page's FAQ, read from the FAQPage JSON-LD of the prerendered HTML).

**OG cards:** `scripts/generate-og-images.mjs` writes `dist/og/` before the prerender; `OG_CARD_FILES` in `src/utils/ogCards.ts` names each route's file (drift-tested against the generator's `OG_CARDS`). Most cards are satori renders; home and /podcast are poster cards (`home-poster.jpg`, `podcast-poster.jpg` in `scripts/og-assets/`: signal red, Archivo 70%/900 from `src/fonts`, the black-and-white cutout or cover art), drawn in headless Chrome by `node scripts/generate-og-images.mjs --posters` and committed. Look at a redrawn card before committing it, and give it a new file name: X caches a card per image URL.

### Security Headers

Single source: the `**/*` rule in `customHttp.yml` (HSTS, nosniff, SAMEORIGIN, strict-origin-when-cross-origin, Permissions-Policy (deny cam/mic/geo), CSP with allowlisted origins). `scripts/generate-cf-headers.mjs` turns it into `dist/_headers` for Cloudflare Pages at the end of every build. **When adding external resources, update the CSP in `customHttp.yml`.**

### Sanity CMS (Blog)

Project `k5950b3w`, dataset `production`. Config in `src/sanity/` (client.ts, queries.ts, types.ts, PortableTextComponents.tsx). Posts support categories, tags, series, featured, reading time. Client timeout: 10s frontend, 15s build scripts. `/blog` and the `/podcast` guests render build-time data first (`BLOG_LISTING_SEED` in `src/data/blogListing.ts`, `PODCAST_GUESTS_SEED` in `src/data/podcastGuests.ts`), so the server render, the prerender crawl and the first client render all show the real cards; Sanity revalidates in the background (never during the crawl), a result identical to what is shown keeps the rendered nodes, a failed revalidation keeps the cards (reported, no error UI), and a change calls `ScrollTrigger.refresh()` (`useRefreshScrollOnChange`). Publication dates print in the author's zone (`formatPublishedDate`, `America/Chicago`), not the visitor's, so server and client agree.

### Alti — AI Agent

Full-viewport chat at `/chat` + floating 3D widget on all other pages. Powered by Bedrock Claude Haiku 4.5 + RAG via Knowledge Base + Strands Agents SDK.

**Shared Engine** (`src/hooks/useChatEngine.ts`): Manages messages, streaming, history. Both chat page and widget consume independently; `sessionStorage` syncs across navigation. Until the visitor has sent a message (a cold start or a cleared conversation) the transcript stays at its top, so `/chat`'s capability intro and the greeting are what a phone shows first; the first user turn, sent or restored from storage, jumps to the bottom and follows from there. Alti introduces itself as "Christian's AI agent": the knowledge base held no QDEV material when this was set (2026-12), so the greeting does not invite QDEV questions it cannot ground. The MCP server's `ask_alti` prompt (`lambda/mcp-server/prompts.mjs`) uses the same words, and `prompts.test.mjs` holds it to the greeting.

**Widget** (`src/components/chat/`): App.tsx mounts ChatWidget inside `<aside aria-label="Chat with Alti">`, its landmark (it sits outside `<main>` and the footer; the aside has no box, so the fixed launcher still positions against the viewport). While the mobile sheet is open the aside itself goes inert (`chatWidgetRegion()` in Navigation.tsx, falling back to `[data-vt-persist="chat-widget"]`), and while the launcher steps aside (`data-stepped-aside`) the aside (`data-chat-landmark`) is hidden with it by CSS `:has()`, so it is never an empty landmark. ChatWidget → ChatWidgetButton (3D AltiMascot via R3F, 64x64 Canvas, `public/alti.glb` 1.15MB meshopt+WebP) + ChatWidgetPanel (400x560 desktop, full mobile). Widget hidden on `/chat`. The launcher sits on a square `bg-surface` backplate, and everything inside its `<button>` is `pointer-events-none`, the R3F canvas included (hover reaches the model through `hoveredRef`): the first pointerenter/focus swaps the glyph for the 3D subtree mid-gesture, and a removed pointerdown target makes the browser drop the click. A page whose own controls sit in the bottom-right corner marks them with `data-launcher-clearance` and registers them with `useLauncherClearance(ref)` (`src/components/chat/launcherClearance.ts`; HomeHero does both for its CTAs and story link). The attribute is in the prerendered markup, so the launcher's first measurement sees the region even when it mounts before the page's effects; the registry tells it when regions come and go on client navigation. The launcher steps aside at once (`visibility: hidden`, so out of the tab order and the accessibility tree; only its return fades) while its box overlaps one, never while the panel is open or the launcher has focus, and it stays hidden until its first measurement after mount so it never paints over them first. On open the panel focuses its composer (`data-autofocus`), except on a coarse pointer, where it focuses the dialog itself (`useFocusTrap`'s `initialFocus`, which reads matchMedia in the activation effect) so the soft keyboard does not cover the greeting and starter chips.

**Consent strip** (`src/components/ConsentBanner.tsx`): a square bar flush with the bottom edge, shown after the visitor's first scroll or 6s (on phones the hero CTAs sit where it goes). While up it sets `--consent-bottom` (its height) on `<html>` at every width, plus `scroll-padding-bottom`, and pads `<body>` except on `fullscreen` routes. Fixed layers on the bottom edge (launcher, widget panel, the `/chat` shell) add `var(--consent-bottom,0px)`.

**Backend** (`lambda/chat-stream/`):

- Streaming via `awslambda.streamifyResponse()`, Strands SDK v1.0.0-rc.4, Claude Haiku 4.5
- Modules: index.mjs (handler), agent.mjs (factory), tools/ (navigate, draftMessage, draftNewsletter, citePassage, searchBlog, rememberFact), events.mjs, memory.mjs, prompts.mjs
- Routes: `POST /` (chat), `POST /forget` (erase visitor memory)
- Role: `thechrisgrey-chat-stream-role`

**Event Protocol:** Text streams raw. Events framed: `\x00EVT\x00{json}\x00EVT\x00`. Errors: `\x00SYS\x00` prefix. Client parser: `src/utils/chatEvents.ts`.

**Visitor Memory:** DynamoDB `thechrisgrey-chat-memory`, partitioned by deviceHash (SHA-256 of localStorage UUID from `src/utils/deviceId.ts`). 90-day TTL. PII disallowed — enforced server-side: `sanitizeFactContent` (`memory.mjs`) rejects facts containing emails or phone-shaped digit runs before persistence, not just by prompt instruction.

**Security:**

- Session tokens (`src/utils/sessionToken.ts`): after a Cloudflare Turnstile check the issuer Lambda (`lambda/session-token/`) mints short-lived scoped tokens (`v1.<exp>.<scope>.<deviceHash>.<sig>`, HMAC-SHA256, chat 30 min), sent as `Authorization: Bearer` and verified with timingSafeEqual (`lambda/shared/sessionToken.mjs`); the signing key never reaches the browser. The legacy `X-Chat-Signature` HMAC path is refused unless `ALLOW_LEGACY_HMAC=1` (`lambda/shared/requestAuth.mjs`)
- Rate limit: 20 req/hr per IP (atomic DynamoDB, table `thechrisgrey-chat-ratelimit`, sourceIp only)
- Input validation: role whitelist (user/assistant), 4000 char/msg, 50 msg cap
- Server-side 20-msg sliding window; client mirrors
- Guardrail: the current ID and version are exported by `thechrisgrey-foundation`; it filters PROMPT_ATTACK/HATE/INSULTS/SEXUAL(HIGH), VIOLENCE/MISCONDUCT(MED)
- PageContext hardening: whitelisted paths, regex blog slugs, SAFE_TEXT_PATTERN
- Timeouts: 25s agent, 10s Bedrock invocation, 20s client token handshake + 45s client stream budget (armed after the session-token round trip), 10s client `/forget`. The old single 30s client cap started before the Turnstile/issuer handshake, so it raced the server's own 25s agent budget plus up to 4s of KB retrieval.

**Agentic UI** (`ToolDraftCard.tsx`): 5 variants (navigate, contact, newsletter, citation, blog_search_results). ChatMessage shows tool activity, memory badges, draft cards.

**Contact intents:** `src/data/contactIntents.ts` is the one list (general, project for QDEV work, speaking, podcast, consulting, collaboration, media): the `/contact` select, the contact draft card's label, and `contactHref(intent)` for CTAs that preselect one (HomeHero's "Discuss a project" is `project`, `/altivum`'s "Get in Touch" is `consulting`). `draft_message`'s zod enum (`DRAFT_INTENTS`) mirrors it, and `contact-intents-drift.test.mjs` fails if they differ; the contact Lambda takes the intent's label in free-text `details`, so it needs no change. The form's state, validation, prefill (Alti's draft in router state, else `?subject=&message=&intent=`) and send live in `useContactForm` (`src/hooks/useContactForm.ts`); the page's options and channels in `src/data/contact.ts`. After a send, `/contact`'s success dialog (`ContactSuccessDialog`) states the 24-48 hour reply window and address, links the latest episode and essay (`src/data/latestContent.ts`), and offers the newsletter prefilled with that address, subscribed only on an explicit press.

**Response rules:** Plain text only, no markdown, conversational, 2-6 sentences, maxTokens 350, temp 0.6.

**Knowledge Base:** The current IDs and source bucket are generated by `thechrisgrey-foundation` in us-east-1. It provisions S3 Vectors stores with Titan Embeddings v2; S3 Vectors require `AMAZON_BEDROCK_TEXT` + `AMAZON_BEDROCK_METADATA` as non-filterable keys.

**KB Sync** (`lambda/kb-sync/`): S3 event-triggered → StartIngestionJob. The foundation stack exports the current KB and data-source IDs; transcript tooling resolves those outputs at runtime rather than hard-coding IDs.

**Logging:** Log group `tcg-AI-chat` (7-day retention). All Lambda logging goes through `lambda/shared/logger.mjs` `createLogger()`, which automatically redacts PII (emails, phone-shaped digit runs) and sensitive keys (authorization, token, password, secret) via the `redact()` function before writing to CloudWatch. See `docs/bedrock-logging-queries.md`.

### Blueprint (in development)

Architecture generator at `/blueprint`. Opus 4.6 generates blueprint from spec; Haiku 4.5 validates. V1 waitlist-only, V2 adds Pro tier.

**Design principles:** Engine-first (`lambda/blueprint/engine.mjs` is transport-agnostic), monetization at handler layer, single-source schema (`schema.mjs` → Zod → JSON Schema), golden-example grounding from Sanity `architectureBlueprint` docs.

**Layout:** `lambda/blueprint/` (engine, schema, prompts, artifacts, validation, bedrock, goldenExamples), `lambda/blueprint-builder/` (admin CRUD — planned, not yet scaffolded), `src/pages/Blueprint.tsx`, `src/components/blueprint/`, `src/hooks/useBlueprint.ts`

**Rate limit:** 1/30 days per device (`blueprint-{deviceHash}` prefix). Alarms: opus-cost $25/day, errors >20%/15min, validation-failures >10%.

**Frontend:** `/blueprint` ("Soon" in the About menu), feature-flagged `VITE_BLUEPRINT_ENABLED`, waitlist reuses newsletter Lambda. Flags read their variable statically (`readEnv: () => import.meta.env.VITE_X` in `src/utils/featureFlags.ts`): a computed `import.meta.env[key]` makes Vite inline every `VITE_*` value into the chunk, and `vite-plugins/env-key-guard.ts` fails the build when a chunk carries a `VITE_*` name none of its modules reads.

**Env vars:** Lambda: `BLUEPRINT_SIGNING_KEY`, `BLUEPRINT_RATE_LIMIT_TABLE`, `SANITY_*`, `BEDROCK_OPUS_MODEL_ID`, `BEDROCK_HAIKU_MODEL_ID`, `GUARDRAIL_ID`, `GUARDRAIL_VERSION` (default to the live guardrail in code). Frontend: `VITE_BLUEPRINT_ENDPOINT`, `VITE_BLUEPRINT_SIGNING_KEY`, `VITE_BLUEPRINT_ENABLED`.

### AWS page data

`src/data/awsCertifications.ts` is the single list of AWS Certifications held (badge wall on `/aws`, per-certification JSON-LD). The count stated in the About credential, the `/aws` summary and the FAQ answer is asserted against it in `awsCertifications.test.ts`: add or remove a certification there and update that copy. Badge artwork lives in `src/assets/aws-certs/` (400px WebP, issuer colours). `src/data/talks.ts` lists decks shown in the Talks section (`src/assets/talks/`).

### Page imagery

`src/data/imagery.ts` names the primary picture of each destination (`IMAGERY`: the homepage hero's cutout, each page's hero or lead picture, the blog author portrait), used by the page and by the `NextChapter` band that leads to it (the homepage work index is type only), plus `SUPPORTING_IMAGERY` (pictures that support a page without leading it: the homepage profile figure, the `/about` chapters, `/altivum`'s founder photo) and `PAGE_HERO_MEDIA_SIZES` (the drawn width of a frame filling PageHero's media column). Entries carry the alt text and the photograph they are cut from (`photograph`, so two cuts of one photograph count as one). imagery.ts is the only module that imports a photograph: every file under `src/assets` except certificates, badges, logos, slides and QR codes (`NOT_PHOTOGRAPHS` in `imagery.test.ts`) is imported there and nowhere else, and every entry is shown by some page. `imagery.test.ts` fails if one photograph leads two destinations (issuer art in its own colours may, with an `exempt` reason; cover art shows no photograph; the repeats waiting on the owner are listed in `AWAITING_OWNER`), if any other module imports a photograph, if a photograph under `src/assets` is not listed, or if a master is under 2x its drawn width. `/claude` (and possibly `/foundation`) are stock slots: the comment on each says what licensed photograph is intended; download it into `src/assets/` (the CSP blocks hot-linking) and replace the entry. `/claude` stays type-only while its slot is empty. The `/about` Boston chapter has no photograph until its licensed one arrives (`ChapterStory` sets the place in type instead); no photograph of Christian stands in for his early life. Unused source masters live in `design-source/`, which is never built.

### KB Admin (`/admin`)

Cognito-protected (`thechrisgrey-admin-pool`). KB Builder Lambda (`thechrisgrey-kb-builder`): CRUD `/entries` + `/publish` → assembles `knowledge-base.txt` → S3 → auto-sync. Sanity doc type `kbEntry` (title, category, content, date, sortOrder, isActive).

### Build-time Generators

- `scripts/validate-env.js`: Checks required VITE_* vars, fails build if missing
- `scripts/generate-sitemap.js`: Sanity posts → `dist/sitemap.xml` (fail-fast). A static page's `<lastmod>` is its source file's last commit date (`staticRouteLastmod`), so the workflows that build check out with `fetch-depth: 0`; a shallow clone warns and dates every page to the newest commit, and a file git does not know falls back to its mtime (`fs.statSync`), then today.
- `scripts/generate-llms.js`: `ROUTES` titles, `AEO_SUMMARIES`, the sitemap's post query and the prerendered FAQs → `dist/llms.txt` and `dist/llms-full.txt` (fail-fast; see SEO)
- Size budgets (`bundle-size-budgets.json`): `npm run bundle:size` checks each named chunk, the JS and CSS totals and `totalFontKB` (every WOFF2, all preloaded on every page); `npm run check:route-js` (`scripts/check-route-js-budget.mjs`, a CI step after the build) checks each prerendered page's boot JavaScript, the entry plus every modulepreload in its HTML, against `routeJs`. Most of every route is the shared boot set (entry, React, router, GSAP, which Home's components import statically); raise a route's budget only for something it needs at boot.
- `scripts/generate-rss.js`: Sanity posts → `dist/rss.xml` (fail-fast)
- `scripts/generate-podcast-episodes.js`: YouTube API → `src/data/generatedEpisodes.json` (falls back to static data)
- `scripts/generate-blog-previews.js`: Sanity `BLOG_LISTING_QUERY` → `src/data/generatedBlogPreviews.json`, the whole listing card of every post (image asset id, URL, dimensions and LQIP, no image bytes), keeping only cards the page's `isSanityPostPreview` would keep. `scripts/generate-podcast-guests.js`: podcast project `uaxzdsfa` `PODCAST_GUESTS_QUERY` → `src/data/generatedPodcastGuests.json`. Both keep the checked-in file when the fetch fails or returns nothing, and leave an identical file untouched (`scripts/lib/generated-data.js`). `scripts/generate-home-latest.js` reads the blog previews and `generatedEpisodes.json` (no network) → `src/data/generatedHomeLatest.json` for the homepage `LatestBand` and the newest episode and essay in the `/contact` success dialog (`src/data/latestContent.ts`); it skips anything dated after the build. `scripts/validate-prerender-seo.mjs` fails the build (whatever `STRICT_*` says) if a prerendered `/blog` lacks, inside `<main>`, a link to any post in `generatedBlogPreviews.json`.
- `scripts/generate-claude-changelog.js`: `https://claude.com/changelog/rss.xml` → `src/data/generatedClaudeChangelog.json` for the "What's new in Claude?" list on `/claude` (keeps the checked-in file if the feed is unreachable; the feed has no CORS header, so it cannot be read in the browser). The list is as fresh as the last build.

### Blog Features

Listing order: the most recently published `isFeatured` post leads, every other post strictly newest first (`orderBlogListing` in `src/sanity/listingOrder.ts`). Reading time falls back to the body's word count at 220 wpm (`READING_TIME_PROJECTION`, `pt::text`) when the post sets none. Scheduled posts: a post whose `publishedAt` is in the future is scheduled and appears nowhere until that date (`NOT_SCHEDULED` in `src/sanity/queries.ts`: the listing and its build-time seed, the post page, read-next, series navigation, Older/Newer, the homepage Latest band, and the sitemap, prerender crawl and RSS feed through `BLOG_POSTS_FILTER` in `scripts/generate-sitemap.js`, whose copy of the guard a test holds to it). Read next: the curated `relatedPosts` that the card guard would show (`CURATED_PICK`: linkable, dated, with title, excerpt and category), else up to three automatic picks (`autoRelated`: same category first, then the latest, all `LINKABLE_POST`), all in `POST_BY_SLUG_QUERY` with `POST_CARD_PROJECTION`; a post outside a series also gets Older/Newer essay links (`olderPost`/`newerPost`), a series post keeps its series navigation. Series filtering (`?series=<slug>`), categories from data, heading outline (the cards are h3s; a series filter's title is their h2, otherwise a visually hidden h2 "Essay index" stands there, so `/blog` never steps from h1 to h3), Shiki syntax highlighting (15 langs via `src/utils/shikiHighlighter.ts` singleton — **never bare `import('shiki')`**), image CLS fix (aspect-ratio 4:3), ReadingProgressBar.

### Analytics & Monitoring

- Cloudflare + Plausible (both cookie-free). Plausible init in `public/plausible-init.js` for CSP.
- Web Vitals (`src/utils/webVitals.ts`) → metrics Lambda (`thechrisgrey-metrics`, us-east-1)
  - Endpoints: POST `/vitals`, POST `/csp-report`, GET `/health` (Cognito-auth'd)
  - Namespace: `TheChrisGrey/SiteMetrics`
  - Rate limits: 200 vitals/min, 100 CSP/min per IP
- CloudWatch alarms → SNS `thechrisgrey-site-alerts` → chris@altivum.ai:
  - Frontend: high-cls (>0.25/1hr), csp-violations (>20/hr)
  - Chat-stream: kb-failures (>5/hr), rate-limit-surge (>50/hr), bedrock-cost ($25/day), agent-timeout (>5/15min)
  - Blueprint: opus-cost ($25/day), errors (>3/15min), validation-failures (>5/hr), opus-timeout (>3/15min), generation-errors (>5/hr)
  - KB-builder: kb-builder-errors (>5/15min, log-based)
  - KB-sync: kb-sync-failure (>0/5min)
  - Metrics: metrics-errors (>5/15min, log-based, telemetry pipeline health)
  - MCP-server: mcp-ratelimit-surge (>20/hr), mcp-errors (>10/15min, log-based)
  - Session-token: session-turnstile-failures (>30/hr, log-based), session-ratelimit-surge (>50/hr, log-based)
  - Alarms are managed via `scripts/setup-alarms.sh` (run after infra changes)
- Site Health Dashboard on `/admin` via `useSiteHealth.ts`

### Lambda Fleet

Seven services under `lambda/`. All ESM `.mjs`, all on AWS SDK v3 (current `^3.1068` per the dep sweep in #111):

- **`lambda/chat-stream/`** — Alti's brain. Strands SDK + Bedrock Haiku 4.5 + KB retrieval + 8 tools + session-token auth + rate limit + Bedrock Guardrail. Streams via `awslambda.streamifyResponse`.
- **`lambda/blueprint/`** — Architecture generator (Opus 4.6, **Converse/ConverseStream API**) with golden-example RAG, Zod schema validation, Haiku quality verdict pass. Engine is transport-agnostic (`engine.mjs`). The foundation guardrail is applied as a dedicated **`ApplyGuardrail` INPUT pre-check** before generation (`applyInputGuardrail` in `bedrock.mjs`); **generation itself runs UNGUARDED** — guarding it false-blocked legitimate output (the chat-tuned guardrail flagged the directive system prompt as a prompt-attack and flagged generated IAM/architecture as policy violations). A blocked input surfaces `guardrail_intervened` + `BlueprintGuardrailIntervention`. Requires `bedrock:ApplyGuardrail` in the role (`iam-policy.json`).
- **`lambda/kb-builder/`** — Cognito-auth'd CRUD on Sanity `kbEntry`. Builds `knowledge-base.txt` → S3 → auto-sync. PUT/DELETE both check `_type === 'kbEntry'` before writing.
- **`lambda/kb-sync/`** — S3 event-triggered `StartIngestionJob` for the Bedrock KB.
- **`lambda/metrics/`** — Web Vitals + CSP report ingestion → CloudWatch. Cognito-auth'd `/health`.
- **`lambda/mcp-server/`** — Public MCP server exposing `ask_alti` tool (KB retrieval + Bedrock + Guardrail). Same guardrail as chat-stream. Imports `checkRateLimit` via the `lambda-shared/rateLimit` subpath (not the barrel) to keep the CloudWatch SDK out of cold start.
- **`lambda/shared/`** — `checkRateLimit` (atomic DynamoDB ADD), `validateCognitoToken` (with email allowlist), `respond`, `hmac`, `metrics` MetricsCollector, `sanityQueries`. Listed as `"lambda-shared": "file:../shared"` in each Lambda's package.json. AWS SDK clients injected as params.

### Component Patterns

- Mobile-first, `touch-manipulation`, min-h-[48px] tap targets
- Images: `src/assets/` = optimized (80% quality); `public/` = full quality (profile1.jpeg)
- YouTubeFacade: click-to-play thumbnail, black and white with colour on hover/focus; `priority` (eager, `fetchpriority=high`) for a hero. It tries maxresdefault (YouTube's 120px stand-in counts as missing), then hqdefault, then shows a `band-ink` placeholder with the title; a prerendered thumbnail that failed before hydration is caught on mount
- ErrorBoundary: global + page-level (Blog, Chat). Fallbacks in `ErrorFallbacks.tsx`
- Focus: `useFocusTrap` for modals, `focus-visible` accent outlines, skip-to-content
- Horizontally scrolling code (`HighlightedCodeBlock`, the `/claude` MCP config snippet) goes through `useScrollableRegion`: while its content overflows, the scroller is a named `role="region"` with `tabIndex={0}` so the keyboard can scroll it (axe `scrollable-region-focusable`); a box that fits adds no tab stop. The `<pre>` inside is `w-max min-w-full` so the observer sees it grow, and Shiki is asked for `tabindex: false`
- Interactive SVG diagrams (`TopologyFallback2D` on `/aws`, `ArchitectureXRay` on `/claude`) are `role="group"` with an `aria-label`, never `role="img"`, whose children are presentational and would hide their `role="button"` nodes. A node's name contains all of its visible text (WCAG 2.5.3): separate `<text>` lines need whitespace between them, and drawing that is not part of the name (a cluster's count) sits outside the button
- Form fields on colour bands use role tokens: `NewsletterForm`'s address field is `bg-surface text-ink placeholder:text-muted border-ink/75` (5.79:1 text, 5.48:1 placeholder, 3.65:1 border in `band-signal`), never a translucent `ink` tint, which lightens the red band below 4.5:1
- 3D: Three.js mocked in all jsdom tests (WebGL unavailable)

### Testing Gotchas

- AltiMascot must be mocked in jsdom tests (no WebGL)
- `axeViolations(container)` (`src/test/axe.ts`, axe-core) asserts a component's semantics in jsdom (nested-interactive, names, ARIA, heading order); contrast and layout rules need a real browser, so it turns them off
- React 19 + react-helmet-async: SEO integration test needs explicit `cleanup()` in try-catch
- `?responsive` imports resolve to a stub `ResponsiveImageSource` under Vitest (`responsiveImageStub` in `vitest.config.ts`); `vi.mock()` one only when a test needs specific values

## Environment Variables

**Frontend build (Cloudflare Pages):** the production `VITE_*` values (`VITE_CONTACT_ENDPOINT`, `VITE_NEWSLETTER_ENDPOINT`, `VITE_CHAT_ENDPOINT`, `VITE_BLUEPRINT_ENDPOINT`, `VITE_SESSION_ENDPOINT`, `VITE_MCP_ENDPOINT`, `VITE_TURNSTILE_SITE_KEY`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID`, `VITE_KB_BUILDER_ENDPOINT`, `VITE_METRICS_ENDPOINT`, `VITE_POSTHOG_*`) live in the build step of `.github/workflows/deploy-pages.yml`, each endpoint annotated with the service its `/health` reports. Update them there when a Function URL changes. `YOUTUBE_API_KEY` (optional repository secret) refreshes podcast episodes at build time.

**Chat-stream Lambda:** `CHAT_SIGNING_KEY`, `SESSION_TOKEN_KEY`, `CHAT_RATE_LIMIT_TABLE` (thechrisgrey-chat-ratelimit), `CHAT_MEMORY_TABLE` (thechrisgrey-chat-memory), `KB_ID`, `PODCAST_KB_ID` (unset disables the `search_podcast` tool), `GUARDRAIL_ID`, `GUARDRAIL_VERSION`, `BEDROCK_MODEL_ID`, `SANITY_PROJECT_ID`, `SANITY_DATASET` (optional, enables cite tool). `BEDROCK_MODEL_ID` and the region are env-first but default in code to the current live values (Haiku 4.5 / us-east-1), so no deploy change was needed to introduce them — `AWS_REGION` is a Lambda-reserved variable the runtime supplies, not one to set on the function. No `KB_DATA_SOURCE_ID` here: chat-stream only retrieves, so the data-source id belongs to kb-sync.

**KB-sync Lambda:** `KB_ID` and `KB_DATA_SOURCE_ID` come from foundation exports at stack deployment; the legacy `DATA_SOURCE_ID` name is still honoured as a fallback. A retryable `StartIngestionJob` failure is re-thrown so the S3 async invoke retries instead of dropping the sync, and the role needs `bedrock:GetIngestionJob` (it polls the job to settle) alongside `bedrock:StartIngestionJob`.

**Important:** `VITE_*` values are public build configuration: Vite inlines them into the shipped JavaScript. Local `.env.local` stays ignored. Never place server secrets in either place.

## Deployment Notes

- Node 22 (`.nvmrc`), never commit `node_modules/` or `dist/`
- `public/` → dist root; `src/assets/` → hashed bundles
- Site: `https://thechrisgrey.com`
- Hosting: Cloudflare Pages via `.github/workflows/deploy-pages.yml`; security headers from `customHttp.yml`

## AWS Agent Toolkit

For this repository, use AWS profile `qdev-personal`, account `973662476023`,
and Region `us-east-1`. Verify the account through the tool being used before
changing resources. The project's existing deployment and approval rules take
precedence over the general AWS guidance below.

<!-- BEGIN AWS Agent Toolkit rules -->

# AWS Guidance

- Where these AWS rules conflict with the project's own instructions, the
  project's instructions take precedence.
- Prefer the AWS MCP Server for AWS interactions — it provides sandboxed
  execution, observability, and audit logging. If unavailable, use the
  AWS CLI directly.
- For any AWS task or question — building, configuring, migrating, debugging,
  or operating a service, writing SDK code, authoring CDK/CloudFormation, or
  answering how a service works — first call `aws___search_documentation` with
  topic `agent_skills` and load the matching skill with `aws___retrieve_skill`.
  Do this even when you believe you know the answer: skills carry current
  service behavior that your training may not. Prefer the skill's guidance over
  general knowledge. Skip it only for work that does not involve AWS.
- When uncertain about specific AWS details (API parameters, permissions,
  limits, error codes), verify against documentation rather than guessing.
  State uncertainty explicitly if you cannot confirm.
- Before reporting a count, a total, or that something does not exist, read
  every page of the results and search every Region and scope where it could
  be. If you could not, say the result is partial and name what you checked.
- To say what a system currently does, read what the runtime uses: the
  completed deployment, the alias or version that is invoked, the template the
  stack is running. A newer stored version, a draft, or a description field is
  not evidence of live behavior.
- Present a cause as confirmed only if data, configuration, or logs you read
  show it. Label anything else as unverified, and say what you would check
  next.
- Before you interpret the records that show a failure, such as error log
  lines, failed executions, or table items, read one of them whole, with
  every field. Don't truncate messages or select fields in your own code
  until you have.
- When an error says a value was undefined, null, empty, or missing, find
  the input, query result, or item that supplied that value. If the account
  shows why it was empty, such as no item matching the key, read that
  before you call the cause unverified.
- When a field in a record you read explains the result, such as an error
  counter, an empty array, a null, or a state value, name the field and its
  exact value in the answer, and say which record it came from.
- When the user asks a specific question or names a suspected cause, confirm
  or rule out each cause they raised, and do not offer alternatives your evidence
  does not support.
- When creating infrastructure, prefer infrastructure-as-code (AWS CDK or
  CloudFormation) over direct CLI commands.
- When working with infrastructure, follow AWS Well-Architected Framework
  principles.
- Do not use em dashes in AWS resource names or descriptions. Use
  hyphens instead.

## Before you conclude

- Before deciding the AWS account can't hold what the request asks for,
  look. List the places it could live, such as S3 buckets, databases, and
  log groups, and read what is there.
- Don't conclude that records are missing from metadata, such as a
  creation date or a stored-bytes count, or from one query that failed or
  came back empty. Read the records another way, across the full time
  range, before reporting them absent.
- A tool's own error is evidence. If a call the answer depends on fails
  with expired or missing credentials or AccessDenied, report that error
  and what it blocks, and don't overrule it with another check. Searching
  other Regions is for finding resources, not for retrying an auth error.
  Retry throttling with backoff before you report it.

## Secret Safety

- MUST load the `aws-secrets-manager` skill first for any secret,
  credential, API key, token, or password task. MUST NOT call
  `secretsmanager get-secret-value` or `batch-get-secret-value`, and MUST
  NOT hit the Secrets Manager Agent daemon directly. MUST use
  `{{resolve:secretsmanager:secret-id:SecretString:json-key}}` with
  `asm-exec` so the secret resolves at runtime without entering context.

<!-- END AWS Agent Toolkit rules -->
