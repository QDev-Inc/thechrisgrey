import type { ResponsiveImageSource } from '../components/ResponsiveImage';
// The homepage hero's cutout: black and white, transparent around the figure.
// Through the responsive pipeline it is AVIF and WebP at 240-1200px, with a PNG
// of the same cutout (transparency kept) for a browser that takes neither.
import studioCutout from '../assets/portrait-cutout-1200.webp?responsive';
import studioPortrait from '../assets/portrait-studio-4x5.jpg?responsive';
import studioSquare from '../assets/portrait-studio.jpg?responsive';
import chairPortrait from '../assets/profile1.jpeg?responsive';
import chairHomeCut from '../assets/portrait-casual-900.jpg?responsive';
import afghanistanPhoto from '../assets/afg.jpg?responsive';
import afghanistanPortrait from '../assets/portrait-afghanistan-1x1.jpg?responsive';
import horsebackPortrait from '../assets/portrait-horseback-4x5.jpg?responsive';
import readingPhoto from '../assets/reading.jpeg?responsive';
import altivumDeskPhoto from '../assets/altivum.jpg?responsive';
// Source and licence not recorded (it predates this file). Treat it as the
// /foundation stock slot to replace: see `foundation` below.
import officePhoto from '../assets/foundation-hero-4x3.webp?responsive';
import awsCommunityBuilder from '../assets/aws-community-builder-hero-4x3.webp?responsive';
import vectorPodcastCover from '../assets/vector-podcast-cover.jpg?responsive';

/**
 * The photographs the site has, by what was photographed rather than by file.
 * Several files can be cut from one photograph, and a visitor sees them as the
 * same picture, so the one-primary-per-photograph rule is checked against this
 * id, not the file name. Every file cut from one of these is imported here and
 * nowhere else (imagery.test.ts):
 *
 * - chair: seated in a leather armchair in a wood-panelled room (press-kit
 *   "Casual Headshot"; profile1.jpeg, portrait-casual-900.jpg).
 * - studio: blazer, hands clasped, plain studio backdrop (press-kit
 *   "Professional Headshot"; portrait-studio-4x5.jpg, portrait-studio.jpg, the
 *   homepage hero's portrait-cutout-1200.webp, and the AWS Community Builder
 *   art, aws-community-builder-hero-4x3.webp).
 * - afghanistan: combat kit before snow-covered mountains (press-kit
 *   "Military Headshot"; afg.jpg, portrait-afghanistan-1x1.jpg).
 * - horseback: in uniform on horseback (portrait-horseback-4x5.jpg).
 * - reading: reading his book in an armchair (reading.jpeg).
 * - altivum-desk: laptop, pen and Altivum card on a dark desk (altivum.jpg).
 * - office: a stock-style open-plan office (foundation-hero-4x3.webp).
 */
export type Photograph = 'chair' | 'studio' | 'afghanistan' | 'horseback' | 'reading' | 'altivum-desk' | 'office';

export interface SiteImage {
  src: ResponsiveImageSource;
  /** What the picture shows, as it is shown (black and white unless `color`). */
  alt: string;
  /**
   * The photograph this file is cut from. Null only for artwork that shows no
   * photograph (the podcast's cover art).
   */
  photograph: Photograph | null;
  /**
   * Why this picture may show a photograph that leads another destination.
   * Only for artwork an issuer made from a photograph (a badge or programme
   * art), shown in the issuer's colours: the visitor reads it as the issuer's
   * artwork, not as another page's photograph.
   */
  exempt?: string;
  /** CSS object-position for cover crops, e.g. `50% 20%`. */
  position?: string;
  /**
   * The homepage work-index card (a 4:5 thumbnail, and the pointer preview):
   * its object-position, when the page's own `position` would crop the subject
   * out of that shape, or `contain` for artwork whose lettering a 4:5 crop
   * would cut (letterboxed on black).
   */
  card?: { position?: string; fit?: 'contain' };
  /** Keep the file's own colours (badges and certificates carry the issuer's brand). */
  color?: boolean;
}

/**
 * The primary picture of each destination, used both by the destination's page
 * and by its row in the homepage work index (src/components/home/WorkIndex.tsx),
 * so a page and its preview always agree. imagery.test.ts checks that no
 * photograph leads two destinations, that no other module imports a
 * photograph, and that every master is sharp at twice the width it is drawn at.
 *
 * Stock slots: the owner plans licensed stock photographs for /claude, and
 * possibly /foundation. They are not here yet. When one arrives, download it
 * (never hot-link: the CSP's img-src allowlists origins), save it under
 * src/assets, import it with ?responsive, replace the slot's entry, and record
 * the source URL and licence beside the import.
 */
export interface Imagery {
  /** The homepage hero: the cutout set into the red poster. */
  home: SiteImage;
  /** /about poster hero; the homepage "Personal Biography" row. */
  about: SiteImage;
  /**
   * /podcast poster hero, drawn in its 240px `artwork` window (the master is
   * 500px); the homepage "The Vector Podcast" row. The show's own cover art.
   */
  podcast: SiteImage;
  /** /podcast "the host" section. */
  podcastHost: SiteImage;
  /** The "Who is the Author?" portrait under every blog post. */
  blogAuthor: SiteImage;
  /** /beyond-the-assessment hero; the homepage "Beyond the Assessment" row. */
  book: SiteImage;
  /**
   * STOCK SLOT, empty until the licensed photograph arrives: /claude hero; the
   * homepage "Claude" row. Intended: hands on a keyboard in a dark room lit
   * only by a monitor showing a terminal or code editor, shallow depth of
   * field, no visible brand marks or logos; square or portrait, at least
   * 1600px wide (the hero draws it about 540px wide, so 2x needs 1080px).
   *
   * Every owner photograph already leads another page, and the Claude
   * certificate is featured further down the same page, so until then /claude
   * opens with its type-only hero and the work index shows the row's number.
   */
  claude: SiteImage | null;
  /** /aws hero; the homepage "Amazon Web Services" row. Badge art, in its own colours. */
  aws: SiteImage;
  /** /altivum poster hero; the homepage "Altivum Inc" row. */
  altivum: SiteImage;
  /**
   * POSSIBLE STOCK SLOT: /foundation hero; the homepage "The Altivum
   * Foundation" row. Today a generic office photograph whose source and
   * licence were never recorded, described as what it shows. If replaced,
   * intended: an adult student, seen from behind or three-quarter and not
   * identifiable, at a laptop with code open in a university computer lab or
   * library, natural side light; no uniforms, insignia or brand marks, so it
   * does not pass for a real scholarship recipient. Cut to 4:3 at least 1000px
   * tall (heroPhotos.test.ts).
   */
  foundation: SiteImage;
  /** /contact hero. */
  contact: SiteImage;
}

export const IMAGERY: Imagery = {
  home: {
    src: studioCutout,
    alt: 'Christian Perez',
    photograph: 'studio',
  },
  about: {
    src: chairPortrait,
    alt: 'Christian Perez seated in a leather armchair in a wood-panelled room, in a blazer over a black T-shirt',
    photograph: 'chair',
    position: '50% 25%',
  },
  podcast: {
    src: vectorPodcastCover,
    alt: 'The Vector Podcast cover art: the show name over a field of glowing network lines',
    photograph: null,
    card: { fit: 'contain' },
  },
  podcastHost: {
    src: horsebackPortrait,
    alt: 'Christian Perez on horseback in Army uniform and combat helmet',
    photograph: 'horseback',
  },
  blogAuthor: {
    src: afghanistanPortrait,
    alt: 'Christian Perez in a combat helmet, headset and sunglasses in Afghanistan',
    photograph: 'afghanistan',
  },
  book: {
    src: readingPhoto,
    alt: 'Christian Perez reading Beyond the Assessment',
    photograph: 'reading',
    position: '50% 22%',
  },
  claude: null,
  aws: {
    src: awsCommunityBuilder,
    alt: 'Christian Perez - AWS Community Builder',
    photograph: 'studio',
    exempt: 'AWS Community Builder programme art, made by AWS from the studio portrait and shown in its own colours',
    position: '14% 50%',
    card: { position: '85% 50%' },
    color: true,
  },
  altivum: {
    src: altivumDeskPhoto,
    alt: 'A hand on a laptop beside a pen and an Altivum business card on a dark desk',
    photograph: 'altivum-desk',
    position: '50% 70%',
  },
  foundation: {
    src: officePhoto,
    alt: 'People at computer monitors showing code in an open-plan office, two of them in conversation',
    photograph: 'office',
    position: '62% 50%',
  },
  contact: {
    src: studioPortrait,
    alt: 'Christian Perez in a blazer with his hands clasped, against a plain studio backdrop',
    photograph: 'studio',
    position: '50% 18%',
  },
};

/**
 * Pictures that support a page without leading it. They may show a photograph
 * that is another page's primary, ideally in a different cut.
 */
export const SUPPORTING_IMAGERY = {
  /** The homepage profile statement, beside "Read the biography" (/about leads with the same photograph). */
  homeProfile: {
    src: chairHomeCut,
    alt: 'Christian Perez seated in a leather chair, hands clasped, looking off to one side',
    photograph: 'chair',
  },
  /** /about chapter "Service". */
  aboutService: {
    src: afghanistanPhoto,
    alt: 'Christian Perez in combat kit in front of snow-covered mountains in Afghanistan',
    photograph: 'afghanistan',
    position: '50% 20%',
  },
  /** /about chapter "Why tech". */
  aboutWhyTech: {
    src: studioSquare,
    alt: 'Studio portrait of Christian Perez in a blazer, in black and white',
    photograph: 'studio',
    position: '50% 25%',
  },
  /** /altivum "founder journey": the founder's Special Forces years behind the company's first principle. */
  altivumFounder: {
    src: afghanistanPhoto,
    alt: 'Christian Perez in combat kit, holding a rifle, in front of snow-covered mountains in Afghanistan',
    photograph: 'afghanistan',
    position: '50% 30%',
  },
} satisfies Record<string, SiteImage>;

/**
 * `sizes` for a frame that fills PageHero's media column, when the master is
 * at least as tall, relative to its width, as the frame (so `object-cover`
 * draws it at the frame's width). The column is 0.8fr of a 1.2fr/0.8fr grid
 * (56px gap) in the 90rem page container (48px gutters from 64rem, 32px from
 * 40rem, 20px below), and the full container width below 48rem.
 */
export const PAGE_HERO_MEDIA_SIZES =
  '(min-width: 90rem) 515px, (min-width: 64rem) calc(40vw - 61px), (min-width: 48rem) calc(40vw - 48px), (min-width: 40rem) calc(100vw - 64px), calc(100vw - 40px)';
