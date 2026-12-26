import { Fragment, useEffect, useRef, useState } from 'react';
import ViewTransitionLink from '../ViewTransitionLink';
import ResponsiveImage from '../ResponsiveImage';
import Icon from '../icons/Icon';
import generatedHomeLatest from '../../data/generatedHomeLatest.json';
import { IMAGERY } from '../../data/imagery';
import { formatPublishedDate } from '../../utils/dateFormatter';
import { episodeHref } from '../../utils/episodeAnchor';
import { slugify } from '../../utils/slugify';
import { typography } from '../../utils/typography';

/** Ready-made Sanity CDN URLs for the essay's cover (scripts/generate-home-latest.js). */
interface LatestCover {
  src: string;
  srcSet: string;
  width: number;
  height: number;
}

interface LatestEssay {
  title: string;
  slug: string;
  excerpt: string;
  category: string;
  publishedAt: string;
  readingTime: number | null;
  cover: LatestCover | null;
}

interface LatestEpisode {
  title: string;
  episodeNumber: number | null;
  seasonNumber: number | null;
  duration: string | null;
  publishedAt: string;
}

export interface HomeLatest {
  essay: LatestEssay | null;
  episode: LatestEpisode | null;
}

interface LatestBandProps {
  /** Override the build-time data (tests). */
  latest?: HomeLatest;
}

/** Post titles are sentences: the display voice without its uppercase, as on the blog. */
const TITLE_VOICE = { textTransform: 'none', lineHeight: 0.96 } as const;

const MEDIA = 'relative aspect-video overflow-hidden bg-surface';

/** Both pictures ease in slightly on hover. */
const PICTURE =
  'h-full w-full transition-transform duration-700 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-[1.03]';

/** The essay cover takes the site's black and white; podcast art keeps its colours. */
const PHOTO_GRADE = 'grayscale contrast-[1.08]';

const pad = (n: number) => String(n).padStart(2, '0');

/** The type panel that stands in for an essay without a usable cover. */
function CoverPanel() {
  return (
    <div aria-hidden="true" className="relative flex h-full w-full items-center justify-center">
      {/* plus-grid masks its own box to the marks, so it is a layer of its own. */}
      <span className="plus-grid absolute inset-0" />
      <Icon name="article" className="relative text-5xl text-muted" />
    </div>
  );
}

/**
 * The essay's cover, or the type panel when it has none or it fails to load (a
 * deleted asset, a blocked CDN), so a broken-image glyph never shows. The first
 * render is always the picture, on the server too; a load that failed before
 * hydration attached onError is caught on mount.
 */
function EssayCover({ cover }: { cover: LatestCover | null }) {
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth === 0 && img.currentSrc) setFailed(true);
  }, []);

  if (!cover || failed) return <CoverPanel />;
  return (
    <img
      ref={imgRef}
      src={cover.src}
      srcSet={cover.srcSet}
      sizes="(min-width: 1024px) 46vw, 100vw"
      width={cover.width}
      height={cover.height}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`${PICTURE} ${PHOTO_GRADE} object-cover`}
    />
  );
}

/**
 * One entry: picture, caption row, the title as the link, a line of context and
 * the caption under it. The link is the title alone (so its accessible name is
 * the title) and stretches over the whole entry, so the picture and the copy
 * are part of the same target.
 */
function LatestEntry({
  kind,
  href,
  title,
  meta,
  body,
  cta,
  media,
}: {
  kind: string;
  href: string;
  title: string;
  meta: string[];
  body?: string;
  cta: string;
  media: React.ReactNode;
}) {
  return (
    <article className="group relative flex flex-col gap-6 px-5 py-10 sm:px-8 md:py-14 lg:px-12">
      <div className={MEDIA}>{media}</div>
      <div className="flex min-w-0 flex-col gap-4">
        {/* The spaces between the items are not drawn (a flex row drops them),
            but text and Markdown extraction keep them: "Essay Opinion July 13,
            2026 3 min read", never "...20263 min read". */}
        <p className="label-mono flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
          <span className="text-accent">{kind}</span>
          {meta.map((item) => (
            <Fragment key={item}>
              {' '}
              <span>{item}</span>
            </Fragment>
          ))}
        </p>
        <h3
          id={['latest', slugify(title)].filter(Boolean).join('-')}
          className="type-display text-balance text-display-xs text-ink"
          style={TITLE_VOICE}
        >
          <ViewTransitionLink
            to={href}
            className="transition-colors duration-300 after:absolute after:inset-0 group-hover:text-accent touch-manipulation"
          >
            {title}
          </ViewTransitionLink>
        </h3>
        {body && (
          <p className="max-w-[38em] text-muted line-clamp-3" style={typography.bodyText}>
            {body}
          </p>
        )}
        <span
          aria-hidden="true"
          data-print="hide"
          className="label-mono mt-2 inline-flex min-h-11 items-center gap-2 self-start border-b border-ink text-ink transition-colors group-hover:border-accent group-hover:text-accent"
        >
          {cta}
          <Icon name="arrow_forward" className="text-base transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </article>
  );
}

/**
 * The homepage's fresh-content band: the newest essay and the newest episode of
 * The Vector Podcast, between the work index and the FAQ.
 *
 * Everything comes from build-time data (src/data/generatedHomeLatest.json,
 * written by scripts/generate-home-latest.js), so the band is in the
 * prerendered HTML and hydrates without a fetch, and the dates print the same
 * on every machine (formatPublishedDate). It is below the fold, so both
 * pictures load lazily and the homepage's first load fetches no image for it:
 * the essay's black-and-white cover from the Sanity CDN, and the podcast's own
 * cover art, which the work index above already ships. The episode never uses
 * its YouTube thumbnail, whose host may be blocked.
 */
export default function LatestBand({ latest = generatedHomeLatest as HomeLatest }: LatestBandProps) {
  const { essay, episode } = latest;
  if (!essay && !episode) return null;

  const entries = [
    essay && (
      <LatestEntry
        key="essay"
        kind="Essay"
        href={`/blog/${essay.slug}`}
        title={essay.title}
        meta={[
          essay.category,
          formatPublishedDate(essay.publishedAt),
          ...(essay.readingTime ? [`${essay.readingTime} min read`] : []),
        ]}
        body={essay.excerpt}
        cta="Read the essay"
        media={<EssayCover cover={essay.cover} />}
      />
    ),
    episode && (
      <LatestEntry
        key="episode"
        kind={episode.episodeNumber ? `Episode ${pad(episode.episodeNumber)}` : 'Episode'}
        href={episodeHref(episode)}
        title={episode.title}
        meta={[
          'The Vector Podcast',
          formatPublishedDate(episode.publishedAt),
          ...(episode.duration ? [episode.duration] : []),
        ]}
        cta="Listen to the episode"
        media={
          <div aria-hidden="true" className="h-full w-full bg-black">
            <ResponsiveImage
              src={IMAGERY.podcast.src}
              alt=""
              sizes="(min-width: 1024px) 46vw, 100vw"
              className={`${PICTURE} object-contain`}
            />
          </div>
        }
      />
    ),
  ].filter(Boolean);

  return (
    <section aria-labelledby="latest" className="band-inverse cv-below-fold relative overflow-hidden">
      <div className="grid gap-6 px-5 pt-16 sm:px-8 md:pt-24 lg:grid-cols-12 lg:items-end lg:px-12">
        <div className="lg:col-span-8">
          <p className="label-mono mb-6 flex items-center gap-3 text-accent">
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            Latest
          </p>
          <h2
            id="latest"
            className="type-display text-[clamp(2.75rem,8.5vw,8rem)] text-ink"
            style={{ lineHeight: 0.86 }}
          >
            New writing <em className="font-serif font-normal normal-case italic tracking-normal text-accent">&amp;</em>{' '}
            episodes
          </h2>
        </div>
        <div className="flex flex-col items-start gap-5 lg:col-span-4 lg:items-end lg:text-right">
          <p className="max-w-md text-muted" style={typography.bodyText}>
            The most recent essay from the blog and the newest conversation on The Vector Podcast.
          </p>
          <ViewTransitionLink
            to="/blog"
            className="group label-mono inline-flex min-h-11 items-center gap-2 border-b border-ink text-ink transition-colors hover:border-accent hover:text-accent touch-manipulation"
          >
            All essays
            <Icon name="arrow_forward" className="text-base transition-transform group-hover:translate-x-1" />
          </ViewTransitionLink>
        </div>
      </div>
      <div
        // Two entries sit side by side on paper too (src/print.css); one keeps the full width.
        data-latest-grid={entries.length > 1 ? '' : undefined}
        className={`mt-10 grid border-t border-ink/20 md:mt-14 ${
          entries.length > 1 ? 'lg:grid-cols-2 lg:divide-x lg:divide-ink/20 max-lg:divide-y max-lg:divide-ink/20' : ''
        }`}
      >
        {entries}
      </div>
    </section>
  );
}
