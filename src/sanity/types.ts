// TypeScript types for Sanity content

export interface SanityImageDimensions {
  width: number;
  height: number;
  /** width / height, as Sanity computed it at upload time. */
  aspectRatio: number;
}

/**
 * Asset metadata Sanity precomputes and stores alongside every image. Optional
 * because un-dereferenced sources (a bookReference cover arrives as
 * `{ asset: { _ref } }`) carry none.
 */
export interface SanityImageAssetMetadata {
  /** Inline `data:image/...;base64,` placeholder, ~800 bytes. */
  lqip?: string;
  dimensions?: SanityImageDimensions;
}

export interface SanityImage {
  asset: {
    _id: string;
    url: string;
    metadata?: SanityImageAssetMetadata;
  };
  alt?: string;
  caption?: string;
}

export interface SanityTag {
  _id: string;
  title: string;
  slug: { current: string };
}

export interface SanitySeries {
  _id: string;
  title: string;
  slug: { current: string };
  description?: string;
  image?: SanityImage;
}

export interface SanityPost {
  _id: string;
  _updatedAt?: string;
  title: string;
  slug: { current: string };
  excerpt: string;
  category: string;
  publishedAt: string;
  readingTime?: number;
  isFeatured?: boolean;
  pdfUrl?: string;
  seoTitle?: string;
  seoDescription?: string;
  image?: SanityImage;
  body?: SanityBlock[];
  tags?: SanityTag[];
  series?: SanitySeries;
  seriesOrder?: number;
  /** Hand-picked in Studio. A reference to a deleted post arrives as null. */
  relatedPosts?: (SanityPostPreview | null)[] | null;
  /** Read-next fallback when nothing was hand-picked: same category, then newest. */
  autoRelated?: SanityPostPreview[] | null;
  /** Chronological neighbours; null for a post in a series, or at either end. */
  newerPost?: SanityPostLink | null;
  olderPost?: SanityPostLink | null;
  seriesPosts?: SanitySeriesPost[];
}

/** Another post, by title, for the Older/Newer links under an article. */
export interface SanityPostLink {
  _id: string;
  title: string;
  slug: { current: string };
}

export interface SanitySeriesPost {
  _id: string;
  title: string;
  slug: { current: string };
  seriesOrder?: number;
}

/**
 * Result of BLOG_LISTING_QUERY. Posts only — the listing page derives its
 * category chips from the posts themselves and its tag/series filters from URL
 * params, so the top-level tag/series collections this used to declare were a
 * contract nothing read.
 */
export interface BlogListingResult {
  posts: SanityPostPreview[];
}

export interface SanityPostPreview {
  _id: string;
  title: string;
  slug: { current: string };
  excerpt: string;
  category: string;
  publishedAt: string;
  readingTime?: number;
  isFeatured?: boolean;
  image?: SanityImage;
  tags?: SanityTag[];
  series?: SanitySeries;
  seriesOrder?: number;
}

// Portable Text block types
export interface SanityBlock {
  _type: string;
  _key: string;
  [key: string]: unknown;
}

/** What the Studio's code input stores: the source and its language in a nested `code` object. */
interface NestedCode {
  _type: 'code';
  language?: string;
  filename?: string;
  code: string;
  highlightedLines?: number[];
}

/**
 * A code block in a post body. The dataset holds two shapes: the Studio's,
 * with the source nested (`code.code`, `code.language`), and a flat one written
 * by an import, with the source and language on the block itself (`code` is the
 * string). Read either through `codeBlockSource` (PortableTextComponents.tsx),
 * never field by field.
 */
export interface CodeBlock {
  _type: 'codeBlock';
  _key: string;
  filename?: string;
  language?: string;
  code?: NestedCode | string;
}

/** A code block's source, whichever shape stored it. */
export interface CodeBlockSource {
  code: string;
  language?: string;
  filename?: string;
}

export interface Callout {
  _type: 'callout';
  _key: string;
  type: 'note' | 'tip' | 'warning' | 'important';
  text: string;
}

export interface YouTube {
  _type: 'youtube';
  _key: string;
  url: string;
  caption?: string;
}

export interface Divider {
  _type: 'divider';
  _key: string;
  style?: 'line' | 'dots' | 'space';
}

export interface PullQuote {
  _type: 'pullQuote';
  _key: string;
  quote: string;
  attribution?: string;
}

export interface BookReference {
  _type: 'bookReference';
  _key: string;
  title: string;
  author: string;
  cover?: SanityImage;
  description?: string;
  link?: string;
}

export interface PodcastGuest {
  _id: string;
  name: string;
  role: string;
  branch?: 'army' | 'navy' | 'marines' | 'air-force' | 'space-force' | 'coast-guard';
  episodeUrl?: string;
  image?: SanityImage;
  linkedinUrl?: string;
  instagramUrl?: string;
  websiteUrl?: string;
  websiteLabel?: string;
  order: number;
}
