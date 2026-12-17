import { useState } from 'react';
import { TALKS, type Talk } from '../../data/talks';
import { slugify } from '../../utils/slugify';
import { typography } from '../../utils/typography';
import ResponsiveImage from '../ResponsiveImage';
import { PAGE_CONTAINER } from '../page/pageContainer';

export const TALKS_HEADING = 'Talks and decks';

const pad = (n: number) => String(n).padStart(2, '0');

/** One deck: a large slide, the write-up beside it, and a strip that swaps which slide is large. */
const TalkDeck = ({ talk }: { talk: Talk }) => {
  const slides = [talk.cover, ...talk.slides];
  const [selected, setSelected] = useState(0);
  const current = slides[selected];

  return (
    <article className="border-t border-ink/20 pt-8 md:pt-12">
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        <figure className="min-w-0 lg:col-span-8">
          <div className="overflow-hidden border border-ink/20 bg-black">
            <ResponsiveImage
              src={current.src}
              alt={current.alt}
              sizes="(min-width: 1024px) 60vw, 100vw"
              className="block h-auto w-full"
            />
          </div>
          <figcaption className="label-mono mt-3 flex justify-between gap-4 text-muted">
            <span className="max-sm:hidden">{talk.title}</span>
            <span aria-live="polite">
              Slide {pad(selected + 1)} of {pad(slides.length)} shown
            </span>
          </figcaption>
        </figure>

        <div className="min-w-0 lg:col-span-4">
          <p className="label-mono text-accent">
            {talk.audience} · {talk.year}
          </p>
          <h3 id={slugify(talk.title)} className="type-display mt-4 text-[clamp(2rem,1.2rem+2.4vw,3.25rem)] text-ink">
            {talk.title}
          </h3>
          <p className="mt-5 text-ink/80" style={typography.bodyText}>
            {talk.summary}
          </p>
          <p className="label-mono mt-6 border-t border-ink/20 pt-4 text-muted">{talk.slideCount} slides</p>
        </div>
      </div>

      <ul className="mt-6 grid grid-cols-3 gap-2 md:mt-8 md:grid-cols-6 md:gap-3">
        {slides.map((slide, index) => (
          <li key={slide.src.fallback.src}>
            <button
              type="button"
              onClick={() => setSelected(index)}
              aria-pressed={index === selected}
              aria-label={`Show slide ${index + 1}: ${slide.alt}`}
              className={`block w-full touch-manipulation overflow-hidden border transition-opacity duration-300 active:scale-[0.98] ${
                index === selected ? 'border-accent' : 'border-ink/20 opacity-70 hover:opacity-100'
              }`}
            >
              <ResponsiveImage
                src={slide.src}
                alt=""
                sizes="(min-width: 768px) 15vw, 33vw"
                className="block h-auto w-full"
              />
            </button>
          </li>
        ))}
      </ul>
    </article>
  );
};

interface TalksProps {
  /** Override the list, for tests. */
  talks?: Talk[];
}

/** Decks Christian has written, shown in their own colours. */
const Talks = ({ talks = TALKS }: TalksProps) => {
  if (talks.length === 0) return null;

  return (
    <section className="band-inverse py-14 md:py-24" aria-labelledby={slugify(TALKS_HEADING)}>
      <div className={PAGE_CONTAINER}>
        <div className="mb-10 md:mb-14">
          <p className="label-mono mb-5 flex items-center gap-3 text-accent">
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            Teaching the community
          </p>
          <h2
            id={slugify(TALKS_HEADING)}
            className="type-display text-balance text-[clamp(2.5rem,1rem+6.4vw,7.5rem)] text-ink"
          >
            {TALKS_HEADING}
          </h2>
        </div>
        <div className="grid gap-14">
          {talks.map((talk) => (
            <TalkDeck key={talk.id} talk={talk} />
          ))}
        </div>
      </div>
    </section>
  );
};

export default Talks;
