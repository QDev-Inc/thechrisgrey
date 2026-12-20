import { describe, it, expect } from 'vitest';
import { episodeAnchorId, episodeHref } from './episodeAnchor';
import { PODCAST_EPISODES } from '../data/podcastEpisodes';

describe('episodeAnchorId', () => {
  it('names a season 1 episode by its number alone', () => {
    expect(episodeAnchorId({ title: 'Anything', episodeNumber: 9, seasonNumber: 1 })).toBe('episode-9');
    expect(episodeAnchorId({ title: 'Anything', episodeNumber: 4 })).toBe('episode-4');
  });

  it('keeps the id when the title is edited', () => {
    expect(episodeAnchorId({ title: 'Old title', episodeNumber: 3, seasonNumber: 1 })).toBe(
      episodeAnchorId({ title: 'New title', episodeNumber: 3, seasonNumber: 1 }),
    );
  });

  it('gives a later season its own ids, so they never collide with season 1', () => {
    expect(episodeAnchorId({ title: 'x', episodeNumber: 1, seasonNumber: 2 })).toBe('season-2-episode-1');
  });

  it('falls back to the title slug, then to the list, without a usable number', () => {
    expect(episodeAnchorId({ title: 'Special Edition: VA Rating', episodeNumber: null })).toBe(
      'episode-special-edition-va-rating',
    );
    expect(episodeAnchorId({ title: 'x', episodeNumber: 0 })).toBe('episode-x');
    expect(episodeAnchorId({ title: '' })).toBe('all-episodes');
  });

  it('gives every bundled episode a distinct slug-form id', () => {
    const ids = PODCAST_EPISODES.map(episodeAnchorId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });
});

describe('episodeHref', () => {
  it('points at the row on /podcast', () => {
    expect(episodeHref({ title: 'x', episodeNumber: 9, seasonNumber: 1 })).toBe('/podcast#episode-9');
  });
});
