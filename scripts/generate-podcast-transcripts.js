/**
 * Vector Podcast transcripts, published as plain text for readers and agents.
 *
 * Source: lambda/chat-stream/podcast-index.json, the timestamped transcript
 * snapshot that scripts/ingest-podcast-transcripts.mjs writes and Alti's
 * podcast search reads. There is one copy of it, inside the chat Lambda's
 * folder, because the Lambda packagers (scripts/deploy-lambda.sh,
 * scripts/deploy-personal-account.sh) zip that folder whole; this script reads
 * it in place, so the chat search and the published text can never disagree.
 *
 * Every episode in src/data/generatedEpisodes.json whose video has a snapshot
 * entry gets one file, named after the episode's row on /podcast
 * (episodeAnchorId in src/utils/episodeAnchor.ts: `episode-9`, and
 * `season-2-episode-1` once there is a second season):
 *
 *   dist/podcast/transcripts/episode-9.txt
 *
 * Each file opens with the episode's title, date, length, its YouTube URL and
 * its row on /podcast, then says the text is an automatic transcript that has
 * not been proofread, then gives every passage with its time in the recording.
 *
 * Two steps of the build run it:
 *
 *   node scripts/generate-podcast-transcripts.js         before `vite build`:
 *     writes src/data/generatedPodcastTranscripts.json, the list of episodes
 *     with a transcript, which the /podcast episode rows link from
 *     (src/data/podcastTranscripts.ts). Written only when it changed.
 *   node scripts/generate-podcast-transcripts.js --dist  after `vite build`
 *     (which empties dist/): writes the text files, and fails when the list the
 *     bundle was built from names a file it cannot write, so a row never links
 *     to a missing transcript. scripts/validate-prerender-seo.mjs checks every
 *     transcript link in the prerendered HTML again, and generate-llms.js lists
 *     the files in llms.txt.
 *
 * An episode published before its transcript was ingested is listed without a
 * link (and warned about here); scripts/generate-podcast-transcripts.test.mjs
 * fails until every committed episode has one.
 *
 * Reads only checked-in files, so it cannot fail for a network reason.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { isEntryModule } from './lib/generated-data.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

export const ARCHIVE_PATH = join(REPO_ROOT, 'lambda', 'chat-stream', 'podcast-index.json');
export const EPISODES_PATH = join(REPO_ROOT, 'src', 'data', 'generatedEpisodes.json');
export const MANIFEST_PATH = join(REPO_ROOT, 'src', 'data', 'generatedPodcastTranscripts.json');
const DIST = join(REPO_ROOT, 'dist');

/** The site path every transcript is published under. */
export const TRANSCRIPTS_PATH = '/podcast/transcripts';

const SITE_URL = 'https://thechrisgrey.com';
const SHOW_NAME = 'The Vector Podcast';
const HOST_NAME = 'Christian Perez';
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
/** What a file name may be: the anchor ids episodeAnchorId gives a numbered episode. */
const FILE_STEM = /^(?:season-\d+-)?episode-\d+$/;

/** Collapse whitespace (line breaks included) to single spaces. */
const oneLine = (text) =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();

const isCount = (value) => Number.isInteger(value) && value > 0;

/**
 * The snapshot's episodes, keyed by video id, after checking every field this
 * script prints. A malformed snapshot throws: the build must not publish half
 * a transcript.
 *
 * @param {unknown} archive the parsed podcast-index.json
 * @returns {Map<string, { startSeconds: number, text: string }[]>}
 */
export function transcriptsByVideo(archive) {
  if (archive?.version !== 1 || !Array.isArray(archive.episodes)) {
    throw new Error('podcast-index.json is not a version 1 transcript snapshot');
  }
  const byVideo = new Map();
  for (const episode of archive.episodes) {
    if (!VIDEO_ID.test(episode?.videoId ?? '')) throw new Error('podcast-index.json has an invalid video id');
    if (byVideo.has(episode.videoId)) throw new Error(`podcast-index.json lists ${episode.videoId} twice`);
    if (!Array.isArray(episode.chunks) || episode.chunks.length === 0) {
      throw new Error(`podcast-index.json has no passages for ${episode.videoId}`);
    }
    let previous = -1;
    const chunks = episode.chunks.map((chunk) => {
      const text = oneLine(chunk?.text);
      const start = chunk?.startSeconds;
      if (!Number.isInteger(start) || start < previous || start > 86400 || !text) {
        throw new Error(`podcast-index.json has an invalid passage in ${episode.videoId}`);
      }
      previous = start;
      return { startSeconds: start, text };
    });
    byVideo.set(episode.videoId, chunks);
  }
  return byVideo;
}

/**
 * One transcript per published episode that has a snapshot entry, newest
 * first as the episode list is ordered.
 *
 * @param {{
 *   episodes: { id: string, videoId?: string, title: string, publishedAt?: string, duration?: string,
 *     episodeNumber?: number, seasonNumber?: number }[],
 *   archive: unknown,
 *   anchorId: (episode: { title: string, episodeNumber?: number, seasonNumber?: number }) => string,
 * }} input
 */
export function planTranscripts({ episodes, archive, anchorId }) {
  const byVideo = transcriptsByVideo(archive);
  const plan = [];
  const missing = [];
  const paths = new Set();
  for (const episode of episodes) {
    const videoId = episode.videoId;
    if (!VIDEO_ID.test(videoId ?? '') || !byVideo.has(videoId)) {
      missing.push(episode);
      continue;
    }
    if (!isCount(episode.episodeNumber)) {
      // The file is named after the episode's numbered row; an unnumbered
      // episode would take a title slug, which changes when YouTube's does.
      throw new Error(`episode "${episode.title}" (${videoId}) has a transcript but no episode number`);
    }
    const anchor = anchorId(episode);
    if (!FILE_STEM.test(anchor)) throw new Error(`unexpected transcript name "${anchor}" for ${videoId}`);
    const path = `${TRANSCRIPTS_PATH}/${anchor}.txt`;
    if (paths.has(path)) throw new Error(`two episodes would publish ${path}`);
    paths.add(path);
    plan.push({
      id: episode.id,
      videoId,
      title: oneLine(episode.title),
      episodeNumber: episode.episodeNumber,
      seasonNumber: isCount(episode.seasonNumber) ? episode.seasonNumber : null,
      publishedAt: episode.publishedAt ?? null,
      duration: episode.duration ?? null,
      path,
      episodeUrl: `${SITE_URL}/podcast#${anchor}`,
      youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
      chunks: byVideo.get(videoId),
    });
  }
  return { plan, missing };
}

/** What the site needs to link a transcript: written to src/data/generatedPodcastTranscripts.json. */
export function manifestFor(plan) {
  return plan.map(({ id, episodeNumber, seasonNumber, title, path }) => ({
    id,
    episodeNumber,
    seasonNumber,
    title,
    path,
  }));
}

/** `[mm:ss]`, or `[h:mm:ss]` from the first hour on. */
export function formatTimestamp(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hours > 0 ? `[${hours}:${pad(minutes)}:${pad(seconds)}]` : `[${pad(minutes)}:${pad(seconds)}]`;
}

/** "Episode 9", or "Season 2, Episode 1" from the second season on. */
export function episodeLabel({ episodeNumber, seasonNumber }) {
  return seasonNumber && seasonNumber > 1
    ? `Season ${seasonNumber}, Episode ${episodeNumber}`
    : `Episode ${episodeNumber}`;
}

/**
 * The text of one transcript file.
 *
 * @param {ReturnType<typeof planTranscripts>['plan'][number]} entry
 */
export function formatTranscript(entry) {
  const first = entry.chunks[0].startSeconds;
  const lines = [
    `${SHOW_NAME}, ${episodeLabel(entry)}: ${entry.title}`,
    '',
    `Host: ${HOST_NAME}`,
    ...(entry.publishedAt ? [`Published: ${entry.publishedAt}`] : []),
    ...(entry.duration ? [`Length: ${entry.duration}`] : []),
    `Watch on YouTube: ${entry.youtubeUrl}`,
    `Episode page: ${entry.episodeUrl}`,
    `This transcript: ${SITE_URL}${entry.path}`,
    '',
    'Auto-generated transcript. This text was produced automatically by speech recognition and has not been ' +
      'proofread: names, terms and punctuation may be wrong, and a guest\u2019s name can be misspelled. The episode ' +
      'title above is correct. Check a quotation against the recording before relying on it.',
    '',
    'Each passage begins with its time in the recording. To open the recording at a passage, add &t= and the ' +
      `time in seconds to the YouTube URL, for example ${entry.youtubeUrl}&t=${first}s for ${formatTimestamp(first)}.`,
    '',
  ];
  for (const chunk of entry.chunks) lines.push(`${formatTimestamp(chunk.startSeconds)} ${chunk.text}`, '');
  return lines.join('\n');
}

/** The file a site path is written to under dist/. */
export function distFile(path, dist = DIST) {
  return join(dist, ...path.split('/').filter(Boolean));
}

const serialize = (value) => JSON.stringify(value, null, 2) + '\n';

/** Episode rows load the anchor function from the TypeScript the page uses, so a file is named as its row. */
async function loadAnchorId() {
  // Vite is imported here, not at the top, so the tests can import this module without it.
  const { runnerImport } = await import('vite');
  const { module } = await runnerImport(join(REPO_ROOT, 'src/utils/episodeAnchor.ts'), {
    configFile: false,
    logLevel: 'error',
  });
  return module.episodeAnchorId;
}

async function currentPlan() {
  const episodes = JSON.parse(readFileSync(EPISODES_PATH, 'utf-8')).episodes ?? [];
  const archive = JSON.parse(readFileSync(ARCHIVE_PATH, 'utf-8'));
  const { plan, missing } = planTranscripts({ episodes, archive, anchorId: await loadAnchorId() });
  for (const episode of missing) {
    console.warn(
      `[transcripts] WARN no transcript for "${episode.title}": run scripts/ingest-podcast-transcripts.mjs ` +
        'and commit lambda/chat-stream/podcast-index.json',
    );
  }
  return plan;
}

/** Before the bundle: the list the episode rows link from. */
async function writeManifest() {
  const plan = await currentPlan();
  const text = serialize(manifestFor(plan));
  if (existsSync(MANIFEST_PATH) && readFileSync(MANIFEST_PATH, 'utf-8') === text) {
    console.log(`[transcripts] ${plan.length} transcript(s) unchanged at ${MANIFEST_PATH}`);
    return;
  }
  writeFileSync(MANIFEST_PATH, text, 'utf-8');
  console.log(`[transcripts] Wrote ${plan.length} transcript(s) to ${MANIFEST_PATH}`);
}

/** After the bundle: the text files, exactly the ones the bundle links. */
async function writeDist() {
  if (!existsSync(DIST)) throw new Error('dist/ not found: run vite build first');
  const plan = await currentPlan();
  const linked = existsSync(MANIFEST_PATH) ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf-8')) : [];
  if (serialize(linked) !== serialize(manifestFor(plan))) {
    throw new Error(
      `${MANIFEST_PATH} does not match the transcripts this build would publish: ` +
        'run node scripts/generate-podcast-transcripts.js before vite build',
    );
  }
  const directory = distFile(TRANSCRIPTS_PATH);
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
  for (const entry of plan) writeFileSync(distFile(entry.path), formatTranscript(entry), 'utf-8');
  console.log(`[transcripts] Wrote ${plan.length} transcript(s) to dist${TRANSCRIPTS_PATH}/`);
}

if (isEntryModule(import.meta.url)) {
  (process.argv.includes('--dist') ? writeDist() : writeManifest()).catch((error) => {
    console.error('[transcripts] failed:', error?.message ?? error);
    process.exit(1);
  });
}
