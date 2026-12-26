import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { ResponsiveImageSource } from '../ResponsiveImage';
import { PhotoFrame, SectionHeading } from '../page/PagePrimitives';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useMotionDisabled } from '../../hooks/useReducedMotion';
import { READING_LINE, activeChapterIndex, chapterState, storyProgress } from './chapterProgress';

export interface StoryPhoto {
  src: ResponsiveImageSource;
  alt: string;
  /** CSS object-position for the crop. */
  position?: string;
}

export interface StoryChapter {
  /** Short heading. Its slug is the chapter's fragment id (`Boston` is `#boston`). */
  title: string;
  /** Label above the heading: a period, a date, a place. */
  eyebrow: string;
  /** A year or a period, set large on the pinned photograph on wide screens. */
  marker: string;
  /**
   * The chapter's photograph. A chapter without one (its photograph is still
   * to come) shows its title in type on a red panel where the photograph goes,
   * from md, where the photographs sit beside the text; phones show its text
   * alone.
   */
  photo?: StoryPhoto;
  /** The chapter's prose. */
  body: ReactNode;
}

interface ChapterStoryProps {
  chapters: readonly StoryChapter[];
  className?: string;
}

/** Where the photographs pin beside the chapters: Tailwind's lg, as in the ChapterStory CSS. */
export const PINNED_QUERY = '(min-width: 64rem)';

/**
 * The width a chapter photograph is drawn at. From lg the pinned stage is the
 * story grid's 5fr column (4rem gap, 6fr text) in the 90rem page container
 * (48px gutters), at most 1.3 times as tall as it is wide (src/index.css), so a
 * 4:5 master is drawn at up to 1.04 times the column. From md it is the 5fr
 * column of a 5fr/7fr grid (3rem gap, 32px gutters); below, the container.
 */
const PHOTO_SIZES =
  '(min-width: 90rem) 610px, (min-width: 64rem) calc(47vw - 75px), (min-width: 48rem) calc(42vw - 47px), (min-width: 40rem) calc(100vw - 64px), calc(100vw - 40px)';

const twoDigits = (value: number) => String(value).padStart(2, '0');

/**
 * A biography told in chapters, each with its photograph.
 *
 * The markup is always the readable, in-flow version: on phones each photo sits
 * above its chapter, from md beside it. That is what reduced motion, print,
 * the prerendered HTML and narrow screens show. On wide screens with motion
 * allowed, the "ChapterStory" CSS in src/index.css turns the same markup into a
 * pinned story: the photographs stack in one column, sticky under the fixed
 * nav, with a mono year marker and a thin progress rail over them, and the
 * chapter whose text has crossed the reading line shows its photograph on top.
 *
 * Which chapter that is comes from scroll position alone (chapterProgress.ts),
 * measured on scroll, resize and layout changes, so anchors, jumps, resizes
 * and back/forward land on the right chapter. The first render, and so the
 * server render and hydration, always names the first chapter; the measurement
 * after mount corrects it, and an incoming photograph wipes up over the one
 * the reader was looking at rather than replacing it.
 */
export const ChapterStory = ({ chapters, className = '' }: ChapterStoryProps) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLSpanElement>(null);
  const wide = useMediaQuery(PINNED_QUERY);
  const motionDisabled = useMotionDisabled();
  const pinned = wide && !motionDisabled;
  const [active, setActive] = useState(0);

  useEffect(() => {
    const root = rootRef.current;
    // The pinned layout needs html.motion-ok too (theme-init.js never sets it for
    // the prerender crawl); without it the chapters stay in flow and nothing
    // here would change what is on screen.
    if (!pinned || !root || !document.documentElement.classList.contains('motion-ok')) return;
    const texts = Array.from(root.querySelectorAll<HTMLElement>('[data-chapter-text]'));
    if (texts.length === 0) return;

    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = window.innerHeight * READING_LINE;
      const rects = texts.map((text) => text.getBoundingClientRect());
      setActive(
        activeChapterIndex(
          rects.map((rect) => rect.top),
          line,
        ),
      );
      railRef.current?.style.setProperty(
        '--story-progress',
        String(storyProgress(rects[0].top, rects[rects.length - 1].bottom, line)),
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    // Late layout (webfonts, images above the story) moves the chapters without a scroll.
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    resizeObserver?.observe(root);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      resizeObserver?.disconnect();
    };
  }, [pinned]);

  return (
    <div
      ref={rootRef}
      data-chapter-story
      className={`grid gap-16 md:gap-24 ${className}`}
      style={{ '--chapter-count': chapters.length } as CSSProperties}
    >
      {/* The pinned layout's year marker and progress rail. Decorative: every
          marker repeats its chapter's eyebrow, and the rail repeats the scroll
          position. Shown only in the pinned layout. */}
      <div data-chapter-stage aria-hidden="true" className="pointer-events-none relative z-10 hidden">
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 to-transparent px-6 pb-5 pt-24 text-white">
          <div className="grid overflow-hidden">
            {chapters.map((chapter, index) => (
              <p
                key={chapter.title}
                data-chapter-marker
                data-state={chapterState(index, active)}
                className="col-start-1 row-start-1 flex items-end justify-between gap-6"
              >
                <span className="font-mono text-[clamp(2rem,0.5rem+2.4vw,3.25rem)] font-medium uppercase leading-none tracking-[-0.02em]">
                  {chapter.marker}
                </span>
                <span className="label-mono pb-1">
                  {twoDigits(index + 1)} / {twoDigits(chapters.length)}
                </span>
              </p>
            ))}
          </div>
        </div>
        <span className="absolute inset-y-0 -right-8 w-px bg-ink/15">
          <span ref={railRef} data-chapter-rail-fill className="absolute inset-0 origin-top bg-accent" />
        </span>
      </div>

      {chapters.map((chapter, index) => (
        <div
          key={chapter.title}
          data-chapter
          className="grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:items-center md:gap-12"
        >
          <div
            data-chapter-photo
            data-state={chapterState(index, active)}
            className={chapter.photo ? undefined : 'hidden md:block'}
          >
            {chapter.photo ? (
              <PhotoFrame
                src={chapter.photo.src}
                alt={chapter.photo.alt}
                sizes={PHOTO_SIZES}
                className="aspect-[4/5]"
                position={chapter.photo.position}
              />
            ) : (
              // Decorative: the chapter's heading names the place. Not on
              // paper, where the red field is white and the word a repeat.
              <div
                aria-hidden="true"
                data-print="hide"
                data-chapter-placeholder
                className="band-signal relative aspect-[4/5] overflow-hidden"
              >
                <span className="plus-grid absolute inset-0 [--plus-color:color-mix(in_oklab,var(--color-accent)_35%,transparent)]" />
                <span className="type-display relative block p-6 text-[clamp(3.5rem,1rem+6vw,8.5rem)] leading-[0.85] text-ink">
                  {chapter.title}
                </span>
              </div>
            )}
          </div>
          <div data-chapter-text className="min-w-0" style={{ '--chapter-row': index + 1 } as CSSProperties}>
            <SectionHeading eyebrow={chapter.eyebrow} className="mb-5">
              {chapter.title}
            </SectionHeading>
            {chapter.body}
          </div>
        </div>
      ))}
    </div>
  );
};

export default ChapterStory;
