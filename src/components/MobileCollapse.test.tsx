import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MobileCollapse from './MobileCollapse';

const renderCollapse = () =>
  render(
    <MobileCollapse label="Show full timeline">
      <p>First entry</p>
      <a href="/later">Later entry</a>
    </MobileCollapse>,
  );

describe('MobileCollapse', () => {
  it('keeps all content in the DOM while collapsed, for crawlers and anchors', () => {
    renderCollapse();
    expect(screen.getByText('First entry')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Later entry' })).toBeInTheDocument();
  });

  it('clips only below the md breakpoint and hides the button from md up', () => {
    renderCollapse();
    const button = screen.getByRole('button', { name: /show full timeline/i });
    const region = document.getElementById(button.getAttribute('aria-controls')!)!;
    // Every clipping class is max-md scoped, so desktop renders in full.
    expect(region.className).toContain('max-md:overflow-hidden');
    expect(region.className).toMatch(/max-md:max-h-/);
    expect(region.className).not.toMatch(/(^|\s)overflow-hidden/);
    expect(button.parentElement?.className).toContain('md:hidden');
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('expands and removes the button when the button is pressed', () => {
    renderCollapse();
    const button = screen.getByRole('button', { name: /show full timeline/i });
    const region = document.getElementById(button.getAttribute('aria-controls')!)!;
    fireEvent.click(button);
    expect(screen.queryByRole('button', { name: /show full timeline/i })).not.toBeInTheDocument();
    expect(region.className).not.toContain('max-md:overflow-hidden');
  });

  // A sheet narrower than md has no button to press: src/print.css unclips the
  // box by its data attribute, and the fade and the button leave themselves out.
  it('marks the clip box for print, and leaves its fade and button out of it', () => {
    renderCollapse();
    const button = screen.getByRole('button', { name: /show full timeline/i });
    const region = document.getElementById(button.getAttribute('aria-controls')!)!;
    expect(region).toHaveAttribute('data-mobile-collapse');
    expect(button.parentElement).toHaveAttribute('data-print', 'hide');
    const fade = region.querySelector('[aria-hidden="true"]');
    expect(fade).toHaveAttribute('data-print', 'hide');
    expect(fade).not.toContainElement(screen.getByText('First entry'));
  });

  it('expands when keyboard focus moves into clipped content', () => {
    renderCollapse();
    fireEvent.focus(screen.getByRole('link', { name: 'Later entry' }));
    expect(screen.queryByRole('button', { name: /show full timeline/i })).not.toBeInTheDocument();
  });
});
