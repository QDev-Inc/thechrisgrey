import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import BlogPostArticleSkeleton from './BlogPostArticleSkeleton';

const { mockIsMotionDisabled } = vi.hoisted(() => ({ mockIsMotionDisabled: vi.fn(() => false) }));

vi.mock('../utils/motion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/motion')>()),
  isMotionDisabled: mockIsMotionDisabled,
}));

describe('BlogPostArticleSkeleton', () => {
  beforeEach(() => {
    mockIsMotionDisabled.mockReturnValue(false);
  });

  it('should render without crashing', () => {
    const { container } = render(<BlogPostArticleSkeleton />);
    expect(container.firstChild).toBeInTheDocument();
  });

  it('should announce itself as a loading status', () => {
    render(<BlogPostArticleSkeleton />);
    expect(screen.getByRole('status', { name: 'Loading article' })).toBeInTheDocument();
  });

  it('should hide the individual placeholder blocks from screen readers', () => {
    const { container } = render(<BlogPostArticleSkeleton />);
    const blocks = container.querySelectorAll('[data-shimmer]');
    expect(blocks.length).toBeGreaterThan(0);
    blocks.forEach((block) => expect(block).toHaveAttribute('aria-hidden', 'true'));
  });

  it('should shimmer by default', () => {
    const { container } = render(<BlogPostArticleSkeleton />);
    expect(container.firstElementChild?.className).toContain('[&_[data-shimmer]]:animate-pulse');
  });

  it('should stop shimmering when motion is disabled', () => {
    // index.css's reduced-motion block does not neutralise animate-pulse, so
    // the gate has to happen here.
    mockIsMotionDisabled.mockReturnValue(true);
    const { container } = render(<BlogPostArticleSkeleton />);
    expect(container.firstElementChild?.className).not.toContain('animate-pulse');
  });

  it('should mirror the real article layout so content does not jump on load', () => {
    const { container } = render(<BlogPostArticleSkeleton />);
    // BlogPost's hero sits in the page container at pt-24 and ends on a wide
    // cover (16:9, 21:9 from md); its body is a 12-column grid whose reading
    // column is capped at 42rem.
    const heroSection = container.querySelector('section.pt-24');
    expect(heroSection).toBeInTheDocument();
    expect(heroSection?.querySelector('.max-w-\\[90rem\\]')).toBeInTheDocument();
    expect(heroSection?.querySelector('.aspect-video.md\\:aspect-\\[21\\/9\\]')).toBeInTheDocument();
    expect(container.querySelector('.lg\\:grid-cols-12 .max-w-\\[42rem\\]')).toBeInTheDocument();
  });
});
