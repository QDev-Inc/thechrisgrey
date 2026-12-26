import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import ChatWidgetPanel from './ChatWidgetPanel';
import { CHAT_STORAGE_KEY } from '../../hooks/useChatEngine';

// The panel mounts the chat engine. Nothing here sends a message, so the token
// and device modules are stubbed only to keep the network out of the test.
vi.mock('../../utils/sessionToken', () => ({
  getSessionToken: vi.fn().mockResolvedValue(''),
  sessionTokens: { getToken: vi.fn().mockResolvedValue(''), reset: vi.fn() },
}));
vi.mock('../../utils/deviceId', () => ({
  getOrCreateDeviceId: vi.fn(() => 'test-device-id-1234'),
  clearDeviceId: vi.fn(),
  DEVICE_ID_STORAGE_KEY: 'alti-device-id',
}));

/** The width from which the panel is the corner box (Tailwind's `sm`). */
const PANEL_BOX_QUERY = '(min-width: 40rem)';

// A conversation in which Alti has answered with one draft card, as the
// widget restores it from the tab's storage.
const transcriptWith = (draft: Record<string, unknown>) => [
  { id: 'welcome', role: 'assistant', content: 'Hey there.', timestamp: '2026-12-26T00:00:00.000Z' },
  { id: 'u1', role: 'user', content: 'Help me write to Christian.', timestamp: '2026-12-26T00:00:01.000Z' },
  {
    id: 'a1',
    role: 'assistant',
    content: 'Here is a draft you can review.',
    timestamp: '2026-12-26T00:00:02.000Z',
    drafts: [{ kind: 'draft_action', ...draft }],
  },
];
const CONTACT_DRAFT = {
  action: 'contact',
  subject: 'Podcast guest pitch',
  body: 'Hello Christian.',
  intent: 'podcast',
};

interface SeenLocation {
  path: string;
  state: unknown;
}
let location: SeenLocation = { path: '', state: null };
function LocationSpy({ onLocation }: { onLocation: (seen: SeenLocation) => void }) {
  const current = useLocation();
  onLocation({ path: `${current.pathname}${current.search}${current.hash}`, state: current.state });
  return null;
}

/** The screen the visitor is on: a phone, where the panel takes it all, or wide enough for the corner box. */
const onScreen = (kind: 'phone' | 'desktop') => {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) => ({ matches: kind === 'desktop' && query === PANEL_BOX_QUERY, media: query }) as MediaQueryList,
  );
};

const renderPanel = (draft: Record<string, unknown>) => {
  sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(transcriptWith(draft)));
  const onClose = vi.fn();
  render(
    <MemoryRouter initialEntries={['/about']}>
      <LocationSpy
        onLocation={(seen) => {
          location = seen;
        }}
      />
      <ChatWidgetPanel onClose={onClose} />
    </MemoryRouter>,
  );
  return onClose;
};

describe('ChatWidgetPanel: a draft card that sends the visitor to another page', () => {
  beforeEach(() => {
    sessionStorage.clear();
    // jsdom does not implement scrollTo on elements.
    Element.prototype.scrollTo = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('closes on a phone, where the panel would cover the contact form it sent them to', () => {
    onScreen('phone');
    const onClose = renderPanel(CONTACT_DRAFT);

    fireEvent.click(screen.getByRole('button', { name: /Review & send/i }));

    expect(location.path).toBe('/contact#send-a-message');
    expect(location.state).toEqual({
      draft: { subject: 'Podcast guest pitch', message: 'Hello Christian.', intent: 'podcast' },
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open beside the page on a desktop', () => {
    onScreen('desktop');
    const onClose = renderPanel(CONTACT_DRAFT);

    fireEvent.click(screen.getByRole('button', { name: /Review & send/i }));

    expect(location.path).toBe('/contact#send-a-message');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /alti/i })).toBeInTheDocument();
  });

  it.each([
    ['the navigate card', { action: 'navigate', path: '/podcast', reason: 'Christian hosts it.' }, /Take me there/i],
    [
      'a blog citation',
      { action: 'citation', slug: 'a-post', title: 'Title', excerpt: '', url: 'https://thechrisgrey.com/blog/a-post' },
      /Read the post/i,
    ],
  ])('closes on a phone for %s too', (_name, draft, press) => {
    onScreen('phone');
    const onClose = renderPanel(draft);

    fireEvent.click(screen.getByRole('button', { name: press }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open when the card is dismissed', () => {
    onScreen('phone');
    const onClose = renderPanel(CONTACT_DRAFT);

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(location.path).toBe('/about');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('reads the screen in the click, not while rendering', () => {
    const matchMedia = vi.spyOn(window, 'matchMedia');
    renderPanel(CONTACT_DRAFT);

    expect(matchMedia.mock.calls.some(([query]) => query === PANEL_BOX_QUERY)).toBe(false);
  });

  it('asks about the breakpoint its own layout switches at', () => {
    // The panel's box and its phone backdrop switch on Tailwind's `sm`, which
    // is 40rem unless the theme says otherwise.
    const here = dirname(fileURLToPath(import.meta.url));
    const panel = readFileSync(resolve(here, 'ChatWidgetPanel.tsx'), 'utf8');
    const theme = readFileSync(resolve(here, '../../index.css'), 'utf8');

    expect(panel).toContain(`const PANEL_BOX_QUERY = '${PANEL_BOX_QUERY}';`);
    expect(panel).toContain('sm:w-[400px] sm:h-[560px]');
    expect(panel).toMatch(/fixed inset-0 [^"]*\bsm:hidden\b/);
    expect(theme).not.toContain('--breakpoint-sm');
  });
});
