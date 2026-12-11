export interface Testimonial {
  /** The quote, without surrounding quotation marks (the component adds them). */
  quote: string;
  /** Who said it. */
  author: string;
  /** Their role / company / context, e.g. "US Army veteran · Vector Podcast guest". */
  role?: string;
}

/**
 * Attributed testimonials for the social-proof section.
 *
 * EMPTY ON PURPOSE. <Testimonials> renders nothing for an empty list, so Home,
 * Contact, and /beyond-the-assessment show no social-proof band until real
 * quotes exist. This list previously shipped scaffolded placeholder quotes, and
 * they were visible to every visitor in production with the author line
 * "Placeholder — replace with a real client quote".
 *
 * Add an entry only for a genuine, permission-cleared quote from a podcast
 * guest, Altivum Logic client, book reader, or event organizer. Editing this
 * single source updates every page that mounts <Testimonials>.
 * src/data/testimonials.test.ts fails the build if a placeholder is added.
 *
 * TODO(#222): add real attributed quotes.
 */
export const TESTIMONIALS: Testimonial[] = [];
