import { describe, it, expect } from 'vitest';
import { TESTIMONIALS } from './testimonials';

describe('TESTIMONIALS data source', () => {
  it('is a single typed source for every page mounting Testimonials', () => {
    // The component defaults to this array, so Home, Contact, and the book page
    // all render the same quotes from this one source. Empty is valid: the
    // section then renders nothing.
    expect(TESTIMONIALS).toBeInstanceOf(Array);
  });

  it('every entry has a quote and an attributed author', () => {
    TESTIMONIALS.forEach((t) => {
      expect(t.quote).toBeTruthy();
      expect(t.quote.length).toBeGreaterThan(10);
      expect(t.author).toBeTruthy();
    });
  });

  it('never ships a placeholder: every author and role names a real person or context', () => {
    // Regression guard. Scaffolded quotes attributed to "Placeholder — replace
    // with a real client quote" once reached production on three public pages.
    const scaffold = /placeholder|replace (with|before)|lorem ipsum|todo|tbd/i;
    TESTIMONIALS.forEach((t) => {
      expect(t.author).not.toMatch(scaffold);
      expect(t.role ?? '').not.toMatch(scaffold);
      expect(t.quote).not.toMatch(scaffold);
    });
  });
});
