import { useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import Icon from './icons/Icon';

interface YouTubeFacadeProps {
  videoId: string;
  title: string;
  embedParams?: string;
  /** Optional start offset (seconds) — deep-links the embed to a moment. */
  startSeconds?: number;
  /**
   * Above-the-fold use (the /podcast hero): load the thumbnail eagerly at high
   * fetch priority instead of lazily, since it is often the page's largest paint.
   */
  priority?: boolean;
}

/**
 * Thumbnail sources in the order they are tried. maxresdefault is missing for
 * some uploads; hqdefault exists for every video. After both fail (an offline
 * visitor, or a blocker that filters i.ytimg.com) the facade shows a titled
 * placeholder instead of a broken image.
 */
const THUMBNAILS = ['maxresdefault', 'hqdefault'] as const;

/**
 * For a video with no maxres thumbnail, i.ytimg.com answers maxresdefault with
 * a 120x90 grey placeholder, which loads without an error event.
 */
const PLACEHOLDER_WIDTH = 120;

const YouTubeFacade = ({ videoId, title, embedParams = '', startSeconds, priority = false }: YouTubeFacadeProps) => {
  const [isLoaded, setIsLoaded] = useState(false);
  // Index into THUMBNAILS; THUMBNAILS.length means every source failed.
  const [thumbnail, setThumbnail] = useState(0);
  const imgRef = useRef<HTMLImageElement>(null);

  const thumbnailUrl =
    thumbnail < THUMBNAILS.length ? `https://i.ytimg.com/vi/${videoId}/${THUMBNAILS[thumbnail]}.jpg` : null;

  /**
   * Moves past source `stage` once its image has settled broken, or as
   * YouTube's stand-in for a missing maxres thumbnail. Keyed to the stage, so
   * a second report about the same image (its event and the mount check) is a
   * no-op.
   */
  const settle = (img: HTMLImageElement, stage: number) => {
    const broken = img.naturalWidth === 0;
    const standIn = stage === 0 && img.naturalWidth <= PLACEHOLDER_WIDTH;
    if (broken || standIn) setThumbnail((current) => (current === stage ? stage + 1 : current));
  };

  // A prerendered thumbnail can settle before hydration attaches onLoad and
  // onError, which then never fire, so look at it once the facade has mounted.
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.currentSrc) settle(img, 0);
    // Mount only: later thumbnails are rendered by React and report through their handlers.
  }, []);

  const startParam =
    typeof startSeconds === 'number' && Number.isFinite(startSeconds) && startSeconds > 0
      ? `&start=${Math.floor(startSeconds)}`
      : '';
  const embedSrc = embedParams
    ? `https://www.youtube.com/embed/${videoId}?${embedParams}&autoplay=1${startParam}`
    : `https://www.youtube.com/embed/${videoId}?autoplay=1${startParam}`;

  // Preconnect to the YouTube thumbnail origin only on pages that actually
  // render a YouTube facade (VAL-PERF-008). Injecting the hint here — rather
  // than globally in index.html — means i.ytimg.com is preconnected on /podcast
  // and on blog posts that embed a video, and never on pages that don't.
  // react-helmet-async deduplicates link tags by href, so multiple facades on
  // one page collapse to a single preconnect. The hint is emitted in both the
  // facade and iframe states so it persists after the user clicks play.
  const preconnect = (
    <Helmet>
      <link rel="preconnect" href="https://i.ytimg.com" crossOrigin="anonymous" />
    </Helmet>
  );

  if (isLoaded) {
    return (
      <>
        {preconnect}
        <iframe
          src={embedSrc}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
          className="absolute inset-0 w-full h-full"
        />
      </>
    );
  }

  return (
    <>
      {preconnect}
      <button
        type="button"
        onClick={() => setIsLoaded(true)}
        className="absolute inset-0 w-full h-full group cursor-pointer"
        aria-label={`Play ${title}`}
      >
        {thumbnailUrl ? (
          // Black and white like every photograph on the site; the video's own
          // colours come up while it is pointed at or focused, as a cue to play.
          <img
            ref={imgRef}
            key={thumbnailUrl}
            src={thumbnailUrl}
            alt={title}
            className="w-full h-full object-cover grayscale contrast-[1.08] transition-[filter] duration-500 group-hover:grayscale-0 group-hover:contrast-100 group-focus-visible:grayscale-0 group-focus-visible:contrast-100 motion-reduce:transition-none"
            loading={priority ? 'eager' : 'lazy'}
            decoding={priority ? 'sync' : 'async'}
            {...(priority ? { fetchPriority: 'high' as const } : {})}
            onError={(event) => settle(event.currentTarget, thumbnail)}
            onLoad={(event) => settle(event.currentTarget, thumbnail)}
          />
        ) : (
          <span className="band-ink absolute inset-0 flex items-end p-5 text-left sm:p-7" aria-hidden="true">
            <span className="type-display line-clamp-2 max-w-[90%] text-balance text-[clamp(1.125rem,0.85rem+1vw,1.75rem)] leading-[0.95] text-ink">
              {title}
            </span>
          </span>
        )}
        <span
          className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors duration-200"
          aria-hidden="true"
        />
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center rounded-full bg-accent/90 group-hover:bg-accent transition-colors duration-200 shadow-lg">
            <Icon name="play_arrow" className="text-canvas text-3xl sm:text-4xl ml-1" />
          </span>
        </span>
      </button>
    </>
  );
};

export default YouTubeFacade;
