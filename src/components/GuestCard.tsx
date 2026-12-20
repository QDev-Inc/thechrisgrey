import { useRef } from 'react';
import { podcastUrlFor } from '../sanity';
// The pure helper, not the `../sanity` barrel export list.
import { imageLqip } from '../sanity/imageMeta';
import { slugify } from '../utils/slugify';
import type { PodcastGuest } from '../sanity';
import { useMotionScope, useScrollReveal } from './page/scrollReveal';
import Icon from './icons/Icon';
import { GUEST_PORTRAIT_SIZES, PORTRAIT_ASPECT, PORTRAIT_QUALITY, portraitWidths } from './guestPortrait';

const BRANCH_LABELS: Record<string, string> = {
  army: 'U.S. Army',
  navy: 'U.S. Navy',
  marines: 'U.S. Marine Corps',
  'air-force': 'U.S. Air Force',
  'space-force': 'U.S. Space Force',
  'coast-guard': 'U.S. Coast Guard',
};

const GuestPortrait = ({ guest }: { guest: PodcastGuest }) => {
  const ref = useRef<HTMLElement>(null);
  const scope = useMotionScope();
  // PhotoFrame's scroll wipe (its CSS, src/index.css), for a picture from the
  // podcast's Sanity project rather than a bundled one: the frame opens from
  // its top edge and the picture settles, once, the first time it is scrolled
  // to. A portrait on screen at load never moves.
  const revealed = !scope.entrance;
  useScrollReveal(ref, revealed);
  const image = guest.image?.asset ? guest.image : null;

  let picture = (
    <span className="flex h-full w-full items-center justify-center">
      <Icon name="person" className="text-6xl text-muted" />
    </span>
  );
  if (image) {
    const widths = portraitWidths(image.asset.metadata?.dimensions);
    const url = (w: number) =>
      podcastUrlFor(image)
        .width(w)
        .height(Math.round(w / PORTRAIT_ASPECT))
        .auto('format')
        .quality(PORTRAIT_QUALITY)
        .url();
    const largest = widths[widths.length - 1];
    const lqip = imageLqip(image);
    picture = (
      <img
        src={url(largest)}
        srcSet={widths.map((w) => `${url(w)} ${w}w`).join(', ')}
        sizes={GUEST_PORTRAIT_SIZES}
        width={largest}
        height={Math.round(largest / PORTRAIT_ASPECT)}
        alt={image.alt || guest.name}
        loading="lazy"
        decoding="async"
        // The placeholder Sanity computed for the picture, under the image and
        // in the same grade, until the image arrives.
        style={lqip ? { backgroundImage: `url(${lqip})` } : undefined}
        className="h-full w-full bg-cover bg-center object-cover grayscale contrast-[1.08]"
      />
    );
  }

  return (
    <figure
      ref={ref}
      data-frame-reveal={revealed ? 'wipe' : undefined}
      className="relative mb-5 aspect-[3/4] w-full overflow-hidden bg-surface"
    >
      {picture}
    </figure>
  );
};

interface GuestCardProps {
  guest: PodcastGuest;
}

/**
 * A featured veteran on /podcast: a black-and-white 3:4 portrait filling its
 * column, the name in display type, the role and service branch in mono, and
 * links to the episode and the guest's profiles.
 */
const GuestCard = ({ guest }: GuestCardProps) => {
  return (
    <div className="flex flex-col items-start text-left">
      <GuestPortrait guest={guest} />

      {/* Name & Role. The id makes the guest linkable (#guest-<name>) and is
          prefixed so a guest's name can never collide with a section heading's. */}
      <h3
        id={['guest', slugify(guest.name)].filter(Boolean).join('-')}
        className="type-display mb-3 text-balance text-[clamp(1.75rem,1.1rem+1.6vw,2.5rem)] text-ink"
        style={{ lineHeight: 0.92 }}
      >
        {guest.name}
      </h3>
      <p className={`label-mono text-muted ${guest.branch ? 'mb-1.5' : 'mb-5'}`}>{guest.role}</p>
      {guest.branch && <p className="label-mono mb-5 text-accent">{BRANCH_LABELS[guest.branch]}</p>}

      {/* Links: 44px targets, the first one's icon on the card's left edge. */}
      <div className="-ml-3 flex items-center">
        {guest.episodeUrl && (
          <a
            href={guest.episodeUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Watch ${guest.name}'s episode`}
            className="inline-flex size-11 items-center justify-center text-muted transition-colors hover:text-accent touch-manipulation"
          >
            <Icon name="play_circle" className="text-xl" />
          </a>
        )}
        {guest.linkedinUrl && (
          <a
            href={guest.linkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${guest.name} on LinkedIn`}
            className="inline-flex size-11 items-center justify-center text-muted transition-colors hover:text-accent touch-manipulation"
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
            </svg>
          </a>
        )}
        {guest.instagramUrl && (
          <a
            href={guest.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${guest.name} on Instagram`}
            className="inline-flex size-11 items-center justify-center text-muted transition-colors hover:text-accent touch-manipulation"
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
            </svg>
          </a>
        )}
        {guest.websiteUrl && (
          <a
            href={guest.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={guest.websiteLabel || `${guest.name}'s website`}
            className="inline-flex size-11 items-center justify-center text-muted transition-colors hover:text-accent touch-manipulation"
          >
            <Icon name="language" className="text-xl" />
          </a>
        )}
      </div>
    </div>
  );
};

export default GuestCard;
