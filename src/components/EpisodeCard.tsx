import { useState } from 'react';
import { PodcastEpisode } from '../types/podcast';
import { typography } from '../utils/typography';
import { formatDate } from '../utils/dateFormatter';
import { SpotifyIcon, ApplePodcastIcon, YouTubeIcon } from './PodcastPlatformIcons';
import { slugify } from '../utils/slugify';
import Icon from './icons/Icon';

interface EpisodeCardProps {
  episode: PodcastEpisode;
  variant?: 'featured' | 'standard' | 'compact';
}

const EpisodeCard = ({ episode, variant = 'standard' }: EpisodeCardProps) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const isFeatured = variant === 'featured';
  const isCompact = variant === 'compact';

  // Compact collapsible variant
  if (isCompact) {
    const panelId = `episode-panel-${episode.id}`;
    return (
      <article className="group border-b border-ink/15">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full text-left touch-manipulation"
          aria-expanded={isExpanded}
          aria-controls={panelId}
        >
          <div className="flex min-h-16 items-center justify-between gap-4 py-4 transition-colors duration-200 group-hover:text-accent sm:gap-8">
            <div className="flex min-w-0 flex-1 items-baseline gap-4 sm:gap-8">
              {/* Episode number */}
              <span className="label-mono w-12 shrink-0 whitespace-nowrap text-accent">
                {episode.episodeNumber ? `Ep ${episode.episodeNumber}` : ''}
              </span>

              {/* Title */}
              <h3
                id={slugify(episode.title)}
                className="truncate text-base font-semibold tracking-[-0.01em] text-ink transition-colors group-hover:text-accent sm:text-lg"
              >
                {episode.title}
              </h3>
            </div>

            <div className="flex shrink-0 items-center gap-6">
              {/* Duration */}
              <span className="label-mono hidden text-muted sm:block">{episode.duration}</span>

              {/* Date */}
              <span className="label-mono hidden text-muted md:block">{formatDate(episode.publishedAt)}</span>

              {/* Expand icon */}
              <Icon
                name="add"
                className={`text-xl text-ink transition-transform duration-200 ${isExpanded ? 'rotate-45' : ''}`}
              />
            </div>
          </div>
        </button>

        {/* Expanded content */}
        {isExpanded && (
          <div id={panelId} className="max-w-[46em] pb-6 sm:pl-20">
            {/* Mobile meta (shown when expanded) */}
            <div className="label-mono mb-4 flex flex-wrap items-center gap-3 text-muted sm:hidden">
              <span>{episode.duration}</span>
              <span className="text-muted">|</span>
              <span>{formatDate(episode.publishedAt)}</span>
            </div>

            {/* Description */}
            <p className="text-muted text-sm mb-4 leading-relaxed">{episode.description}</p>

            {/* Listen Links */}
            <div className="flex flex-wrap gap-2">
              {episode.links.youtube && (
                <a
                  href={episode.links.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="label-mono inline-flex min-h-11 items-center gap-2 border border-ink/25 px-4 text-ink transition-colors hover:border-accent hover:bg-accent hover:text-on-accent"
                >
                  <YouTubeIcon className="w-3.5 h-3.5" />
                  YouTube
                </a>
              )}
              {episode.links.spotify && (
                <a
                  href={episode.links.spotify}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="label-mono inline-flex min-h-11 items-center gap-2 border border-ink/25 px-4 text-ink transition-colors hover:border-accent hover:bg-accent hover:text-on-accent"
                >
                  <SpotifyIcon className="w-3.5 h-3.5" />
                  Spotify
                </a>
              )}
              {episode.links.apple && (
                <a
                  href={episode.links.apple}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="label-mono inline-flex min-h-11 items-center gap-2 border border-ink/25 px-4 text-ink transition-colors hover:border-accent hover:bg-accent hover:text-on-accent"
                >
                  <ApplePodcastIcon className="w-3.5 h-3.5" />
                  Apple
                </a>
              )}
            </div>
          </div>
        )}
      </article>
    );
  }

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
