import { trackEvent } from '../utils/analytics';
vi.mock('../utils/analytics', () => ({ trackEvent: vi.fn() }));
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToStaticMarkup } from 'react-dom/server';
import NewsletterForm from './NewsletterForm';
import { VerificationError } from '../utils/turnstile';
import { axeViolations } from '../test/axe';
import { launcherClearanceRegions } from './chat/launcherClearance';

const { mockGetTurnstileToken } = vi.hoisted(() => ({
  mockGetTurnstileToken: vi.fn(),
}));

// Mock the hooks module
vi.mock('../hooks', () => ({
  useFocusTrap: () => ({
    containerRef: { current: null },
    setContainerRef: vi.fn(),
    handleKeyDown: vi.fn(),
  }),
}));

// The real module keeps VerificationError and isVerificationError; only the
// token acquisition is replaced.
vi.mock('../utils/turnstile', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/turnstile')>()),
  getTurnstileToken: mockGetTurnstileToken,
}));

const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('NewsletterForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetTurnstileToken.mockResolvedValue('turnstile-token');
  });

  describe('full variant (default)', () => {
    it('should render the subscribe heading', () => {
      render(<NewsletterForm />);
      expect(screen.getByRole('heading', { name: 'Stay Informed' })).toBeInTheDocument();
    });

    it('should render an email input and submit button', () => {
      render(<NewsletterForm />);
      expect(screen.getByPlaceholderText('Enter your email address')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /subscribe/i })).toBeInTheDocument();
    });

    it('should show error for invalid email', async () => {
      render(<NewsletterForm />);

      const input = screen.getByPlaceholderText('Enter your email address');
      // Use fireEvent.change to set value directly (bypasses native email validation)
      fireEvent.change(input, { target: { value: 'invalid-email' } });
      // Submit the form directly to bypass native required/email validation
      fireEvent.submit(input.closest('form')!);

      expect(screen.getByRole('alert')).toHaveTextContent('Please enter a valid email address');
    });

    it('should clear error when user starts typing after an error', async () => {
      const user = userEvent.setup();
      render(<NewsletterForm />);

      const input = screen.getByPlaceholderText('Enter your email address');
      fireEvent.change(input, { target: { value: 'bad' } });
      fireEvent.submit(input.closest('form')!);

      expect(screen.getByRole('alert')).toBeInTheDocument();

      // Typing should clear the error
      await user.type(input, 'x');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('should show success modal on successful subscription', async () => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ message: 'Subscribed' }),
      });

      render(<NewsletterForm />);

      const input = screen.getByPlaceholderText('Enter your email address');
      await user.type(input, 'test@example.com');
      await user.click(screen.getByRole('button', { name: /subscribe/i }));

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      expect(screen.getByText('Check your inbox')).toBeInTheDocument();
      expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({
        email: 'test@example.com',
        turnstileToken: 'turnstile-token',
      });
    });

    it('should show error for 429 rate limit response', async () => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: () => Promise.resolve({}),
      });

      render(<NewsletterForm />);

      const input = screen.getByPlaceholderText('Enter your email address');
      await user.type(input, 'test@example.com');
      await user.click(screen.getByRole('button', { name: /subscribe/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/too many subscription attempts/i);
      });
    });

    it('should show server error message', async () => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ error: 'Server error' }),
      });

      render(<NewsletterForm />);

      const input = screen.getByPlaceholderText('Enter your email address');
      await user.type(input, 'test@example.com');
      await user.click(screen.getByRole('button', { name: /subscribe/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Please try again');
      });
    });

    it('should show network error on fetch failure', async () => {
      const user = userEvent.setup();
      mockFetch.mockRejectedValueOnce(new Error('Network error'));
      vi.spyOn(console, 'error').mockImplementation(() => {});

      render(<NewsletterForm />);

      const input = screen.getByPlaceholderText('Enter your email address');
      await user.type(input, 'test@example.com');
      await user.click(screen.getByRole('button', { name: /subscribe/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/network error/i);
      });
    });

    it('should close success modal with close button', async () => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ message: 'Subscribed' }),
      });

      render(<NewsletterForm />);

      const input = screen.getByPlaceholderText('Enter your email address');
      await user.type(input, 'test@example.com');
      await user.click(screen.getByRole('button', { name: /subscribe/i }));

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      // There are two close-related elements: an X icon button (aria-label="Close")
      // and the text "Close" button at the bottom. Use the X button.
      const closeButtons = screen.getAllByRole('button', { name: /close/i });
      // Click the first close button (the X icon in the dialog)
      await user.click(closeButtons[0]);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    });

    it('should disable input and button while loading', async () => {
      const user = userEvent.setup();
      let resolvePromise: (value: unknown) => void;
      mockFetch.mockReturnValueOnce(
        new Promise((resolve) => {
          resolvePromise = resolve;
        }),
      );

      render(<NewsletterForm />);

      const input = screen.getByPlaceholderText('Enter your email address');
      await user.type(input, 'test@example.com');
      await user.click(screen.getByRole('button', { name: /subscribe/i }));

      expect(screen.getByPlaceholderText('Enter your email address')).toBeDisabled();
      expect(screen.getByRole('button', { name: /subscribing/i })).toBeDisabled();

      // Cleanup
      resolvePromise!({ ok: true, json: () => Promise.resolve({}) });
    });
  });

  describe('compact variant', () => {
    it('should render a simpler form without the heading', () => {
      render(<NewsletterForm variant="compact" />);
      expect(screen.queryByRole('heading', { name: 'Stay Informed' })).not.toBeInTheDocument();
      expect(screen.getByPlaceholderText('Enter your email address')).toBeInTheDocument();
    });
  });

  describe.each(['full', 'compact'] as const)('the %s address field', (variant) => {
    it('is named by a label, not the placeholder, and tells autofill it holds an email', async () => {
      const { container } = render(<NewsletterForm variant={variant} />);
      const input = screen.getByLabelText('Email address');
      expect(input).toBe(screen.getByPlaceholderText('Enter your email address'));
      expect(input).toHaveAttribute('name', 'email');
      expect(input).toHaveAttribute('autocomplete', 'email');
      expect(await axeViolations(container)).toEqual([]);
    });

    it('labels each of two forms on one page with its own field', () => {
      render(
        <>
          <NewsletterForm variant={variant} />
          <NewsletterForm variant={variant} />
        </>,
      );
      const [first, second] = screen.getAllByLabelText('Email address');
      expect(first).not.toBe(second);
      expect(first.id).not.toBe(second.id);
    });

    it('says the browser could not be verified, with the email and /llms.txt, and sends nothing', async () => {
      const user = userEvent.setup();
      mockGetTurnstileToken.mockRejectedValueOnce(new VerificationError('unavailable', 'turnstile api unavailable'));
      vi.spyOn(console, 'error').mockImplementation(() => {});

      render(<NewsletterForm variant={variant} />);
      await user.type(screen.getByLabelText('Email address'), 'test@example.com');
      await user.click(screen.getByRole('button', { name: /subscribe/i }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('We could not verify this browser, so your subscription request was not sent.');
      expect(alert).not.toHaveTextContent(/network error/i);
      expect(alert.querySelector('[data-error="verification"]')).not.toBeNull();
      expect(within(alert).getByRole('link', { name: 'christian.perez@altivum.ai' })).toHaveAttribute(
        'href',
        'mailto:christian.perez@altivum.ai',
      );
      expect(within(alert).getByRole('link', { name: '/llms.txt' })).toHaveAttribute('href', '/llms.txt');
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('chat launcher clearance', () => {
    // On a phone the field and button span the screen and pass under the
    // launcher's corner; the launcher steps aside for a registered region.
    it.each(['full', 'compact'] as const)('reserves the corner for the %s form alone', (variant) => {
      const { container, unmount } = render(<NewsletterForm variant={variant} />);
      const form = container.querySelector('form')!;

      expect(launcherClearanceRegions()).toEqual([form]);
      // In the markup too, for the launcher's first measurement on a hydrating load.
      expect(form).toHaveAttribute('data-launcher-clearance');
      // The form is the smallest box holding both controls; nothing around it is marked.
      expect(form).toContainElement(screen.getByLabelText('Email address'));
      expect(form).toContainElement(screen.getByRole('button', { name: /subscribe/i }));
      expect(container.querySelectorAll('[data-launcher-clearance]')).toHaveLength(1);

      unmount();
      expect(launcherClearanceRegions()).toEqual([]);
    });

    it('marks the form in the server markup, where the launcher first measures a hydrating page', () => {
      expect(renderToStaticMarkup(<NewsletterForm variant="compact" />)).toMatch(/<form data-launcher-clearance=""/);
      expect(renderToStaticMarkup(<NewsletterForm variant="compact" confirmation="inline" />)).not.toContain(
        'data-launcher-clearance',
      );
    });

    it('reserves nothing inside a dialog, which already covers the launcher', () => {
      // Inline confirmation is how the /contact success dialog mounts the form.
      const { container } = render(<NewsletterForm variant="compact" confirmation="inline" />);

      expect(container.querySelector('form')).not.toBeNull();
      expect(launcherClearanceRegions()).toEqual([]);
      expect(container.querySelector('[data-launcher-clearance]')).toBeNull();
    });
  });

  describe('analytics', () => {
    afterEach(() => {
      delete (window as unknown as { plausible?: unknown }).plausible;
    });

    it('fires the "Newsletter Subscribe" goal with its source on success', async () => {
      const user = userEvent.setup();
      const track = vi.mocked(trackEvent);
      track.mockClear();
      mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({}) });

      render(<NewsletterForm variant="compact" source="home" />);
      await user.type(screen.getByPlaceholderText('Enter your email address'), 'test@example.com');
      await user.click(screen.getByRole('button', { name: /subscribe/i }));

      await waitFor(() => {
        expect(track).toHaveBeenCalledWith('Newsletter Confirmation Requested', { source: 'home' });
      });
    });

    it('does not fire the goal on a failed subscription', async () => {
      const user = userEvent.setup();
      const track = vi.mocked(trackEvent);
      track.mockClear();
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500, json: () => Promise.resolve({ error: 'nope' }) });

      render(<NewsletterForm variant="compact" source="home" />);
      await user.type(screen.getByPlaceholderText('Enter your email address'), 'test@example.com');
      await user.click(screen.getByRole('button', { name: /subscribe/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });
      expect(track).not.toHaveBeenCalled();
    });
  });
});
