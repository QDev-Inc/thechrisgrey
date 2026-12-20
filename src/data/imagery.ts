import type { ResponsiveImageSource } from '../components/ResponsiveImage';
import chairPortrait from '../assets/profile1.jpeg?responsive';
import studioPortrait from '../assets/portrait-studio-4x5.jpg?responsive';
import afghanistanPhoto from '../assets/afg.jpg?responsive';
import afghanistanPortrait from '../assets/portrait-afghanistan-1x1.jpg?responsive';
import horsebackPortrait from '../assets/portrait-horseback-4x5.jpg?responsive';
import readingPhoto from '../assets/reading.jpeg?responsive';
import altivumDeskPhoto from '../assets/altivum.jpg?responsive';
import officePhoto from '../assets/foundation-hero-4x3.webp?responsive';
import awsCommunityBuilder from '../assets/aws-community-builder-hero-4x3.webp?responsive';
import vectorPodcastCover from '../assets/vector-podcast-cover.jpg?responsive';

/**
 * The photographs the site has, by what was photographed rather than by file.
 * Several files can be cut from one photograph, and a visitor sees them as the
 * same picture, so the one-primary-per-photograph rule is checked against this
 * id, not the file name:
 *
 * - chair: seated in a leather armchair in a wood-panelled room (press-kit
 *   "Casual Headshot"; profile1.jpeg, and the homepage's portrait-casual-*.jpg).
 * - studio: blazer, hands clasped, plain studio backdrop (press-kit
 *   "Professional Headshot"; portrait-studio-4x5.jpg, the homepage hero's
 *   portrait-cutout-*.webp and the /aws Community Builder art).
 * - afghanistan: combat kit before snow-covered mountains (press-kit
 *   "Military Headshot"; afg.jpg, portrait-afghanistan-1x1.jpg).
 * - horseback: in uniform on horseback (horse-soldier.jpeg,
 *   portrait-horseback-4x5.jpg).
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
   * The photograph this file is cut from. Null for artwork, badges,
   * certificates and slides, which the uniqueness rule does not cover.
   */
  photograph: Photograph | null;
  /** CSS object-position for cover crops, e.g. `50% 20%`. */
  position?: string;
  /** Keep the file's own colours (badges and certificates carry the issuer's brand). */
  color?: boolean;
}

/**
 * The primary picture of each destination, used both by the destination's page
 * and by its row in the homepage work index, so a page and its preview always
 * agree and no photograph leads two pages. imagery.test.ts enforces that, and
 * that every master is sharp at twice the width it is drawn at.
 *
 * Stock slots: the owner plans licensed stock photographs for /claude, and
 * possibly /foundation. They are not here yet. When one arrives, download it
 * (never hot-link: the CSP's img-src allowlists origins), save it under
 * src/assets, import it with ?responsive, replace the slot's entry, and record
 * the source URL and licence beside the import.
 */
export interface Imagery {
  /** /about hero; the homepage "Personal Biography" row. */
  about: SiteImage;
  /** The homepage "The Vector Podcast" row: the show's own cover art. */
  podcast: SiteImage;
  /** /podcast "the host" section (the page's hero is the latest episode). */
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
  /** /altivum hero; the homepage "Altivum Inc" row. */
  altivum: SiteImage;
  /**
   * POSSIBLE STOCK SLOT: /foundation hero; the homepage "The Altivum
   * Foundation" row. Today a generic office photograph, described as what it
   * shows. If replaced, intended: an adult student, seen from behind or
   * three-quarter and not identifiable, at a laptop with code open in a
   * university computer lab or library, natural side light; no uniforms,
   * insignia or brand marks, so it does not pass for a real scholarship
   * recipient. Cut to 4:3 at least 1000px tall (heroPhotos.test.ts).
   */
  foundation: SiteImage;
  /** /contact hero. */
  contact: SiteImage;
}

export const IMAGERY: Imagery = {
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
    photograph: null,
    position: '14% 50%',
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
