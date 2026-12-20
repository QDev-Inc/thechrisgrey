// GROQ queries for fetching blog content from Sanity

// Shared projection fragments. The image projection was typed out verbatim four
// times and the category coalesce three times, so adding a card field meant
// editing several places and the listing card could silently drift from the
// relatedPosts card. Composing from constants keeps the exported values plain
// strings, so the `toContain` scans in queries.test.ts / schemas.test.ts still
// read them the same way.

// `metadata` is what lets an image render honestly. `dimensions.aspectRatio` is
// the asset's real shape — without it the body renderer forced every inline
// image into a hardcoded 4:3 box and `object-cover` cropped the overflow away.
// `lqip` is the base64 placeholder Sanity already computed and stores on the
// asset; reusing it removes one eager CDN round-trip per rendered image (a
// background-image is never lazy, so below-the-fold cards were fetching a
// placeholder they did not need yet).
const IMAGE_ASSET_PROJECTION = `asset->{ _id, url, metadata { lqip, dimensions } }`;

const IMAGE_PROJECTION = `image {
    "asset": ${IMAGE_ASSET_PROJECTION},
    alt
  }`;

const CATEGORY_PROJECTION = `"category": coalesce(category->title, category)`;

// Exactly the fields `isSanityPostPreview` requires, plus the cover image. Shared
// by the listing cards and the relatedPosts cards so neither can drop a field the
// guard demands without the other noticing. Card-specific extras (readingTime,
// isFeatured, tags, series, seriesOrder — used for listing sort and filters, not
// rendered on a related-post card) are appended per query rather than hoisted, so
// the related-posts payload stays minimal.
const POST_CARD_PROJECTION = `_id,
    title,
    slug,
    excerpt,
    ${CATEGORY_PROJECTION},
    publishedAt,
    ${IMAGE_PROJECTION}`;

// `perspective: 'published'` on the client (client.ts) is the primary draft
// exclusion. This path filter keeps the same guarantee in the query text, so a
// caller that forgets to pin the perspective — the build-time generators run
// their own clients — still cannot surface a `drafts.<id>` document. Sanity
// Studio creates one the moment anyone edits a published post.
const NOT_A_DRAFT = `!(_id in path("drafts.**"))`;

// A post dated in the future is scheduled, not published: it stays off every
// list, link and page until its date (the listing and its build-time seed, the
// post page itself, read-next, series navigation, Older/Newer, the homepage
// Latest band, the sitemap and the RSS feed). An undated post is not scheduled;
// the card guard and LINKABLE_POST, which need a date, drop it on their own.
// The same text is in scripts/generate-sitemap.js (BLOG_POSTS_FILTER) and the
// build-time copy of the listing query; queries.test.ts holds them together.
export const NOT_SCHEDULED = `!(defined(publishedAt) && publishedAt > now())`;

// Minutes to read, for every post: the author's own figure, else one computed
// from the body's plain text at about 5 characters a word and 220 words a
// minute, and never under a minute. Posts without the field used to show no
// "min read" at all, so the index read as inconsistent.
const READING_TIME_PROJECTION = `"readingTime": coalesce(readingTime, math::max([1, round(length(pt::text(body)) / 5 / 220)]))`;

// A post another page may send the reader to: routable, not a draft, and dated
// no later than now (NOT_SCHEDULED, plus a date the ordering below needs). The
// read-next and Older/Newer subqueries filter on it so a draft or a
// future-dated post never leaks into an article's links.
const LINKABLE_POST = `_type == "post"
      && defined(slug.current)
      && ${NOT_A_DRAFT}
      && publishedAt <= now()`;

// Same category as the enclosing post (`^`). Categories are references with a
// legacy plain-string form, so both sides compare by title.
const SAME_CATEGORY = `coalesce(category->title, category, "") == coalesce(^.category->title, ^.category, "")`;

// Blog listing. Posts only: the page derives its category chips from the posts
// themselves and its tag/series filters from URL params, so the top-level tag and
// series collections this query used to fetch were never read.
//
// Newest first. The page lifts the most recent featured post into the lead slot
// itself (orderBlogListing), so the rest stay strictly by date: ordering on
// `isFeatured desc` here put every featured post, January ones included, ahead
// of everything published since. scripts/generate-blog-previews.js runs this
// exact query at build time (its test asserts the two never drift).
export const BLOG_LISTING_QUERY = `{
  "posts": *[
    _type == "post"
    && defined(slug.current)
    && ${NOT_A_DRAFT}
    && ${NOT_SCHEDULED}
  ] | order(publishedAt desc) {
    ${POST_CARD_PROJECTION},
    ${READING_TIME_PROJECTION},
    isFeatured,
    "tags": tags[]->{ _id, title, slug },
    "series": series->{ _id, title, slug, description },
    seriesOrder
  }
}`;

// A hand-picked related post the page can show as a card: linkable (dated no
// later than now) and carrying the fields the page's card guard
// (isSanityPostPreview, src/sanity/guards.ts) requires. The curated list is
// filtered on it, and the automatic picks stand in whenever nothing passes, so
// one unusable pick can no longer leave an article with no read-next cards.
const CURATED_PICK = `defined(@->slug.current)
      && @->publishedAt <= now()
      && defined(@->title)
      && defined(@->excerpt)
      && defined(coalesce(@->category->title, @->category))`;

// What to read next when nobody curated relatedPosts: up to three posts, same
// category first, then the newest of the rest. Null when a usable curated pick
// exists, so the page (and the copy of the post embedded in its prerendered
// HTML) carries one list of cards, never two.
const AUTO_RELATED_PROJECTION = `select(
    count(relatedPosts[${CURATED_PICK}]) > 0 => null,
    (
      (*[${LINKABLE_POST} && _id != ^._id && ${SAME_CATEGORY}] | order(publishedAt desc))
      + (*[${LINKABLE_POST} && _id != ^._id && !(${SAME_CATEGORY})] | order(publishedAt desc))
    )[0...3] {
      ${POST_CARD_PROJECTION}
    }
  )`;

// The post's chronological neighbours, for posts outside a series: a series
// has its own previous and next parts (seriesPosts). Title and slug only.
const NEWER_POST_PROJECTION = `select(
    defined(series) => null,
    *[${LINKABLE_POST} && _id != ^._id && publishedAt > ^.publishedAt] | order(publishedAt asc)[0] {
      _id, title, slug
    }
  )`;

const OLDER_POST_PROJECTION = `select(
    defined(series) => null,
    *[${LINKABLE_POST} && _id != ^._id && publishedAt < ^.publishedAt] | order(publishedAt desc)[0] {
      _id, title, slug
    }
  )`;

// Fetch a single post by slug (for post detail view).
// `_updatedAt` is projected because BlogPost.tsx reads it for `article:modified_time`
// and the Article schema's `dateModified`. Without it both silently collapsed to
// publishedAt and contradicted the `<lastmod>` the sitemap generator emits for the
// same URL from the very same field.
export const POST_BY_SLUG_QUERY = `*[
  _type == "post"
  && slug.current == $slug
  && ${NOT_A_DRAFT}
  && ${NOT_SCHEDULED}
][0] {
  ${POST_CARD_PROJECTION},
  _updatedAt,
  ${READING_TIME_PROJECTION},
  isFeatured,
  pdfUrl,
  seoTitle,
  seoDescription,
  body[] {
    ...,
    _type == "image" => {
      ...,
      "asset": ${IMAGE_ASSET_PROJECTION}
    }
  },
  "tags": tags[]->{ _id, title, slug },
  "series": series->{ _id, title, slug, description },
  seriesOrder,
  "relatedPosts": relatedPosts[${CURATED_PICK}]->{
    ${POST_CARD_PROJECTION}
  },
  "autoRelated": ${AUTO_RELATED_PROJECTION},
  "newerPost": ${NEWER_POST_PROJECTION},
  "olderPost": ${OLDER_POST_PROJECTION},
  "seriesPosts": select(
    defined(series) => *[
      _type == "post"
      && series._ref == ^.series._ref
      && ${NOT_A_DRAFT}
      && ${NOT_SCHEDULED}
    ] | order(seriesOrder asc) {
      _id, title, slug, seriesOrder
    },
    null
  )
}`;

// Fetch all podcast guests
export const PODCAST_GUESTS_QUERY = `*[_type == "podcastGuest"] | order(order asc) {
  _id,
  name,
  role,
  branch,
  episodeUrl,
  ${IMAGE_PROJECTION},
  linkedinUrl,
  instagramUrl,
  websiteUrl,
  websiteLabel,
  order
}`;
