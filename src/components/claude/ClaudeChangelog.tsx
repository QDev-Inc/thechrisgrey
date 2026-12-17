import changelog from '../../data/generatedClaudeChangelog.json';
import Icon from '../icons/Icon';
import { typography } from '../../utils/typography';
import { BUTTON_OUTLINE, BUTTON_QUIET } from '../page/PagePrimitives';
import { PAGE_CONTAINER } from '../page/pageContainer';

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
    <section className="band-inverse pt-14 md:pt-24" aria-labelledby="whats-new-in-claude">
      <div className={`${PAGE_CONTAINER} mb-10 grid items-end gap-6 md:mb-14 lg:grid-cols-12`}>
        <div className="lg:col-span-8">
          <p className="label-mono mb-5 flex items-center gap-3 text-accent">
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            Claude changelog
          </p>
          <h2
            id="whats-new-in-claude"
            className="type-display text-balance text-[clamp(2.5rem,1rem+6.4vw,7.5rem)] text-ink"
          >
            What's new in Claude?
          </h2>
        </div>
        <p className="max-w-[26em] text-muted lg:col-span-4" style={typography.bodyText}>
          The latest releases from Anthropic's public changelog for Claude.
        </p>
      </div>

      <ul className="list-none border-t border-ink/20">
        {visible.map((item) => (
          <li key={item.url} className="border-b border-ink/20">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative grid min-h-[56px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-4 touch-manipulation sm:px-8 md:grid-cols-[9rem_minmax(0,1fr)_auto] md:gap-x-6 md:py-5 lg:px-12"
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-y-100 group-focus-visible:scale-y-100"
              />
              <time
                dateTime={item.publishedAt}
                className="label-mono relative col-span-2 text-accent transition-colors duration-300 group-hover:text-on-accent group-focus-visible:text-on-accent md:col-span-1"
              >
                {DATE_FORMAT.format(new Date(item.publishedAt))}
              </time>
              <span
                className="relative text-ink transition-[color,transform] duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:translate-x-2 group-hover:text-on-accent group-focus-visible:text-on-accent"
                style={typography.cardTitleSmall}
              >
                {item.title}
              </span>
              <Icon
                name="north_east"
                className="relative text-xl text-ink transition-[color,transform] duration-500 group-hover:rotate-45 group-hover:text-on-accent group-focus-visible:text-on-accent"
              />
            </a>
          </li>
        ))}
      </ul>

      <div className={`${PAGE_CONTAINER} flex flex-wrap gap-2.5 py-10 md:py-14`}>
        <a href={changelog.changelogUrl} target="_blank" rel="noopener noreferrer" className={BUTTON_OUTLINE}>
          Full changelog <Icon name="north_east" />
        </a>
        <a href={changelog.feedUrl} target="_blank" rel="noopener noreferrer" className={BUTTON_QUIET}>
          RSS feed
        </a>
      </div>
    </section>
  );
};

export default ClaudeChangelog;
