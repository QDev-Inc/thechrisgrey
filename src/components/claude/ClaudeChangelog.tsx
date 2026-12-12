import changelog from '../../data/generatedClaudeChangelog.json';
import QuestionHeading from '../aeo/QuestionHeading';
import Icon from '../icons/Icon';
import { typography } from '../../utils/typography';

interface ChangelogItem {
  title: string;
  url: string;
  publishedAt: string;
}

interface ClaudeChangelogProps {
  /** Override the generated entries (tests). */
  items?: ChangelogItem[];
  /** How many entries to show. The data file holds a few more. */
  limit?: number;
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Only render links the generator could have produced; anything else is dropped. */
const isChangelogUrl = (url: string) => url.startsWith('https://claude.com/changelog/');

/**
 * The newest entries from Anthropic's public Claude changelog.
 *
 * The entries come from src/data/generatedClaudeChangelog.json, written at
 * build time by scripts/generate-claude-changelog.js (the feed cannot be read
 * from the browser). The list is therefore as fresh as the last deploy; the
 * links below always lead to the live changelog and feed.
 */
const ClaudeChangelog = ({ items = changelog.items, limit = 6 }: ClaudeChangelogProps) => {
  const visible = items.filter((item) => isChangelogUrl(item.url)).slice(0, limit);
  if (visible.length === 0) return null;

  return (
    <section className="py-14 md:py-24 bg-altivum-navy/10" aria-labelledby="whats-new-in-claude">
      <div className="max-w-4xl mx-auto px-6 lg:px-8">
        <div className="mb-10">
          <div className="inline-block px-4 py-1 bg-altivum-gold/10 border border-altivum-gold/20 rounded-full mb-6">
            <span className="text-altivum-gold text-xs uppercase tracking-widest font-medium">Claude changelog</span>
          </div>
          <QuestionHeading as="h2" id="whats-new-in-claude" className="mb-4">
            What's new in Claude?
          </QuestionHeading>
          <p className="text-altivum-silver max-w-2xl" style={typography.bodyText}>
            The latest releases from Anthropic's public changelog for Claude.
          </p>
        </div>

        <ul className="list-none divide-y divide-white/10 border-y border-white/10">
          {visible.map((item) => (
            <li key={item.url}>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-[56px] flex-col gap-1 py-4 touch-manipulation sm:flex-row sm:items-baseline sm:gap-6"
              >
                <time
                  dateTime={item.publishedAt}
                  className="shrink-0 text-xs font-medium uppercase tracking-wider text-altivum-gold sm:w-28"
                >
                  {DATE_FORMAT.format(new Date(item.publishedAt))}
                </time>
                <span className="flex-1 text-white group-hover:text-altivum-gold transition-colors">{item.title}</span>
                <Icon
                  name="north_east"
                  className="hidden shrink-0 text-base text-altivum-silver group-hover:text-altivum-gold group-hover:translate-x-0.5 transition sm:inline-block"
                />
              </a>
            </li>
          ))}
        </ul>

        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href={changelog.changelogUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center gap-2.5 rounded-lg border border-altivum-gold/60 px-5 text-sm font-medium text-altivum-gold transition-colors hover:bg-altivum-gold hover:text-altivum-dark active:scale-[0.98] touch-manipulation"
          >
            Full changelog <Icon name="north_east" />
          </a>
          <a
            href={changelog.feedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center gap-2.5 rounded-lg border border-white/15 px-5 text-sm font-medium text-altivum-silver transition-colors hover:border-altivum-gold/50 hover:text-white active:scale-[0.98] touch-manipulation"
          >
            RSS feed
          </a>
        </div>
      </div>
    </section>
  );
};

export default ClaudeChangelog;
