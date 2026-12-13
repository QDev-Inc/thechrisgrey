import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ClaudeChangelog from './ClaudeChangelog';
import changelog from '../../data/generatedClaudeChangelog.json';

const items = [
  { title: 'Newest release', url: 'https://claude.com/changelog/newest', publishedAt: '2026-12-10T18:47:29.000Z' },
  { title: 'Earlier release', url: 'https://claude.com/changelog/earlier', publishedAt: '2026-12-01T09:00:00.000Z' },
];

describe('ClaudeChangelog', () => {
  it('lists each entry as a link to its changelog page with a formatted date', () => {
    render(<ClaudeChangelog items={items} />);
    const link = screen.getByRole('link', { name: /newest release/i });
    expect(link).toHaveAttribute('href', 'https://claude.com/changelog/newest');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('Dec 10, 2026')).toBeInTheDocument();
    expect(screen.getByText('Dec 1, 2026')).toBeInTheDocument();
  });

  it('links to the full changelog and the RSS feed', () => {
    render(<ClaudeChangelog items={items} />);
    expect(screen.getByRole('link', { name: /full changelog/i })).toHaveAttribute(
      'href',
      'https://claude.com/changelog',
    );
    expect(screen.getByRole('link', { name: /rss feed/i })).toHaveAttribute(
      'href',
      'https://claude.com/changelog/rss.xml',
    );
  });

  it('respects the limit', () => {
    render(<ClaudeChangelog items={items} limit={1} />);
    expect(screen.queryByRole('link', { name: /earlier release/i })).not.toBeInTheDocument();
  });

  it('never renders a link that leaves the Claude changelog', () => {
    render(
      <ClaudeChangelog
        items={[{ title: 'Bad', url: 'https://evil.example/x', publishedAt: '2026-12-10T00:00:00.000Z' }, ...items]}
      />,
    );
    expect(screen.queryByRole('link', { name: /bad/i })).not.toBeInTheDocument();
  });

  it('renders nothing when there are no entries', () => {
    const { container } = render(<ClaudeChangelog items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('the checked-in data file has valid entries, newest first', () => {
    expect(changelog.items.length).toBeGreaterThan(0);
    const dates = changelog.items.map((i) => i.publishedAt);
    expect([...dates].sort().reverse()).toEqual(dates);
    changelog.items.forEach((i) => {
      expect(i.url.startsWith('https://claude.com/changelog/')).toBe(true);
      expect(i.title.length).toBeGreaterThan(0);
    });
  });
});
