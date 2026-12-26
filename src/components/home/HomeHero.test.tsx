import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import gsap from 'gsap';
import HomeHero from './HomeHero';
import QdevBand from './QdevBand';
import { launcherClearanceRegions } from '../chat/launcherClearance';

vi.mock('../../assets/portrait-cutout-1200.webp?responsive', () => ({
  default: {
    fallback: { src: '/assets/portrait-cutout-1200w.png', width: 1200, height: 1369 },
    avif: [
      { src: '/assets/portrait-cutout-480w.avif', width: 480 },
      { src: '/assets/portrait-cutout-1200w.avif', width: 1200 },
    ],
    webp: [
      { src: '/assets/portrait-cutout-480w.webp', width: 480 },
      { src: '/assets/portrait-cutout-1200w.webp', width: 1200 },
    ],
    width: 1200,
    height: 1369,
  },
}));
vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

const renderHero = () =>
  render(
    <MemoryRouter>
      <HomeHero />
      <QdevBand />
    </MemoryRouter>,
  );

describe('HomeHero', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('serves the cutout as AVIF and WebP at every width, sized to the figure, as the LCP image', () => {
    renderHero();
    const portrait = screen.getByRole('img', { name: 'Christian Perez' });
    const sources = [...portrait.closest('picture')!.querySelectorAll('source')];

    expect(sources.map((source) => source.type)).toEqual(['image/avif', 'image/webp']);
    expect(sources[0]).toHaveAttribute(
      'srcset',
      '/assets/portrait-cutout-480w.avif 480w, /assets/portrait-cutout-1200w.avif 1200w',
    );
    expect(sources[1]).toHaveAttribute(
      'srcset',
      '/assets/portrait-cutout-480w.webp 480w, /assets/portrait-cutout-1200w.webp 1200w',
    );
    sources.forEach((source) => expect(source).toHaveAttribute('sizes', '(min-width: 1024px) 50vw, 100vw'));
    expect(portrait).toHaveAttribute('src', '/assets/portrait-cutout-1200w.png');
    expect(portrait).toHaveAttribute('fetchpriority', 'high');
    expect(portrait).toHaveAttribute('loading', 'eager');
    expect(portrait).toHaveAttribute('width', '1200');
    expect(portrait).toHaveAttribute('height', '1369');
  });

  it('falls back to the transparent PNG cutout, not a colour photograph, if a source cannot load', () => {
    renderHero();
    const portrait = screen.getByRole('img', { name: 'Christian Perez' });

    fireEvent.error(portrait);

    expect(portrait.closest('picture')!.querySelectorAll('source')).toHaveLength(0);
    expect(portrait).toHaveAttribute('src', '/assets/portrait-cutout-1200w.png');
    // A failing fallback does not loop.
    fireEvent.error(portrait);
    expect(portrait).toHaveAttribute('src', '/assets/portrait-cutout-1200w.png');
  });

  it('falls back to the PNG cutout when a source failed before hydration attached onError', () => {
    // The prerendered portrait can settle broken before React is listening, so
    // no error event ever reaches it: the mount check has to catch it.
    const proto = HTMLImageElement.prototype;
    const spies = [
      vi.spyOn(proto, 'complete', 'get').mockReturnValue(true),
      vi.spyOn(proto, 'naturalWidth', 'get').mockReturnValue(0),
      vi.spyOn(proto, 'currentSrc', 'get').mockReturnValue('/assets/portrait-cutout-1200w.avif'),
    ];
    try {
      renderHero();
      const portrait = screen.getByRole('img', { name: 'Christian Perez' });

      expect(portrait.closest('picture')!.querySelectorAll('source')).toHaveLength(0);
      expect(portrait).toHaveAttribute('src', '/assets/portrait-cutout-1200w.png');
    } finally {
      spies.forEach((spy) => spy.mockRestore());
    }
  });

  it('keeps the AVIF and WebP sources when the portrait loaded or is still loading at mount', () => {
    const proto = HTMLImageElement.prototype;
    for (const [complete, naturalWidth] of [
      [true, 1200],
      [false, 0],
    ] as const) {
      const spies = [
        vi.spyOn(proto, 'complete', 'get').mockReturnValue(complete),
        vi.spyOn(proto, 'naturalWidth', 'get').mockReturnValue(naturalWidth),
        vi.spyOn(proto, 'currentSrc', 'get').mockReturnValue('/assets/portrait-cutout-1200w.avif'),
      ];
      try {
        const { unmount } = renderHero();
        const portrait = screen.getByRole('img', { name: 'Christian Perez' });
        expect(portrait.closest('picture')!.querySelectorAll('source')).toHaveLength(2);
        unmount();
      } finally {
        spies.forEach((spy) => spy.mockRestore());
      }
    }
  });

  it('presents a complete accessible introduction without relying on a video or canvas', () => {
    const { container } = renderHero();

    expect(screen.getByRole('heading', { level: 1, name: /christian perez/i })).toBeInTheDocument();
    // The name once: the artwork letters are outside the heading, so its text
    // (what extraction and Markdown read) is not "Christian PerezChristianPerez".
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Christian Perez');
    expect(screen.getAllByText(/founder · green beret · builder/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /the story/i })).toHaveAttribute('href', '/about');
    expect(screen.getByRole('link', { name: /discuss a project/i })).toHaveAttribute(
      'href',
      '/contact?intent=project#send-a-message',
    );
    expect(screen.getByRole('img', { name: 'Christian Perez' })).toHaveAttribute(
      'src',
      expect.stringContaining('portrait-cutout-1200w.png'),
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

  describe('entrance', () => {
    const order = (el: Element) => (el as HTMLElement).style.getPropertyValue('--i');

    it('leaves the entrance to CSS: no GSAP from() tween or intro timeline hides painted markup', () => {
      renderHero();

      // A from() run after hydration hid the prerendered name and CTAs, then
      // animated them back (VIS-02). The entrance is the .motion-ok CSS now.
      expect(gsap.from).not.toHaveBeenCalled();
      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('keeps the scroll drift, which still needs GSAP', () => {
      renderHero();

      const drifted = vi.mocked(gsap.to).mock.calls.map(([target]) => target);
      expect(drifted).toEqual(expect.arrayContaining(['[data-hero-back]', '[data-hero-front]', '[data-hero-figure]']));
    });

    it('numbers every letter of the name in one sequence across both words', () => {
      const { container } = renderHero();

      const letters = [...container.querySelectorAll('[data-hero-letter]')];
      expect(letters.map((el) => el.textContent).join('')).toBe('ChristianPerez');
      expect(letters.map(order)).toEqual(letters.map((_, index) => String(index)));
    });

    it('orders the fading copy, the CTAs included, in document order', () => {
      const { container } = renderHero();

      const fades = [...container.querySelectorAll('[data-hero-fade]')];
      expect(fades.map(order)).toEqual(fades.map((_, index) => String(index)));
      expect(screen.getByRole('link', { name: /the story/i })).toHaveAttribute('data-hero-fade');
      expect(fades.some((el) => el.contains(screen.getByRole('link', { name: /discuss a project/i })))).toBe(true);
    });

    it('carries the stagger order in the server markup the prerender saves', () => {
      const html = renderToStaticMarkup(
        <MemoryRouter>
          <HomeHero />
        </MemoryRouter>,
      );

      expect(html).toContain('style="--i:13">z</span>');
      expect(html).toContain('data-hero-fade="true" style="--i:6"');
    });

    it('renders the name, portrait and copy in their final, visible state', () => {
      const { container } = renderHero();

      // Nothing is hidden by markup: only the .motion-ok stylesheet animates it.
      const animated = container.querySelectorAll<HTMLElement>(
        '[data-hero-letter], [data-hero-fade], [data-hero-portrait]',
      );
      expect(animated.length).toBeGreaterThan(0);
      animated.forEach((el) => {
        expect(el.style.opacity).toBe('');
        expect(el.style.transform).toBe('');
        expect(el.style.visibility).toBe('');
      });
    });

    it('never hands GSAP an element the CSS entrance animates', () => {
      // GSAP folds the computed translate/scale of a mid-entrance element into
      // the inline transform it writes and never lets go: the pointer parallax
      // on the portrait left it shifted 15-24px and scaled 1.02-1.03 for good.
      const fine = '(hover: hover) and (pointer: fine)';
      const matchMedia = vi
        .spyOn(window, 'matchMedia')
        .mockImplementation((query: string) => ({ matches: query === fine, media: query }) as MediaQueryList);
      const quickTo = vi.spyOn(gsap, 'quickTo');
      const { container } = renderHero();

      const targets = [
        ...quickTo.mock.calls.map(([target]) => target),
        ...vi.mocked(gsap.to).mock.calls.map(([target]) => target),
        ...vi.mocked(gsap.set).mock.calls.map(([target]) => target),
      ];
      // The parallax ran: the three depths, the portrait's through its wrapper.
      expect(quickTo.mock.calls.map(([target]) => target)).toEqual([
        '[data-hero-back]',
        '[data-hero-figure]',
        '[data-hero-front]',
      ]);
      const entrance = '[data-hero-letter], [data-hero-portrait], [data-hero-fade]';
      for (const target of targets) {
        expect(typeof target).toBe('string');
        const elements = [...container.querySelectorAll(target as string)];
        expect(elements.length, `${String(target)} matches nothing`).toBeGreaterThan(0);
        elements.forEach((el) => expect(el.matches(entrance), `${String(target)} runs a CSS entrance`).toBe(false));
      }
      matchMedia.mockRestore();
      quickTo.mockRestore();
    });
  });

  describe('chat launcher clearance', () => {
    it('reserves the CTAs and the story link while mounted, and releases them on unmount', () => {
      const { unmount } = renderHero();

      const regions = launcherClearanceRegions();
      const actions = screen.getByRole('link', { name: /discuss a project/i }).parentElement;
      expect(actions).toContainElement(screen.getByRole('link', { name: /see what qdev is building/i }));
      expect(regions).toEqual(expect.arrayContaining([actions, screen.getByRole('link', { name: /the story/i })]));
      expect(regions).toHaveLength(2);

      unmount();
      expect(launcherClearanceRegions()).toEqual([]);
    });
  });

  describe('consent strip clearance', () => {
    it('grows the introduction block by the strip height, so the strip never covers the story link', () => {
      renderHero();

      const block = screen.getByRole('link', { name: /the story/i }).closest('.band-ink');
      expect(block).not.toBeNull();
      const classes = block!.className.split(/\s+/);
      // Phones (in flow at the hero's foot) and desktop (pinned to the bottom edge).
      expect(classes).toContain('pb-[calc(2rem+var(--consent-bottom,0px))]');
      expect(classes).toContain('lg:pb-[calc(2.25rem+var(--consent-bottom,0px))]');
      expect(classes.filter((name) => /^(lg:)?py-/.test(name))).toEqual([]);
    });
  });
});
