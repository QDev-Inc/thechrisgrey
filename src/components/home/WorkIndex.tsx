import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import ViewTransitionLink from '../ViewTransitionLink';
import Icon from '../icons/Icon';
import ResponsiveImage from '../ResponsiveImage';
import { useScrollReveal } from '../page/scrollReveal';
import { slugify } from '../../utils/slugify';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useMotionDisabled } from '../../hooks/useReducedMotion';
import { IMAGERY, type SiteImage } from '../../data/imagery';
import { navigationBadgeForPath } from '../../routes';
import NavBadge from '../NavBadge';
import { POINTER_PREVIEW_QUERY, PREVIEW_MAX_TILT, previewCentre, rowAnchor, withNeighbours } from './workPreview';

/**
 * The index of everything else on the site. QDEV INC has its own band directly
 * above this list, so it is not repeated here. Altivum stays listed, after the
 * personal and media work.
 *
 * Each row shows its destination's primary picture from src/data/imagery.ts,
 * so a row and the page it opens always agree. A destination with no picture
 * (the /claude stock slot while it is empty, Blueprint) shows its number on a
 * red block instead. The "Personal Biography" row repeats the photograph of the
 * profile figure above this list on purpose: both open /about, which leads
 * with it.
 *
 * A row whose page carries a navigation badge (Blueprint: "Soon") shows the
 * same badge beside its role, read from NAVIGATION_CONFIG in src/routes.ts so
 * the homepage and the menus always agree.
 */
const WORK: readonly { title: string; subtitle: string; link: string; image: SiteImage | null }[] = [
  { title: 'Personal Biography', subtitle: 'Christian Perez', link: '/about', image: IMAGERY.about },
  { title: 'The Vector Podcast', subtitle: 'Host', link: '/podcast', image: IMAGERY.podcast },
  { title: 'Beyond the Assessment', subtitle: 'Author', link: '/beyond-the-assessment', image: IMAGERY.book },
  { title: 'Claude', subtitle: 'Applied AI Engineer', link: '/claude', image: IMAGERY.claude },
  {
    title: 'Amazon Web Services',
    subtitle: 'AWS Community Builder (AI Engineering)',
    link: '/aws',
    image: IMAGERY.aws,
  },
  { title: 'Altivum Inc', subtitle: 'Founder & CEO', link: '/altivum', image: IMAGERY.altivum },
  { title: 'The Altivum Foundation', subtitle: 'Founder & President', link: '/foundation', image: IMAGERY.foundation },
  { title: 'thechrisgrey Blueprint', subtitle: 'Architect', link: '/blueprint', image: null },
];

const number = (index: number) => String(index + 1).padStart(2, '0');

/** The navigation badge of a row's page ("Soon"), if it has one. */
const WorkBadge = ({ link }: { link: string }) => {
  const badge = navigationBadgeForPath(link);
  return badge ? <NavBadge badge={badge} /> : null;
};

/**
 * How a row's picture fills its 4:5 card: cropped (with the card's own
 * position when the page's would lose the subject), or letterboxed on black for
 * artwork whose lettering a crop would cut. Black and white, as every
 * photograph on the site, unless it is issuer art in its own colours.
 */
const cardImage = (image: SiteImage) => {
  const contain = image.card?.fit === 'contain';
  const position = contain ? undefined : (image.card?.position ?? image.position);
  return {
    className: `h-full w-full ${contain ? 'bg-black object-contain' : 'object-cover'} ${
      image.color ? '' : 'grayscale contrast-[1.08]'
    }`,
    style: position ? { objectPosition: position } : undefined,
  };
};

/**
 * A row's own photograph, for visitors without the pointer preview: touch
 * screens, and any screen with reduced motion. The `pointer-preview` variant
 * hides it where the preview runs, so CSS decides which one shows: the same in
 * the prerendered HTML as after hydration, and a hidden thumbnail's lazy image
 * is never fetched. It wipes in once as its row scrolls up (PhotoFrame's
 * reveal, src/components/page/scrollReveal.ts). Decorative: the row's text
 * names the page it links to.
 */
function WorkThumb({ image, index }: { image: SiteImage | null; index: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useScrollReveal(ref);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-work-thumb=""
      data-frame-reveal="wipe"
      className="relative col-start-1 row-span-2 row-start-1 block h-[4.375rem] w-14 self-center overflow-hidden bg-raised md:row-span-1 md:h-[5.625rem] md:w-[4.5rem] pointer-preview:hidden"
    >
      {image ? (
        <>
          <ResponsiveImage src={image.src} alt="" sizes="(min-width: 768px) 4.5rem, 3.5rem" {...cardImage(image)} />
          <span className="label-mono absolute left-0 top-0 bg-canvas px-1.5 py-0.5 text-accent">{number(index)}</span>
        </>
      ) : (
        <span className="band-signal type-display absolute inset-0 flex items-end p-1.5 text-[2rem] leading-[0.8] text-ink md:text-[2.5rem]">
          {number(index)}
        </span>
      )}
    </span>
  );
}

/**
 * Each entry is a full-width row of display type. On hover the row floods with
 * the accent colour and, for visitors with a mouse, a photograph follows the
 * pointer (GSAP `quickTo`). Everyone else (touch, or reduced motion) sees each
 * row's photograph as a small thumbnail beside its title instead (WorkThumb).
 * The photographs are decoration: every row is a plain link with its title and
 * role as text, so nothing is lost without them.
 *
 * The preview is placed before it is shown: at the pointer when a row is
 * entered (including a row that scrolls under a resting cursor, where no
 * pointermove has happened yet), or beside the title when a row takes keyboard
 * focus. It stays hidden until it has been placed once, so it never appears at
 * its unpositioned top-left origin. That jump happens only while the preview
 * is hidden: moving from one row to the next, it is already following the
 * pointer and keeps easing, instead of snapping at every row boundary.
 *
 * The preview's photographs load on demand: none with the page (the card sits
 * in the viewport, so `loading="lazy"` would fetch every one at once), then the
 * active row's and its neighbours' as rows are entered or focused.
 */
// The preview's fade (duration-500 on the preview element).
const PREVIEW_FADE_MS = 500;
const NO_PHOTOS: ReadonlySet<number> = new Set();

export default function WorkIndex() {
  const listRef = useRef<HTMLOListElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  // Whether the preview has been positioned at least once (see place()).
  const [placed, setPlaced] = useState(false);
  // Rows whose preview photograph has been requested (see activate()).
  const [loadedPhotos, setLoadedPhotos] = useState(NO_PHOTOS);
  // Jumps the preview to an anchor point with no easing; set while the preview is mounted.
  const jumpRef = useRef<((x: number, y: number) => void) | null>(null);
  // False on the server/prerender snapshot and during hydration, so hydration
  // matches, then the visitor's real answer, kept current if it changes.
  const pointerPreview = useMediaQuery(POINTER_PREVIEW_QUERY);
  const motionDisabled = useMotionDisabled();
  const previewEnabled = pointerPreview && !motionDisabled;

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

  /** Makes a row the active one, loading its preview photograph and its neighbours'. */
  const activate = (index: number) => {
    if (previewEnabled) setLoadedPhotos((loaded) => withNeighbours(loaded, index, WORK.length));
    setActive(index);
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
                activate(index);
              }}
              onFocus={(event) => {
                // A row the pointer already activated (a click) keeps its place.
                if (active !== index) {
                  const anchor = rowAnchor(event.currentTarget);
                  place(anchor.x, anchor.y);
                }
                activate(index);
              }}
              onBlur={() => setActive(null)}
              className="group relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-5 py-5 sm:px-8 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,16rem)_auto] md:gap-x-6 md:py-6 lg:px-12 touch-manipulation"
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-y-100 group-focus-visible:scale-y-100"
              />
              <WorkThumb image={item.image} index={index} />
              <span
                aria-hidden="true"
                className="label-mono relative col-start-1 row-start-1 hidden w-[2.25rem] self-start pt-[0.6em] text-accent transition-colors duration-300 group-hover:text-canvas group-focus-visible:text-canvas pointer-preview:block md:w-14 md:self-center md:pt-0"
              >
                {number(index)}
              </span>
              <h3
                id={slugify(item.title)}
                className="type-display relative col-start-2 row-start-1 text-[clamp(1.9rem,6.4vw,5.75rem)] text-ink transition-[color,transform] duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:translate-x-2 group-hover:text-canvas group-focus-visible:text-canvas md:group-hover:translate-x-5"
                style={{ lineHeight: 0.9 }}
              >
                {item.title}
              </h3>
              <p className="label-mono relative col-start-2 row-start-2 mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-muted transition-colors duration-300 group-hover:text-canvas group-focus-visible:text-canvas md:col-start-3 md:row-start-1 md:mt-0 md:justify-end md:text-right">
                {item.subtitle}
                <WorkBadge link={item.link} />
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
          className={`pointer-events-none fixed left-0 top-0 z-40 h-[21rem] w-[17rem] overflow-hidden bg-canvas shadow-[0_30px_80px_rgba(0,0,0,0.45)] transition-[opacity,clip-path] duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] ${
            activeItem ? 'opacity-100 [clip-path:inset(0)]' : 'opacity-0 [clip-path:inset(50%_0_50%_0)]'
          }`}
        >
          {WORK.map((item, index) =>
            item.image ? (
              loadedPhotos.has(index) && (
                <ResponsiveImage
                  key={item.link}
                  src={item.image.src}
                  alt=""
                  sizes="17rem"
                  loading="eager"
                  className={`absolute inset-0 ${cardImage(item.image).className} transition-[opacity,transform] duration-500 ${
                    active === index ? 'scale-100 opacity-100' : 'scale-110 opacity-0'
                  }`}
                  style={cardImage(item.image).style}
                />
              )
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
