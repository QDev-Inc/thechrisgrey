import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { typography } from '../utils/typography';
import { SEO } from '../components/SEO';
import {
  podcastFAQs,
  buildPodcastSeriesSchema,
  buildVideoObjectSchema,
  buildPodcastEpisodeSchema,
} from '../utils/schemas';
import FAQSection from '../components/aeo/FAQSection';
import MobileCollapse from '../components/MobileCollapse';
import {
  BUTTON_OUTLINE,
  BUTTON_QUIET,
  BUTTON_SOLID,
  EYEBROW_CLASS,
  PageHero,
  PhotoFrame,
  SectionBand,
  SectionHeading,
} from '../components/page/PagePrimitives';
import ViewTransitionLink from '../components/ViewTransitionLink';
import { AEO_SUMMARIES } from '../data/aeoSummaries';
import { IMAGERY } from '../data/imagery';
import { slugify } from '../utils/slugify';
import { episodeAnchorId } from '../utils/episodeAnchor';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Podcast', url: 'https://thechrisgrey.com/podcast' },
];

import {
  PODCAST_EPISODES,
  PODCAST_PLATFORMS,
  SPOTIFY_EMBED_URL,
  LATEST_VIDEO_ID,
  LATEST_EPISODE_DATE,
} from '../data/podcastEpisodes';
import EpisodeCard from '../components/EpisodeCard';
import AskTheVector from '../components/podcast/AskTheVector';
import NextChapter from '../components/page/NextChapter';
import YouTubeFacade from '../components/YouTubeFacade';
import SpotifyFacade from '../components/SpotifyFacade';
import { podcastClient, PODCAST_GUESTS_QUERY, classifySanityError, isPodcastGuestArray } from '../sanity';
// Imported from its own module rather than the barrel, for the same reason as
// on Blog/BlogPost: the page tests replace `../sanity` with a hand-enumerated
// factory.
import { sanityError } from '../sanity/errors';
import type { PodcastGuest } from '../sanity';
import GuestCard from '../components/GuestCard';
import { PODCAST_GUESTS_SEED } from '../data/podcastGuests';
import { useRefreshScrollOnChange } from '../hooks/useRefreshScrollOnChange';
import { useHydrated } from '../hooks/useHydrated';
import { isPrerender } from '../utils/prerender';
import { SpotifyIcon, ApplePodcastIcon, YouTubeIcon } from '../components/PodcastPlatformIcons';
import { createLogger } from '../utils/logger';
import { captureError } from '../utils/rum';

const log = createLogger('Podcast');

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Format an ISO 'YYYY-MM-DD' as 'Mon YYYY' (e.g. 'Feb 2026'). Parsed by string,
 *  not Date, to avoid any UTC/local timezone month-shift. */
function formatMonthYear(iso: string): string {
  const [year, month] = iso.split('-');
  const monthIndex = parseInt(month, 10) - 1;
  const label = MONTH_ABBR[monthIndex];
  return label ? `${label} ${year}` : year;
}

/** Rows of "All episodes" shown before "Show all": the latest episode and the four before it. */
const INITIAL_EPISODE_ROWS = 5;

/** The element id a URL fragment names, or '' for none or a malformed escape. */
function fragmentId(hash: string): string {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return '';
  }
}

/** Same guests in the same order, so a revalidation that changed nothing keeps the section as it is. */
const sameGuests = (a: readonly PodcastGuest[], b: readonly PodcastGuest[]) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

const Podcast = () => {
  const [showAllEpisodes, setShowAllEpisodes] = useState(false);
  // The guests as of the last build (scripts/generate-podcast-guests.js), so the
  // section is in the server render and the prerendered HTML; Sanity is asked
  // for anything newer below.
  const [guests, setGuests] = useState<readonly PodcastGuest[]>(PODCAST_GUESTS_SEED);

  useEffect(() => {
    // The prerender crawl renders the build-time guests as they are, to match
    // the server render it is compared with.
    if (isPrerender()) return;
    const controller = new AbortController();
    // Guests are supplementary: a failed revalidation keeps the build-time
    // guests. We still validate the shape and classify/report errors so a real
    // outage or schema drift is observable rather than silently swallowed.
    //
    // captureError, not log.error alone: the logger's Sentry gate tests the
    // REDACTED clone with `instanceof Error` (which no caller can satisfy) and
    // is consent-gated besides, so a log.error never leaves the visitor's
    // browser.
    podcastClient
      .fetch<PodcastGuest[]>(PODCAST_GUESTS_QUERY, {}, { signal: controller.signal })
      .then((data) => {
        if (isPodcastGuestArray(data)) {
          setGuests((shown) => (sameGuests(shown, data) ? shown : data));
        } else {
          // The HTTP call succeeded, so no network telemetry fires: this is the
          // only signal that the podcastGuest schema drifted.
          const classified = sanityError('malformed', 'Podcast guests');
          log.error('shape_validation_failed', { kind: classified.kind });
          captureError(new Error(classified.message), { scope: 'Podcast', kind: classified.kind });
        }
      })
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        const classified = classifySanityError(err, 'Podcast guests');
        log.error('fetch_failed', { kind: classified.kind, message: classified.message });
        captureError(classified.causedBy ?? new Error(classified.message), {
          scope: 'Podcast',
          kind: classified.kind,
        });
      });
    return () => controller.abort();
  }, []);

  // A changed guest list changes the height above the host band and the FAQ.
  useRefreshScrollOnChange(guests);

  const featuredEpisode = PODCAST_EPISODES[0];

  // A link to an episode (/podcast#episode-9, from the homepage's Latest band
  // or the /contact dialog) lands on its row: the row opens, and an older
  // episode beyond the first rows brings the rest of the list with it. The
  // server render and the prerendered HTML have no fragment, so a hydrating
  // render ignores it (useHydrated) and React re-renders with it at once; any
  // other first render has the row in its first commit, where ScrollToTop
  // lands it.
  const { hash } = useLocation();
  const hydrated = useHydrated();
  const landedId = hydrated ? fragmentId(hash) : '';
  const landedIndex = landedId ? PODCAST_EPISODES.findIndex((episode) => episodeAnchorId(episode) === landedId) : -1;
  const allEpisodesShown = showAllEpisodes || landedIndex >= INITIAL_EPISODE_ROWS;
  const displayedEpisodes = allEpisodesShown ? PODCAST_EPISODES : PODCAST_EPISODES.slice(0, INITIAL_EPISODE_ROWS);

  return (
    <div className="min-h-screen">
      <SEO
        title="The Vector Podcast"
        description="The Vector Podcast explores veteran experience, emerging technology, and purposeful entrepreneurship. Hosted by Christian Perez."
        keywords="The Vector Podcast, Christian Perez podcast, AI podcast, veteran entrepreneurship, technology podcast, Altivum Press"
        url="https://thechrisgrey.com/podcast"
        imageAlt="The Vector Podcast cover art — hosted by Christian Perez"
        faq={podcastFAQs}
        breadcrumbs={breadcrumbs}
        structuredData={[
          buildPodcastSeriesSchema(),
          // PodcastEpisode nodes for each episode (VAL-SD-005). Google's
          // podcast carousel keys off these; partOfSeries references the
          // canonical PodcastSeries node above.
          ...PODCAST_EPISODES.map((ep) =>
            buildPodcastEpisodeSchema({
              name: ep.title,
              description: ep.description,
              url: ep.links.youtube || ep.links.spotify || 'https://thechrisgrey.com/podcast',
              datePublished: ep.publishedAt,
              duration: ep.duration,
              episodeNumber: ep.episodeNumber,
              seasonNumber: ep.seasonNumber,
            }),
          ),
          ...(LATEST_VIDEO_ID && LATEST_EPISODE_DATE
            ? [
                buildVideoObjectSchema({
                  videoId: LATEST_VIDEO_ID,
                  title: featuredEpisode?.title || 'The Vector Podcast',
                  description: featuredEpisode?.description,
                  uploadDate: LATEST_EPISODE_DATE,
                }),
              ]
            : []),
        ]}
      />

      {/* The flagship poster: the show's name at poster scale around its cover
          art, which is drawn no larger than its 500px master holds
          (PosterHero.tsx, frame "artwork"). */}
      <PageHero
        variant="poster"
        breadcrumbs={breadcrumbs}
        eyebrow="Podcast · Est. 2025"
        title="The Vector Podcast"
        titleSuffix="- Hosted by Christian Perez"
        summary={AEO_SUMMARIES['/podcast']}
        poster={{ image: IMAGERY.podcast, frame: 'artwork', breakAfter: 2 }}
        actions={PODCAST_PLATFORMS.map((platform, index) => (
          // One solid action per page: the first platform. The rest are outlined.
          <a
            key={platform.name}
            href={platform.url}
            target="_blank"
            rel="noopener noreferrer"
            className={index === 0 ? BUTTON_SOLID : platform.icon === 'rss' ? BUTTON_QUIET : BUTTON_OUTLINE}
          >
            {platform.icon === 'spotify' && <SpotifyIcon className="h-4 w-4" />}
            {platform.icon === 'apple' && <ApplePodcastIcon className="h-4 w-4" />}
            {platform.icon === 'youtube' && <YouTubeIcon className="h-4 w-4" />}
            {index === 0 ? `Listen on ${platform.name}` : platform.name}
          </a>
        ))}
        footnote={
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-muted">
            <span>
              <span className="font-semibold text-ink">{PODCAST_EPISODES.length}</span> episodes
            </span>
            {LATEST_EPISODE_DATE && (
              <span>
                Latest <span className="font-semibold text-ink">{formatMonthYear(LATEST_EPISODE_DATE)}</span>
              </span>
            )}
          </p>
        }
        below={
          featuredEpisode && (
            // The latest episode, right under the poster: its notes and listen
            // links follow in the next band.
            <div className="grid items-center gap-6 py-10 md:grid-cols-12 md:gap-12 md:py-16">
              <div className="min-w-0 md:col-span-7">
                {LATEST_VIDEO_ID ? (
                  <div className="relative aspect-video overflow-hidden bg-surface">
                    <YouTubeFacade
                      videoId={LATEST_VIDEO_ID}
                      title={featuredEpisode.title}
                      embedParams="rel=0&modestbranding=1"
                    />
                  </div>
                ) : (
                  <EpisodeCard episode={featuredEpisode} variant="featured" />
                )}
              </div>
              <div className="min-w-0 md:col-span-5">
                <p className={`${EYEBROW_CLASS} mb-3`}>
                  Latest
                  {featuredEpisode.episodeNumber
                    ? ` · ${featuredEpisode.seasonNumber ? `S${featuredEpisode.seasonNumber} ` : ''}Episode ${featuredEpisode.episodeNumber}`
                    : ''}
                  {featuredEpisode.duration ? ` · ${featuredEpisode.duration}` : ''}
                </p>
                <h2
                  id={slugify(featuredEpisode.title)}
                  className="text-balance text-[clamp(1.5rem,1.1rem+1.4vw,2.25rem)] font-medium leading-[1.15] tracking-[-0.02em] text-ink"
                >
                  {featuredEpisode.title}
                </h2>
              </div>
            </div>
          )
        }
      />

      {/* Latest episode notes and per-episode listen links */}
      {LATEST_VIDEO_ID && featuredEpisode && (
        <SectionBand tone="inverse">
          <SectionHeading eyebrow="Latest episode" className="mb-5">
            Episode notes
          </SectionHeading>
          {/* Episode descriptions run 150+ words; on phones that pushed the
              listen links more than a screen below the title. */}
          <MobileCollapse label="Read full description" size="short" fade="panel" className="max-w-[44em]">
            <p className="text-muted" style={typography.readingText}>
              {featuredEpisode.description}
            </p>
          </MobileCollapse>
          {(featuredEpisode.links.spotify || featuredEpisode.links.apple || featuredEpisode.links.youtube) && (
            <div className="mt-6 flex flex-wrap gap-3">
              {featuredEpisode.links.spotify && (
                <a
                  href={featuredEpisode.links.spotify}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="label-mono inline-flex min-h-11 items-center gap-2 border border-ink/25 px-4 text-ink transition-colors hover:border-accent hover:bg-accent hover:text-on-accent"
                >
                  <SpotifyIcon className="h-4 w-4" />
                  Spotify
                </a>
              )}
              {featuredEpisode.links.apple && (
                <a
                  href={featuredEpisode.links.apple}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="label-mono inline-flex min-h-11 items-center gap-2 border border-ink/25 px-4 text-ink transition-colors hover:border-accent hover:bg-accent hover:text-on-accent"
                >
                  <ApplePodcastIcon className="h-4 w-4" />
                  Apple
                </a>
              )}
              {featuredEpisode.links.youtube && (
                <a
                  href={featuredEpisode.links.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="label-mono inline-flex min-h-11 items-center gap-2 border border-ink/25 px-4 text-ink transition-colors hover:border-accent hover:bg-accent hover:text-on-accent"
                >
                  <YouTubeIcon className="h-4 w-4" />
                  YouTube
                </a>
              )}
            </div>
          )}
        </SectionBand>
      )}

      {/* Ask The Vector: semantic podcast search with timestamp-cited answers */}
      <AskTheVector />

      {/* Spotify player */}
      <SectionBand tone="inverse" className="!py-12 md:!py-16">
        <div className="max-w-4xl overflow-hidden">
          <SpotifyFacade embedUrl={SPOTIFY_EMBED_URL} title="The Vector Podcast" />
        </div>
      </SectionBand>

      {/* All episodes: every episode, the latest first, each row the target of links to it. */}
      {PODCAST_EPISODES.length > 0 && (
        <SectionBand>
          <SectionHeading eyebrow="Episodes" className="mb-8">
            All episodes
          </SectionHeading>
          <div className="border-t border-ink/15">
            {displayedEpisodes.map((episode) => (
              <EpisodeCard
                key={episode.id}
                episode={episode}
                variant="compact"
                landed={landedId === episodeAnchorId(episode)}
              />
            ))}
          </div>
          {PODCAST_EPISODES.length > INITIAL_EPISODE_ROWS && !allEpisodesShown && (
            <button type="button" onClick={() => setShowAllEpisodes(true)} className={`${BUTTON_QUIET} mt-6`}>
              Show All {PODCAST_EPISODES.length} Episodes
            </button>
          )}
        </SectionBand>
      )}

      {/* Featured veterans: a portrait per guest, three to a row on wide screens. */}
      {guests.length > 0 && (
        <SectionBand tone="inverse">
          <SectionHeading eyebrow="Guests" className="mb-10">
            Featured veterans
          </SectionHeading>
          {/* Column widths: GUEST_PORTRAIT_SIZES (src/components/guestPortrait.ts). */}
          <div className="grid grid-cols-1 gap-x-6 gap-y-14 sm:grid-cols-2 md:gap-x-8 lg:grid-cols-3">
            {guests.map((guest) => (
              <GuestCard key={guest._id} guest={guest} />
            ))}
          </div>
        </SectionBand>
      )}

      {/* Host */}
      <SectionBand>
        <p className={`${EYEBROW_CLASS} mb-6`}>Host</p>
        <div className="grid items-end gap-8 md:grid-cols-12 md:gap-12">
          <div className="relative w-40 md:col-span-3 md:w-full">
            <div aria-hidden="true" className="absolute -bottom-3 -left-3 h-2/3 w-2/3 bg-accent" />
            <PhotoFrame
              src={IMAGERY.podcastHost.src}
              alt={IMAGERY.podcastHost.alt}
              sizes="(min-width: 90rem) 300px, (min-width: 64rem) calc(25vw - 60px), (min-width: 48rem) calc(25vw - 52px), 160px"
              className="aspect-[4/5]"
              position={IMAGERY.podcastHost.position}
            />
          </div>
          <div className="min-w-0 md:col-span-9">
            <h2 id="host" className="type-display mb-6 text-[clamp(2.75rem,8vw,7.5rem)] leading-[0.86] text-ink">
              Christian <span className="text-accent">Perez</span>
            </h2>
            <p className="mb-6 max-w-[44em] text-muted" style={typography.leadText}>
              Former Green Beret, Founder &amp; CEO of QDEV INC and Altivum Inc., and passionate advocate for veteran
              entrepreneurship. Christian brings unique insights from his journey transitioning from Special Operations
              to tech leadership, exploring how emerging technology can empower individuals and organizations to adapt
              and excel.
            </p>
            <ViewTransitionLink to="/about" className={BUTTON_QUIET}>
              About the host
            </ViewTransitionLink>
          </div>
        </div>
      </SectionBand>

      {/* Visible FAQ: mirrors the FAQPage JSON-LD emitted by <SEO faq={podcastFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004). */}
      <FAQSection faqs={podcastFAQs} align="page" />

      {/* The ending: newsletter, then onward to the next page in the reading order. */}
      <NextChapter
        from="/podcast"
        newsletter={{
          source: 'podcast',
          heading: 'Get new episodes in your inbox',
          blurb: "Prefer email? Subscribe and I'll send a note when a new episode of The Vector Podcast drops.",
        }}
      />
    </div>
  );
};

export default Podcast;
