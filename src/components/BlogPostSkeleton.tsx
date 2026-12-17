const shimmer = 'animate-shimmer bg-linear-to-r from-surface via-raised to-surface bg-size-[400%_100%]';

/**
 * Loading placeholder for one row of the blog index: number, caption, two title
 * lines, two excerpt lines, cover and tags, on the same column tracks as
 * BlogPostCard so the list does not shift when the posts arrive.
 */
const BlogPostSkeleton = () => (
  <article
    aria-hidden="true"
    className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 border-b border-ink/20 px-5 py-6 sm:px-8 md:grid-cols-[3.5rem_9.5rem_minmax(0,1fr)_10rem] md:gap-x-8 md:py-8 lg:px-12 xl:grid-cols-[3.5rem_11rem_minmax(0,1fr)_13rem]"
  >
    <div className={`h-3 w-5 ${shimmer}`} />
    <div className="flex gap-3 max-md:mb-3 md:flex-col md:gap-2">
      <div className={`h-3 w-20 ${shimmer}`} />
      <div className={`h-3 w-24 ${shimmer}`} />
      <div className={`h-3 w-16 max-md:hidden ${shimmer}`} />
    </div>
    <div className="space-y-3 max-md:col-start-2">
      <div className={`h-8 w-full md:h-10 ${shimmer}`} />
      <div className={`h-8 w-3/4 md:h-10 ${shimmer}`} />
      <div className={`h-4 w-full max-md:hidden ${shimmer}`} />
      <div className={`h-4 w-2/3 max-md:hidden ${shimmer}`} />
      <div className="flex gap-2 pt-2 max-md:hidden">
        <div className={`h-9 w-20 ${shimmer}`} />
        <div className={`h-9 w-24 ${shimmer}`} />
      </div>
    </div>
    <div className={`aspect-video self-start max-md:hidden ${shimmer}`} />
  </article>
);

export default BlogPostSkeleton;
