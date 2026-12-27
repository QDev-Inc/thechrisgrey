/**
 * Centralized social media and external link definitions
 * Use these constants throughout the app to ensure consistency and easy updates
 */

export const SOCIAL_LINKS = {
  // Personal Social Media
  linkedin: 'https://www.linkedin.com/in/thechrisgrey/',
  twitter: 'https://x.com/thechrisgrey',
  instagram: 'https://www.instagram.com/thechrisgrey/',
  github: 'https://github.com/AltivumInc-Admin',
  facebook: 'https://www.facebook.com/thechrisgrey',
  substack: 'https://substack.com/@thechrisgrey',
  linktree: 'https://linktr.ee/thechrisgrey',
  devto: 'https://dev.to/thechrisgrey',
  asu: 'https://search.asu.edu/profile/3714457',
  awsBuilder: 'https://builder.aws.com/profile',
  /** The one address the site publishes. It forwards to Christian's inbox (Cloudflare Email Routing). */
  email: 'mailto:contact@thechrisgrey.com',
  phone: 'tel:+16152199425',

  // Company Social Media
  altivumLinkedIn: 'https://www.linkedin.com/company/altivuminc',
  altivumTwitter: 'https://x.com/AltivumAI',
  altivumFacebook: 'https://www.facebook.com/profile.php?id=61576915349985',
  altivumYouTube: 'https://www.youtube.com/@AltivumPress',

  // Websites
  qdev: 'https://quantumdev.io',
  // VetROI and Elo are moving off the Altivum domain, which the site otherwise never
  // links (scripts/altivum-links.test.mjs). These two lines are the only copies
  // of their addresses: change them here when the products have moved.
  vetroi: 'https://vetroi.altivum.ai',
  elo: 'https://elo.altivum.ai',

  // Public Claude profile: the artifacts Christian publishes with Claude.
  claudeProfile: 'https://claude.ai/u/christianperez',

  // External
  amazonBook: 'https://a.co/d/iC9TEDW',

  // Podcast Platforms
  podcastRSS: 'https://api.riverside.fm/hosting/heA0qRHh.rss',
  podcastSpotify: 'https://open.spotify.com/show/4JtDt7M9b6J2HRvQxzX1CX',
  podcastApple: 'https://podcasts.apple.com/us/podcast/the-vector-podcast/id1820813071',
} as const;

export type SocialLinkKey = keyof typeof SOCIAL_LINKS;

/**
 * The profiles the site footer's Connect column lists, in order, as keys into
 * SOCIAL_LINKS so a changed URL reaches the footer too. LinkedIn and Instagram
 * are the two the homepage shows; YouTube is the channel /links lists.
 */
export const FOOTER_SOCIALS: readonly { readonly label: string; readonly key: SocialLinkKey }[] = [
  { label: 'LinkedIn', key: 'linkedin' },
  { label: 'Instagram', key: 'instagram' },
  { label: 'YouTube', key: 'altivumYouTube' },
  { label: 'GitHub', key: 'github' },
  { label: 'X (Twitter)', key: 'twitter' },
];
