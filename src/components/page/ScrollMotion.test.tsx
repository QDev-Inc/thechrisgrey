import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import gsap from 'gsap';
import { HeroIntro } from './ScrollMotion';
import { staggerStyle } from '../../utils/motion';

vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

describe('HeroIntro', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderIntro = () =>
    render(
      <HeroIntro className="relative">
        <h1>Altivum Inc.</h1>
        <p data-aio-summary>Summary</p>
        <div data-intro style={staggerStyle(1)}>
          Actions
        </div>
      </HeroIntro>,
    );

  it('marks its wrapper for the CSS entrance and keeps the className', () => {
    const { container } = renderIntro();

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveAttribute('data-hero-intro');
    expect(wrapper).toHaveClass('relative');
  });

  it('runs no GSAP entrance, so the hydrated heading is never hidden and replayed', () => {
    renderIntro();

    expect(gsap.from).not.toHaveBeenCalled();
    expect(gsap.timeline).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1 }).getAttribute('style')).toBeNull();
  });

  it("passes each follower's stagger order through as --i", () => {
    renderIntro();

    expect(screen.getByText('Actions').style.getPropertyValue('--i')).toBe('1');
  });
});
