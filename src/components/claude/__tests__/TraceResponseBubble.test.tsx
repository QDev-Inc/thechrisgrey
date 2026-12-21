import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TraceResponseBubble } from '../TraceResponseBubble';

/**
 * The bubble's live region must announce only the *settled* response, not every
 * streamed chunk. Streaming -> aria-live="off" (no per-chunk re-announcement);
 * complete -> aria-live="polite" (final content announced once).
 */
describe('TraceResponseBubble', () => {
  it('renders the response content', () => {
    render(<TraceResponseBubble content="Hello there" isStreaming={false} isSystemMessage={false} />);
    expect(screen.getByText('Hello there')).toBeInTheDocument();
  });

  it('suppresses live announcements while streaming (aria-live="off")', () => {
    const { container } = render(<TraceResponseBubble content="partial" isStreaming isSystemMessage={false} />);
    const region = container.firstElementChild;
    expect(region).toHaveAttribute('aria-live', 'off');
  });

  it('announces politely once the response has settled (aria-live="polite")', () => {
    const { container } = render(
      <TraceResponseBubble content="final answer" isStreaming={false} isSystemMessage={false} />,
    );
    const region = container.firstElementChild;
    expect(region).toHaveAttribute('aria-live', 'polite');
  });

  it('shows the off-topic badge for system messages', () => {
    render(<TraceResponseBubble content="off topic" isStreaming={false} isSystemMessage />);
    expect(screen.getByText('Off-topic')).toBeInTheDocument();
  });

  it('keeps the question on screen above the answer', () => {
    render(
      <TraceResponseBubble content="An answer" isStreaming={false} isSystemMessage={false} question="Who is he?" />,
    );
    expect(screen.getByText('You asked')).toBeInTheDocument();
    expect(screen.getByText('Who is he?')).toBeInTheDocument();
  });

  it('says whether the answer is pending, arriving or received', () => {
    const { rerender } = render(<TraceResponseBubble content="" isStreaming isSystemMessage={false} />);
    expect(screen.getByText('Waiting for Alti')).toBeInTheDocument();
    rerender(<TraceResponseBubble content="Par" isStreaming isSystemMessage={false} />);
    expect(screen.getByText('Alti is answering')).toBeInTheDocument();
    rerender(<TraceResponseBubble content="Partial no more" isStreaming={false} isSystemMessage={false} />);
    expect(screen.getByText('Answer received')).toBeInTheDocument();
  });

  it('says the trace was not sent, with the email and /llms.txt, when the browser could not be verified', () => {
    render(<TraceResponseBubble content="" isStreaming={false} isSystemMessage={false} verificationFailed />);
    expect(screen.getByText('Not sent')).toBeInTheDocument();
    expect(document.querySelector('[data-error="verification"]')).toHaveTextContent(
      'We could not verify this browser, so the trace did not run.',
    );
    expect(screen.getByRole('link', { name: 'christian.perez@altivum.ai' })).toHaveAttribute(
      'href',
      'mailto:christian.perez@altivum.ai',
    );
    expect(screen.getByRole('link', { name: '/llms.txt' })).toHaveAttribute('href', '/llms.txt');
  });
});
