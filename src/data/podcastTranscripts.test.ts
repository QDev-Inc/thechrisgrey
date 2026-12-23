import { describe, it, expect } from 'vitest';
import { PODCAST_EPISODES } from './podcastEpisodes';
import { transcriptPathFor } from './podcastTranscripts';
import { episodeAnchorId } from '../utils/episodeAnchor';

describe('transcriptPathFor', () => {
  it("gives every episode on /podcast its transcript, named after the episode's row", () => {
    // Captions not fetched yet (see scripts/generate-podcast-transcripts.test.mjs).
    const awaiting = ['yt-J5jxLSJSBCs', 'yt-If2zqyEzJHc'];
    for (const episode of PODCAST_EPISODES) {
      const path = awaiting.includes(episode.id) ? undefined : `/podcast/transcripts/${episodeAnchorId(episode)}.txt`;
      expect(transcriptPathFor(episode), episode.title).toBe(path);
    }
  });

  it('gives nothing for an episode without a transcript', () => {
    expect(transcriptPathFor({ id: 'ep-unknown' })).toBeUndefined();
  });
});
