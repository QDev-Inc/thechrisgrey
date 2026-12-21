/**
 * Keyword search over the published Vector Podcast transcript snapshot
 * (lambda/chat-stream/podcast-index.json, written by
 * scripts/ingest-podcast-transcripts.mjs).
 *
 * Two services search the same archive the same way:
 *   - chat-stream, where podcastKnowledge.mjs wraps it as a stand-in for the
 *     podcast Knowledge Base (KNOWLEDGE_SOURCE=sanity), so Alti's
 *     search_podcast tool cites the same passages either way;
 *   - mcp-server, whose search_podcast tool gives external agents those
 *     passages with no Bedrock call.
 *
 * Everything here is pure: callers load the archive (each service bundles its
 * own copy of the one file) and pass it in. A corrupt archive throws instead of
 * searching as empty, so an ingestion fault never reads as "no episode covers
 * this".
 */

const STOP_WORDS = new Set(
  "a an and are as at be been but by can did do does for from had has have how i in is it me of on or our said say she that the their them they this to was we were what when where which who why will with you your podcast episode episodes discuss discussed talk talked tell find search about".split(
    " ",
  ),
);

/** The archive's own size ceilings: past these it is not the file the ingest writes. */
const MAX_EPISODES = 100;
const MAX_PASSAGES = 5000;
const MAX_PASSAGE_CHARS = 6000;
const MAX_START_SECONDS = 86400;
/** Query text past this many characters, or terms past this count, is ignored. */
const MAX_QUERY_CHARS = 500;
const MAX_QUERY_TERMS = 30;
/** Results a search can return at most. */
export const MAX_PODCAST_RESULTS = 10;

/** A YouTube video id, the one archive value that ends up inside a URL. */
export const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Lower-cased, accent-folded search terms with stop words dropped and a plain
 * plural "s" stemmed off longer words.
 * @param {string} text @returns {string[]}
 */
export function podcastSearchTerms(text) {
  return (
    String(text)
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .match(/[a-z0-9]{2,}/g) || []
  )
    .filter((term) => !STOP_WORDS.has(term))
    .map((term) => (term.length > 4 && term.endsWith("s") && !term.endsWith("ss") ? term.slice(0, -1) : term));
}

/**
 * @typedef {{ startSeconds: number, text: string }} PodcastPassage
 * @typedef {{ videoId: string, episodeTitle: string, episodeNumber?: number, chunks: PodcastPassage[] }} PodcastEpisode
 * @typedef {{ episode: PodcastEpisode, chunk: PodcastPassage, score: number }} PodcastHit
 */

/**
 * The archive's episodes, or a throw when it is not the shape the ingest
 * writes: a version 1 file of id-shaped, unique videos whose passages are
 * non-empty, in time order and within the size ceilings.
 * @param {any} archive @returns {PodcastEpisode[]}
 */
export function validatePodcastArchive(archive) {
  if (
    archive?.version !== 1 ||
    !Array.isArray(archive.episodes) ||
    !archive.episodes.length ||
    archive.episodes.length > MAX_EPISODES
  ) {
    throw new Error("Invalid podcast archive");
  }
  const videos = new Set();
  let count = 0;
  for (const episode of archive.episodes) {
    if (
      !YOUTUBE_VIDEO_ID.test(episode?.videoId) ||
      videos.has(episode.videoId) ||
      typeof episode.episodeTitle !== "string" ||
      !episode.episodeTitle.trim() ||
      !Array.isArray(episode.chunks) ||
      !episode.chunks.length
    )
      throw new Error("Invalid podcast episode");
    videos.add(episode.videoId);
    let previous = -1;
    for (const chunk of episode.chunks) {
      if (
        !Number.isInteger(chunk?.startSeconds) ||
        chunk.startSeconds < 0 ||
        chunk.startSeconds < previous ||
        chunk.startSeconds > MAX_START_SECONDS ||
        typeof chunk.text !== "string" ||
        !chunk.text.trim() ||
        chunk.text.length > MAX_PASSAGE_CHARS
      ) {
        throw new Error("Invalid timestamped podcast passage");
      }
      previous = chunk.startSeconds;
      if (++count > MAX_PASSAGES) throw new Error("Podcast archive exceeds its search budget");
    }
  }
  return archive.episodes;
}

/**
 * Index an archive for ranked keyword search (BM25 weighting, with a bonus for
 * terms in the episode title). Validates first, so a bad archive throws here,
 * at load, never at query time.
 *
 * @param {any} archive
 * @returns {{ episodes: PodcastEpisode[], search: (query: string, limit?: number) => PodcastHit[] }}
 */
export function createPodcastSearch(archive) {
  const episodes = validatePodcastArchive(archive);
  const passages = episodes.flatMap((episode) =>
    episode.chunks.map((chunk) => {
      const words = podcastSearchTerms(chunk.text);
      /** @type {Map<string, number>} */
      const frequencies = new Map();
      for (const word of words) frequencies.set(word, (frequencies.get(word) || 0) + 1);
      return {
        episode,
        chunk,
        frequencies,
        length: words.length,
        titleTerms: new Set(podcastSearchTerms(episode.episodeTitle)),
      };
    }),
  );
  const averageLength = passages.reduce((sum, passage) => sum + passage.length, 0) / passages.length || 1;
  /** @type {Map<string, number>} */
  const documentFrequency = new Map();
  for (const passage of passages) {
    for (const word of passage.frequencies.keys()) documentFrequency.set(word, (documentFrequency.get(word) || 0) + 1);
  }

  /**
   * The best-matching passages, most relevant first. A query with no searchable
   * term (empty, or stop words only) matches nothing.
   * @param {string} query @param {number} [limit=4] clamped to 1..MAX_PODCAST_RESULTS
   * @returns {PodcastHit[]}
   */
  function search(query, limit = 4) {
    const terms = [...new Set(podcastSearchTerms(String(query ?? "").slice(0, MAX_QUERY_CHARS)))].slice(
      0,
      MAX_QUERY_TERMS,
    );
    if (terms.length === 0) return [];
    const bounded = Number.isInteger(limit) ? Math.min(MAX_PODCAST_RESULTS, Math.max(1, limit)) : 4;
    return passages
      .map((passage) => {
        let matched = 0;
        let score = 0;
        for (const word of terms) {
          const frequency = passage.frequencies.get(word) || 0;
          if (!frequency) continue;
          matched++;
          const documents = documentFrequency.get(word) || 0;
          const rarity = Math.log(1 + (passages.length - documents + 0.5) / (documents + 0.5));
          score += (rarity * frequency * 2.2) / (frequency + 1.2 * (0.25 + (0.75 * passage.length) / averageLength));
        }
        const titleMatches = terms.filter((word) => passage.titleTerms.has(word)).length;
        return { passage, score: matched ? (score * matched + 2 * titleMatches) / terms.length : 0 };
      })
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, bounded)
      .map(({ passage, score }) => ({ episode: passage.episode, chunk: passage.chunk, score }));
  }

  return { episodes, search };
}

/**
 * A second offset as a YouTube-style timestamp label (M:SS or H:MM:SS).
 * @param {number} totalSeconds @returns {string}
 */
export function formatTimestamp(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  /** @param {number} n */
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/**
 * A passage as a one-line quote of at most `max` characters, cut at a word
 * edge with an ellipsis when it runs over.
 * @param {unknown} text @param {number} [max=240] @returns {string}
 */
export function trimQuote(text, max = 240) {
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Up to `max` passages, preferring one per episode.
 *
 * Retrieval commonly returns several moments from the SAME episode, so
 * de-duplicating on the moment alone would answer "which episodes talk about
 * X" with one episode three times. Passages arrive in relevance order, so the
 * first per episode is also its best; extra moments of an episode already
 * shown fill any slots left, which is all there is when the archive covers a
 * topic once.
 *
 * @template {{ videoId: string, startSeconds: number }} T
 * @param {T[]} passages @param {number} max
 * @returns {T[]}
 */
export function selectDistinctEpisodes(passages, max) {
  const seenMoments = new Set();
  const seenEpisodes = new Set();
  /** @type {T[]} */
  const primary = [];
  /** @type {T[]} */
  const overflow = [];
  for (const passage of passages) {
    const moment = `${passage.videoId}-${passage.startSeconds}`;
    if (seenMoments.has(moment)) continue;
    seenMoments.add(moment);
    if (seenEpisodes.has(passage.videoId)) {
      overflow.push(passage);
      continue;
    }
    seenEpisodes.add(passage.videoId);
    primary.push(passage);
  }
  return [...primary, ...overflow].slice(0, max);
}

/**
 * A YouTube watch URL that starts at the passage.
 * @param {string} videoId @param {number} startSeconds @returns {string}
 */
export function youtubeTimestampUrl(videoId, startSeconds) {
  if (!YOUTUBE_VIDEO_ID.test(videoId)) throw new Error("Invalid YouTube video id");
  return `https://www.youtube.com/watch?v=${videoId}&t=${Math.max(0, Math.floor(startSeconds))}s`;
}
