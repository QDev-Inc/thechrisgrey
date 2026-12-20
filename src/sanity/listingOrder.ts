// The order of the /blog index, applied to the build-time listing and to every
// revalidated one alike, so the two can never disagree about which card leads.

interface Orderable {
  publishedAt: string;
  isFeatured?: boolean | null;
}

/** Milliseconds since the epoch; an unparseable date sorts last rather than poisoning the sort. */
const time = (iso: string): number => {
  const value = Date.parse(iso);
  return Number.isNaN(value) ? Number.NEGATIVE_INFINITY : value;
};

/**
 * Newest first, with one exception: the most recently published FEATURED post
 * takes the lead slot. Only one: ordering every featured post ahead of the
 * rest put two January essays above six months of newer writing. Any other
 * featured post keeps its place by date. Stable for equal dates, and the
 * input is not mutated.
 */
export function orderBlogListing<T extends Orderable>(posts: readonly T[]): T[] {
  // Compared, not subtracted: two unparseable dates would subtract to NaN.
  const byDate = [...posts].sort((a, b) => {
    const [ta, tb] = [time(a.publishedAt), time(b.publishedAt)];
    return ta === tb ? 0 : ta < tb ? 1 : -1;
  });
  const lead = byDate.find((post) => post.isFeatured === true);
  return lead ? [lead, ...byDate.filter((post) => post !== lead)] : byDate;
}
