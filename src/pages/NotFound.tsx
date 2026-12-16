import ViewTransitionLink from '../components/ViewTransitionLink';
import { SEO } from '../components/SEO';
import { typography } from '../utils/typography';

const NotFound = () => {
  return (
    <div className="min-h-screen pt-20 flex items-center justify-center bg-canvas">
      <SEO
        title="Page Not Found"
        description="The page you're looking for doesn't exist."
        url="https://thechrisgrey.com/404"
        noindex={true}
      />

      <div className="max-w-2xl mx-auto px-6 text-center">
        {/* 404 Number */}
        <div className="mb-8">
          <span
            aria-hidden="true"
            className="text-accent opacity-20"
            style={{
              fontSize: 'clamp(120px, 25vw, 200px)',
              fontWeight: 200,
              lineHeight: 1,
              fontFamily: typography.heroHeader.fontFamily,
            }}
          >
            404
          </span>
        </div>

        {/* Message */}
        <h1 className="text-ink mb-4" style={typography.sectionHeader}>
          Page Not Found
        </h1>
        <p className="text-muted mb-12" style={typography.bodyText}>
          Looks like this page went off the grid. Let's get you back on track.
        </p>

        {/* Navigation Links */}
        <div className="flex flex-wrap justify-center gap-4 mb-12">
          <ViewTransitionLink
            to="/"
            className="inline-flex items-center justify-center min-h-[48px] px-6 py-3 bg-accent text-canvas font-medium rounded-lg hover:bg-accent/90 hover:shadow-[0_0_20px_color-mix(in_oklab,var(--color-accent)_30%,transparent)] active:scale-[0.98] transition-all duration-300 touch-manipulation"
            style={typography.bodyText}
          >
            Go Home
          </ViewTransitionLink>
          <ViewTransitionLink
            to="/blog"
            className="inline-flex items-center justify-center min-h-[48px] px-6 py-3 border border-accent text-accent rounded-lg hover:bg-accent/10 active:scale-[0.98] transition-all duration-300 touch-manipulation"
            style={typography.bodyText}
          >
            Read the Blog
          </ViewTransitionLink>
          <ViewTransitionLink
            to="/contact"
            className="inline-flex items-center justify-center min-h-[48px] px-6 py-3 border border-ink/20 text-ink rounded-lg hover:bg-ink/5 active:scale-[0.98] transition-all duration-300 touch-manipulation"
            style={typography.bodyText}
          >
            Get in Touch
          </ViewTransitionLink>
        </div>

        {/* Quick Links */}
        <div className="pt-8 border-t border-ink/10">
          <p className="text-muted mb-4" style={typography.smallText}>
            Or check out these pages:
          </p>
          <div className="flex flex-wrap justify-center gap-x-6">
            <ViewTransitionLink
              to="/about"
              className="inline-flex items-center min-h-[44px] px-2 text-muted hover:text-accent transition-colors touch-manipulation"
              style={typography.smallText}
            >
              About
            </ViewTransitionLink>
            <ViewTransitionLink
              to="/altivum"
              className="inline-flex items-center min-h-[44px] px-2 text-muted hover:text-accent transition-colors touch-manipulation"
              style={typography.smallText}
            >
              Altivum Inc.
            </ViewTransitionLink>
            <ViewTransitionLink
              to="/podcast"
              className="inline-flex items-center min-h-[44px] px-2 text-muted hover:text-accent transition-colors touch-manipulation"
              style={typography.smallText}
            >
              Podcast
            </ViewTransitionLink>
            <ViewTransitionLink
              to="/beyond-the-assessment"
              className="inline-flex items-center min-h-[44px] px-2 text-muted hover:text-accent transition-colors touch-manipulation"
              style={typography.smallText}
            >
              Book
            </ViewTransitionLink>
            <ViewTransitionLink
              to="/chat"
              className="inline-flex items-center min-h-[44px] px-2 text-muted hover:text-accent transition-colors touch-manipulation"
              style={typography.smallText}
            >
              AI Chat
            </ViewTransitionLink>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
