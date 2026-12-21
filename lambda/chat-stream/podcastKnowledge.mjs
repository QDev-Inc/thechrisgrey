import { readFileSync } from "node:fs";
import { createPodcastSearch } from "lambda-shared/podcastSearch";

/** @param {string} message @returns {boolean} */
export function requiresPodcastSearch(message) {
  if (/\b(invite|invitation|outreach|speaking|draft)\b/i.test(message)) return false;
  return (
    /\b(podcast|episodes?)\b/i.test(message) &&
    /\b(say|said|discuss\w*|talk\w*|cover\w*|search|find|passages?|quotes?|timestamps?|timestamped)\b/i.test(message)
  );
}

/**
 * Search only the published transcript snapshot packaged with this release.
 * The existing Sanity fallback selects this alongside published biography search;
 * setting KNOWLEDGE_SOURCE=bedrock restores both native knowledge bases. The
 * ranking itself is lambda-shared/podcastSearch, which the MCP server's
 * search_podcast tool uses too, so both answer from the same passages.
 * @param {any} nativeClient
 * @param {{env?: NodeJS.ProcessEnv, archive?: any}} [options]
 * @returns {any}
 */
export function createPodcastKnowledgeClient(nativeClient, { env = process.env, archive } = {}) {
  if (env.KNOWLEDGE_SOURCE !== "sanity") return nativeClient;
  if (!env.PODCAST_KB_ID) return nativeClient;
  const { search } = createPodcastSearch(
    archive ?? JSON.parse(readFileSync(new URL("./podcast-index.json", import.meta.url), "utf8")),
  );
  return {
    /** @param {any} command @param {{abortSignal?: AbortSignal}} [options] */
    async send(command, options = {}) {
      if (command.input?.knowledgeBaseId !== env.PODCAST_KB_ID) return nativeClient.send(command, options);
      options.abortSignal?.throwIfAborted();
      const requested = command.input.retrievalConfiguration?.vectorSearchConfiguration?.numberOfResults;
      const hits = search(String(command.input.retrievalQuery?.text || ""), requested);
      return {
        retrievalResults: hits.map(({ episode, chunk, score }) => ({
          content: { text: chunk.text },
          score,
          metadata: {
            videoId: episode.videoId,
            startSeconds: chunk.startSeconds,
            episodeTitle: episode.episodeTitle,
            contentType: "podcast",
            source: "published-transcript-keyword-search",
          },
        })),
      };
    },
  };
}
