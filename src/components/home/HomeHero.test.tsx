import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HomeHero, { QdevBand } from './HomeHero';

vi.mock('gsap', () => ({
  default: {
    registerPlugin: vi.fn(),
    context: (callback: () => void) => {
      callback();
      return { revert: vi.fn() };
    },
    timeline: () => ({ to: vi.fn() }),
    utils: { toArray: () => [] },
  },
}));

vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: {} }));

const renderHero = () =>
  render(
    <MemoryRouter>
      <HomeHero />
      <QdevBand />
    </MemoryRouter>,
  );

describe('HomeHero', () => {
  it('restores the original PNG if a responsive portrait cannot load', () => {
    renderHero();
    const portrait = screen.getByRole('img', { name: 'Christian Perez' });
    fireEvent.error(portrait);
    expect(portrait).not.toHaveAttribute('srcset');
    expect(portrait).toHaveAttribute('src', '/press-kit/headshots/Professional%20Headshot.png');
    fireEvent.error(portrait);
    expect(portrait).toHaveAttribute('src', '/press-kit/headshots/Professional%20Headshot.png');
  });

  it('presents a complete accessible introduction without relying on a video or canvas', () => {
    const { container } = renderHero();

    expect(screen.getByRole('heading', { level: 1, name: /christian perez/i })).toBeInTheDocument();
    expect(screen.getByText(/founder.*operator.*builder/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /the story/i })).toHaveAttribute('href', '/about');
    expect(screen.getByRole('link', { name: /discuss a project/i })).toHaveAttribute('href', '/contact');
    expect(screen.getByRole('img', { name: 'Christian Perez' })).toHaveAttribute(
      'src',
      expect.stringContaining('hero-portrait-960.jpg'),
    );
    expect(container.querySelector('video, canvas')).toBeNull();
  });

  it('leads with QDEV INC, linked to quantumdev.io in a new tab', () => {
    renderHero();

    expect(screen.getByRole('heading', { level: 2, name: 'QDEV INC' })).toBeInTheDocument();
    const qdevLinks = screen.getAllByRole('link').filter((l) => l.getAttribute('href') === 'https://quantumdev.io');
    expect(qdevLinks).toHaveLength(2);
    qdevLinks.forEach((link) => {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });
  });
});
