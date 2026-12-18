import { useMotionDisabled } from '../hooks/useReducedMotion';
import { PAGE_CONTAINER } from './page/pageContainer';

const ShimmerBlock = ({ className }: { className: string }) => (
  <div data-shimmer className={`bg-surface ${className}`} aria-hidden="true" />
);

/**
 * Loading placeholder for a single article.
 *
 * The layout deliberately mirrors BlogPost — the page container at pt-24, a
 * caption row and oversized title, the summary under a rule, a wide cover, then
 * the share rail beside a 42rem reading column — so the article does not
 * visibly jump when the fetch lands.
 *
 * The shimmer is applied from the root as a descendant variant so it can be
 * dropped in one place: `animate-pulse` is a Tailwind utility that the
 * reduced-motion block in index.css does not neutralise, so it is gated at the
 * component level the way the rest of the site gates motion.
 *
 * Deliberately no <SEO> here (BlogPost returns this branch early), which is why
 * the tab title lags during load: rendering <SEO> on a skeleton would hand the
 * build-time prerender crawl a __PRERENDER_READY__ signal for a page with no
 * article in it.
 */
const BlogPostArticleSkeleton = () => {
  const shimmer = useMotionDisabled() ? '' : '[&_[data-shimmer]]:animate-pulse';

  return (
    <div className={`min-h-screen bg-canvas ${shimmer}`} role="status" aria-label="Loading article">
      {/* Hero */}
      <section className="relative pt-24 md:pt-28">
        <div className={PAGE_CONTAINER}>
          {/* Breadcrumbs */}
          <ShimmerBlock className="h-4 w-56 mb-6" />

          {/* Back link */}
          <ShimmerBlock className="h-4 w-32 mb-10 md:mb-14" />

          {/* Category, date, reading time */}
          <div className="flex flex-wrap items-center gap-4 mb-6">
            <ShimmerBlock className="h-3 w-24" />
            <ShimmerBlock className="h-3 w-32" />
            <ShimmerBlock className="h-3 w-24" />
          </div>

          {/* Title */}
          <ShimmerBlock className="h-12 w-full mb-3 md:h-24" />
          <ShimmerBlock className="h-12 w-3/4 md:h-24" />

          <div className="mt-10 grid gap-8 border-t border-ink/20 pt-6 md:mt-14 lg:grid-cols-12">
            {/* Excerpt */}
            <div className="space-y-3 lg:col-span-7">
              <ShimmerBlock className="h-5 w-full" />
              <ShimmerBlock className="h-5 w-5/6" />
            </div>

            {/* Tags */}
            <div className="flex flex-wrap gap-2 lg:col-span-4 lg:col-start-9 lg:justify-end">
              <ShimmerBlock className="h-11 w-20" />
              <ShimmerBlock className="h-11 w-24" />
            </div>
          </div>

          {/* Cover */}
          <ShimmerBlock className="mt-12 aspect-video w-full md:mt-16 md:aspect-[21/9]" />
        </div>
      </section>

      {/* Share rail and article body */}
      <div className={`${PAGE_CONTAINER} grid gap-10 py-12 md:py-20 lg:grid-cols-12`}>
        <div className="flex gap-2 lg:col-span-3 lg:flex-col">
          <ShimmerBlock className="h-11 w-32" />
          <ShimmerBlock className="h-11 w-11" />
          <ShimmerBlock className="h-11 w-11" />
        </div>
        <div className="max-w-[42rem] space-y-4 lg:col-span-9">
          <ShimmerBlock className="h-4 w-full" />
          <ShimmerBlock className="h-4 w-full" />
          <ShimmerBlock className="h-4 w-5/6" />
          <ShimmerBlock className="h-4 w-full" />
          <ShimmerBlock className="h-4 w-4/5" />
          <ShimmerBlock className="h-4 w-full" />
          <ShimmerBlock className="h-4 w-3/4" />
          <ShimmerBlock className="h-4 w-full" />
        </div>
      </div>
    </div>
  );
};

export default BlogPostArticleSkeleton;
