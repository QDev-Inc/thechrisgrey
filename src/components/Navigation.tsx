import { useLocation } from 'react-router-dom';
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import ViewTransitionLink from './ViewTransitionLink';
import { NAVIGATION_CONFIG, heroToneForPath, isExternalNavigationItem, type NavigationItem } from '../routes';
import Icon from './icons/Icon';
import NavBadge from './NavBadge';
import ThemeToggle from './ThemeToggle';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useLenisContext } from '../hooks/useLenis';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { isPrerender } from '../utils/prerender';

// Header nav + About dropdown are derived from the canonical ROUTES table
// (NAVIGATION_CONFIG in src/routes.ts). A drift test in routes.test.ts keeps the
// two in sync so a new/renamed route can never silently break the menu.
const { mainNav: NAV_ITEMS, aboutDropdown: ABOUT_DROPDOWN_ITEMS } = NAVIGATION_CONFIG;

const MOBILE_MENU_ID = 'mobile-menu';
/** Tailwind's `lg` breakpoint: the desktop bar shows and the mobile sheet hides from here up. */
const DESKTOP_QUERY = '(min-width: 64rem)';

const number = (index: number) => String(index + 1).padStart(2, '0');
/**
 * How the outbound entry (QDEV INC) lays out its arrow: inline beside the mono
 * label in the desktop bar, at the far end of the row in the mobile sheet,
 * whose row class is already a full-width flex.
 */
const DESKTOP_OUTBOUND = { arrowSize: 'text-[1.1em]', layout: 'inline-flex items-center gap-1.5' };
const MOBILE_OUTBOUND = { arrowSize: 'text-[0.6em]', layout: '' };

/**
 * The page regions the mobile sheet covers; inert while it is open. The chat
 * widget (its launcher, and its panel when open) sits outside <main> and the
 * footer as a fixed layer of its own, so it is listed too: otherwise it stayed
 * operable, and reachable by a screen reader's virtual cursor, beside a sheet
 * that traps focus. App.tsx mounts it in its own complementary landmark; that
 * landmark is what goes inert, since an inert widget inside a live <aside>
 * still left an empty "Chat with Alti" landmark in the accessibility tree.
 */
const chatWidgetRegion = () => {
  const widget = document.querySelector<HTMLElement>('[data-vt-persist="chat-widget"]');
  return widget?.closest<HTMLElement>('aside') ?? widget;
};

const backgroundRegions = () =>
  [
    document.getElementById('main-content'),
    document.querySelector<HTMLElement>('footer[data-vt-persist="footer"]'),
    chatWidgetRegion(),
  ].filter((el): el is HTMLElement => el !== null);

const Navigation = () => {
  const location = useLocation();
  const { lenis } = useLenisContext();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  // Null until the effect below first reads the position: up to then the CSS in
  // src/index.css ("Navigation bar before hydration") makes a scrolled bar
  // solid, and `data-live` ends that rule in the same commit that takes over.
  const [isScrolled, setIsScrolled] = useState<boolean | null>(null);
  // Never live in the prerender crawl: blog posts and 404.html are saved from
  // the client render, and a saved data-live would switch that rule off.
  const isLive = isScrolled !== null && !isPrerender();
  // The path the mobile sheet was opened on. The sheet belongs to that page: a
  // back/forward navigation or a resize up to the desktop bar closes it, so it
  // never leaves the page behind it inert.
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);
  if (mobileMenuPath !== null && (mobileMenuPath !== location.pathname || isDesktop)) setMobileMenuPath(null);
  const isMobileMenuOpen = mobileMenuPath !== null && mobileMenuPath === location.pathname && !isDesktop;
  const [isAboutDropdownOpen, setIsAboutDropdownOpen] = useState(false);
  const [focusedDropdownIndex, setFocusedDropdownIndex] = useState(-1);
  const dropdownButtonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const dropdownItemsRef = useRef<(HTMLAnchorElement | null)[]>([]);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  // Tab stays within the bar and the sheet while the sheet is open; the trap
  // returns focus to the menu button when it closes.
  const { containerRef: menuTrapRef, handleKeyDown: handleMenuTrapKeyDown } = useFocusTrap(isMobileMenuOpen);

  const closeMobileMenu = useCallback(() => setMobileMenuPath(null), []);

  useEffect(() => {
    const updateScrollState = () => {
      setIsScrolled(window.scrollY > 20);
    };

    // Initial check
    updateScrollState();

    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          updateScrollState();
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [location.pathname]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsAboutDropdownOpen(false);
        setFocusedDropdownIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Focus dropdown item when index changes
  useEffect(() => {
    if (focusedDropdownIndex >= 0 && dropdownItemsRef.current[focusedDropdownIndex]) {
      dropdownItemsRef.current[focusedDropdownIndex]?.focus();
    }
  }, [focusedDropdownIndex]);

  // While the mobile sheet is open the page behind it is inert (out of the tab
  // order and the accessibility tree) and Lenis stops, so the background cannot
  // scroll under the sheet. A layout effect, so the page is live again before
  // ScrollToTop (also a layout effect) focuses the next page's <main> after a
  // link in the sheet is followed.
  useLayoutEffect(() => {
    if (!isMobileMenuOpen) return;
    const regions = backgroundRegions();
    for (const region of regions) region.setAttribute('inert', '');
    lenis?.stop();
    return () => {
      for (const region of regions) region.removeAttribute('inert');
      lenis?.start();
    };
  }, [isMobileMenuOpen, lenis]);

  // Escape closes the sheet from anywhere (focus may be on <body>: iOS Safari
  // does not focus a tapped button) and returns focus to the menu button.
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeMobileMenu();
      menuToggleRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isMobileMenuOpen, closeMobileMenu]);

  // Keyboard navigation for dropdown
  const handleDropdownKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const itemCount = ABOUT_DROPDOWN_ITEMS.length;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          if (!isAboutDropdownOpen) {
            setIsAboutDropdownOpen(true);
            setFocusedDropdownIndex(0);
          } else {
            setFocusedDropdownIndex((prev) => (prev + 1) % itemCount);
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (isAboutDropdownOpen) {
            setFocusedDropdownIndex((prev) => (prev - 1 + itemCount) % itemCount);
          }
          break;
        case 'Escape':
          e.preventDefault();
          setIsAboutDropdownOpen(false);
          setFocusedDropdownIndex(-1);
          dropdownButtonRef.current?.focus();
          break;
      }
    },
    [isAboutDropdownOpen],
  );

  const isActive = (path: string) => location.pathname === path;
  const currentPage = (path: string) => (isActive(path) ? ('page' as const) : undefined);

  const isAboutActive = () => {
    return ABOUT_DROPDOWN_ITEMS.some((item) => location.pathname === item.path);
  };

  // Over a red hero (Home, the 404) the bar floats on the red field, so it takes
  // that band's colour roles; once the page scrolls it becomes a solid bar
  // again. Which pages open on a red hero is route data (`heroTone` in
  // src/routes.ts), not a list kept here.
  const overHero = heroToneForPath(location.pathname) === 'signal' && !isScrolled;
  const isSolid = isScrolled || isMobileMenuOpen;
  // Secondary text on the bar. Over the red field the signal band's muted
  // (#fff7f5) is only 4.52:1, a hair over AA for 12px mono labels, so the bar
  // uses its ink (white, 4.78:1) there; the underline still marks the active
  // link.
  const restingText = overHero ? 'text-ink' : 'text-muted';
  const linkClass = (active: boolean) =>
    `label-mono relative px-3 py-2 transition-colors duration-200 after:absolute after:inset-x-3 after:bottom-0.5 after:h-px after:origin-left after:bg-current after:transition-transform after:duration-300 ${
      active ? 'text-ink after:scale-x-100' : `${restingText} after:scale-x-0 hover:text-ink hover:after:scale-x-100`
    }`;
  const mobileLinkClass = (active: boolean) =>
    `type-display flex min-h-12 items-center justify-between border-b border-ink/15 py-3 text-[2.75rem] transition-colors duration-200 ${
      active ? 'text-ink' : 'text-ink/75 hover:text-ink'
    }`;

  // The sheet's About links are 18px, so AA asks 4.5:1 of them: on the red
  // sheet ink at 85% is only 3.72:1, full ink 4.78:1.
  const sheetSubLinkResting = overHero ? 'text-ink' : 'text-ink/85 hover:text-ink';

  /** A top-level entry: a page on this site, or (QDEV INC) one that opens in a new tab. */
  const mainNavLink = (
    item: NavigationItem,
    className: (active: boolean) => string,
    { arrowSize, layout, onClick }: { arrowSize: string; layout: string; onClick?: () => void },
  ) => {
    if (isExternalNavigationItem(item)) {
      return (
        <a
          key={item.href}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClick}
          className={`group ${className(false)} ${layout}`}
        >
          {item.label}
          <span className="sr-only"> (opens in a new tab)</span>
          <Icon
            name="north_east"
            className={`${arrowSize} transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5`}
          />
        </a>
      );
    }
    return (
      <ViewTransitionLink
        key={item.path}
        to={item.path}
        onClick={onClick}
        aria-current={currentPage(item.path)}
        className={className(isActive(item.path))}
      >
        {item.label}
      </ViewTransitionLink>
    );
  };

  const [homeItem, ...afterAbout] = NAV_ITEMS;

  return (
    <nav
      data-vt-persist="navigation"
      data-live={isLive ? '' : undefined}
      className={`fixed top-0 left-0 right-0 z-50 border-b transition-[background-color,border-color] duration-300 ${
        overHero ? 'tone-signal' : ''
      } ${isSolid ? 'border-ink/10 bg-canvas/90 backdrop-blur-md' : 'border-transparent bg-transparent'}`}
    >
      {/* Skip link for keyboard navigation */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-ink focus:text-canvas focus:font-medium"
      >
        Skip to main content
      </a>
      {/* The focus trap's scope while the mobile sheet is open: the bar (its
          wordmark, theme switch and menu button) and the sheet. */}
      <div ref={menuTrapRef} onKeyDown={isMobileMenuOpen ? handleMenuTrapKeyDown : undefined}>
        <div className="px-5 sm:px-8 lg:px-12">
          {/* --nav-height (src/index.css) is also the in-page anchor landing line. */}
          <div className="flex h-(--nav-height) items-center justify-between">
            {/* Wordmark */}
            <ViewTransitionLink
              to="/"
              className="flex min-h-11 flex-col justify-center"
              aria-label="Christian Perez thechrisgrey, home"
            >
              <span
                className="text-ink text-[1.375rem] font-extrabold uppercase leading-none tracking-[-0.02em]"
                style={{ fontStretch: '80%' }}
              >
                <span>CHRISTIAN</span> <span>PEREZ</span>
              </span>{' '}
              <span className={`label-mono mt-1 text-[0.625rem] normal-case tracking-[0.08em] ${restingText}`}>
                thechrisgrey
              </span>
            </ViewTransitionLink>

            {/* Desktop Navigation */}
            <div className="ml-auto hidden items-center gap-1 lg:flex">
              {mainNavLink(homeItem, linkClass, DESKTOP_OUTBOUND)}

              {/* About Dropdown */}
              <div
                className="relative"
                ref={dropdownRef}
                onKeyDown={handleDropdownKeyDown}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    setIsAboutDropdownOpen(false);
                    setFocusedDropdownIndex(-1);
                  }
                }}
              >
                <button
                  ref={dropdownButtonRef}
                  type="button"
                  onClick={(event) => {
                    const opening = !isAboutDropdownOpen;
                    setIsAboutDropdownOpen(opening);
                    // Only a keyboard activation (Enter/Space: a click with no
                    // pointer, detail 0) moves focus into the menu. A mouse click
                    // leaves it on the button, so no item looks selected.
                    setFocusedDropdownIndex(opening && event.detail === 0 ? 0 : -1);
                  }}
                  className={`${linkClass(isAboutActive())} flex items-center`}
                  aria-label="About menu"
                  aria-expanded={isAboutDropdownOpen}
                  aria-haspopup="true"
                >
                  About
                  <svg
                    className={`ml-1.5 size-3 transition-transform duration-200 ${isAboutDropdownOpen ? 'rotate-180' : ''}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path strokeLinecap="square" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {isAboutDropdownOpen && (
                  <div
                    className="tone-ink absolute top-full left-0 mt-3 w-80 border border-ink/15 bg-canvas py-2 shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
                    role="menu"
                    aria-orientation="vertical"
                  >
                    {ABOUT_DROPDOWN_ITEMS.map((item, index) => (
                      <ViewTransitionLink
                        key={item.path}
                        ref={(el) => {
                          dropdownItemsRef.current[index] = el;
                        }}
                        to={item.path}
                        onClick={() => {
                          setIsAboutDropdownOpen(false);
                          setFocusedDropdownIndex(-1);
                        }}
                        role="menuitem"
                        aria-current={currentPage(item.path)}
                        tabIndex={focusedDropdownIndex === index ? 0 : -1}
                        // The current page keeps the red fill. Hover floods any
                        // other item with it too; keyboard focus is the site's
                        // focus ring over a faint ink wash, never the fill.
                        className={`flex items-baseline gap-3 px-4 py-2.5 text-[0.9375rem] font-semibold transition-colors duration-200 ${
                          isActive(item.path)
                            ? 'bg-accent text-on-accent'
                            : 'text-ink hover:bg-accent hover:text-on-accent focus-visible:bg-ink/10'
                        }`}
                      >
                        <span aria-hidden="true" className="label-mono w-5 opacity-70">
                          {number(index)}
                        </span>
                        {item.label}
                        {item.badge && <NavBadge badge={item.badge} className="ml-auto self-center" />}
                      </ViewTransitionLink>
                    ))}
                  </div>
                )}
              </div>

              {afterAbout.map((item) => mainNavLink(item, linkClass, DESKTOP_OUTBOUND))}
              <ThemeToggle className="ml-3" />
            </div>

            {/* Mobile: theme switch + menu button */}
            <div className="flex items-center gap-1 lg:hidden">
              <ThemeToggle />
              <button
                ref={menuToggleRef}
                type="button"
                onClick={() => setMobileMenuPath(isMobileMenuOpen ? null : location.pathname)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center text-ink"
                aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={isMobileMenuOpen}
                aria-controls={MOBILE_MENU_ID}
                // Where the focus trap puts focus as the sheet opens: it stays on
                // this button, now "Close menu", and Tab continues into the sheet.
                data-autofocus=""
              >
                <Icon name={isMobileMenuOpen ? 'close' : 'menu'} className="text-2xl" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation: a full sheet of display type under the bar. It
            is always as tall as the viewport below the bar (and above the
            consent strip), not as tall as its links: on a tablet in portrait
            the links end well above the bottom edge, and the page showed
            through below them. */}
        {isMobileMenuOpen && (
          <div
            id={MOBILE_MENU_ID}
            data-lenis-prevent
            className="h-[calc(100dvh-var(--nav-height)-var(--consent-bottom,0px))] overflow-y-auto overscroll-contain border-t border-ink/15 bg-canvas px-5 pb-10 sm:px-8 lg:hidden"
          >
            <div className="flex flex-col">
              {NAV_ITEMS.map((item) =>
                mainNavLink(item, mobileLinkClass, { ...MOBILE_OUTBOUND, onClick: closeMobileMenu }),
              )}

              {/* About Section */}
              <div className="pt-6">
                <div className="label-mono mb-2 text-muted">About</div>
                <div className="flex flex-col">
                  {ABOUT_DROPDOWN_ITEMS.map((item, index) => (
                    <ViewTransitionLink
                      key={item.path}
                      to={item.path}
                      onClick={closeMobileMenu}
                      aria-current={currentPage(item.path)}
                      className={`flex min-h-11 items-baseline gap-3 py-2.5 text-lg font-semibold transition-colors duration-200 ${
                        isActive(item.path) ? 'text-ink underline underline-offset-4' : sheetSubLinkResting
                      }`}
                    >
                      <span aria-hidden="true" className="label-mono w-6 text-muted">
                        {number(index)}
                      </span>
                      {item.label}
                      {item.badge && <NavBadge badge={item.badge} className="self-center text-muted" />}
                    </ViewTransitionLink>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navigation;
