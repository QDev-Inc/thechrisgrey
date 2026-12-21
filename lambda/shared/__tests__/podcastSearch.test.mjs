import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MAX_PODCAST_RESULTS,
  createPodcastSearch,
  formatTimestamp,
  podcastSearchTerms,
  selectDistinctEpisodes,
  validatePodcastArchive,
  youtubeTimestampUrl,
} from "../podcastSearch.mjs";

// The one published snapshot both chat-stream and mcp-server search.
const archive = JSON.parse(readFileSync(new URL("../../chat-stream/podcast-index.json", import.meta.url), "utf8"));

const tinyArchive = {
  version: 1,
  episodes: [
    {
      videoId: "aaaaaaaaaaa",
      episodeTitle: "Women Veterans and Purpose",
      episodeNumber: 2,
      chunks: [
        { startSeconds: 0, text: "Welcome to the show." },
        { startSeconds: 60, text: "Women veterans deserve recognition for their service." },
      ],
    },
    {
      videoId: "bbbbbbbbbbb",
      episodeTitle: "Cloud Engineering",
      episodeNumber: 1,
      chunks: [{ startSeconds: 30, text: "We talked about cloud engineering and veterans in tech." }],
    },
  ],
};

describe("podcastSearchTerms", () => {
  it("folds case and accents, drops stop words and stems plain plurals", () => {
    assert.deepEqual(podcastSearchTerms("What did the Veterans say about Café policies?"), [
      "veteran",
      "cafe",
      "policie",
    ]);
    assert.deepEqual(podcastSearchTerms("the and what"), []);
    assert.deepEqual(podcastSearchTerms("class"), ["class"]);
  });
});

describe("createPodcastSearch", () => {
  it("ranks the passage that carries the terms first and includes the title bonus", () => {
    const { search } = createPodcastSearch(tinyArchive);
    const hits = search("women veterans");
    assert.equal(hits[0].episode.videoId, "aaaaaaaaaaa");
    assert.equal(hits[0].chunk.startSeconds, 60);
    assert.ok(hits.every((hit) => hit.score > 0));
  });

  it("returns nothing for a query without a searchable term", () => {
    const { search } = createPodcastSearch(tinyArchive);
    assert.deepEqual(search(""), []);
    assert.deepEqual(search("the and what"), []);
    assert.deepEqual(search("xylophones volcanology"), []);
  });

  it("clamps the result count", () => {
    const { search } = createPodcastSearch(archive);
    assert.equal(search("AI", 999).length, MAX_PODCAST_RESULTS);
    assert.equal(search("AI", 0).length, 1);
    assert.equal(search("AI", /** @type {any} */ ("bad")).length, 4);
  });

  it("grounds a known topic in the published snapshot", () => {
    const { search } = createPodcastSearch(archive);
    const [best] = search("women veterans", 3);
    assert.equal(best.episode.videoId, "ndX9SkIY7Mc");
  });

  it("throws on a corrupt archive at load, never searching it as empty", () => {
    for (const invalid of [null, {}, { version: 2, episodes: [] }, { version: 1, episodes: [] }]) {
      assert.throws(() => createPodcastSearch(invalid));
    }
    assert.throws(() =>
      validatePodcastArchive({
        version: 1,
        episodes: [{ ...tinyArchive.episodes[0], videoId: "video&x=1" }],
      }),
    );
  });
});

describe("helpers", () => {
  it("formats timestamps as M:SS or H:MM:SS", () => {
    assert.equal(formatTimestamp(0), "0:00");
    assert.equal(formatTimestamp(65), "1:05");
    assert.equal(formatTimestamp(3725), "1:02:05");
    assert.equal(formatTimestamp(-4), "0:00");
  });

  it("prefers one passage per episode, then fills from the overflow", () => {
    const picked = selectDistinctEpisodes(
      [
        { videoId: "a", startSeconds: 1 },
        { videoId: "a", startSeconds: 1 },
        { videoId: "a", startSeconds: 9 },
        { videoId: "b", startSeconds: 4 },
      ],
      3,
    );
    assert.deepEqual(picked, [
      { videoId: "a", startSeconds: 1 },
      { videoId: "b", startSeconds: 4 },
      { videoId: "a", startSeconds: 9 },
    ]);
  });

  it("builds a timestamped YouTube URL only for an id-shaped video", () => {
    assert.equal(youtubeTimestampUrl("ndX9SkIY7Mc", 61.9), "https://www.youtube.com/watch?v=ndX9SkIY7Mc&t=61s");
    assert.throws(() => youtubeTimestampUrl("x&list=1", 0));
  });
});
