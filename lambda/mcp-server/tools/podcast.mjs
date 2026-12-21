import {
  YOUTUBE_VIDEO_ID,
  createPodcastSearch,
  formatTimestamp,
  selectDistinctEpisodes,
  trimQuote,
  youtubeTimestampUrl,
} from "lambda-shared/podcastSearch";
import { SITE_ORIGIN, isMeaningful, normalizeQuery } from "lambda-shared/sanityQueries";
import { createLogger } from "lambda-shared/logger";

/**
 * list_podcast_episodes and search_podcast: The Vector Podcast as external
 * agents can read it, with no model call and no network call.
 *
 * Both read data bundled into the package at deploy time (package-assets.json):
 * the episode list the /podcast page renders (src/data/generatedEpisodes.json)
 * and the published transcript snapshot Alti searches on the site
 * (lambda/chat-stream/podcast-index.json). They are as fresh as the last
 * deploy of this function.
 */

export const PODCAST_NAME = "The Vector Podcast";
export const PODCAST_PAGE_URL = `${SITE_ORIGIN}/podcast`;
/** The show's RSS feed (SOCIAL_LINKS.podcastRSS in src/constants/links.ts). */
export const PODCAST_RSS_URL = "https://api.riverside.fm/hosting/heA0qRHh.rss";

const MAX_LIST = 50;
const MAX_SEARCH_RESULTS = 5;
const DEFAULT_SEARCH_RESULTS = 3;
/** Retrieve wider than we return, so a second episode can surface past one episode's cluster. */
const SEARCH_POOL = 8;
const QUOTE_CHARS = 320;
const MAX_DESCRIPTION_CHARS = 2000;

const isCount = (/** @type {unknown} */ value) => typeof value === "number" && Number.isInteger(value) && value > 0;

/**
 * The episode's row in the /podcast episode list, as every link to an episode
 * on the site addresses it. Mirrors episodeAnchorId in src/utils/episodeAnchor.ts:
 * season 1 is `#episode-N`, a later season `#season-S-episode-N`, and an
 * episode without a number lands on the list heading.
 * @param {{ episodeNumber?: unknown, seasonNumber?: unknown }} episode
 * @returns {string}
 */
export function episodePageUrl({ episodeNumber, seasonNumber }) {
  if (!isCount(episodeNumber)) return `${PODCAST_PAGE_URL}#all-episodes`;
  const fragment =
    isCount(seasonNumber) && /** @type {number} */ (seasonNumber) > 1
      ? `season-${seasonNumber}-episode-${episodeNumber}`
      : `episode-${episodeNumber}`;
  return `${PODCAST_PAGE_URL}#${fragment}`;
}

/** An https URL, or null. */
function httpsUrl(/** @type {unknown} */ value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * @typedef {{
 *   number: number | null, season: number | null, title: string, publishedAt: string | null,
 *   duration: string | null, description: string, videoId: string, pageUrl: string,
 *   links: { youtube: string, spotify?: string, apple?: string }
 * }} PodcastEpisodeRecord
 */

/**
 * The episode list as agents get it: well-formed entries only, newest first.
 * Throws when the file holds no usable episode, so a broken bundle reads as
 * "unavailable", never as a podcast with no episodes.
 * @param {any} raw parsed generatedEpisodes.json
 * @returns {PodcastEpisodeRecord[]}
 */
export function normalizeEpisodes(raw) {
  const list = Array.isArray(raw?.episodes) ? raw.episodes : [];
  /** @type {PodcastEpisodeRecord[]} */
  const episodes = [];
  for (const entry of list) {
    if (!entry || !YOUTUBE_VIDEO_ID.test(entry.videoId) || typeof entry.title !== "string" || !entry.title.trim()) {
      continue;
    }
    const youtube = httpsUrl(entry.links?.youtube) ?? `https://www.youtube.com/watch?v=${entry.videoId}`;
    const spotify = httpsUrl(entry.links?.spotify);
    const apple = httpsUrl(entry.links?.apple);
    const description = typeof entry.description === "string" ? entry.description.trim() : "";
    episodes.push({
      number: isCount(entry.episodeNumber) ? entry.episodeNumber : null,
      season: isCount(entry.seasonNumber) ? entry.seasonNumber : null,
      title: entry.title.trim(),
      publishedAt:
        typeof entry.publishedAt === "string" && /^\d{4}-\d{2}-\d{2}/.test(entry.publishedAt)
          ? entry.publishedAt.slice(0, 10)
          : null,
      duration:
        typeof entry.duration === "string" && /^\d{1,2}(:\d{2}){1,2}$/.test(entry.duration) ? entry.duration : null,
      description:
        description.length > MAX_DESCRIPTION_CHARS
          ? `${description.slice(0, MAX_DESCRIPTION_CHARS - 1)}…`
          : description,
      videoId: entry.videoId,
      pageUrl: episodePageUrl(entry),
      links: { youtube, ...(spotify ? { spotify } : {}), ...(apple ? { apple } : {}) },
    });
  }
  if (episodes.length === 0) throw new Error("The episode list holds no usable episode");
  return episodes.sort(
    (a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") || (b.number ?? 0) - (a.number ?? 0),
  );
}

/**
 * Memoized loaders over the bundled files. A load failure is remembered by the
 * loader, so it costs one read per container.
 * @param {(target: string) => any} loadJson
 */
export function createPodcastData(loadJson) {
  /** @type {PodcastEpisodeRecord[] | undefined} */
  let episodes;
  /** @type {ReturnType<typeof createPodcastSearch> | undefined} */
  let index;
  return {
    episodes() {
      episodes ??= normalizeEpisodes(loadJson("bundled/podcast-episodes.json"));
      return episodes;
    },
    search() {
      index ??= createPodcastSearch(loadJson("bundled/podcast-index.json"));
      return index;
    },
  };
}

/** @param {PodcastEpisodeRecord} episode */
function episodeLabel(episode) {
  return episode.number ? `Episode ${episode.number}` : "Episode";
}

/** @param {PodcastEpisodeRecord[]} episodes @param {number} total */
function formatEpisodeList(episodes, total) {
  const header =
    `${PODCAST_NAME}, hosted by Christian Perez: ${total} episode${total === 1 ? "" : "s"}, newest first` +
    (episodes.length < total ? ` (showing ${episodes.length})` : "") +
    `.\nAll episodes: ${PODCAST_PAGE_URL}  RSS: ${PODCAST_RSS_URL}`;
  const blocks = episodes.map((episode) => {
    const facts = [episode.publishedAt, episode.duration].filter(Boolean).join(", ");
    const listen = [
      `YouTube: ${episode.links.youtube}`,
      episode.links.spotify ? `Spotify: ${episode.links.spotify}` : "",
      episode.links.apple ? `Apple Podcasts: ${episode.links.apple}` : "",
    ]
      .filter(Boolean)
      .join("\n   ");
    return [
      `${episodeLabel(episode)}${facts ? ` (${facts})` : ""}: ${episode.title}`,
      `   On the site: ${episode.pageUrl}`,
      `   ${listen}`,
      episode.description ? `   ${episode.description.replace(/\s+/g, " ")}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  });
  return [header, "", ...blocks].join("\n\n");
}

/** @param {unknown} raw @param {number} fallback @param {number} max */
function boundedInteger(raw, fallback, max) {
  const n = typeof raw === "number" && Number.isFinite(raw) ? Math.floor(raw) : fallback;
  return Math.max(1, Math.min(max, n));
}

/**
 * @param {{ podcastData: ReturnType<typeof createPodcastData>, metrics: any, requestId: string }} deps
 */
export function buildListPodcastEpisodesMcpTool({ podcastData, metrics, requestId }) {
  const log = createLogger(requestId, { service: "mcp-server" });
  return {
    name: "list_podcast_episodes",
    title: "List podcast episodes",
    description:
      `List every episode of ${PODCAST_NAME}, Christian Perez's show on veterans, technology and ` +
      "purposeful entrepreneurship, newest first: number, title, release date, duration, the full episode " +
      "description, its row on thechrisgrey.com/podcast, and YouTube, Spotify and Apple Podcasts links. " +
      "Use search_podcast to find what was said about a topic. No authentication required.",
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "integer",
          minimum: 1,
          maximum: MAX_LIST,
          description: `Return only the newest N episodes (1-${MAX_LIST}). Omit for all of them.`,
        },
      },
      additionalProperties: false,
    },
    handler: async (/** @type {{ arguments: any }} */ { arguments: args }) => {
      metrics?.record("McpCall_ListPodcastEpisodes");
      let episodes;
      try {
        episodes = podcastData.episodes();
      } catch (error) {
        metrics?.record("McpFailure_ListPodcastEpisodes");
        log.error("mcp_tool_error", {
          tool: "list_podcast_episodes",
          error: error instanceof Error ? error.name : String(error),
          message: error instanceof Error ? error.message : "",
        });
        return {
          isError: true,
          content: [
            { type: "text", text: `The episode list is unavailable right now. All episodes: ${PODCAST_PAGE_URL}` },
          ],
        };
      }
      const shown = episodes.slice(0, boundedInteger(args?.limit, MAX_LIST, MAX_LIST));
      return {
        content: [{ type: "text", text: formatEpisodeList(shown, episodes.length) }],
        structuredContent: {
          podcast: { name: PODCAST_NAME, host: "Christian Perez", url: PODCAST_PAGE_URL, rss: PODCAST_RSS_URL },
          total: episodes.length,
          episodes: shown,
        },
      };
    },
  };
}

/**
 * @param {{ podcastData: ReturnType<typeof createPodcastData>, metrics: any, requestId: string }} deps
 */
export function buildSearchPodcastMcpTool({ podcastData, metrics, requestId }) {
  const log = createLogger(requestId, { service: "mcp-server" });
  return {
    name: "search_podcast",
    title: "Search podcast transcripts",
    description:
      `Search the transcripts of ${PODCAST_NAME} for what Christian Perez or a guest said about a topic. ` +
      "Returns short quoted passages, each with its episode, a timestamp, a YouTube link that starts " +
      "playing at that moment, and the episode's row on thechrisgrey.com/podcast. Keyword search over " +
      "auto-generated captions, so names can be mis-transcribed; quote with care. No authentication required.",
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          minLength: 2,
          maxLength: 120,
          description: "Topic, phrase or name to search for, e.g. 'women veterans' or 'VA disability rating'",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: MAX_SEARCH_RESULTS,
          default: DEFAULT_SEARCH_RESULTS,
          description: `Maximum number of passages to return (1-${MAX_SEARCH_RESULTS})`,
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
    handler: async (/** @type {{ arguments: any }} */ { arguments: args }) => {
      const normalized = normalizeQuery(typeof args?.query === "string" ? args.query : "");
      if (normalized.length < 2 || normalized.length > 120) {
        return { isError: true, content: [{ type: "text", text: "Query must be 2-120 characters long." }] };
      }
      if (!isMeaningful(normalized)) {
        metrics?.record("McpRejection_SearchPodcast");
        return {
          isError: true,
          content: [{ type: "text", text: "Query must contain at least one meaningful keyword." }],
        };
      }
      metrics?.record("McpCall_SearchPodcast");
      const limit = boundedInteger(args?.limit, DEFAULT_SEARCH_RESULTS, MAX_SEARCH_RESULTS);

      let hits;
      try {
        hits = podcastData.search().search(normalized, SEARCH_POOL);
      } catch (error) {
        // The archive did not load: an outage, never "no episode covers this".
        metrics?.record("McpFailure_SearchPodcast");
        log.error("mcp_tool_error", {
          tool: "search_podcast",
          error: error instanceof Error ? error.name : String(error),
          message: error instanceof Error ? error.message : "",
        });
        return {
          isError: true,
          content: [{ type: "text", text: "The podcast transcripts cannot be searched right now. Try again shortly." }],
        };
      }

      if (hits.length === 0) {
        metrics?.record("McpEmpty_SearchPodcast");
        return {
          content: [{ type: "text", text: `No passages in ${PODCAST_NAME} match "${normalized}".` }],
          structuredContent: { query: normalized, results: [] },
        };
      }

      /** @type {Map<string, PodcastEpisodeRecord>} */
      let catalog = new Map();
      try {
        catalog = new Map(podcastData.episodes().map((episode) => [episode.videoId, episode]));
      } catch {
        // The transcript carries the episode number, which is all a link needs.
      }

      const picked = selectDistinctEpisodes(
        hits.map(({ episode, chunk }) => ({
          videoId: episode.videoId,
          startSeconds: chunk.startSeconds,
          text: chunk.text,
          episodeTitle: episode.episodeTitle,
          episodeNumber: episode.episodeNumber,
        })),
        limit,
      );
      const results = picked.map((passage) => {
        const known = catalog.get(passage.videoId);
        return {
          episodeNumber: known?.number ?? (isCount(passage.episodeNumber) ? passage.episodeNumber : null),
          episodeTitle: known?.title ?? passage.episodeTitle,
          timestamp: formatTimestamp(passage.startSeconds),
          startSeconds: passage.startSeconds,
          quote: trimQuote(passage.text, QUOTE_CHARS),
          watchUrl: youtubeTimestampUrl(passage.videoId, passage.startSeconds),
          pageUrl: known?.pageUrl ?? episodePageUrl({ episodeNumber: passage.episodeNumber }),
        };
      });

      const lines = results.map((result, index) =>
        [
          `${index + 1}. ${result.episodeNumber ? `Episode ${result.episodeNumber}` : "Episode"} "${result.episodeTitle}" at ${result.timestamp}`,
          `   "${result.quote}"`,
          `   Watch from here: ${result.watchUrl}`,
          `   Episode page: ${result.pageUrl}`,
        ].join("\n"),
      );
      const header =
        `Found ${results.length} passage${results.length === 1 ? "" : "s"} in ${PODCAST_NAME} for "${normalized}" ` +
        "(from auto-generated captions, so names and words may be mis-transcribed):";
      return {
        content: [{ type: "text", text: [header, "", ...lines].join("\n") }],
        structuredContent: { query: normalized, results },
      };
    },
  };
}
