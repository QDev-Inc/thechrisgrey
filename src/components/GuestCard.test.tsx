import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import GuestCard from './GuestCard';
import type { PodcastGuest } from '../sanity';

// Records the size each URL was built for, so the srcset can be read back.
vi.mock('../sanity', () => ({
  podcastUrlFor: () => {
    const params: string[] = [];
    const builder = {
      width: (w: number) => (params.push(`w=${w}`), builder),
      height: (h: number) => (params.push(`h=${h}`), builder),
      auto: () => builder,
      quality: () => builder,
      url: () => `https://cdn.sanity.io/riley.jpg?${params.join('&')}`,
    };
    return builder;
  },
}));

const LQIP =
  'data:image/jpeg;base64,/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8t';

const guest = (overrides: Partial<PodcastGuest> = {}): PodcastGuest => ({
  _id: 'riley',
  name: 'Riley Gruppo',
  role: 'Founder of The STANDARD',
  branch: 'army',
  order: 1,
  episodeUrl: 'https://www.youtube.com/watch?v=x',
  linkedinUrl: 'https://www.linkedin.com/in/x/',
  image: {
    asset: {
      _id: 'image-abc-1024x1024-jpg',
      url: 'https://cdn.sanity.io/images/uaxzdsfa/production/abc-1024x1024.jpg',
      metadata: { lqip: LQIP, dimensions: { width: 1024, height: 1024, aspectRatio: 1 } },
    },
  },
  ...overrides,
});

describe('GuestCard', () => {
  it('shows the guest as a black-and-white 3:4 portrait from the CDN, cut to the sizes the column needs', () => {
    render(<GuestCard guest={guest()} />);
    const portrait = screen.getByAltText('Riley Gruppo');

    // A 1024px square cuts to 768x1024 at 3:4, so 768 is the largest width offered.
    expect(portrait.getAttribute('srcset')).toBe(
      [320, 480, 640, 768]
        .map((w) => `https://cdn.sanity.io/riley.jpg?w=${w}&h=${Math.round((w * 4) / 3)} ${w}w`)
        .join(', '),
    );
    expect(portrait).toHaveAttribute('src', 'https://cdn.sanity.io/riley.jpg?w=768&h=1024');
    expect(portrait).toHaveAttribute('width', '768');
    expect(portrait).toHaveAttribute('height', '1024');
    expect(portrait.getAttribute('sizes')).toMatch(/^\(min-width: 90rem\) 427px, /);
    expect(portrait).toHaveAttribute('loading', 'lazy');
    expect(portrait).toHaveClass('object-cover');
    expect(portrait).not.toHaveClass('grayscale');
    expect(portrait.closest('figure')).toHaveClass('aspect-[3/4]', 'w-full');
  });

  it("shows Sanity's placeholder under the image until it loads", () => {
    render(<GuestCard guest={guest()} />);
    expect(screen.getByAltText('Riley Gruppo').style.backgroundImage).toBe(`url("${LQIP}")`);
  });

  it('leaves out a placeholder that is not an image data URI', () => {
    const image = guest().image!;
    render(
      <GuestCard
        guest={guest({
          image: { ...image, asset: { ...image.asset, metadata: { lqip: 'javascript:alert(1)' } } },
        })}
      />,
    );
    expect(screen.getByAltText('Riley Gruppo').style.backgroundImage).toBe('');
  });

  it('prefers the alt text set in Sanity', () => {
    const image = guest().image!;
    render(<GuestCard guest={guest({ image: { ...image, alt: 'Riley Gruppo at a desk' } })} />);
    expect(screen.getByAltText('Riley Gruppo at a desk')).toBeInTheDocument();
  });

  it('keeps the 3:4 frame with a stand-in when the guest has no photograph', () => {
    const { container } = render(<GuestCard guest={guest({ image: undefined })} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('figure')).toHaveClass('aspect-[3/4]');
  });

  it('sets the name in display type and the role and branch in mono', () => {
    render(<GuestCard guest={guest()} />);
    const name = screen.getByRole('heading', { level: 3, name: 'Riley Gruppo' });
    expect(name).toHaveAttribute('id', 'guest-riley-gruppo');
    expect(name).toHaveClass('type-display');
    expect(screen.getByText('Founder of The STANDARD')).toHaveClass('label-mono');
    expect(screen.getByText('U.S. Army')).toHaveClass('label-mono');
  });

  it('gives every link a 44px target and a name', () => {
    render(<GuestCard guest={guest()} />);
    for (const name of [/watch riley gruppo's episode/i, /riley gruppo on linkedin/i]) {
      expect(screen.getByRole('link', { name })).toHaveClass('size-11');
    }
  });

  describe('scroll wipe', () => {
    let callback: IntersectionObserverCallback | undefined;
    class FakeIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        callback = cb;
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    const report = (target: Element, top: number, isIntersecting = false) =>
      act(() =>
        callback!(
          [{ target, isIntersecting, boundingClientRect: { top } as DOMRectReadOnly } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        ),
      );

    beforeAll(() => vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver));
    afterAll(() => vi.unstubAllGlobals());
    beforeEach(() => document.documentElement.classList.add('motion-ok'));
    afterEach(() => document.documentElement.classList.remove('motion-ok'));

    it("wipes the portrait in with PhotoFrame's reveal, once, when it starts below the viewport", () => {
      render(<GuestCard guest={guest()} />);
      const frame = screen.getByAltText('Riley Gruppo').closest('figure')!;
      expect(frame).toHaveAttribute('data-frame-reveal', 'wipe');
      expect(frame).not.toHaveAttribute('data-enter');

      report(frame, window.innerHeight + 300);
      expect(frame).toHaveAttribute('data-enter', 'armed');
      report(frame, window.innerHeight * 0.7, true);
      expect(frame).toHaveAttribute('data-enter', 'shown');
    });

    it('never hides a portrait on screen when it is measured', () => {
      render(<GuestCard guest={guest()} />);
      const frame = screen.getByAltText('Riley Gruppo').closest('figure')!;
      report(frame, 50);
      expect(frame).not.toHaveAttribute('data-enter');
    });
  });
});
