import { memo, useState } from 'react';
import { typography } from '../../utils/typography';
import Icon from '../icons/Icon';

/**
 * CapabilityIntro — a collapsible "What Alti can do" rail rendered between the
 * Chat page header and the messages thread. Surfaces the agentic capabilities
 * the dedicated /chat surface unlocks (search, draft, render_ui, navigate,
 * remember) so visitors discover them without trial-and-error.
 *
 * Each capability tile is a button: clicking it PREFILLS the chat input via
 * the parent's handler — it does NOT auto-send. The visitor reads what they
 * are about to ask, edits if they want, then sends.
 *
 * Silver text here never goes below /80. On canvas, muted/80 is
 * about 5.4:1 but /70 is about 4.3:1 and /50 about 2.8:1 — under the 4.5:1 AA
 * floor these smallText sizes need. The tint is the whole cause; full-strength
 * silver is about 7.8:1.
 */

interface Capability {
  icon: string;
  title: string;
  description: string;
  example: string;
}

const CAPABILITIES: Capability[] = [
  {
    icon: 'podcasts',
    title: 'Search the podcast',
    description: 'Quoted passages with timestamps that deep-link into the YouTube moment.',
    example: 'What did guests say about AI in defense?',
  },
  {
    icon: 'menu_book',
    title: 'Search the blog',
    description: 'Find what Christian has written on a topic and read the best match.',
    example: 'What has he written about Strands agents?',
  },
  {
    icon: 'edit_note',
    title: 'Draft outreach for you',
    description: 'Speaking, podcast, consulting, collaboration — Alti drafts it; you review and send.',
    example: "I'd like to invite Christian on my podcast.",
  },
  {
    icon: 'auto_awesome_mosaic',
    title: 'Show visual answers',
    description:
      'Start with "gen-ui" and say what you want — a comparison, timeline, stat row, or link grid — and Alti renders it on demand.',
    example: 'Use gen-ui to compare his military and tech careers.',
  },
  {
    icon: 'explore',
    title: 'Navigate the site',
    description: 'Ask Alti to take you to the right page on thechrisgrey.com.',
    example: 'Take me to his book.',
  },
  {
    icon: 'bookmark_border',
    title: 'Remember you next time',
    description: "Share what you're working on; he will recall it on your next visit.",
    example: "I'm preparing for SFAS.",
  },
];

export interface CapabilityIntroProps {
  onUseExample: (query: string) => void;
  initiallyExpanded?: boolean;
}

const CapabilityIntro = memo(function CapabilityIntro({
  onUseExample,
  initiallyExpanded = false,
}: CapabilityIntroProps) {
  const [expanded, setExpanded] = useState(initiallyExpanded);

  return (
    <section aria-label="What Alti can do" className="border-b border-ink/15 lg:border-b-0">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-controls="capability-intro-content"
        className="flex min-h-12 w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors duration-200 hover:bg-surface focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 touch-manipulation sm:px-8 lg:pl-12 lg:pr-6"
      >
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Icon name="auto_awesome" className="text-accent text-base leading-none" aria-hidden="true" />
          <span className="label-mono text-ink">What Alti can do</span>
          <span className="label-mono text-muted hidden sm:inline">&middot; search, draft, navigate, remember</span>
        </span>
        <Icon
          name="expand_more"
          className={`text-ink leading-none transition-transform duration-300 ease-out ${expanded ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      <div
        id="capability-intro-content"
        className={`grid transition-[grid-template-rows] duration-300 ease-out ${
          expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
        aria-hidden={!expanded}
      >
        <div className="overflow-hidden">
          <div className="border-t border-ink/15">
            <p className="text-muted px-5 py-4 sm:px-8 lg:pl-12 lg:pr-6" style={typography.smallText}>
              Alti is more than a chat &mdash; he has tools. Try asking him to&hellip;
            </p>
            {/* Numbered hairline rows; each floods with the accent on hover. */}
            <div className="grid grid-cols-1 border-t border-ink/15 sm:grid-cols-2 lg:grid-cols-1">
              {CAPABILITIES.map((cap, index) => (
                <button
                  key={cap.title}
                  type="button"
                  onClick={() => onUseExample(cap.example)}
                  tabIndex={expanded ? 0 : -1}
                  className="group relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 border-b border-ink/15 px-5 py-4 text-left focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 touch-manipulation sm:px-8 sm:odd:border-r lg:pl-12 lg:pr-6 lg:odd:border-r-0"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-y-100"
                  />
                  <span
                    aria-hidden="true"
                    className="label-mono relative pt-1 text-accent transition-colors duration-300 group-hover:text-on-accent"
                  >
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="relative block min-w-0">
                    <span className="mb-1 flex items-center gap-2">
                      <span
                        className="text-ink transition-colors duration-300 group-hover:text-on-accent"
                        style={typography.cardTitleSmall}
                      >
                        {cap.title}
                      </span>
                      <Icon
                        name={cap.icon}
                        className="text-muted text-base leading-none transition-colors duration-300 group-hover:text-on-accent"
                        aria-hidden="true"
                      />
                    </span>
                    <span
                      className="text-muted mb-2 block transition-colors duration-300 group-hover:text-on-accent"
                      style={typography.smallText}
                    >
                      {cap.description}
                    </span>
                    <span className="font-serif flex items-start gap-1.5 text-[1.125rem] italic leading-snug text-accent transition-colors duration-300 group-hover:text-on-accent">
                      <Icon name="north_east" className="mt-1 shrink-0 text-xs leading-tight" aria-hidden="true" />
                      <span>&ldquo;{cap.example}&rdquo;</span>
                    </span>
                    {/* The card is named by what it shows, title first, so a
                        voice or vision agent's "click Search the blog" finds
                        it (WCAG 2.5.3); this says what pressing it does. */}
                    <span className="sr-only">, drops this example into your message</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="text-muted px-5 py-4 sm:px-8 lg:pl-12 lg:pr-6" style={typography.smallText}>
              Tap a card to drop it into your message. Results deep-link to the page, post, or moment &mdash; and you
              can ask Alti to forget you anytime.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
});

export default CapabilityIntro;
