import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import gsap from 'gsap';
import ViewTransitionLink from '../ViewTransitionLink';
import Icon from '../icons/Icon';
import { slugify } from '../../utils/slugify';
import { isMotionDisabled } from '../../utils/motion';
import { PREVIEW_MAX_TILT, previewCentre, rowAnchor } from './workPreview';
import biographyImage from '../../assets/work/biography.jpg';
import podcastImage from '../../assets/work/podcast.jpg';
import bookImage from '../../assets/work/book.jpg';
import claudeImage from '../../assets/work/claude.jpg';
import awsImage from '../../assets/work/aws.jpg';
import altivumImage from '../../assets/work/altivum.jpg';
import foundationImage from '../../assets/work/foundation.jpg';

/**
 * The index of everything else on the site. QDEV INC has its own band directly
 * above this list, so it is not repeated here. Altivum stays listed, after the
 * personal and media work.
 */
const WORK = [
  { title: 'Personal Biography', subtitle: 'Christian Perez', link: '/about', image: biographyImage },
  { title: 'The Vector Podcast', subtitle: 'Host', link: '/podcast', image: podcastImage },
  { title: 'Beyond the Assessment', subtitle: 'Author', link: '/beyond-the-assessment', image: bookImage },
  { title: 'Claude', subtitle: 'Applied AI Engineer', link: '/claude', image: claudeImage },
  { title: 'Amazon Web Services', subtitle: 'AWS Community Builder (AI Engineering)', link: '/aws', image: awsImage },
  { title: 'Altivum Inc', subtitle: 'Founder & CEO', link: '/altivum', image: altivumImage },
  { title: 'The Altivum Foundation', subtitle: 'Founder & President', link: '/foundation', image: foundationImage },
  { title: 'thechrisgrey Blueprint', subtitle: 'Architect', link: '/blueprint', image: null },
] as const;

const number = (index: number) => String(index + 1).padStart(2, '0');

/**
 * Each entry is a full-width row of display type. On hover the row floods with
 * the accent colour and, for visitors with a mouse, a photograph follows the
 * pointer (GSAP `quickTo`). The photograph is decoration: every row is a plain
 * link with its title and role as text, so touch and keyboard lose nothing.
 *
 * The preview is placed before it is shown: at the pointer when a row is
 * entered (including a row that scrolls under a resting cursor, where no
 * pointermove has happened yet), or beside the title when a row takes keyboard
 * focus. It stays hidden until it has been placed once, so it never appears at
 * its unpositioned top-left origin. That jump happens only while the preview
 * is hidden: moving from one row to the next, it is already following the
 * pointer and keeps easing, instead of snapping at every row boundary.
 */
// The preview's fade (duration-500 on the preview element).
const PREVIEW_FADE_MS = 500;

const subscribeNever = () => () => {};
const canShowPreview = () => !isMotionDisabled() && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

export default function WorkIndex() {
  const listRef = useRef<HTMLOListElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  // Whether the preview has been positioned at least once (see place()).
  const [placed, setPlaced] = useState(false);
  // Jumps the preview to an anchor point with no easing; set while the preview is mounted.
  const jumpRef = useRef<((x: number, y: number) => void) | null>(null);
  // False on the server/prerender snapshot, so hydration matches, then the
  // real answer on the client.
  const previewEnabled = useSyncExternalStore(subscribeNever, canShowPreview, () => false);

  useEffect(() => {
    const list = listRef.current;
    const preview = previewRef.current;
    if (!previewEnabled || !list || !preview) return;

    gsap.set(preview, { xPercent: -50, yPercent: -50 });
    const moveX = gsap.quickTo(preview, 'x', { duration: 0.55, ease: 'power3.out' });
    const moveY = gsap.quickTo(preview, 'y', { duration: 0.55, ease: 'power3.out' });
    const tilt = gsap.quickTo(preview, 'rotation', { duration: 0.7, ease: 'power3.out' });
    // Layout size, which the tilt does not change (previewCentre allows for it).
    const centre = (x: number, y: number) =>
      previewCentre(
        x,
        y,
        { width: preview.offsetWidth, height: preview.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
    let lastX = 0;
    const onMove = (event: PointerEvent) => {
      const target = centre(event.clientX, event.clientY);
      moveX(target.x);
      moveY(target.y);
      tilt(gsap.utils.clamp(-PREVIEW_MAX_TILT, PREVIEW_MAX_TILT, (event.clientX - lastX) * 0.35));
      lastX = event.clientX;
    };
    jumpRef.current = (x, y) => {
      const target = centre(x, y);
      // Passing the end value as the start too makes quickTo jump, not ease.
      moveX(target.x, target.x);
      moveY(target.y, target.y);
      tilt(0, 0);
      lastX = x;
    };
    list.addEventListener('pointermove', onMove);
    return () => {
      list.removeEventListener('pointermove', onMove);
      jumpRef.current = null;
    };
  }, [previewEnabled]);

  /** Positions the preview at an anchor point, ahead of the row becoming active. */
  const place = (x: number, y: number) => {
    if (!jumpRef.current) return;
    jumpRef.current(x, y);
    setPlaced(true);
  };

  const activeItem = active === null || !placed ? null : WORK[active];
  const previewShown = activeItem !== null;

  // When the preview last started fading out. Re-entering the list before that
  // fade (PREVIEW_FADE_MS) ends finds a card that is still partly visible, so it
  // eases back from where it is instead of jumping.
  const hiddenAtRef = useRef(Number.NEGATIVE_INFINITY);
  const wasShownRef = useRef(false);
  useEffect(() => {
    // Only a shown -> hidden change starts a fade; the first render does not.
    if (wasShownRef.current && !previewShown) hiddenAtRef.current = performance.now();
    wasShownRef.current = previewShown;
  }, [previewShown]);

  return (
    <>
      <ol ref={listRef} className="border-t border-ink/20" onPointerLeave={() => setActive(null)}>
        {WORK.map((item, index) => (
          <li key={item.link} className="border-b border-ink/20">
            <ViewTransitionLink
              to={item.link}
              onPointerEnter={(event) => {
                const stillVisible = previewShown || performance.now() - hiddenAtRef.current < PREVIEW_FADE_MS;
                if (!stillVisible) place(event.clientX, event.clientY);
                setActive(index);
              }}
              onFocus={(event) => {
                // A row the pointer already activated (a click) keeps its place.
                if (active !== index) {
                  const anchor = rowAnchor(event.currentTarget);
                  place(anchor.x, anchor.y);
                }
                setActive(index);
              }}
              onBlur={() => setActive(null)}
              className="group relative grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-5 py-5 sm:px-8 md:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,16rem)_auto] md:gap-x-6 md:py-6 lg:px-12 touch-manipulation"
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-y-100 group-focus-visible:scale-y-100"
              />
              <span
                aria-hidden="true"
                className="label-mono relative self-start pt-[0.6em] text-accent transition-colors duration-300 group-hover:text-canvas group-focus-visible:text-canvas md:self-center md:pt-0"
              >
                {number(index)}
              </span>
              <h3
                id={slugify(item.title)}
                className="type-display relative text-[clamp(1.9rem,6.4vw,5.75rem)] text-ink transition-[color,transform] duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:translate-x-2 group-hover:text-canvas group-focus-visible:text-canvas md:group-hover:translate-x-5"
                style={{ lineHeight: 0.9 }}
              >
                {item.title}
              </h3>
              <p className="label-mono relative col-start-2 row-start-2 mt-2 text-muted transition-colors duration-300 group-hover:text-canvas group-focus-visible:text-canvas md:col-start-3 md:row-start-1 md:mt-0 md:text-right">
                {item.subtitle}
              </p>
              <Icon
                name="north_east"
                className="relative col-start-3 row-start-1 text-2xl text-ink transition-[color,transform] duration-500 group-hover:rotate-45 group-hover:text-canvas group-focus-visible:text-canvas md:col-start-4 md:text-3xl"
              />
            </ViewTransitionLink>
          </li>
        ))}
      </ol>

      {previewEnabled && (
        <div
          ref={previewRef}
          aria-hidden="true"
          className={`pointer-events-none fixed left-0 top-0 z-40 hidden h-[21rem] w-[17rem] overflow-hidden bg-canvas shadow-[0_30px_80px_rgba(0,0,0,0.45)] transition-[opacity,clip-path] duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] lg:block ${
            activeItem ? 'opacity-100 [clip-path:inset(0)]' : 'opacity-0 [clip-path:inset(50%_0_50%_0)]'
          }`}
        >
          {WORK.map((item, index) =>
            item.image ? (
              <img
                key={item.link}
                src={item.image}
                alt=""
                width={640}
                height={800}
                loading="lazy"
                decoding="async"
                className={`absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-500 ${
                  active === index ? 'scale-100 opacity-100' : 'scale-110 opacity-0'
                }`}
              />
            ) : (
              <div
                key={item.link}
                className={`band-signal type-display absolute inset-0 flex items-end p-5 text-[9rem] text-ink transition-opacity duration-500 ${
                  active === index ? 'opacity-100' : 'opacity-0'
                }`}
              >
                {number(index)}
              </div>
            ),
          )}
          <span className="label-mono absolute left-3 top-3 bg-canvas px-2 py-1 text-ink">
            {active === null ? '' : number(active)} / {number(WORK.length - 1)}
          </span>
        </div>
      )}
    </>
  );
}
