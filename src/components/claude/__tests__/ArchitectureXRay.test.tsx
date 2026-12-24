import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ArchitectureXRay } from '../ArchitectureXRay';
import { pipelineNodes } from '../../../data/architectureNodes';
import { axeViolations } from '../../../test/axe';
import { getSessionToken } from '../../../utils/sessionToken';
import { VerificationError } from '../../../utils/turnstile';

/** The detail panel's heading: the text version under the diagram names every service too. */
const panelHeading = (service: string) => screen.getByRole('heading', { level: 3, name: service });

// Mock GSAP -- gsap.to must invoke onComplete synchronously so close animations complete
vi.mock('gsap', () => ({
  default: {
    registerPlugin: vi.fn(),
    from: vi.fn(),
    to: vi.fn((_target: unknown, vars: Record<string, unknown>) => {
      if (typeof vars?.onComplete === 'function') {
        (vars.onComplete as () => void)();
      }
    }),
    timeline: vi.fn(() => ({
      to: vi.fn().mockReturnThis(),
      play: vi.fn(),
      kill: vi.fn(),
    })),
  },
}));
vi.mock('gsap/ScrollTrigger', async () => (await import('../../../test/gsapMock')).createScrollTriggerMock());

// Mock useMediaQuery to return desktop layout
vi.mock('../../../hooks/useMediaQuery', () => ({
  useMediaQuery: () => true,
}));

// Smooth scrolling is not under test.
vi.mock('../../../hooks/useLenis', () => ({
  useLenisContext: () => ({ lenis: null, scrollTo: vi.fn() }),
}));

// Mock session-token issuance (ArchitectureXRay attaches a bearer token to its live trace)
vi.mock('../../../utils/sessionToken', () => ({
  getSessionToken: vi.fn().mockResolvedValue(''),
}));

// Mock TraceInput: one button sends a fixed question, which is all the trace tests need
vi.mock('../TraceInput', () => ({
  TraceInput: ({ onTrace }: { onTrace: (message: string) => void }) => (
    <button type="button" data-testid="trace-input" onClick={() => onTrace('How does retrieval work?')}>
      Trace
    </button>
  ),
}));

// Mock TraceResponseBubble: expose the props the trace hands it
vi.mock('../TraceResponseBubble', () => ({
  TraceResponseBubble: ({ content, verificationFailed }: { content: string; verificationFailed?: boolean }) => (
    <div data-testid="trace-bubble" data-verification-failed={String(Boolean(verificationFailed))}>
      {content}
    </div>
  ),
}));

describe('ArchitectureXRay', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it('exposes the stage buttons inside the diagram to assistive technology', async () => {
    const { container } = render(<ArchitectureXRay />);

    // role="img" would make the stages presentational; a labelled group keeps
    // them as buttons a screen reader can reach.
    const diagram = screen.getByRole('group', { name: /architecture pipeline diagram/i });
    expect(diagram.tagName.toLowerCase()).toBe('svg');
    for (const node of pipelineNodes) {
      expect(screen.getByRole('button', { name: `${node.label} ${node.sublabel}` })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
    }
    expect(await axeViolations(container)).toEqual([]);
  });

  it('renders all 7 node labels', () => {
    render(<ArchitectureXRay />);

    for (const node of pipelineNodes) {
      expect(screen.getByText(node.label)).toBeInTheDocument();
    }
  });

  it('clicking a node shows the NodeDetailPanel with that node service name', async () => {
    const user = userEvent.setup();
    render(<ArchitectureXRay />);

    const firstNode = pipelineNodes[0];
    const nodeButton = screen.getByRole('button', { name: `${firstNode.label} ${firstNode.sublabel}` });
    await user.click(nodeButton);

    expect(panelHeading(firstNode.service)).toBeInTheDocument();
  });

  it('clicking another node swaps the detail panel content', async () => {
    const user = userEvent.setup();
    render(<ArchitectureXRay />);

    const firstNode = pipelineNodes[0];
    const secondNode = pipelineNodes[1];

    // Click first node
    await user.click(screen.getByRole('button', { name: `${firstNode.label} ${firstNode.sublabel}` }));
    expect(panelHeading(firstNode.service)).toBeInTheDocument();

    // Click second node
    await user.click(screen.getByRole('button', { name: `${secondNode.label} ${secondNode.sublabel}` }));
    expect(panelHeading(secondNode.service)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3, name: firstNode.service })).not.toBeInTheDocument();
  });

  it('pressing Escape closes the detail panel', async () => {
    const user = userEvent.setup();
    render(<ArchitectureXRay />);

    const firstNode = pipelineNodes[0];
    await user.click(screen.getByRole('button', { name: `${firstNode.label} ${firstNode.sublabel}` }));
    expect(panelHeading(firstNode.service)).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('heading', { level: 3, name: firstNode.service })).not.toBeInTheDocument();
  });

  it('tells the bubble the browser could not be verified, and sends nothing', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(getSessionToken).mockRejectedValueOnce(new VerificationError('timeout', 'turnstile token timeout'));
    try {
      render(<ArchitectureXRay />);
      fireEvent.click(screen.getByTestId('trace-input'));

      const bubble = await screen.findByTestId('trace-bubble');
      await vi.waitFor(() => expect(bubble).toHaveAttribute('data-verification-failed', 'true'));
      expect(bubble).not.toHaveTextContent(/something went wrong/i);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps the generic failure for a network error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    try {
      render(<ArchitectureXRay />);
      fireEvent.click(screen.getByTestId('trace-input'));

      const bubble = await screen.findByTestId('trace-bubble');
      await vi.waitFor(() => expect(bubble).toHaveTextContent('Something went wrong. Please try again.'));
      expect(bubble).toHaveAttribute('data-verification-failed', 'false');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
