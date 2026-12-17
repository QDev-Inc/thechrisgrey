import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import BlogPostSkeleton from './BlogPostSkeleton';

describe('BlogPostSkeleton', () => {
  it('should render with aria-hidden="true"', () => {
    const { container } = render(<BlogPostSkeleton />);
    const article = container.querySelector('article');
    expect(article).toBeInTheDocument();
    expect(article).toHaveAttribute('aria-hidden', 'true');
  });

  it('should render as an article element', () => {
    const { container } = render(<BlogPostSkeleton />);
    const article = container.querySelector('article');
    expect(article).not.toBeNull();
  });

  it('should contain shimmer animation classes', () => {
    const { container } = render(<BlogPostSkeleton />);
    const shimmerElements = container.querySelectorAll('.animate-shimmer');
    expect(shimmerElements.length).toBeGreaterThan(0);
  });

  it('should render an aspect-video placeholder for the cover', () => {
    const { container } = render(<BlogPostSkeleton />);
    const videoPlaceholder = container.querySelector('.aspect-video');
    expect(videoPlaceholder).not.toBeNull();
  });

  it('should render multiple skeleton lines for text content', () => {
    const { container } = render(<BlogPostSkeleton />);
    // There should be multiple placeholder divs with shimmer class
    const shimmerDivs = container.querySelectorAll('.animate-shimmer');
    // At least cover + several text lines + tag blocks
    expect(shimmerDivs.length).toBeGreaterThanOrEqual(8);
  });

  it('should render square tag placeholders, matching the square tags on a real row', () => {
    const { container } = render(<BlogPostSkeleton />);
    // The index's tags are square mono chips now, so the placeholder must not
    // promise pills.
    expect(container.querySelectorAll('.rounded-full')).toHaveLength(0);
    expect(container.querySelectorAll('.h-9.animate-shimmer').length).toBeGreaterThanOrEqual(2);
  });
});
