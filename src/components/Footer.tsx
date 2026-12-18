import { useSyncExternalStore } from 'react';
import ViewTransitionLink from './ViewTransitionLink';
import { typography } from '../utils/typography';
import { SOCIAL_LINKS } from '../constants/links';

const BUILD_YEAR = Number(import.meta.env.VITE_BUILD_YEAR) || new Date().getFullYear();
const noopSubscribe = () => () => {};

const LINK_CLASS =
  'inline-flex min-h-11 items-center text-lg font-semibold text-ink transition-colors hover:text-accent link-underline md:min-h-0 md:py-1';
const HEADING_CLASS = 'label-mono mb-3 text-muted';

/**
 * Site footer: always on black, whatever the theme. Three columns of links,
 * then the name set as wide as the page and cropped by the bottom edge.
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

  return (
    <footer data-vt-persist="footer" className="band-ink overflow-hidden border-t border-ink/15">
      <div className="grid gap-10 px-5 pt-14 sm:px-8 md:grid-cols-12 md:pt-20 lg:px-12">
        <div className="md:col-span-5">
          <h3 id="footer-christian-perez" className={HEADING_CLASS}>
            Christian Perez
          </h3>
          <p className="max-w-md text-ink" style={typography.leadText}>
            Founder & CEO of QDEV INC and Altivum Inc., Former Green Beret, Bronze Star Recipient, Host of The Vector
            Podcast, Author of Beyond the Assessment
          </p>
        </div>

        <div className="md:col-span-3 md:col-start-7">
          <h4 className={HEADING_CLASS}>Quick Links</h4>
          <ul>
            <li>
              <ViewTransitionLink to="/about" className={LINK_CLASS}>
                About
              </ViewTransitionLink>
            </li>
            <li>
              <ViewTransitionLink to="/altivum" className={LINK_CLASS}>
                Altivum Inc.
              </ViewTransitionLink>
            </li>
            <li>
              <ViewTransitionLink to="/podcast" className={LINK_CLASS}>
                The Vector Podcast
              </ViewTransitionLink>
            </li>
            <li>
              <ViewTransitionLink to="/claude" className={LINK_CLASS}>
                Claude
              </ViewTransitionLink>
            </li>
            <li>
              <ViewTransitionLink to="/blog" className={LINK_CLASS}>
                Blog
              </ViewTransitionLink>
            </li>
            <li>
              <a href="/rss.xml" target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                RSS Feed
              </a>
            </li>
          </ul>
        </div>

        <div className="md:col-span-3">
          <h4 className={HEADING_CLASS}>Connect</h4>
          <ul>
            <li>
              <ViewTransitionLink to="/contact" className={LINK_CLASS}>
                Get in Touch
              </ViewTransitionLink>
            </li>
            <li>
              <a href={SOCIAL_LINKS.github} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                GitHub
              </a>
            </li>
            <li>
              <a href={SOCIAL_LINKS.linkedin} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                LinkedIn
              </a>
            </li>
          </ul>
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
