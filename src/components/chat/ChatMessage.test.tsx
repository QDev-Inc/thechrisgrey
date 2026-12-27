import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render as renderBare, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { ReactElement } from 'react';
import ChatMessage from './ChatMessage';
import { SOCIAL_LINKS } from '../../constants/links';
import type { DraftAction } from '../../utils/chatEvents';
import type { UiBlock } from '../../utils/uiBlocks';

// Icons render as inline SVG via <Icon>, which exposes the glyph name on a
// `data-material-icon` attribute (no text node). This helper queries by that
// attribute so tests can assert which icon is shown.
const iconByName = (name: string): Element | null => document.querySelector(`[data-material-icon="${name}"]`);

// Names in an answer can link to pages of this site, so every render has a router.
const render = (ui: ReactElement) => renderBare(ui, { wrapper: MemoryRouter });

function Where() {
  return <output data-testid="path">{useLocation().pathname}</output>;
}

describe('ChatMessage', () => {
  describe('user messages', () => {
    it('should render user message content', () => {
      render(<ChatMessage role="user" content="Hello there" />);
      expect(screen.getByText('Hello there')).toBeInTheDocument();
    });

    it('should render with right-aligned container (justify-end)', () => {
      const { container } = render(<ChatMessage role="user" content="User message" />);
      const outerDiv = container.firstElementChild;
      expect(outerDiv?.className).toContain('justify-end');
    });

    it('should render with white text class', () => {
      render(<ChatMessage role="user" content="User text" />);
      const textElement = screen.getByText('User text');
      expect(textElement.className).toContain('text-ink');
    });

    it('should render with white border for user messages', () => {
      const { container } = render(<ChatMessage role="user" content="User message" />);
      const messageDiv = container.querySelector('[class*="border-ink"]');
      expect(messageDiv).not.toBeNull();
    });

    it('should NOT auto-link keywords in user messages', () => {
      render(<ChatMessage role="user" content="I want to learn about Altivum" />);
      const links = screen.queryAllByRole('link');
      expect(links).toHaveLength(0);
      expect(screen.getByText('I want to learn about Altivum')).toBeInTheDocument();
    });
  });

  describe('assistant messages', () => {
    it('should render assistant message content', () => {
      render(<ChatMessage role="assistant" content="Hi, I can help!" />);
      expect(screen.getByText('Hi, I can help!')).toBeInTheDocument();
    });

    it('should render with left-aligned container (justify-start)', () => {
      const { container } = render(<ChatMessage role="assistant" content="Assistant message" />);
      const outerDiv = container.firstElementChild;
      expect(outerDiv?.className).toContain('justify-start');
    });

    it('should set the answer in ink, not the accent colour', () => {
      // A multi-sentence answer in the accent colour is hard to read in either
      // theme; the accent rule on the bubble (next test) marks SMEE's side.
      render(<ChatMessage role="assistant" content="Assistant text" />);
      const textElement = screen.getByText('Assistant text');
      expect(textElement.className).toContain('text-ink');
      expect(textElement.className).not.toContain('text-accent');
    });

    it('should render with an accent rule for assistant messages', () => {
      const { container } = render(<ChatMessage role="assistant" content="Assistant message" />);
      const messageDiv = container.querySelector('[class*="border-accent"]');
      expect(messageDiv).not.toBeNull();
    });
  });

  describe('auto-linking in assistant messages', () => {
    it('should auto-link "Altivum" keyword', () => {
      render(<ChatMessage role="assistant" content="Learn more about Altivum today." />);
      const link = screen.getByRole('link', { name: 'Altivum' });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', '/altivum');
    });

    it('should auto-link "Altivum Inc" before "Altivum"', () => {
      render(<ChatMessage role="assistant" content="He founded Altivum Inc in 2024." />);
      const link = screen.getByRole('link', { name: 'Altivum Inc' });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', '/altivum');
    });

    it('should auto-link "Beyond the Assessment"', () => {
      render(<ChatMessage role="assistant" content="His book Beyond the Assessment is available now." />);
      const link = screen.getByRole('link', { name: 'Beyond the Assessment' });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', '/beyond-the-assessment');
    });

    it('should auto-link "The Vector Podcast"', () => {
      render(<ChatMessage role="assistant" content="Check out The Vector Podcast for more." />);
      const link = screen.getByRole('link', {
        name: 'The Vector Podcast',
      });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', 'https://www.youtube.com/@thevectorpodcast');
    });

    it('should auto-link "VetROI"', () => {
      render(<ChatMessage role="assistant" content="The VetROI platform helps veterans." />);
      const link = screen.getByRole('link', { name: 'VetROI' });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', SOCIAL_LINKS.vetroi);
    });

    it('should auto-link multiple keywords in one message', () => {
      render(<ChatMessage role="assistant" content="He founded Altivum and hosts The Vector Podcast." />);
      const links = screen.getAllByRole('link');
      expect(links.length).toBeGreaterThanOrEqual(2);
    });

    it('takes the visitor to a page of this site in the same tab, and says so to the panel', () => {
      const onDraftNavigate = vi.fn();
      render(
        <>
          <ChatMessage role="assistant" content="Visit Altivum for details." onDraftNavigate={onDraftNavigate} />
          <Where />
        </>,
      );
      const link = screen.getByRole('link', { name: 'Altivum' });
      expect(link).not.toHaveAttribute('target');
      fireEvent.click(link);
      expect(screen.getByTestId('path')).toHaveTextContent('/altivum');
      expect(onDraftNavigate).toHaveBeenCalledTimes(1);
    });

    it('leaves the panel alone when the page is opened in a new tab', () => {
      const onDraftNavigate = vi.fn();
      render(<ChatMessage role="assistant" content="Visit Altivum." onDraftNavigate={onDraftNavigate} />);
      fireEvent.click(screen.getByRole('link', { name: 'Altivum' }), { ctrlKey: true });
      expect(onDraftNavigate).not.toHaveBeenCalled();
    });

    it('should open links to other sites in a new tab', () => {
      render(<ChatMessage role="assistant" content="Try VetROI for details." />);
      const link = screen.getByRole('link', { name: 'VetROI' });
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('should not create links when no keywords are present', () => {
      render(<ChatMessage role="assistant" content="This is a generic response without any special keywords." />);
      const links = screen.queryAllByRole('link');
      expect(links).toHaveLength(0);
    });
  });

  describe('word-boundary linking', () => {
    it.each([
      'It is at altivum.ai today.',
      'It is at vetroi.altivum.ai today.',
      'It is at https://altivum.ai/bta today.',
      'It is at altivumfoundation.org today.',
      'It is at linkedin.com/company/altivuminc today.',
      'It is at someone@altivum.example today.',
    ])('links no name inside an address: %s', (content) => {
      render(<ChatMessage role="assistant" content={content} />);
      expect(screen.queryAllByRole('link')).toHaveLength(0);
      expect(screen.getByText(content)).toBeInTheDocument();
    });

    it('keeps every word of an answer that links several names, one of them beside punctuation', () => {
      const content = "Altivum's VetROI™ and Elo (both by Altivum Inc.) came after Beyond the Assessment.";
      const { container } = render(<ChatMessage role="assistant" content={content} />);
      expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
        'Altivum',
        'VetROI',
        'Elo',
        'Altivum Inc',
        'Beyond the Assessment',
      ]);
      expect(container.querySelector('p')).toHaveTextContent(content);
    });

    it('falls back to the shorter name when the longer one runs on', () => {
      render(<ChatMessage role="assistant" content="Altivum Incorporated was the first name." />);
      expect(screen.getByRole('link').textContent).toBe('Altivum');
    });

    it('does NOT link "Elo" inside the word "developed"', () => {
      render(<ChatMessage role="assistant" content="Christian developed several products." />);
      expect(screen.queryAllByRole('link')).toHaveLength(0);
      expect(screen.getByText('Christian developed several products.')).toBeInTheDocument();
    });

    it('does NOT link "elo" inside the word "below"', () => {
      render(<ChatMessage role="assistant" content="See the links below for more." />);
      expect(screen.queryAllByRole('link')).toHaveLength(0);
    });

    it('still links a standalone "Elo" to the product', () => {
      render(<ChatMessage role="assistant" content="Try Elo for AI-assisted learning." />);
      const link = screen.getByRole('link', { name: 'Elo' });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', SOCIAL_LINKS.elo);
    });

    it('is case-sensitive for "Elo" — lowercase "elo." standalone does not link', () => {
      render(<ChatMessage role="assistant" content="The word elo. should not be a link." />);
      expect(screen.queryAllByRole('link')).toHaveLength(0);
    });
  });

  describe('copy to clipboard', () => {
    beforeEach(() => {
      // jsdom does not implement navigator.clipboard; install a spy.
      // (userEvent.setup() would install its own stub, so these tests use fireEvent.)
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: vi.fn().mockResolvedValue(undefined) },
        configurable: true,
        writable: true,
      });
    });

    afterEach(() => {
      // Some tests install fake timers; always restore so they don't leak.
      vi.useRealTimers();
      Reflect.deleteProperty(navigator, 'clipboard');
    });

    it('shows a copy button on a completed assistant message', () => {
      render(<ChatMessage role="assistant" content="Here is my answer." />);
      expect(screen.getByRole('button', { name: /copy message/i })).toBeInTheDocument();
    });

    it('reveals the copy button on hover/focus (hidden at rest) but keeps it in the a11y tree', () => {
      render(<ChatMessage role="assistant" content="Hover to reveal me." />);
      const btn = screen.getByRole('button', { name: /copy message/i });
      // Still present for keyboard + assistive tech regardless of hover — opacity
      // hides it visually without removing it from the accessibility tree or layout.
      expect(btn).toBeInTheDocument();
      // Hidden at rest; revealed on group hover, keyboard focus-within, and on
      // touch (no-hover) devices where hover can never fire.
      expect(btn.className).toContain('opacity-0');
      expect(btn.className).toContain('group-hover:opacity-100');
      expect(btn.className).toContain('group-focus-within:opacity-100');
      expect(btn.className).toContain('[@media(hover:none)]:opacity-100');
    });

    it('copies the raw message text (not the link-processed markup) to the clipboard', () => {
      render(<ChatMessage role="assistant" content="Learn about Altivum here." />);
      fireEvent.click(screen.getByRole('button', { name: /copy message/i }));
      expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Learn about Altivum here.');
    });

    it('reflects a copied state (icon + polite live-region announcement) after a successful copy', async () => {
      render(<ChatMessage role="assistant" content="Copied content." />);
      // The button's accessible name stays static — feedback comes from the icon
      // swap (visual) and the aria-live status region (screen readers).
      fireEvent.click(screen.getByRole('button', { name: /copy message/i }));
      await waitFor(() => expect(iconByName('check')).toBeInTheDocument());
      expect(screen.getByText('Message copied to clipboard')).toBeInTheDocument();
      // While showing the result, the button stays visible even without hover.
      expect(screen.getByRole('button', { name: /copy message/i }).className).toContain('opacity-100');
    });

    it('reverts to the idle copy affordance after the 1800ms window', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      render(<ChatMessage role="assistant" content="Copied content." />);
      fireEvent.click(screen.getByRole('button', { name: /copy message/i }));
      await waitFor(() => expect(iconByName('check')).toBeInTheDocument());

      act(() => {
        vi.advanceTimersByTime(1800);
      });

      await waitFor(() => expect(iconByName('content_copy')).toBeInTheDocument());
      expect(iconByName('check')).not.toBeInTheDocument();
      // Live region cleared so it won't re-announce stale status.
      expect(screen.queryByText('Message copied to clipboard')).not.toBeInTheDocument();
    });

    it('does NOT show a copy button on user messages', () => {
      render(<ChatMessage role="user" content="My question" />);
      expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
    });

    it('does NOT show a copy button while the assistant message is streaming', () => {
      render(<ChatMessage role="assistant" content="Partial answer" isStreaming />);
      expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
    });

    it('does NOT show a copy button on an empty (tool-only) assistant message', () => {
      render(<ChatMessage role="assistant" content="" toolActivity={[{ tool: 'navigate_to', status: 'complete' }]} />);
      expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
    });

    it('does NOT show a copy button when content is only whitespace', () => {
      // The gate uses content.trim().length > 0 — a visually-empty bubble must
      // not get a copy affordance. (Spaces and newline-only both count as empty.)
      const { rerender } = render(<ChatMessage role="assistant" content="   " />);
      expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
      rerender(<ChatMessage role="assistant" content={'\n\n'} />);
      expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
    });

    it('draws a verification notice with the email and /llms.txt as links', () => {
      render(
        <ChatMessage role="assistant" content="We could not verify this browser." isSystem notice="verification" />,
      );
      const notice = document.querySelector('[data-error="verification"]')!;
      expect(notice).toHaveTextContent('We could not verify this browser, so your question was not sent.');
      expect(screen.getByRole('link', { name: 'contact@thechrisgrey.com' })).toHaveAttribute(
        'href',
        'mailto:contact@thechrisgrey.com',
      );
      expect(screen.getByRole('link', { name: '/llms.txt' })).toHaveAttribute('href', '/llms.txt');
    });

    it('does NOT show a copy button on system messages', () => {
      render(<ChatMessage role="assistant" content="A system notice." isSystem />);
      expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
    });

    it('surfaces a failure state (icon + announcement) when the clipboard write rejects', async () => {
      (navigator.clipboard.writeText as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('denied'));
      render(<ChatMessage role="assistant" content="Will fail to copy." />);
      fireEvent.click(screen.getByRole('button', { name: /copy message/i }));
      await waitFor(() => expect(iconByName('error_outline')).toBeInTheDocument());
      expect(screen.getByText('Copy failed')).toBeInTheDocument();
    });

    it('reverts to the idle affordance after a failed copy too', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      (navigator.clipboard.writeText as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('denied'));
      render(<ChatMessage role="assistant" content="Will fail to copy." />);
      fireEvent.click(screen.getByRole('button', { name: /copy message/i }));
      await waitFor(() => expect(iconByName('error_outline')).toBeInTheDocument());

      act(() => {
        vi.advanceTimersByTime(1800);
      });

      await waitFor(() => expect(iconByName('content_copy')).toBeInTheDocument());
      expect(iconByName('error_outline')).not.toBeInTheDocument();
    });
  });

  describe('tool activity labels', () => {
    const TOOLS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../../lambda/chat-stream/tools');

    /** Every `name: "..."` a tool builder registers with the Strands agent. */
    function registeredToolNames(): string[] {
      const names = new Set<string>();
      for (const file of readdirSync(TOOLS_DIR)) {
        if (!file.endsWith('.mjs') || file === 'index.mjs') continue;
        const src = readFileSync(resolve(TOOLS_DIR, file), 'utf-8');
        for (const match of src.matchAll(/^\s*name:\s*"([a-z_]+)",/gm)) names.add(match[1]);
      }
      return [...names];
    }

    it('has a human label for every tool the chat Lambda registers', () => {
      // toolLabel() falls back to `tool.replace(/_/g, ' ')`, so a missing entry
      // ships the raw identifier to screen AND to a screen reader ("SMEE is
      // render ui…") with nothing failing first. Drift guard, same discipline as
      // routes.test.ts — asserted through the rendered string rather than the
      // map, which stays private to keep react-refresh happy.
      const names = registeredToolNames();
      expect(names.length).toBeGreaterThanOrEqual(8);

      const unlabelled = names.filter((tool) => {
        const view = render(<ChatMessage role="assistant" content="" toolActivity={[{ tool, status: 'invoked' }]} />);
        const showsRawIdentifier = view.queryByText(`SMEE is ${tool.replace(/_/g, ' ')}…`) !== null;
        view.unmount();
        return showsRawIdentifier;
      });
      expect(unlabelled).toEqual([]);
    });

    it('renders the human label for a generative-UI invocation', () => {
      render(<ChatMessage role="assistant" content="" toolActivity={[{ tool: 'render_ui', status: 'invoked' }]} />);
      expect(screen.getByText('SMEE is composing a view…')).toBeInTheDocument();
      expect(screen.queryByText(/render ui/)).not.toBeInTheDocument();
    });

    it('renders the human label for a blog search invocation', () => {
      render(<ChatMessage role="assistant" content="" toolActivity={[{ tool: 'search_blog', status: 'invoked' }]} />);
      expect(screen.getByText('SMEE is searching the blog…')).toBeInTheDocument();
    });
  });

  describe('streaming bubbles', () => {
    it('marks the bubble aria-busy while it streams so the log announces it once', () => {
      const { container, rerender } = render(<ChatMessage role="assistant" content="Half an ans" isStreaming />);
      expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();

      rerender(<ChatMessage role="assistant" content="Half an answer." />);
      expect(container.querySelector('[aria-busy="true"]')).toBeNull();
    });

    it('defers auto-linking until the answer settles', () => {
      // Linkifying mid-stream re-scans the whole accumulated answer on every
      // token, and a keyword straddling a chunk boundary cannot match anyway.
      const { rerender } = render(<ChatMessage role="assistant" content="He founded Altivum" isStreaming />);
      expect(screen.queryAllByRole('link')).toHaveLength(0);

      rerender(<ChatMessage role="assistant" content="He founded Altivum Inc." />);
      expect(screen.getByRole('link', { name: 'Altivum Inc' })).toHaveAttribute('href', '/altivum');
    });
  });

  describe('draft card resilience', () => {
    it('renders nothing instead of throwing when a draft card is malformed', () => {
      // Drafts are built from unvalidated stream output and each ToolDraftCard
      // branch dereferences its own fields (here `action.results.length`). The
      // widget renders on every page, so an unguarded throw escaping to the
      // app-level boundary would take the whole page down.
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const malformed = { kind: 'draft_action', action: 'blog_search_results', query: 'ai' };

      expect(() =>
        render(
          <ChatMessage
            role="assistant"
            content="Here is what I found."
            drafts={[malformed as unknown as DraftAction]}
          />,
        ),
      ).not.toThrow();

      // The answer itself survives; only the bad card is dropped.
      expect(screen.getByText('Here is what I found.')).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: /blog search results/i })).not.toBeInTheDocument();
      errorSpy.mockRestore();
    });
  });

  describe('a draft card that navigates', () => {
    const contactDraft: DraftAction = {
      kind: 'draft_action',
      action: 'contact',
      subject: 'Hello',
      body: 'A message.',
      intent: 'general',
    };

    it('tells its surface, so the widget panel can get out of the way on a phone', () => {
      const onDraftNavigate = vi.fn();
      render(
        <ChatMessage
          role="assistant"
          content="Here is a draft."
          drafts={[contactDraft]}
          onDraftNavigate={onDraftNavigate}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /Review & send/i }));
      expect(onDraftNavigate).toHaveBeenCalledTimes(1);
    });

    it('needs no handler: /chat has no panel to close', () => {
      render(<ChatMessage role="assistant" content="Here is a draft." drafts={[contactDraft]} surface="page" />);

      expect(() => fireEvent.click(screen.getByRole('button', { name: /Review & send/i }))).not.toThrow();
      expect(screen.queryByRole('group', { name: /message draft/i })).not.toBeInTheDocument();
    });
  });

  describe('generative UI surface gating', () => {
    const statBlock: UiBlock = {
      type: 'stat_row',
      stats: [
        { value: '9', label: 'Episodes' },
        { value: '2025', label: 'Launched' },
      ],
    };

    it('renders generative blocks on the dedicated page surface', () => {
      render(<ChatMessage role="assistant" content="Here are the numbers." uiBlocks={[statBlock]} surface="page" />);
      expect(screen.getByText('Episodes')).toBeInTheDocument();
    });

    it('does NOT render generative blocks in the widget surface', () => {
      render(<ChatMessage role="assistant" content="Here are the numbers." uiBlocks={[statBlock]} surface="widget" />);
      expect(screen.queryByText('Episodes')).not.toBeInTheDocument();
    });

    it('defaults to the widget surface (no blocks) when surface is unset', () => {
      render(<ChatMessage role="assistant" content="Here are the numbers." uiBlocks={[statBlock]} />);
      expect(screen.queryByText('Episodes')).not.toBeInTheDocument();
    });
  });
});
