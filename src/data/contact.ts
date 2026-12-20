import { SOCIAL_LINKS } from '../constants/links';

/**
 * The copy and options of the /contact page: the speaking-request fields, the
 * Speaking & Media panel and the direct channels. What a visitor can write
 * about is `CONTACT_INTENTS` (contactIntents.ts), shared with Alti's draft
 * card; the form's state and submit live in `useContactForm`.
 */

/** The "Audience size" options of a speaking request. */
export const AUDIENCE_SIZES = ['Under 50', '50-200', '200-500', '500+'] as const;

/** The "Event format" options of a speaking request. */
export const EVENT_FORMATS = ['Keynote', 'Panel discussion', 'Workshop', 'Podcast recording', 'Other'] as const;

/** Topics in the Speaking & Media panel. `icon` is a Material icon name (`<Icon>`). */
export const SPEAKING_TOPICS = [
  { icon: 'cloud', title: 'Cloud & AI Strategy', desc: 'Enterprise transformation and emerging tech' },
  { icon: 'military_tech', title: 'Veteran Transition', desc: 'Military to civilian career success' },
  { icon: 'rocket_launch', title: 'Entrepreneurship', desc: 'Building veteran-owned businesses' },
  { icon: 'psychology', title: 'Leadership', desc: 'Special Operations lessons for business' },
] as const;

/** The kinds of event Christian takes, listed under the speaking topics. */
export const EVENT_TYPES = [
  'Keynote presentations',
  'Panel discussions',
  'Podcast guest appearances',
  'Corporate workshops',
  'Media interviews',
  'Veteran organization events',
] as const;

/** The "Availability" list beside the direct channels. */
export const AVAILABILITY = [
  'Virtual consultations available',
  'Speaking engagements',
  'Podcast guest appearances',
  'Strategic consulting',
] as const;

/** One direct way to reach Christian: a Material icon, or a platform's own logo (`SocialIcon`). */
export type ContactChannel = {
  href: string;
  external?: boolean;
  title: string;
  detail: string;
} & ({ kind: 'icon'; icon: string } | { kind: 'svg'; platform: string });

export const CONTACT_CHANNELS: readonly ContactChannel[] = [
  { kind: 'icon', icon: 'phone', href: SOCIAL_LINKS.phone, title: 'Phone', detail: '(615) 219-9425' },
  {
    kind: 'icon',
    icon: 'email',
    href: SOCIAL_LINKS.altivumEmail,
    title: 'General Inquiries',
    detail: 'info@altivum.ai',
  },
  {
    kind: 'icon',
    icon: 'business_center',
    href: SOCIAL_LINKS.altivumLogicEmail,
    title: 'Altivum Logic Services',
    detail: 'logic@altivum.ai',
  },
  {
    kind: 'icon',
    icon: 'person',
    href: SOCIAL_LINKS.email,
    title: 'Direct Email',
    detail: 'christian.perez@altivum.ai',
  },
  {
    kind: 'svg',
    platform: 'linkedin',
    href: SOCIAL_LINKS.linkedin,
    external: true,
    title: 'LinkedIn',
    detail: 'Connect professionally',
  },
  {
    kind: 'svg',
    platform: 'github',
    href: SOCIAL_LINKS.github,
    external: true,
    title: 'GitHub',
    detail: 'View open-source projects',
  },
];
