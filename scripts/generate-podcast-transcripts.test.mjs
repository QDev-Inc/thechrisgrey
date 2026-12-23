import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import {
  ARCHIVE_PATH,
  EPISODES_PATH,
  MANIFEST_PATH,
  distFile,
  episodeLabel,
  formatTimestamp,
  formatTranscript,
  manifestFor,
  planTranscripts,
  transcriptsByVideo,
} from './generate-podcast-transcripts.js';
import { episodeAnchorId } from '../src/utils/episodeAnchor.ts';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf-8'));
const committedEpisodes = () => readJson(EPISODES_PATH).episodes;
const committedArchive = () => readJson(ARCHIVE_PATH);

const VIDEO_A = 'aaaaaaaaaaa';
const VIDEO_B = 'bbbbbbbbbbb';
const episode = (videoId, n, extra = {}) => ({
  id: `yt-${videoId}`,
  videoId,
  title: `Episode ${n} title`,
  publishedAt: '2026-02-20',
  duration: '40:12',
  episodeNumber: n,
  seasonNumber: 1,
  ...extra,
});
const archive = (...episodes) => ({
  version: 1,
  episodes: episodes.map(([videoId, chunks]) => ({ videoId, episodeTitle: 'x', episodeNumber: 0, chunks })),
});

describe('the committed episodes and transcript snapshot', () => {
  const { plan, missing } = planTranscripts({
    episodes: committedEpisodes(),
    archive: committedArchive(),
    anchorId: episodeAnchorId,
  });

  // Listed before their captions could be fetched (YouTube refuses them from a
  // cloud host). Newest first; remove each as its transcript is committed.
  const AWAITING_TRANSCRIPT = ['J5jxLSJSBCs', 'If2zqyEzJHc'];

  it('publish one transcript file per episode in generatedEpisodes.json', () => {
    const episodes = committedEpisodes();
    // An episode here without a transcript: run scripts/ingest-podcast-transcripts.mjs
    // and commit lambda/chat-stream/podcast-index.json.
    expect(missing.map((e) => e.videoId)).toEqual(AWAITING_TRANSCRIPT);
    const transcribed = episodes.filter((e) => !AWAITING_TRANSCRIPT.includes(e.videoId));
    expect(plan.map((entry) => entry.id)).toEqual(transcribed.map((e) => e.id));
    expect(new Set(plan.map((entry) => entry.path)).size).toBe(transcribed.length);
    for (const entry of plan) {
      const source = episodes.find((e) => e.id === entry.id);
      expect(entry.path).toBe(`/podcast/transcripts/${episodeAnchorId(source)}.txt`);
      expect(entry.chunks.length).toBeGreaterThan(0);
    }
  });

  it('match the list the episode rows link from (src/data/generatedPodcastTranscripts.json)', () => {
    // Stale: run node scripts/generate-podcast-transcripts.js.
    expect(readJson(MANIFEST_PATH)).toEqual(manifestFor(plan));
  });
});

describe('planTranscripts', () => {
  const chunks = [
    { startSeconds: 20, text: 'Hello  and\nwelcome.' },
    { startSeconds: 65, text: 'Second passage.' },
  ];

  it('names each file after the episode row and keeps the episode order', () => {
    const { plan, missing } = planTranscripts({
      episodes: [episode(VIDEO_B, 2), episode(VIDEO_A, 1)],
      archive: archive([VIDEO_A, chunks], [VIDEO_B, chunks]),
      anchorId: episodeAnchorId,
    });
    expect(missing).toEqual([]);
    expect(plan.map((e) => e.path)).toEqual([
      '/podcast/transcripts/episode-2.txt',
      '/podcast/transcripts/episode-1.txt',
    ]);
    expect(plan[0]).toMatchObject({
      episodeUrl: 'https://thechrisgrey.com/podcast#episode-2',
      youtubeUrl: `https://www.youtube.com/watch?v=${VIDEO_B}`,
    });
    expect(plan[0].chunks[0].text).toBe('Hello and welcome.');
  });

  it('gives a later season its own file name, as its row has its own anchor', () => {
    const { plan } = planTranscripts({
      episodes: [episode(VIDEO_A, 1, { seasonNumber: 2 })],
      archive: archive([VIDEO_A, chunks]),
      anchorId: episodeAnchorId,
    });
    expect(plan[0].path).toBe('/podcast/transcripts/season-2-episode-1.txt');
  });

  it('leaves out, and reports, an episode the snapshot has not caught up with', () => {
    const { plan, missing } = planTranscripts({
      episodes: [episode(VIDEO_B, 2), episode(VIDEO_A, 1)],
      archive: archive([VIDEO_A, chunks]),
      anchorId: episodeAnchorId,
    });
    expect(plan.map((e) => e.videoId)).toEqual([VIDEO_A]);
    expect(missing.map((e) => e.videoId)).toEqual([VIDEO_B]);
  });

  it('refuses an unnumbered episode with a transcript (its row anchor would follow the title)', () => {
    expect(() =>
      planTranscripts({
        episodes: [episode(VIDEO_A, undefined)],
        archive: archive([VIDEO_A, chunks]),
        anchorId: episodeAnchorId,
      }),
    ).toThrow(/no episode number/);
  });

  it('refuses two episodes that would write the same file', () => {
    expect(() =>
      planTranscripts({
        episodes: [episode(VIDEO_A, 1), episode(VIDEO_B, 1)],
        archive: archive([VIDEO_A, chunks], [VIDEO_B, chunks]),
        anchorId: episodeAnchorId,
      }),
    ).toThrow(/two episodes/);
  });
});

describe('transcriptsByVideo', () => {
  it.each([
    ['a wrong version', { version: 2, episodes: [] }],
    ['a bad video id', archive(['short', [{ startSeconds: 0, text: 'x' }]])],
    ['no passages', archive([VIDEO_A, []])],
    ['a fractional time', archive([VIDEO_A, [{ startSeconds: 1.5, text: 'x' }]])],
    [
      'times out of order',
      archive([
        VIDEO_A,
        [
          { startSeconds: 9, text: 'x' },
          { startSeconds: 3, text: 'y' },
        ],
      ]),
    ],
    ['an empty passage', archive([VIDEO_A, [{ startSeconds: 0, text: '  ' }]])],
    [
      'a repeated video',
      archive([VIDEO_A, [{ startSeconds: 0, text: 'x' }]], [VIDEO_A, [{ startSeconds: 0, text: 'x' }]]),
    ],
  ])('refuses a snapshot with %s', (_label, input) => {
    expect(() => transcriptsByVideo(input)).toThrow();
  });
});

describe('formatTranscript', () => {
  const [entry] = planTranscripts({
    episodes: [episode(VIDEO_A, 9, { title: 'Service Beyond the Military: Brittinie Wick' })],
    archive: archive([
      VIDEO_A,
      [
        { startSeconds: 20, text: 'I want to read a little bit about Britney Wick.' },
        { startSeconds: 3725, text: 'Thanks for listening.' },
      ],
    ]),
    anchorId: episodeAnchorId,
  }).plan;
  const text = formatTranscript(entry);
  const lines = text.split('\n');

  it('opens with the title, then the YouTube URL and the episode row', () => {
    expect(lines[0]).toBe('The Vector Podcast, Episode 9: Service Beyond the Military: Brittinie Wick');
    expect(text).toContain(`Watch on YouTube: https://www.youtube.com/watch?v=${VIDEO_A}\n`);
    expect(text).toContain('Episode page: https://thechrisgrey.com/podcast#episode-9\n');
    expect(text).toContain('This transcript: https://thechrisgrey.com/podcast/transcripts/episode-9.txt\n');
    expect(text).toContain('Published: 2026-02-20\nLength: 40:12\n');
  });

  it('says it is an automatic transcript that has not been proofread, before any passage', () => {
    const notice = text.indexOf('Auto-generated transcript.');
    expect(notice).toBeGreaterThan(0);
    expect(text).toMatch(/has not been proofread/);
    expect(notice).toBeLessThan(text.indexOf('[00:20]'));
    // How to open the recording at a passage, with the first passage as the example.
    expect(text).toContain(`https://www.youtube.com/watch?v=${VIDEO_A}&t=20s for [00:20]`);
  });

  it('gives every passage with its time in the recording, and ends with a newline', () => {
    expect(lines).toContain('[00:20] I want to read a little bit about Britney Wick.');
    expect(lines).toContain('[1:02:05] Thanks for listening.');
    expect(text.endsWith('\n')).toBe(true);
  });
});

describe('helpers', () => {
  it('formatTimestamp pads minutes and seconds and adds hours from the first hour on', () => {
    expect(formatTimestamp(0)).toBe('[00:00]');
    expect(formatTimestamp(65)).toBe('[01:05]');
    expect(formatTimestamp(3599)).toBe('[59:59]');
    expect(formatTimestamp(3600)).toBe('[1:00:00]');
  });

  it('episodeLabel names the season only from the second on', () => {
    expect(episodeLabel({ episodeNumber: 9, seasonNumber: 1 })).toBe('Episode 9');
    expect(episodeLabel({ episodeNumber: 9, seasonNumber: null })).toBe('Episode 9');
    expect(episodeLabel({ episodeNumber: 1, seasonNumber: 2 })).toBe('Season 2, Episode 1');
  });

  it('distFile maps a site path under dist/', () => {
    expect(distFile('/podcast/transcripts/episode-9.txt', '/out')).toBe('/out/podcast/transcripts/episode-9.txt');
  });
});
