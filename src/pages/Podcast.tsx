import { useState, useEffect } from 'react';
import { typography } from '../utils/typography';
import { SEO } from '../components/SEO';
import ResponsiveImage from '../components/ResponsiveImage';
// Profile image: AVIF/WebP responsive variants via the `?responsive` Vite plugin
// (VAL-PERF-004). Shared with Home and BlogPost.
import profileImage from '../assets/profile1.jpeg?responsive';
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
  PANEL,
  PageHero,
  SectionBand,
  SectionHeading,
} from '../components/page/PagePrimitives';
import ViewTransitionLink from '../components/ViewTransitionLink';
import { AEO_SUMMARIES } from '../data/aeoSummaries';
import { slugify } from '../utils/slugify';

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
import NewsletterCTA from '../components/NewsletterCTA';
import YouTubeFacade from '../components/YouTubeFacade';
import SpotifyFacade from '../components/SpotifyFacade';
import { podcastClient, PODCAST_GUESTS_QUERY, classifySanityError, isPodcastGuestArray } from '../sanity';
// Imported from its own module rather than the barrel, for the same reason as
// on Blog/BlogPost: the page tests replace `../sanity` with a hand-enumerated
// factory.
import { sanityError } from '../sanity/errors';
import type { PodcastGuest } from '../sanity';
import GuestCard from '../components/GuestCard';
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

const Podcast = () => {
  const [showAllEpisodes, setShowAllEpisodes] = useState(false);
  const [guests, setGuests] = useState<PodcastGuest[]>([]);
  const [isLoadingGuests, setIsLoadingGuests] = useState(true);

  useEffect(() => {
    // Guests are supplementary — the section degrades gracefully to empty on
    // failure. We still validate the shape and classify/report errors so a real
    // outage or schema drift is observable rather than silently swallowed.
    //
    // captureError, not log.error alone: the logger's Sentry gate tests the
    // REDACTED clone with `instanceof Error` (which no caller can satisfy) and
    // is consent-gated besides, so a log.error never leaves the visitor's
    // browser. This section failing silently for everyone is exactly the
    // outcome the comment above claimed to prevent.
    podcastClient
      .fetch<PodcastGuest[]>(PODCAST_GUESTS_QUERY)
      .then((data) => {
        if (isPodcastGuestArray(data)) {
          setGuests(data);
        } else {
          // The HTTP call succeeded, so no network telemetry fires: this is the
          // only signal that the podcastGuest schema drifted.
          const classified = sanityError('malformed', 'Podcast guests');
          log.error('shape_validation_failed', { kind: classified.kind });
          captureError(new Error(classified.message), { scope: 'Podcast', kind: classified.kind });
          setGuests([]);
        }
      })
      .catch((err) => {
        const classified = classifySanityError(err, 'Podcast guests');
        log.error('fetch_failed', { kind: classified.kind, message: classified.message });
        captureError(classified.causedBy ?? new Error(classified.message), {
          scope: 'Podcast',
          kind: classified.kind,
        });
        setGuests([]);
      })
      .finally(() => setIsLoadingGuests(false));
  }, []);

  const featuredEpisode = PODCAST_EPISODES[0];
  const otherEpisodes = PODCAST_EPISODES.slice(1);
  const displayedEpisodes = showAllEpisodes ? otherEpisodes : otherEpisodes.slice(0, 4);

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

      <PageHero
        breadcrumbs={breadcrumbs}
        eyebrow="Podcast · Est. 2025"
        title="The Vector Podcast"
        titleSuffix="- Hosted by Christian Perez"
        summary={AEO_SUMMARIES['/podcast']}
        actions={PODCAST_PLATFORMS.map((platform, index) => (
          // One gold action per page: the first platform. The rest are outlined.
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
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-altivum-silver">
            <span>
              <span className="font-semibold text-white">{PODCAST_EPISODES.length}</span> episodes
            </span>
            {LATEST_EPISODE_DATE && (
              <span>
                Latest <span className="font-semibold text-white">{formatMonthYear(LATEST_EPISODE_DATE)}</span>
              </span>
            )}
          </p>
        }
        media={
          featuredEpisode && (
            <div className={`${PANEL} p-3.5`}>
              {LATEST_VIDEO_ID ? (
                <div className="relative aspect-video overflow-hidden rounded-2xl bg-altivum-navy">
                  <YouTubeFacade
                    videoId={LATEST_VIDEO_ID}
                    title={featuredEpisode.title}
                    embedParams="rel=0&modestbranding=1"
                  />
                </div>
              ) : (
                <EpisodeCard episode={featuredEpisode} variant="featured" />
              )}
              <div className="px-1.5 pb-1.5 pt-4">
                <p className={`${EYEBROW_CLASS} mb-2`}>
                  Latest
                  {featuredEpisode.episodeNumber
                    ? ` · ${featuredEpisode.seasonNumber ? `S${featuredEpisode.seasonNumber} ` : ''}Episode ${featuredEpisode.episodeNumber}`
                    : ''}
                  {featuredEpisode.duration ? ` · ${featuredEpisode.duration}` : ''}
                </p>
                <h2
                  id={slugify(featuredEpisode.title)}
                  className="text-lg font-medium leading-[1.3] tracking-[-0.02em] text-white"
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
        <SectionBand tone="navy">
          <SectionHeading eyebrow="Latest episode" className="mb-5">
            Episode notes
          </SectionHeading>
          {/* Episode descriptions run 150+ words; on phones that pushed the
              listen links more than a screen below the title. */}
          <MobileCollapse label="Read full description" size="short" fade="panel" className="max-w-[44em]">
            <p className="text-altivum-silver" style={typography.readingText}>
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
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#1DB954]/10 px-4 text-sm font-medium text-[#1DB954] transition-colors hover:bg-[#1DB954]/20"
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
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#872EC4]/15 px-4 text-sm font-medium text-[#b98be0] transition-colors hover:bg-[#872EC4]/25"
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
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#FF0000]/10 px-4 text-sm font-medium text-[#ff5c5c] transition-colors hover:bg-[#FF0000]/20"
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
      <SectionBand tone="navy" className="!py-12 md:!py-16">
        <div className="max-w-3xl overflow-hidden rounded-xl">
          <SpotifyFacade embedUrl={SPOTIFY_EMBED_URL} title="The Vector Podcast" />
        </div>
      </SectionBand>

      {/* All episodes */}
      {otherEpisodes.length > 0 && (
        <SectionBand>
          <SectionHeading eyebrow="Episodes" className="mb-8">
            All episodes
          </SectionHeading>
          <div className="flex max-w-4xl flex-col gap-2">
            {displayedEpisodes.map((episode) => (
              <EpisodeCard key={episode.id} episode={episode} variant="compact" />
            ))}
          </div>
          {otherEpisodes.length > 4 && !showAllEpisodes && (
            <button type="button" onClick={() => setShowAllEpisodes(true)} className={`${BUTTON_QUIET} mt-6`}>
              Show All {otherEpisodes.length} Episodes
            </button>
          )}
        </SectionBand>
      )}

      {/* Featured veterans */}
      {!isLoadingGuests && guests.length > 0 && (
        <SectionBand tone="navy">
          <SectionHeading eyebrow="Guests" className="mb-8">
            Featured veterans
          </SectionHeading>
          <MobileCollapse label={`Show all ${guests.length} veterans`} size="tall" fade="panel">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {guests.map((guest) => (
                <GuestCard key={guest._id} guest={guest} />
              ))}
            </div>
          </MobileCollapse>
        </SectionBand>
      )}

      {/* Host */}
      <SectionBand>
        <p className={`${EYEBROW_CLASS} mb-4`}>Host</p>
        <div className={`${PANEL} flex max-w-3xl flex-col items-start gap-6 p-6 sm:flex-row sm:items-center`}>
          <div className="h-28 w-28 shrink-0 overflow-hidden rounded-2xl border border-white/10">
            <ResponsiveImage
              src={profileImage}
              alt="Christian Perez"
              sizes="112px"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <h2 id="host" className="mb-2 text-2xl font-semibold tracking-[-0.03em] text-white">
              Christian Perez
            </h2>
            <p className="mb-4 text-altivum-silver" style={typography.bodyText}>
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

      <NewsletterCTA
        source="podcast"
        heading="Get new episodes in your inbox"
        blurb="Prefer email? Subscribe and I'll send a note when a new episode of The Vector Podcast drops."
      />
    </div>
  );
};

export default Podcast;
