import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Talks from '../Talks';
import { TALKS } from '../../../data/talks';

describe('Talks', () => {
  const talk = TALKS[0];

  it('lists the talks newest first, so the first is the one /contact calls recent', () => {
    const years = TALKS.map((entry) => Number(entry.year));
    years.forEach((year) => expect(Number.isInteger(year)).toBe(true));
    expect(years).toEqual([...years].sort((a, b) => b - a));
  });

  it('shows the deck title, audience and cover slide', () => {
    render(<Talks />);
    expect(screen.getByRole('heading', { level: 3, name: talk.title })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(talk.audience))).toBeInTheDocument();
    expect(screen.getByAltText(talk.cover.alt)).toBeInTheDocument();
  });

  it('swaps the large slide when a thumbnail is pressed', async () => {
    render(<Talks />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(talk.slides.length + 1);
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(buttons[2]);

    expect(buttons[2]).toHaveAttribute('aria-pressed', 'true');
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'false');
    const figure = screen.getByRole('figure');
    expect(within(figure).getByAltText(talk.slides[1].alt)).toBeInTheDocument();
    expect(figure).toHaveTextContent('Slide 03 of 06 shown');
  });

  it('renders nothing for an empty list', () => {
    expect(render(<Talks talks={[]} />).container).toBeEmptyDOMElement();
  });
});
