import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TopologyFallback2D } from '../TopologyFallback2D';
import { clusters } from '../../../data/infrastructureTopology';
import { axeViolations } from '../../../test/axe';

// Mock GSAP
vi.mock('gsap', () => ({
  default: {
    registerPlugin: vi.fn(),
    from: vi.fn(),
    to: vi.fn(),
  },
}));
vi.mock('gsap/ScrollTrigger', async () => (await import('../../../test/gsapMock')).createScrollTriggerMock());

// Mock useFocusTrap
vi.mock('../../../hooks/useFocusTrap', () => ({
  useFocusTrap: () => ({ containerRef: { current: null }, setContainerRef: vi.fn(), handleKeyDown: vi.fn() }),
}));

describe('TopologyFallback2D', () => {
  it('exposes the cluster buttons inside the diagram to assistive technology', async () => {
    const user = userEvent.setup();
    const { container } = render(<TopologyFallback2D />);

    // role="img" would make the clusters presentational; a labelled group keeps
    // them as buttons, each named from its visible label first (WCAG 2.5.3).
    expect(screen.getByRole('group', { name: 'AWS infrastructure topology diagram' }).tagName.toLowerCase()).toBe(
      'svg',
    );
    const [first] = clusters;
    const button = screen.getByRole('button', {
      name: `${first.label} cluster, ${first.services.length} services`,
    });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    // The button's visible text is its label, which the name contains; the
    // drawn count sits outside it, hidden from the accessibility tree.
    expect(button.textContent).toBe(first.label);
    const count = button.nextElementSibling!;
    expect(count.textContent).toBe(String(first.services.length).padStart(2, '0'));
    expect(count).toHaveAttribute('aria-hidden', 'true');
    expect(count).toHaveAttribute('pointer-events', 'none');
    expect(await axeViolations(container)).toEqual([]);

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('renders 6 cluster labels', () => {
    render(<TopologyFallback2D />);

    for (const cluster of clusters) {
      expect(screen.getByText(cluster.label)).toBeInTheDocument();
    }
  });

  it('clicking a cluster shows FallbackDetail with service names', async () => {
    const user = userEvent.setup();
    render(<TopologyFallback2D />);

    const firstCluster = clusters[0];
    const clusterButton = screen.getByRole('button', {
      name: new RegExp(firstCluster.label),
    });
    await user.click(clusterButton);

    for (const service of firstCluster.services) {
      expect(screen.getByText(service.name)).toBeInTheDocument();
    }
  });

  it('clicking another cluster swaps the detail panel', async () => {
    const user = userEvent.setup();
    render(<TopologyFallback2D />);

    const firstCluster = clusters[0];
    const secondCluster = clusters[1];

    // Click first cluster
    await user.click(screen.getByRole('button', { name: new RegExp(firstCluster.label) }));
    for (const service of firstCluster.services) {
      expect(screen.getByText(service.name)).toBeInTheDocument();
    }

    // Click second cluster
    await user.click(screen.getByRole('button', { name: new RegExp(secondCluster.label) }));
    for (const service of secondCluster.services) {
      expect(screen.getByText(service.name)).toBeInTheDocument();
    }
  });

  it('pressing Escape closes the panel', async () => {
    const user = userEvent.setup();
    render(<TopologyFallback2D />);

    const firstCluster = clusters[0];
    await user.click(screen.getByRole('button', { name: new RegExp(firstCluster.label) }));

    // Verify the detail panel is open (shows service names)
    expect(screen.getByText(firstCluster.services[0].name)).toBeInTheDocument();

    // Press Escape
    fireEvent.keyDown(document, { key: 'Escape' });

    // Detail panel should close -- service names from FallbackDetail should be gone
    expect(screen.queryByText(firstCluster.services[0].name)).not.toBeInTheDocument();
  });
});
