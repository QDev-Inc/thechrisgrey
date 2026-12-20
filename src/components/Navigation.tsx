import { useLocation } from 'react-router-dom';
import { useState, useEffect, useRef, useCallback } from 'react';
import ViewTransitionLink from './ViewTransitionLink';
import { NAVIGATION_CONFIG, heroToneForPath } from '../routes';
import Icon from './icons/Icon';
import ThemeToggle from './ThemeToggle';

// Header nav + About dropdown are derived from the canonical ROUTES table
// (NAVIGATION_CONFIG in src/routes.ts). A drift test in routes.test.ts keeps the
// two in sync so a new/renamed route can never silently break the menu.
const { mainNav: NAV_ITEMS, aboutDropdown: ABOUT_DROPDOWN_ITEMS } = NAVIGATION_CONFIG;

const Navigation = () => {
  const location = useLocation();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isAboutDropdownOpen, setIsAboutDropdownOpen] = useState(false);
  const [focusedDropdownIndex, setFocusedDropdownIndex] = useState(-1);
  const dropdownButtonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const dropdownItemsRef = useRef<(HTMLAnchorElement | null)[]>([]);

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

  const isAboutActive = () => {
    return ABOUT_DROPDOWN_ITEMS.some((item) => item.path && location.pathname === item.path);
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

  return (
    <nav
      data-vt-persist="navigation"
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
      <div className="px-5 sm:px-8 lg:px-12">
        {/* --nav-height (src/index.css) is also the in-page anchor landing line. */}
        <div className="flex h-(--nav-height) items-center justify-between">
          {/* Wordmark */}
          <ViewTransitionLink
            to="/"
            className="flex min-h-11 flex-col justify-center"
            aria-label="Christian Perez, home"
          >
            <span
              className="text-ink text-[1.375rem] font-extrabold uppercase leading-none tracking-[-0.02em]"
              style={{ fontStretch: '80%' }}
            >
              <span>CHRISTIAN</span> <span>PEREZ</span>
            </span>
            <span className={`label-mono mt-1 text-[0.625rem] normal-case tracking-[0.08em] ${restingText}`}>
              thechrisgrey
            </span>
          </ViewTransitionLink>

          {/* Desktop Navigation */}
          <div className="ml-auto hidden items-center gap-1 lg:flex">
            <ViewTransitionLink to="/" className={linkClass(isActive('/'))}>
              Home
            </ViewTransitionLink>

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
                onClick={() => {
                  setIsAboutDropdownOpen(!isAboutDropdownOpen);
                  setFocusedDropdownIndex(isAboutDropdownOpen ? -1 : 0);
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
                  className="tone-ink absolute top-full left-0 mt-3 w-72 border border-ink/15 bg-canvas py-2 shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
                  role="menu"
                  aria-orientation="vertical"
                >
                  {ABOUT_DROPDOWN_ITEMS.map((item, index) =>
                    item.path ? (
                      <ViewTransitionLink
                        key={index}
                        ref={(el) => {
                          dropdownItemsRef.current[index] = el;
                        }}
                        to={item.path}
                        onClick={() => {
                          setIsAboutDropdownOpen(false);
                          setFocusedDropdownIndex(-1);
                        }}
                        role="menuitem"
                        tabIndex={focusedDropdownIndex === index ? 0 : -1}
                        className={`flex items-baseline gap-3 px-4 py-2.5 text-[0.9375rem] font-semibold transition-colors duration-200 ${
                          isActive(item.path) || focusedDropdownIndex === index
                            ? 'bg-accent text-canvas'
                            : 'text-ink hover:bg-accent hover:text-canvas'
                        }`}
                      >
                        <span aria-hidden="true" className="label-mono w-5 opacity-70">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        {item.label}
                      </ViewTransitionLink>
                    ) : (
                      <div
                        key={index}
                        className="px-4 py-2.5 text-[0.9375rem] font-semibold text-muted cursor-not-allowed"
                        role="menuitem"
                        aria-disabled="true"
                      >
                        {item.label}
                      </div>
                    ),
                  )}
                </div>
              )}
            </div>

            {NAV_ITEMS.slice(1).map((item) => (
              <ViewTransitionLink key={item.path} to={item.path} className={linkClass(isActive(item.path))}>
                {item.label}
              </ViewTransitionLink>
            ))}
            <ThemeToggle className="ml-3" />
          </div>

          {/* Mobile: theme switch + menu button */}
          <div className="flex items-center gap-1 lg:hidden">
            <ThemeToggle />
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center text-ink"
              aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isMobileMenuOpen}
            >
              <Icon name={isMobileMenuOpen ? 'close' : 'menu'} className="text-2xl" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation: a full sheet of display type under the bar. */}
      {isMobileMenuOpen && (
        <div
          data-lenis-prevent
          className="max-h-[calc(100svh-4rem)] overflow-y-auto border-t border-ink/15 bg-canvas px-5 pb-10 sm:px-8 lg:hidden"
        >
          <div className="flex flex-col">
            <ViewTransitionLink
              to="/"
              onClick={() => setIsMobileMenuOpen(false)}
              className={mobileLinkClass(isActive('/'))}
            >
              Home
            </ViewTransitionLink>

            {NAV_ITEMS.slice(1).map((item) => (
              <ViewTransitionLink
                key={item.path}
                to={item.path}
                onClick={() => setIsMobileMenuOpen(false)}
                className={mobileLinkClass(isActive(item.path))}
              >
                {item.label}
              </ViewTransitionLink>
            ))}

            {/* About Section */}
            <div className="pt-6">
              <div className="label-mono mb-2 text-muted">About</div>
              <div className="flex flex-col">
                {ABOUT_DROPDOWN_ITEMS.map((item, index) =>
                  item.path ? (
                    <ViewTransitionLink
                      key={index}
                      to={item.path}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`flex min-h-11 items-baseline gap-3 py-2.5 text-lg font-semibold transition-colors duration-200 ${
                        isActive(item.path) ? 'text-ink underline underline-offset-4' : 'text-ink/85 hover:text-ink'
                      }`}
                    >
                      <span aria-hidden="true" className="label-mono w-6 text-muted">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {item.label}
                    </ViewTransitionLink>
                  ) : (
                    <div key={index} className="py-2.5 text-lg font-semibold text-muted">
                      {item.label}
                    </div>
                  ),
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navigation;
