import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PortableText } from '@portabletext/react';
import {
  bodyHeadingLevels,
  codeBlockSource,
  portableTextComponents,
  portableTextComponentsFor,
} from './PortableTextComponents';
import type { CodeBlock, SanityBlock } from './types';
import { axeViolations } from '../test/axe';

vi.mock('../utils/routeManifest', () => ({
  prefetchRoute: vi.fn(),
}));

const transitionSpy = vi.fn();
vi.mock('../hooks/useViewTransitionNavigate', () => ({
  useViewTransitionNavigate: () => transitionSpy,
}));

// SanityResponsiveImage reaches @sanity/image-url, which parses real asset refs.
// Render a stub that echoes the aspectRatio it was handed so the body-image
// renderer's ratio decision is observable.
vi.mock('../components/SanityResponsiveImage', () => ({
  default: ({ alt, aspectRatio }: { alt: string; aspectRatio?: number }) => (
    <img src="https://mock-image.jpg" alt={alt} data-aspect-ratio={String(aspectRatio)} />
  ),
}));

// The highlighter loads Shiki, which jsdom does not need: a stub that shows
// what the renderer handed it.
vi.mock('../components/HighlightedCodeBlock', () => ({
  default: ({ code, language, filename }: { code: string; language?: string; filename?: string }) => (
    <pre data-testid="code-block" data-language={language ?? ''} data-filename={filename ?? ''}>
      {code}
    </pre>
  ),
}));

// The Portable Text `link` mark renderer is a React component stored on
// `portableTextComponents.marks.link`. Render it directly with a mock `value`
// (the Sanity mark object) and children to exercise its branching logic.
// `text` is the mark's plain text, which the library passes beside the children.
const renderLink = (value: { href?: string; openInNewTab?: boolean }, children = 'link text') => {
  const LinkMark = portableTextComponents.marks!.link as unknown as (props: {
    children: React.ReactNode;
    value: typeof value;
    text: string;
  }) => React.ReactElement;

  return render(
    <MemoryRouter>
      <LinkMark value={value} text={children}>
        {children}
      </LinkMark>
    </MemoryRouter>,
  );
};

const renderImageBlock = (value: unknown) => {
  const ImageBlock = portableTextComponents.types!.image as unknown as (props: {
    value: unknown;
  }) => React.ReactElement | null;

  return render(<ImageBlock value={value} />);
};

const renderBookReference = (value: Record<string, unknown>) => {
  const BookReference = portableTextComponents.types!.bookReference as unknown as (props: {
    value: Record<string, unknown>;
  }) => React.ReactElement;

  return render(<BookReference value={value} />);
};

describe('PortableText link mark', () => {
  it('renders an internal relative path as a ViewTransitionLink (SPA transition)', () => {
    renderLink({ href: '/blog/my-post' });
    const link = screen.getByRole('link', { name: /link text/i });
    expect(link).toHaveAttribute('href', '/blog/my-post');
    // No target/rel — it's an in-app navigation, not a new tab.
    expect(link).not.toHaveAttribute('target');
    expect(link).not.toHaveAttribute('rel');
  });

  it('navigates via SPA transition when an internal link is clicked', () => {
    renderLink({ href: '/blog/my-post' });
    transitionSpy.mockClear();
    fireEvent.click(screen.getByRole('link', { name: /link text/i }));
    expect(transitionSpy).toHaveBeenCalledWith('/blog/my-post');
  });

  it('treats a same-origin absolute URL as internal and extracts the path', () => {
    renderLink({ href: 'https://thechrisgrey.com/blog/same-origin' });
    const link = screen.getByRole('link', { name: /link text/i });
    expect(link).toHaveAttribute('href', '/blog/same-origin');
    expect(link).not.toHaveAttribute('target');
  });

  it('keeps the query and hash of a same-origin absolute URL', () => {
    // Returning the pathname alone silently dropped an author's filter or anchor.
    renderLink({ href: 'https://thechrisgrey.com/blog?series=cloud#part-2' });
    expect(screen.getByRole('link', { name: /link text/i })).toHaveAttribute('href', '/blog?series=cloud#part-2');
  });

  it('renders an external URL as a plain anchor with target=_blank and noopener rel', () => {
    renderLink({ href: 'https://example.com/page' });
    const link = screen.getByRole('link', { name: /link text/i });
    expect(link).toHaveAttribute('href', 'https://example.com/page');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  // Print follows an essay's outbound link with its address (src/print.css).
  it('marks a link whose text is its own address, so print does not set the address twice', () => {
    renderLink({ href: 'https://partyrock.aws/' }, 'https://partyrock.aws/');
    expect(screen.getByRole('link')).toHaveAttribute('data-print', 'plain');
  });

  it('leaves a link with words for its text unmarked, so print follows it with where it goes', () => {
    renderLink({ href: 'https://example.com/page' });
    expect(screen.getByRole('link', { name: /link text/i })).not.toHaveAttribute('data-print');
  });

  it('does NOT SPA-navigate when an external link is clicked', () => {
    renderLink({ href: 'https://example.com/page' });
    transitionSpy.mockClear();
    fireEvent.click(screen.getByRole('link', { name: /link text/i }));
    expect(transitionSpy).not.toHaveBeenCalled();
  });

  it('honors an explicit openInNewTab=true on an internal link (author intent wins)', () => {
    renderLink({ href: '/blog/another', openInNewTab: true });
    const link = screen.getByRole('link', { name: /link text/i });
    // Author wants a new tab — render a plain anchor, not a ViewTransitionLink,
    // so the browser actually opens a new tab instead of SPA-navigating.
    expect(link).toHaveAttribute('href', '/blog/another');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('renders the link with the gold link styling', () => {
    renderLink({ href: '/internal' });
    const link = screen.getByRole('link', { name: /link text/i });
    expect(link.className).toContain('text-accent');
  });

  it('treats a protocol-relative href as EXTERNAL, not as an in-app route', () => {
    // `//evil.com` used to skip the origin comparison entirely and render as a
    // trusted ViewTransitionLink — no target, no rel, and navigate() called with it.
    renderLink({ href: '//evil.com/phish' });
    const link = screen.getByRole('link', { name: /link text/i });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    transitionSpy.mockClear();
    fireEvent.click(link);
    expect(transitionSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['mailto:', 'mailto:someone@example.com'],
    ['tel:', 'tel:+15551234567'],
  ])('renders a %s href as a plain anchor with its scheme intact', (_label, href) => {
    // These were rewritten into in-app routes like /blog/mailto:someone@example.com.
    renderLink({ href });
    const link = screen.getByRole('link', { name: /link text/i });
    expect(link).toHaveAttribute('href', href);

    transitionSpy.mockClear();
    fireEvent.click(link);
    expect(transitionSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['javascript', 'javascript:alert(1)'],
    ['data', 'data:text/html,<script>alert(1)</script>'],
  ])('renders %s: hrefs as plain text, never as a live anchor', (_label, href) => {
    renderLink({ href, openInNewTab: true });
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('link text')).toBeTruthy();
  });

  it('renders plain text when the mark carries no href at all', () => {
    renderLink({});
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('link text')).toBeTruthy();
  });
});

describe('PortableText image block', () => {
  /** jsdom normalizes `aspect-ratio: 0.953` to the `0.953 / 1` ratio form. */
  const reservedRatio = (el: HTMLElement): number => {
    const parts = el.style.aspectRatio.split('/').map((part) => Number(part.trim()));
    return parts.length > 1 ? parts[0] / parts[1] : parts[0];
  };

  const withRatio = (aspectRatio: number) => ({
    _type: 'image',
    asset: {
      _id: 'image-abc-1200x800-jpg',
      url: 'https://cdn.sanity.io/x.jpg',
      metadata: { dimensions: { aspectRatio } },
    },
    alt: 'A screenshot',
  });

  it('reserves a box shaped like the image, not a hardcoded 4:3', () => {
    // A 0.953 portrait used to lose ~28% of its height to object-cover inside a
    // 4:3 box; a 3.8 banner lost ~65% of its width.
    const { container } = renderImageBlock(withRatio(0.953));
    const box = container.querySelector('figure > div') as HTMLElement;

    expect(reservedRatio(box)).toBeCloseTo(0.953, 5);
    expect(container.querySelector('img')).toHaveAttribute('data-aspect-ratio', '0.953');
  });

  it('clamps an extreme portrait so it cannot take over the column', () => {
    const { container } = renderImageBlock(withRatio(0.25));
    const box = container.querySelector('figure > div') as HTMLElement;

    expect(reservedRatio(box)).toBeCloseTo(0.6, 5);
  });

  it('falls back to 4:3 when the asset carries no dimensions', () => {
    const { container } = renderImageBlock({
      _type: 'image',
      asset: { _id: 'image-abc-1200x800-jpg', url: 'https://cdn.sanity.io/x.jpg' },
      alt: 'x',
    });
    const box = container.querySelector('figure > div') as HTMLElement;

    expect(reservedRatio(box)).toBeCloseTo(4 / 3, 5);
  });

  it('renders nothing for an asset ref the URL builder could not parse', () => {
    const { container } = renderImageBlock({ _type: 'image', asset: { _ref: 'x' } });
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('PortableText bookReference link', () => {
  it('links out for an https URL', () => {
    renderBookReference({ title: 'A Book', author: 'An Author', link: 'https://example.com/book' });
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://example.com/book');
  });

  it('renders the card without an anchor for a non-allowlisted scheme', () => {
    renderBookReference({ title: 'A Book', author: 'An Author', link: 'javascript:alert(1)' });
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('A Book')).toBeTruthy();
  });
});

/** A Portable Text block in the given style. */
const block = (style: string, text: string): SanityBlock => ({
  _type: 'block',
  _key: `${style}-${text}`,
  style,
  markDefs: [],
  children: [{ _type: 'span', _key: `${style}-${text}-span`, text, marks: [] }],
});

const renderBody = (body: SanityBlock[]) =>
  render(
    <MemoryRouter>
      <article>
        <h1>The essay</h1>
        <PortableText value={body} components={portableTextComponentsFor(body)} />
      </article>
    </MemoryRouter>,
  );

const headingLevels = () =>
  screen.getAllByRole('heading').map((heading) => [heading.tagName.toLowerCase(), heading.textContent]);

describe('codeBlockSource', () => {
  // Keep these cases in step with the same block in scripts/lib/portable-text.test.mjs:
  // the two readers must agree on every stored shape.
  it('reads the nested shape the Studio stores', () => {
    const block: CodeBlock = {
      _type: 'codeBlock',
      _key: 'a',
      code: { _type: 'code', code: 'print("hi")', language: 'python', filename: 'hello.py' },
    };
    expect(codeBlockSource(block)).toEqual({ code: 'print("hi")', language: 'python', filename: 'hello.py' });
  });

  it('reads the flat shape, with the source and language on the block itself', () => {
    const block: CodeBlock = { _type: 'codeBlock', _key: 'b', code: 'kiro-cli --version', language: 'bash' };
    expect(codeBlockSource(block)).toEqual({ code: 'kiro-cli --version', language: 'bash', filename: undefined });
  });

  it('takes the block’s own filename ahead of the nested one, in either shape', () => {
    expect(
      codeBlockSource({
        _type: 'codeBlock',
        _key: 'c',
        filename: 'run.sh',
        code: { _type: 'code', code: 'ls', filename: 'other.sh' },
      }).filename,
    ).toBe('run.sh');
    expect(codeBlockSource({ _type: 'codeBlock', _key: 'd', filename: 'run.sh', code: 'ls' }).filename).toBe('run.sh');
  });

  it('gives an empty source, never a throw, for a block that stores none', () => {
    const empty = { code: '', language: undefined, filename: undefined };
    expect(codeBlockSource({ _type: 'codeBlock', _key: 'e' })).toEqual(empty);
    expect(codeBlockSource({ _type: 'codeBlock', _key: 'f', code: null } as unknown as CodeBlock)).toEqual(empty);
    expect(codeBlockSource({ _type: 'codeBlock', _key: 'g', code: { _type: 'code' } } as unknown as CodeBlock)).toEqual(
      empty,
    );
  });
});

describe('PortableText codeBlock', () => {
  const renderBody = (blocks: CodeBlock[]) =>
    render(
      <MemoryRouter>
        <PortableText value={blocks} components={portableTextComponents} />
      </MemoryRouter>,
    );

  it('renders the source of both stored shapes, with language and filename', () => {
    renderBody([
      { _type: 'codeBlock', _key: 'n', code: { _type: 'code', code: 'x = 1', language: 'python', filename: 'x.py' } },
      { _type: 'codeBlock', _key: 'f', code: 'curl -fsSL https://cli.kiro.dev/install | bash', language: 'bash' },
    ]);

    const [nested, flat] = screen.getAllByTestId('code-block');
    expect(nested).toHaveTextContent('x = 1');
    expect(nested).toHaveAttribute('data-language', 'python');
    expect(nested).toHaveAttribute('data-filename', 'x.py');
    expect(flat).toHaveTextContent('curl -fsSL https://cli.kiro.dev/install | bash');
    expect(flat).toHaveAttribute('data-language', 'bash');
    expect(flat).toHaveAttribute('data-filename', '');
  });
});

describe('bodyHeadingLevels', () => {
  it('renders the shallowest style used as h2 and closes up the levels below it', () => {
    expect(bodyHeadingLevels([block('h2', 'a'), block('h3', 'b'), block('h4', 'c')])).toEqual(
      new Map([
        ['h2', 2],
        ['h3', 3],
        ['h4', 4],
      ]),
    );
    // A post written in h3s (several real essays are).
    expect(bodyHeadingLevels([block('h3', 'a'), block('normal', 'p'), block('h3', 'b')])).toEqual(new Map([['h3', 2]]));
    // h2 straight to h4 (the tokenomics essay): no skipped level.
    expect(bodyHeadingLevels([block('h2', 'a'), block('h4', 'b')])).toEqual(
      new Map([
        ['h2', 2],
        ['h4', 3],
      ]),
    );
    // An h1 in the body never becomes a second h1.
    expect(bodyHeadingLevels([block('h1', 'a'), block('h3', 'b')])).toEqual(
      new Map([
        ['h1', 2],
        ['h3', 3],
      ]),
    );
  });

  it('ignores paragraphs, quotes and custom blocks, and an empty or missing body', () => {
    expect(
      bodyHeadingLevels([block('normal', 'p'), block('blockquote', 'q'), { _type: 'callout', _key: 'c' }]),
    ).toEqual(new Map());
    expect(bodyHeadingLevels([])).toEqual(new Map());
    expect(bodyHeadingLevels(undefined)).toEqual(new Map());
  });

  it('never goes below h6', () => {
    const body = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((style) => block(style, style));
    expect(bodyHeadingLevels(body).get('h6')).toBe(6);
  });
});

describe('portableTextComponentsFor', () => {
  it('returns the shared components when the levels need no change, and one object per mapping', () => {
    expect(portableTextComponentsFor([block('h2', 'a'), block('h3', 'b')])).toBe(portableTextComponents);
    expect(portableTextComponentsFor(undefined)).toBe(portableTextComponents);
    const h3Only = portableTextComponentsFor([block('h3', 'a')]);
    expect(h3Only).not.toBe(portableTextComponents);
    // Same mapping, different post: the same renderers, so React keeps the article mounted.
    expect(portableTextComponentsFor([block('h3', 'other'), block('normal', 'p')])).toBe(h3Only);
  });

  it('renders a post written in h3s as h2s, keeping the look and the fragment ids', async () => {
    const { container } = renderBody([
      block('h3', 'First point'),
      block('normal', 'Text.'),
      block('h3', 'Second point'),
    ]);
    expect(headingLevels()).toEqual([
      ['h1', 'The essay'],
      ['h2', 'First point'],
      ['h2', 'Second point'],
    ]);
    const first = screen.getByRole('heading', { name: 'First point' });
    expect(first).toHaveAttribute('id', 'first-point');
    // Still the card-title voice the author picked, not the section-break one.
    expect(first).toHaveClass('mt-10');
    expect(first).not.toHaveClass('border-t');
    expect(await axeViolations(container, { rules: { 'heading-order': { enabled: true } } })).toEqual([]);
  });

  it('closes an h2-to-h4 jump to h2 then h3', async () => {
    const { container } = renderBody([block('h2', 'Section'), block('h4', 'Detail'), block('h4', 'More')]);
    expect(headingLevels()).toEqual([
      ['h1', 'The essay'],
      ['h2', 'Section'],
      ['h3', 'Detail'],
      ['h3', 'More'],
    ]);
    expect(screen.getByRole('heading', { name: 'Section' })).toHaveAttribute('id', 'section');
    // An h4 closed up to h3 is linkable like every other h3; a real h4 is not.
    expect(screen.getByRole('heading', { name: 'Detail' })).toHaveAttribute('id', 'detail');
    expect(await axeViolations(container, { rules: { 'heading-order': { enabled: true } } })).toEqual([]);
  });

  it('keeps an already ordered post exactly as written', () => {
    renderBody([block('h2', 'Section'), block('h3', 'Sub'), block('h4', 'Minor')]);
    expect(headingLevels()).toEqual([
      ['h1', 'The essay'],
      ['h2', 'Section'],
      ['h3', 'Sub'],
      ['h4', 'Minor'],
    ]);
    expect(screen.getByRole('heading', { name: 'Minor' })).not.toHaveAttribute('id');
  });
});
