import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * Every interaction in this file uses `delay: null`: with the default delay,
 * user.type() inserts an artificial wait between each keystroke's event
 * sequence, and the multi-intent tests type ~100 characters into a page that
 * is already expensive to render. Under the full suite's parallel workers that
 * pushed the slowest tests past the 5s default timeout intermittently - the
 * nightly flaky-test detector caught exactly that. The events still fire in
 * full order per keystroke; only the artificial pause between them is skipped.
 */
const setupUser = () => userEvent.setup({ delay: null });
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import Contact from './Contact';
import { LATEST_EPISODE, LATEST_ESSAY } from '../data/latestContent';
import { VerificationError } from '../utils/turnstile';
import { CONTACT_FORM_ANCHOR, contactHref } from '../data/contactIntents';
import { launcherClearanceRegions } from '../components/chat/launcherClearance';

const { mockGetTurnstileToken } = vi.hoisted(() => ({
  mockGetTurnstileToken: vi.fn(),
}));

// The real module keeps VerificationError and isVerificationError; only the
// token acquisition is replaced.
vi.mock('../utils/turnstile', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/turnstile')>()),
  getTurnstileToken: mockGetTurnstileToken,
}));

const renderContactAt = (url: string) => {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <Contact />
      </MemoryRouter>
    </HelmetProvider>,
  );
};

describe('Contact query-param handoff (Alti draft_message)', () => {
  let fetchSpy: MockInstance<typeof fetch>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetTurnstileToken.mockResolvedValue('turnstile-token');
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('prefills Subject and Message from decoded query params', () => {
    renderContactAt(
      '/contact?subject=Speaking%20inquiry&message=Hi%20Christian%2C%20we%27d%20love%20to%20host%20you.&intent=speaking',
    );

    expect(screen.getByLabelText(/subject/i)).toHaveValue('Speaking inquiry');
    expect(screen.getByLabelText(/message \*/i)).toHaveValue("Hi Christian, we'd love to host you.");
  });

  it('selects the intent from the query param', () => {
    renderContactAt('/contact?intent=podcast');

    expect(screen.getByLabelText(/reaching out about/i)).toHaveValue('podcast');
  });

  it('falls back to the general intent when the intent param is unrecognized', () => {
    renderContactAt('/contact?intent=<script>alert(1)</script>');

    expect(screen.getByLabelText(/reaching out about/i)).toHaveValue('general');
    expect(screen.queryByLabelText(/event date/i)).not.toBeInTheDocument();
  });

  it('keeps the canonical link pointing at /contact for query-string variants', async () => {
    renderContactAt('/contact?subject=Test&message=Test&intent=speaking');

    await vi.waitFor(() => {
      const canonical = document.head.querySelector('link[rel="canonical"]');
      expect(canonical).toHaveAttribute('href', 'https://thechrisgrey.com/contact');
    });
  });
});

describe('Contact multi-intent flow', () => {
  let fetchSpy: MockInstance<typeof fetch>;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('does not render event-specific fields for the default intent', () => {
    renderContactAt('/contact');

    expect(screen.queryByLabelText(/event date/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/audience size/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/event format/i)).not.toBeInTheDocument();
  });

  it('renders event-specific fields when intent=speaking is in the URL', () => {
    renderContactAt('/contact?intent=speaking');

    expect(screen.getByLabelText(/event date/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/audience size/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/event format/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/organization/i)).toBeInTheDocument();
  });

  it('reveals event-specific fields when the user selects the speaking intent', async () => {
    const user = setupUser();
    renderContactAt('/contact');

    await user.selectOptions(screen.getByLabelText(/reaching out about/i), 'speaking');

    expect(screen.getByLabelText(/event date/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/audience size/i)).toBeInTheDocument();
  });

  it('hides event-specific fields again when switching away from speaking', async () => {
    const user = setupUser();
    renderContactAt('/contact?intent=speaking');

    await user.selectOptions(screen.getByLabelText(/reaching out about/i), 'consulting');

    expect(screen.queryByLabelText(/event date/i)).not.toBeInTheDocument();
  });

  it('includes intent and event details in the submitted payload', async () => {
    const user = setupUser();
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ message: 'Success' }),
    } as Response);
    renderContactAt(
      '/contact?subject=Keynote%20request&message=We%20would%20love%20to%20host%20you%20at%20our%20summit.&intent=speaking',
    );

    await user.type(screen.getByLabelText(/name \*/i), 'Event Organizer');
    await user.type(screen.getByLabelText(/email \*/i), 'organizer@example.com');
    await user.type(screen.getByLabelText(/organization/i), 'Acme Summit');
    await user.type(screen.getByLabelText(/event date/i), '2026-09-15');
    await user.selectOptions(screen.getByLabelText(/audience size/i), '200-500');
    await user.selectOptions(screen.getByLabelText(/event format/i), 'Keynote');

    await user.click(screen.getByRole('button', { name: /send message/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchSpy.mock.calls[0];
    const body = JSON.parse(options?.body as string);
    expect(body.subject).toBe('Keynote request');
    expect(body.message).toContain('We would love to host you at our summit.');
    expect(body.details).toContain('Intent: Speaking engagement');
    expect(body.details).toContain('Organization: Acme Summit');
    expect(body.details).toContain('Event date: 2026-09-15');
    expect(body.details).toContain('Audience size: 200-500');
    expect(body.details).toContain('Event format: Keynote');
    expect(body.turnstileToken).toBe('turnstile-token');
  });

  it('clears event-specific fields after a successful submission', async () => {
    const user = setupUser();
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ message: 'Success' }),
    } as Response);
    renderContactAt('/contact?intent=speaking');

    await user.type(screen.getByLabelText(/name \*/i), 'Event Organizer');
    await user.type(screen.getByLabelText(/email \*/i), 'organizer@example.com');
    await user.type(screen.getByLabelText(/message \*/i), 'A valid message about a speaking event.');
    await user.type(screen.getByLabelText(/organization/i), 'Acme Summit');
    await user.type(screen.getByLabelText(/event date/i), '2026-09-15');

    await user.click(screen.getByRole('button', { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    expect(screen.getByLabelText(/organization/i)).toHaveValue('');
    expect(screen.getByLabelText(/event date/i)).toHaveValue('');
    expect(screen.getByLabelText(/message \*/i)).toHaveValue('');
  });

  it('still blocks submission and shows inline errors when required fields are empty', async () => {
    const user = setupUser();
    renderContactAt('/contact?intent=speaking');

    await user.click(screen.getByRole('button', { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByText('Name must be between 2 and 100 characters')).toBeInTheDocument();
    });
    expect(screen.getByText('Please enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Message must be between 10 and 5000 characters')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('Contact project intent (QDEV)', () => {
  let fetchSpy: MockInstance<typeof fetch>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetTurnstileToken.mockResolvedValue('turnstile-token');
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('offers the project intent and preselects it from ?intent=project', () => {
    renderContactAt('/contact?intent=project');

    const select = screen.getByLabelText(/reaching out about/i);
    expect(select).toHaveValue('project');
    expect(within(select).getByRole('option', { name: 'Project / QDEV' })).toBeInTheDocument();
  });

  it('accepts the project intent from an Alti draft handoff', () => {
    render(
      <HelmetProvider>
        <MemoryRouter
          initialEntries={[
            { pathname: '/contact', state: { draft: { subject: 'A build', message: 'Hello', intent: 'project' } } },
          ]}
        >
          <Contact />
        </MemoryRouter>
      </HelmetProvider>,
    );

    expect(screen.getByLabelText(/reaching out about/i)).toHaveValue('project');
  });

  it('labels a project message for the contact backend', async () => {
    const user = setupUser();
    fetchSpy.mockResolvedValue({ ok: true, status: 202, json: () => Promise.resolve({ ok: true }) } as Response);
    renderContactAt('/contact?intent=project');

    await user.type(screen.getByLabelText(/name \*/i), 'Product Lead');
    await user.type(screen.getByLabelText(/email \*/i), 'lead@example.com');
    await user.type(screen.getByLabelText(/message \*/i), 'We want to build on QDEV.');
    await user.click(screen.getByRole('button', { name: /send message/i }));

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    const body = JSON.parse(fetchSpy.mock.calls[0][1]?.body as string);
    expect(body.details).toBe('Intent: Project / QDEV');
  });
});

describe('Contact success dialog', () => {
  let fetchSpy: MockInstance<typeof fetch>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetTurnstileToken.mockResolvedValue('turnstile-token');
    fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockResolvedValue({ ok: true, status: 202, json: () => Promise.resolve({ ok: true }) } as Response);
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  const send = async (user: ReturnType<typeof setupUser>) => {
    renderContactAt('/contact');
    await user.type(screen.getByLabelText(/name \*/i), 'Taylor Jones');
    await user.type(screen.getByLabelText(/email \*/i), '  taylor@example.com ');
    await user.type(screen.getByLabelText(/message \*/i), 'I would like to discuss a keynote.');
    await user.click(screen.getByRole('button', { name: /send message/i }));
    return screen.findByRole('dialog', { name: /thank you/i });
  };

  it('states when and where the reply will arrive', async () => {
    const dialog = await send(setupUser());

    expect(within(dialog).getByRole('status')).toHaveTextContent(
      'Expect a reply within 24-48 hours at taylor@example.com.',
    );
  });

  it('links to the latest episode and the latest essay', async () => {
    const dialog = await send(setupUser());

    const episode = within(dialog).getByRole('link', { name: /listen to the latest episode/i });
    // Lands on the episode's row in the list on /podcast.
    expect(episode).toHaveAttribute('href', LATEST_EPISODE!.href);
    expect(LATEST_EPISODE!.href).toMatch(/^\/podcast#episode-\d+$/);
    expect(episode).toHaveTextContent(LATEST_EPISODE!.title);

    const essay = within(dialog).getByRole('link', { name: /read the latest essay/i });
    expect(essay).toHaveAttribute('href', `/blog/${LATEST_ESSAY!.slug}`);
    expect(essay).toHaveTextContent(LATEST_ESSAY!.title);
  });

  it('prefills the newsletter with the sender address but subscribes only on an explicit click', async () => {
    const user = setupUser();
    const dialog = await send(user);

    // The dialog's focus trap places initial focus a tick after it opens; let it
    // land first, as it does long before any visitor can press Subscribe.
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(within(dialog).getByPlaceholderText(/enter your email address/i)).toHaveValue('taylor@example.com');
    // Only the contact message has been sent.
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole('button', { name: /^subscribe$/i }));

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchSpy.mock.calls[1][1]?.body as string)).toMatchObject({ email: 'taylor@example.com' });
    // Confirmed in place, inside this dialog, rather than in a second modal.
    await within(dialog).findByText(/check your inbox/i);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await waitFor(() =>
      expect(
        within(dialog)
          .getByText(/check your inbox/i)
          .closest('[role="status"]'),
      ).toHaveFocus(),
    );
  });

  it('closes from the Close action', async () => {
    const user = setupUser();
    const dialog = await send(user);

    await user.click(
      within(dialog)
        .getAllByRole('button', { name: /^close$/i })
        .at(-1)!,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Contact when the browser cannot be verified', () => {
  let fetchSpy: MockInstance<typeof fetch>;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('offers the email and /llms.txt in a verification alert and sends nothing', async () => {
    mockGetTurnstileToken.mockRejectedValue(new VerificationError('challenge', 'turnstile error: 600010', '600010'));
    const user = setupUser();
    renderContactAt('/contact');
    await user.type(screen.getByLabelText(/name \*/i), 'Taylor Jones');
    await user.type(screen.getByLabelText(/email \*/i), 'taylor@example.com');
    await user.type(screen.getByLabelText(/message \*/i), 'I would like to discuss a keynote.');
    await user.click(screen.getByRole('button', { name: /send message/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('We could not verify this browser, so your message was not sent.');
    expect(alert).not.toHaveTextContent(/network error/i);
    expect(alert.querySelector('[data-error="verification"]')).not.toBeNull();
    expect(within(alert).getByRole('link', { name: 'christian.perez@altivum.ai' })).toHaveAttribute(
      'href',
      'mailto:christian.perez@altivum.ai',
    );
    expect(within(alert).getByRole('link', { name: '/llms.txt' })).toHaveAttribute('href', '/llms.txt');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('tells autofill which fields hold the name and the address', () => {
    renderContactAt('/contact');
    expect(screen.getByLabelText(/name \*/i)).toHaveAttribute('autocomplete', 'name');
    expect(screen.getByLabelText(/email \*/i)).toHaveAttribute('autocomplete', 'email');
  });
});

describe('Contact form anchor', () => {
  it("gives the form's heading the id contactHref links land on", () => {
    renderContactAt(contactHref('project'));

    const heading = screen.getByRole('heading', { level: 2, name: 'Send a Message' });
    expect(heading).toHaveAttribute('id', CONTACT_FORM_ANCHOR);
    expect(contactHref('project').endsWith(`#${heading.id}`)).toBe(true);
    // The page's anchor line (scroll-padding-top) places it; a margin would add to that.
    expect(heading.className).not.toMatch(/scroll-m/);
    expect(screen.getByLabelText(/reaching out about/i)).toHaveValue('project');
  });
});

describe('Contact chat launcher clearance', () => {
  // Below lg the fields span the screen and pass under the launcher's corner;
  // the launcher steps aside for a registered region.
  it('reserves the corner for the form alone, speaking fields included', async () => {
    const user = setupUser();
    const { container, unmount } = renderContactAt('/contact');
    const form = screen.getByRole('button', { name: /send message/i }).closest('form')!;

    expect(launcherClearanceRegions()).toEqual([form]);
    // In the markup too, for the launcher's first measurement on a hydrating load.
    expect(form).toHaveAttribute('data-launcher-clearance');
    expect(container.querySelectorAll('[data-launcher-clearance]')).toHaveLength(1);
    // Not the section: its heading and the direct channels stay outside.
    expect(form).not.toContainElement(screen.getByRole('heading', { name: 'Send a Message' }));
    expect(form).not.toContainElement(screen.getByRole('heading', { name: 'Other Ways to Connect' }));

    // The fields a speaking request adds grow the same region.
    await user.selectOptions(screen.getByLabelText(/reaching out about/i), 'speaking');
    expect(form).toContainElement(screen.getByLabelText(/organization/i));
    expect(launcherClearanceRegions()).toEqual([form]);

    unmount();
    expect(launcherClearanceRegions()).toEqual([]);
  });
});
