import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import Testimonials from './Testimonials';
import { TESTIMONIALS } from '../data/testimonials';

describe('Testimonials', () => {
  it('renders nothing when there are no testimonials (empty by default)', () => {
    const { container } = render(<Testimonials items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders quotes, authors, and roles when given items', () => {
    render(
      <Testimonials
        items={[
          { quote: 'A clear roadmap in one session.', author: 'Jane Doe', role: 'COO, Acme' },
          { quote: 'Best podcast guest experience.', author: 'John Roe' },
        ]}
      />,
    );
    expect(screen.getByText(/A clear roadmap in one session/)).toBeInTheDocument();
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText(/COO, Acme/)).toBeInTheDocument();
    expect(screen.getByText('John Roe')).toBeInTheDocument();
  });

  it('uses the default global list when no items prop is given', () => {
    // TESTIMONIALS is the default. It is empty until real quotes exist, so the
    // component renders nothing; once quotes are added it renders them.
    const { container } = render(<Testimonials />);
    if (TESTIMONIALS.length === 0) {
      expect(container).toBeEmptyDOMElement();
    } else {
      expect(screen.getByText(new RegExp(TESTIMONIALS[0].author))).toBeInTheDocument();
    }
  });

  it('section uses content-visibility: auto for below-fold rendering (VAL-PERF-010)', () => {
    // The Testimonials section is always below the fold (social proof), so it
    // carries the cv-below-fold utility which applies content-visibility: auto
    // + contain-intrinsic-size to skip rendering work until scrolled near.
    const { container } = render(<Testimonials items={[{ quote: 'Great work.', author: 'Jane Doe', role: 'CEO' }]} />);
    const section = container.querySelector('section');
    expect(section).toBeInTheDocument();
    expect(section?.className).toContain('cv-below-fold');
  });
});
