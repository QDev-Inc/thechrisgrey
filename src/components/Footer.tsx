import { useSyncExternalStore } from 'react';
import ViewTransitionLink from './ViewTransitionLink';
import Icon from './icons/Icon';
import NavBadge from './NavBadge';
import { typography } from '../utils/typography';
import { FOOTER_SOCIALS, SOCIAL_LINKS } from '../constants/links';
import { HOME_CONTEXT, NAVIGATION_CONFIG, isExternalNavigationItem } from '../routes';

const BUILD_YEAR = Number(import.meta.env.VITE_BUILD_YEAR) || new Date().getFullYear();
const noopSubscribe = () => () => {};

const LINK_CLASS =
  'inline-flex min-h-11 items-center gap-2 text-lg font-semibold text-ink transition-colors hover:text-accent link-underline md:min-h-0 md:py-1';
const HEADING_CLASS = 'label-mono mb-3 text-muted';
const OUTBOUND = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** Said after an outbound link's label, so a screen reader knows a new tab opens. */
const NEW_TAB_NOTICE = <span className="sr-only"> (opens in a new tab)</span>;

/** An outbound link: new tab, with the site's north-east arrow. */
const ExternalLink = ({ href, children }: { href: string; children: string }) => (
  <a href={href} {...OUTBOUND} className={LINK_CLASS}>
    {children}
    {NEW_TAB_NOTICE}
    <Icon name="north_east" className="text-base text-muted" />
  </a>
);

/**
 * Site footer: always on black, whatever the theme. Its link columns are built
 * from the same lists as the header (NAVIGATION_CONFIG in src/routes.ts) and
 * from SOCIAL_LINKS (FOOTER_SOCIALS), so a page or profile added there reaches
 * the footer too. Then the name set as wide as the page and cropped by the
 * bottom edge.
 */
const Footer = () => {
  // The year the page was built on the server render and while hydrating, so a
  // visit after New Year still matches the prerendered markup; the visitor's
  // own year in the render right after.
  const currentYear = useSyncExternalStore(
    noopSubscribe,
    () => new Date().getFullYear(),
    () => BUILD_YEAR,
  );

  // Home is the wordmark's job; the footer lists everything else.
  const siteItems = NAVIGATION_CONFIG.mainNav.filter(
    (item) => isExternalNavigationItem(item) || item.path !== HOME_CONTEXT.path,
  );

  return (
    <footer data-vt-persist="footer" className="band-ink overflow-hidden border-t border-ink/15">
      {/* Every page has one h1, and some pages (404, a confirmation) no h2, so the
          footer opens its own section for its h3 and h4 to sit under. */}
      <h2 id="site-footer" className="sr-only">
        Site footer
      </h2>
      <div className="grid gap-10 px-5 pt-14 sm:px-8 md:grid-cols-12 md:pt-20 lg:px-12">
        <div className="md:col-span-12 lg:col-span-4">
          <h3 id="footer-christian-perez" className={HEADING_CLASS}>
            Christian Perez
          </h3>
          <p className="max-w-md text-ink" style={typography.leadText}>
            Founder & CEO of QDEV INC and Altivum Inc., Former Green Beret, Bronze Star Recipient, Host of The Vector
            Podcast, Author of Beyond the Assessment
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:col-span-12 md:grid-cols-3 lg:col-span-8 lg:col-start-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <h4 className={HEADING_CLASS}>Site</h4>
            <ul>
              {siteItems.map((item) =>
                isExternalNavigationItem(item) ? (
                  <li key={item.href}>
                    <ExternalLink href={item.href}>{item.label}</ExternalLink>
                  </li>
                ) : (
                  <li key={item.path}>
                    <ViewTransitionLink to={item.path} className={LINK_CLASS}>
                      {item.label}
                    </ViewTransitionLink>
                  </li>
                ),
              )}
              <li>
                <a href="/rss.xml" {...OUTBOUND} className={LINK_CLASS}>
                  RSS Feed
                  {NEW_TAB_NOTICE}
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className={HEADING_CLASS}>Connect</h4>
            <ul>
              {FOOTER_SOCIALS.map(({ label, key }) => (
                <li key={key}>
                  <ExternalLink href={SOCIAL_LINKS[key]}>{label}</ExternalLink>
                </li>
              ))}
            </ul>
          </div>
          {/* The longest list: on phones it takes the full width under the two short ones. */}
          <div className="col-span-2 md:col-span-1">
            <h4 className={HEADING_CLASS}>About</h4>
            <ul>
              {NAVIGATION_CONFIG.aboutDropdown.map((item) => (
                <li key={item.path}>
                  <ViewTransitionLink to={item.path} className={LINK_CLASS}>
                    {item.label}
                    {item.badge && <NavBadge badge={item.badge} className="text-muted" />}
                  </ViewTransitionLink>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <p className="label-mono mt-14 flex flex-wrap gap-x-6 gap-y-2 border-t border-ink/15 px-5 py-5 text-muted sm:px-8 lg:px-12">
        <span>&copy; {currentYear} Christian Perez. All rights reserved.</span>
        <ViewTransitionLink to="/privacy" className="text-ink transition-colors hover:text-accent link-underline">
          Privacy Policy
        </ViewTransitionLink>
      </p>

      <div
        aria-hidden="true"
        className="type-display -mb-[0.11em] select-none whitespace-nowrap text-center text-[14.2vw] text-ink"
        style={{ fontStretch: '70%', fontWeight: 900, lineHeight: 0.8 }}
      >
        Christian <span className="text-accent">Perez</span>
      </div>
    </footer>
  );
};

export default Footer;
