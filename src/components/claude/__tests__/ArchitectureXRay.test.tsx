import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ArchitectureXRay } from '../ArchitectureXRay';
import { pipelineNodes } from '../../../data/architectureNodes';
import { axeViolations } from '../../../test/axe';

/** The detail panel's heading: the text version under the diagram names every service too. */
const panelHeading = (service: string) => screen.getByRole('heading', { level: 3, name: service });

// Mock GSAP -- gsap.to must invoke onComplete synchronously so close animations complete
vi.mock('gsap', () => ({
  default: {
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

// Mock useMediaQuery to return desktop layout
vi.mock('../../../hooks/useMediaQuery', () => ({
  useMediaQuery: () => true,
}));

// Smooth scrolling is not under test; the real hook registers GSAP plugins at import.
vi.mock('../../../hooks/useLenis', () => ({
  useLenisContext: () => ({ lenis: null, scrollTo: vi.fn() }),
}));

// Mock session-token issuance (ArchitectureXRay attaches a bearer token to its live trace)
vi.mock('../../../utils/sessionToken', () => ({
  getSessionToken: vi.fn().mockResolvedValue(''),
}));

// Mock TraceInput (not needed for these tests, simplifies render)
vi.mock('../TraceInput', () => ({
  TraceInput: () => <div data-testid="trace-input" />,
}));

// Mock TraceResponseBubble
vi.mock('../TraceResponseBubble', () => ({
  TraceResponseBubble: () => null,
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
});
