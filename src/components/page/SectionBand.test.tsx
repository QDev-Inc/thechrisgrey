import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { SectionBand } from './PagePrimitives';

describe('SectionBand', () => {
  it('is a section in its tone, printed like any other', () => {
    const { container } = render(
      <SectionBand tone="inverse">
        <p>Copy</p>
      </SectionBand>,
    );
    const band = container.querySelector('section')!;
    expect(band).toHaveClass('band-inverse');
    expect(band).toHaveTextContent('Copy');
    expect(band).not.toHaveAttribute('data-print');
  });

  // A band that is only a player or a control (the Spotify embed on /podcast)
  // would print as an empty heading: it leaves itself out (src/print.css).
  it('leaves itself out of print when it only works on a screen', () => {
    const { container } = render(
      <SectionBand screenOnly>
        <p>Player</p>
      </SectionBand>,
    );
    expect(container.querySelector('section')).toHaveAttribute('data-print', 'hide');
  });
});
