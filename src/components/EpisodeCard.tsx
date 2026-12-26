import { useEffect, useRef, useState } from 'react';
import { PodcastEpisode } from '../types/podcast';
import { typography } from '../utils/typography';
import { formatDate } from '../utils/dateFormatter';
import { episodeAnchorId } from '../utils/episodeAnchor';
import { transcriptPathFor } from '../data/podcastTranscripts';
import { SpotifyIcon, ApplePodcastIcon, YouTubeIcon } from './PodcastPlatformIcons';
import { slugify } from '../utils/slugify';
import { useMotionScope, useScrollReveal } from './page/scrollReveal';
import Icon from './icons/Icon';

interface EpisodeCardProps {
  episode: PodcastEpisode;
  variant?: 'featured' | 'standard' | 'compact';
  /**
   * Compact rows only: the URL's fragment names this row (a link from the
   * homepage or the /contact dialog), so it opens to show the listen links
   * where the visitor lands.
   */
  landed?: boolean;
}

/** The flood's easing, WorkIndex's expo.out. */
const FLOOD_EASE = 'ease-[cubic-bezier(0.19,1,0.22,1)]';
/** Text over the row turns to the on-accent colour as the flood rises under it. */
const ON_FLOOD =
  'transition-colors duration-300 group-hover:text-on-accent group-has-focus-visible:text-on-accent motion-reduce:transition-none';
const LISTEN_LINK =
  'label-mono inline-flex min-h-11 items-center gap-2 border border-ink/25 px-4 text-ink transition-colors hover:border-accent hover:bg-accent hover:text-on-accent';

/**
 * One row of the "All episodes" list on /podcast: number, title, date and
 * duration, opening to the description and the listen links.
 *
 * The title is never cut: it wraps to as many lines as it needs. Below lg the
 * row is stacked, a caption line (number, date, duration) over the title, with
 * the transcript link and the plus beside the title; from lg it is one line of
 * fixed columns (number, title, date, duration, transcript, plus), so the
 * titles wrap at one width and the columns line up down the list, everything
 * on the title's first line. The markup is in the reading order (number,
 * title, date, duration, transcript); the phone's caption line is grid
 * placement, and from lg the duration is drawn ahead of the date (`order`).
 *
 * The panel (description and listen links) is always in the markup, closed or
 * open, so the server render and the prerendered HTML carry every episode's
 * notes and links for readers and agents that do not click, and the toggle's
 * aria-controls always names an element. A closed panel is `hidden`; after
 * mount it becomes `hidden="until-found"`, so find-in-page reaches the text
 * and opens the row (`beforematch`). React 19 writes `hidden="until-found"` as
 * a bare `hidden` in the server render, so the first render keeps the plain
 * attribute and the effect upgrades it.
 *
 * The row is the fragment target of every link to the episode
 * (`/podcast#episode-9`, episodeAnchorId). Hovering it, or focusing it from
 * the keyboard, floods it with the accent from its bottom edge, as the
 * homepage work index does; under reduced motion the flood is instant. A row
 * that starts below the viewport rises in once as it is scrolled to
 * (`data-row-reveal`, useScrollReveal); the markup is always the finished row.
 */
const CompactEpisode = ({ episode, landed = false }: { episode: PodcastEpisode; landed?: boolean }) => {
  const [isExpanded, setIsExpanded] = useState(landed);
  // A landing opens the row; the visitor can still close it afterwards. The
  // state is adjusted while rendering (React's pattern for a prop change),
  // so the open row is in the same commit as the scroll that lands on it.
  const [wasLanded, setWasLanded] = useState(landed);
  if (landed !== wasLanded) {
    setWasLanded(landed);
    if (landed) setIsExpanded(true);
  }

  const ref = useRef<HTMLElement>(null);
  const scope = useMotionScope();
  useScrollReveal(ref, !scope.entrance);

  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || isExpanded) return;
    // React only rewrites `hidden` when the prop changes, so this value holds
    // until the row is opened.
    panel.setAttribute('hidden', 'until-found');
    const open = () => setIsExpanded(true);
    panel.addEventListener('beforematch', open);
    return () => panel.removeEventListener('beforematch', open);
  }, [isExpanded]);

  const anchor = episodeAnchorId(episode);
  const transcript = transcriptPathFor(episode);
  const panelId = `${anchor}-panel`;
  const titleId = `${anchor}-title`;
  const hasNumber = Boolean(episode.episodeNumber);

  return (
    <article ref={ref} id={anchor} data-row-reveal className="border-b border-ink/15">
      {/* The row. The heading is not inside the button (a button's content
          may not hold headings, and a heading in it was dropped from the
          outline): the button is a transparent layer over the whole row, last
          in the row so it is on top, named by the title. The flood follows the
          row's hover and the button's keyboard focus. */}
      <div className="group relative">
        <span
          aria-hidden="true"
          className={`absolute inset-0 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ${FLOOD_EASE} group-hover:scale-y-100 group-has-focus-visible:scale-y-100 motion-reduce:transition-none`}
        />
        {/* The spaces between the pieces are not drawn (a grid or flex row
            drops them), but extraction keeps them: "February 20, 2026 40:12",
            not "202640:12". */}
        <div className="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 px-3 py-4 sm:gap-x-4 sm:px-4 lg:flex lg:items-baseline lg:gap-6 xl:gap-8">
          {/* Episode number. Without one the phone's caption starts at the
              date; from lg the column stays, so the titles keep their line. */}
          <span
            className={`label-mono col-start-1 row-start-1 whitespace-nowrap text-accent lg:w-12 lg:shrink-0 ${hasNumber ? '' : 'hidden lg:block'} ${ON_FLOOD}`}
          >
            {hasNumber ? `Ep ${episode.episodeNumber}` : ''}
          </span>{' '}
          {/* Title, whole: no clamp, and a word longer than the column breaks.
              Its id is the row's, so it is slug-form and never a title slug
              the hero's heading for the latest episode already holds. From lg
              its padding makes a one-line title as tall as the actions, whose
              box then centres on the first line of a longer one. */}
          <h3
            id={titleId}
            className={`col-span-2 col-start-1 row-start-2 min-w-0 self-center text-pretty wrap-anywhere text-base font-semibold tracking-[-0.01em] text-ink transition-[color,translate] duration-500 ${FLOOD_EASE} group-hover:translate-x-2 group-hover:text-on-accent group-has-focus-visible:text-on-accent motion-reduce:transition-none sm:text-lg lg:flex-1 lg:self-auto lg:py-2`}
          >
            {episode.title}
          </h3>{' '}
          {/* Date and duration: the rest of the phone's caption line (a 320px
              screen wraps the duration under the date). From lg two columns,
              the duration first and set right, so the two meet at one gutter;
              an episode without a duration keeps its column there. */}
          <div
            className={`label-mono row-start-1 flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-muted ${hasNumber ? 'col-span-2 col-start-2' : 'col-span-3 col-start-1'} sm:gap-x-4 lg:shrink-0 lg:flex-nowrap lg:items-baseline lg:gap-6 xl:gap-8 ${ON_FLOOD}`}
          >
            <time dateTime={episode.publishedAt} className="lg:w-38">
              {formatDate(episode.publishedAt)}
            </time>{' '}
            <span className={`lg:order-first lg:w-16 lg:text-right ${episode.duration ? '' : 'hidden lg:block'}`}>
              {episode.duration}
            </span>
          </div>{' '}
          {/* The actions, beside the title. From lg their box sits on the
              title's first line, lowered 2px so the transcript's caption
              shares the date's baseline (`top`, not a transform: a transform
              here would trap the link's z-index under the row's button). */}
          <div className="col-start-3 row-start-2 flex min-h-11 shrink-0 items-center gap-2 self-center sm:gap-4 lg:relative lg:top-0.5 lg:gap-6 lg:self-start xl:gap-8">
            {/* The transcript. In the row, not the panel, so it is in the
                markup whether or not the row is open. A plain link (a text
                file, not a route), lifted above the row's button, named by
                the episode (its visible word, from sm, starts the name; a
                phone shows the icon alone). Its focus
                ring takes the flood's text colour: focusing it floods the row,
                and an accent ring would vanish into the accent. The inline
                style is what outranks the site-wide ring colour. A row
                without one keeps the column from lg. */}
            {transcript ? (
              <a
                href={transcript}
                type="text/plain"
                className={`label-mono relative z-10 inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 text-muted underline-offset-4 hover:underline sm:justify-start lg:w-26 ${ON_FLOOD}`}
                style={{ outlineColor: 'var(--color-on-accent)' }}
                aria-label={`Transcript of ${episode.title}`}
              >
                <Icon name="article" className="text-base" />
                <span className="hidden sm:inline">Transcript</span>
              </a>
            ) : (
              <span aria-hidden="true" className="hidden lg:block lg:w-26" />
            )}
            {/* Expand icon */}
            <Icon
              name="add"
              className={`shrink-0 text-xl text-ink transition-[color,rotate] duration-300 group-hover:text-on-accent group-has-focus-visible:text-on-accent motion-reduce:transition-none ${isExpanded ? 'rotate-45' : ''}`}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="absolute inset-0 size-full cursor-pointer touch-manipulation"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          aria-labelledby={titleId}
        />
      </div>{' '}
      {/* The panel. It carries no box of its own (the padding is on the
          inner block), so a closed `hidden="until-found"` panel, which the
          browser lays out as an empty box, takes no room. Its text starts
          under the title: the row's edge below lg, past the number from lg. */}
      <div ref={panelRef} id={panelId} hidden={!isExpanded}>
        <div className="max-w-[46em] px-3 pb-6 pt-2 sm:px-4 lg:pl-22 xl:pl-24">
          {/* The description, then the listen links. As in the row, the spaces
              between the pieces are not drawn but extraction keeps them. */}
          <p className="text-muted text-sm mb-4 leading-relaxed">{episode.description}</p>{' '}
          <div className="flex flex-wrap gap-2">
            {episode.links.youtube && (
              <a href={episode.links.youtube} target="_blank" rel="noopener noreferrer" className={LISTEN_LINK}>
                <YouTubeIcon className="w-3.5 h-3.5" />
                YouTube
              </a>
            )}{' '}
            {episode.links.spotify && (
              <a href={episode.links.spotify} target="_blank" rel="noopener noreferrer" className={LISTEN_LINK}>
                <SpotifyIcon className="w-3.5 h-3.5" />
                Spotify
              </a>
            )}{' '}
            {episode.links.apple && (
              <a href={episode.links.apple} target="_blank" rel="noopener noreferrer" className={LISTEN_LINK}>
                <ApplePodcastIcon className="w-3.5 h-3.5" />
                Apple
              </a>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

const EpisodeCard = ({ episode, variant = 'standard', landed }: EpisodeCardProps) => {
  if (variant === 'compact') return <CompactEpisode episode={episode} landed={landed} />;
  const isFeatured = variant === 'featured';

  return (
    <article className={`group ${isFeatured ? 'col-span-full' : ''}`}>
      <div
        className={`
        p-6 sm:p-8 rounded-lg border border-ink/10 bg-ink/5
        hover:border-accent/30 hover:bg-ink/10 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-accent/5
        transition-all duration-300
        ${isFeatured ? 'lg:flex lg:gap-10' : ''}
      `}
      >
        {/* Thumbnail */}
        {isFeatured && (
          <div className="relative overflow-hidden rounded-lg mb-6 lg:w-2/5 lg:mb-0 aspect-video bg-linear-to-br from-surface to-canvas flex items-center justify-center">
            {episode.thumbnail ? (
              <img src={episode.thumbnail} alt={episode.title} className="w-full h-full object-cover" loading="lazy" />
            ) : (
              <div className="text-center p-6">
                <Icon name="podcasts" className="text-6xl text-accent/50 mb-2" />
                <div className="text-accent font-medium">
                  S{episode.seasonNumber} E{episode.episodeNumber}
                </div>
              </div>
            )}
            <div className="absolute bottom-3 right-3 px-3 py-1.5 bg-black/70 rounded-sm text-sm text-ink font-medium">
              {episode.duration}
            </div>
          </div>
        )}

        {/* Content */}
        <div className={isFeatured ? 'lg:flex-1' : ''}>
          {/* Meta */}
          <div className="flex flex-wrap items-center gap-3 text-xs uppercase tracking-wider font-medium mb-4">
            {episode.episodeNumber && (
              <span className="text-accent">
                {episode.seasonNumber ? `S${episode.seasonNumber} ` : ''}Episode {episode.episodeNumber}
              </span>
            )}
            <span className="text-muted">|</span>
            <span className="text-muted">{formatDate(episode.publishedAt)}</span>
            {!isFeatured && (
              <>
                <span className="text-muted">|</span>
                <span className="text-muted">{episode.duration}</span>
              </>
            )}
          </div>

          {/* Title */}
          <h3
            id={slugify(episode.title)}
            className="text-ink mb-4 group-hover:text-accent transition-colors"
            style={isFeatured ? typography.cardTitleLarge : typography.cardTitleSmall}
          >
            {episode.title}
          </h3>

          {/* Description */}
          <p className={`text-muted mb-5 ${isFeatured ? '' : 'line-clamp-3'}`} style={typography.bodyText}>
            {episode.description}
          </p>

          {/* Listen Links */}
          <div className="flex flex-wrap gap-3">
            {episode.links.spotify && (
              <a
                href={episode.links.spotify}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#1DB954]/10 text-[#1DB954] text-sm font-medium hover:bg-[#1DB954]/20 transition-colors"
              >
                <SpotifyIcon className="w-4 h-4" />
                Spotify
              </a>
            )}
            {episode.links.apple && (
              <a
                href={episode.links.apple}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#872EC4]/10 text-[#872EC4] text-sm font-medium hover:bg-[#872EC4]/20 transition-colors"
              >
                <ApplePodcastIcon className="w-4 h-4" />
                Apple
              </a>
            )}
            {episode.links.youtube && (
              <a
                href={episode.links.youtube}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#FF0000]/10 text-[#FF0000] text-sm font-medium hover:bg-[#FF0000]/20 transition-colors"
              >
                <YouTubeIcon className="w-4 h-4" />
                YouTube
              </a>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

export default EpisodeCard;
