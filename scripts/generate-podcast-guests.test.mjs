import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { generatePodcastGuests, QUERY, PODCAST_PROJECT_ID } from './generate-podcast-guests.js';
import { PODCAST_GUESTS_QUERY } from '../src/sanity/queries';
import { SANITY_PROJECTS } from '../src/sanity/schemas';

const guest = (name, order) => ({
  _id: `guest-${order}`,
  name,
  role: 'Founder',
  branch: 'army',
  episodeUrl: null,
  image: null,
  linkedinUrl: null,
  instagramUrl: null,
  websiteUrl: null,
  websiteLabel: null,
  order,
});

let dir;
let outputPath;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'podcast-guests-'));
  outputPath = join(dir, 'generatedPodcastGuests.json');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('generatePodcastGuests', () => {
  it('writes the fetched guests, dropping any the card cannot render', async () => {
    const result = await generatePodcastGuests({
      fetchGuests: async () => [guest('Riley', 1), { ...guest('No role', 2), role: null }, guest('Brittinie', 3)],
      outputPath,
    });

    expect(result).toEqual({ status: 'written', count: 2 });
    expect(JSON.parse(readFileSync(outputPath, 'utf-8')).map((g) => g.name)).toEqual(['Riley', 'Brittinie']);
  });

  it('keeps the committed guests when the fetch fails', async () => {
    const committed = [guest('Riley', 1)];
    writeFileSync(outputPath, JSON.stringify(committed, null, 2) + '\n', 'utf-8');

    const result = await generatePodcastGuests({
      fetchGuests: async () => {
        throw new Error('ECONNRESET');
      },
      outputPath,
    });

    expect(result.status).toBe('kept');
    expect(JSON.parse(readFileSync(outputPath, 'utf-8'))).toEqual(committed);
  });
});

describe('QUERY', () => {
  const normalize = (query) => query.replace(/\s+/g, ' ').trim();

  it('is the podcast page query', () => {
    expect(normalize(QUERY)).toBe(normalize(PODCAST_GUESTS_QUERY));
  });

  it('reads the podcast project, not the blog one', () => {
    expect(PODCAST_PROJECT_ID).toBe(SANITY_PROJECTS.podcast.projectId);
  });
});
