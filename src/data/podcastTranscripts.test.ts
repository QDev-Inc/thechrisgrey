import { describe, it, expect } from 'vitest';
import { PODCAST_EPISODES } from './podcastEpisodes';
import { transcriptPathFor } from './podcastTranscripts';
import { episodeAnchorId } from '../utils/episodeAnchor';

describe('transcriptPathFor', () => {
  it("gives every episode on /podcast its transcript, named after the episode's row", () => {
    for (const episode of PODCAST_EPISODES) {
      expect(transcriptPathFor(episode), episode.title).toBe(`/podcast/transcripts/${episodeAnchorId(episode)}.txt`);
    }
  });

  it('gives nothing for an episode without a transcript', () => {
    expect(transcriptPathFor({ id: 'ep-unknown' })).toBeUndefined();
  });
});
