import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadBundledJson } from "../bundledData.mjs";
import {
  buildListPodcastEpisodesMcpTool,
  buildSearchPodcastMcpTool,
  createPodcastData,
  episodePageUrl,
  normalizeEpisodes,
} from "../tools/podcast.mjs";

// The real files, read the way a local run reads them (no staged bundle).
const podcastData = createPodcastData(loadBundledJson);
const published = JSON.parse(
  readFileSync(new URL("../../../src/data/generatedEpisodes.json", import.meta.url), "utf8"),
);
const metrics = {
  names: [],
  record(name) {
    this.names.push(name);
  },
};
const listTool = buildListPodcastEpisodesMcpTool({ podcastData, metrics, requestId: "t" });
const searchTool = buildSearchPodcastMcpTool({ podcastData, metrics, requestId: "t" });

const broken = createPodcastData(() => {
  throw new Error("missing from this package");
});

describe("episodePageUrl", () => {
  it("addresses the episode's row the way src/utils/episodeAnchor.ts does", () => {
    assert.equal(episodePageUrl({ episodeNumber: 9, seasonNumber: 1 }), "https://thechrisgrey.com/podcast#episode-9");
    assert.equal(episodePageUrl({ episodeNumber: 3 }), "https://thechrisgrey.com/podcast#episode-3");
    assert.equal(
      episodePageUrl({ episodeNumber: 1, seasonNumber: 2 }),
      "https://thechrisgrey.com/podcast#season-2-episode-1",
    );
    assert.equal(episodePageUrl({ episodeNumber: null }), "https://thechrisgrey.com/podcast#all-episodes");
  });
});

describe("normalizeEpisodes", () => {
  it("keeps well-formed episodes only, newest first, with https links", () => {
    const episodes = normalizeEpisodes({
      episodes: [
        { videoId: "aaaaaaaaaaa", title: "Old", publishedAt: "2025-01-01", episodeNumber: 1 },
        { videoId: "bad id", title: "Broken" },
        { videoId: "bbbbbbbbbbb", title: "", publishedAt: "2025-02-01" },
        {
          videoId: "ccccccccccc",
          title: "New",
          publishedAt: "2025-03-01",
          episodeNumber: 2,
          links: { youtube: "javascript:alert(1)", spotify: "https://open.spotify.com/show/x" },
        },
      ],
    });
    assert.deepEqual(
      episodes.map((e) => e.title),
      ["New", "Old"],
    );
    assert.equal(episodes[0].links.youtube, "https://www.youtube.com/watch?v=ccccccccccc");
    assert.equal(episodes[0].links.spotify, "https://open.spotify.com/show/x");
  });

  it("throws on a file with no usable episode instead of listing none", () => {
    assert.throws(() => normalizeEpisodes({}));
    assert.throws(() => normalizeEpisodes({ episodes: [{ videoId: "x" }] }));
  });
});

describe("list_podcast_episodes", () => {
  it("lists every published episode, newest first, with its row on /podcast", async () => {
    const result = await listTool.handler({ arguments: {} });
    assert.equal(result.isError, undefined);
    const { episodes, total, podcast } = result.structuredContent;
    assert.equal(total, published.episodes.length);
    assert.equal(episodes.length, published.episodes.length);
    assert.deepEqual(episodes.map((e) => e.videoId).sort(), published.episodes.map((e) => e.videoId).sort());
    const newest = [...published.episodes].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
    assert.equal(episodes[0].videoId, newest.videoId);
    assert.equal(episodes[0].pageUrl, `https://thechrisgrey.com/podcast#episode-${newest.episodeNumber}`);
    assert.match(podcast.rss, /^https:\/\//);
    const text = result.content[0].text;
    assert.match(text, new RegExp(`Episode ${newest.episodeNumber} \\(`));
    assert.match(text, /On the site: https:\/\/thechrisgrey\.com\/podcast#episode-/);
    assert.match(text, /YouTube: https:\/\/www\.youtube\.com\/watch\?v=/);
    assert.doesNotMatch(text, /\n\n\n/, "one blank line between blocks");
  });

  it("honours a limit", async () => {
    const result = await listTool.handler({ arguments: { limit: 2 } });
    assert.equal(result.structuredContent.episodes.length, 2);
    assert.equal(result.structuredContent.total, published.episodes.length);
    assert.match(result.content[0].text, /showing 2/);
  });

  it("reports an unavailable list as an error, never as an empty podcast", async () => {
    const tool = buildListPodcastEpisodesMcpTool({ podcastData: broken, metrics, requestId: "t" });
    const result = await tool.handler({ arguments: {} });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /unavailable/);
  });
});

describe("search_podcast", () => {
  it("returns timestamped passages with a playable link and the episode row", async () => {
    const result = await searchTool.handler({ arguments: { query: "women veterans" } });
    assert.equal(result.isError, undefined);
    const [first] = result.structuredContent.results;
    assert.equal(first.episodeNumber, 9);
    assert.equal(first.pageUrl, "https://thechrisgrey.com/podcast#episode-9");
    assert.match(first.watchUrl, /^https:\/\/www\.youtube\.com\/watch\?v=ndX9SkIY7Mc&t=\d+s$/);
    assert.match(first.timestamp, /^\d+:\d{2}(:\d{2})?$/);
    assert.ok(first.quote.length > 0 && first.quote.length <= 320);
    assert.match(result.content[0].text, /auto-generated captions/);
  });

  it("caps and spreads results across episodes", async () => {
    const result = await searchTool.handler({ arguments: { query: "veterans", limit: 5 } });
    const { results } = result.structuredContent;
    assert.ok(results.length <= 5);
    assert.ok(new Set(results.map((r) => r.episodeNumber)).size > 1, "more than one episode");
  });

  it("tells a genuine no-match apart from an outage", async () => {
    const none = await searchTool.handler({ arguments: { query: "xylophones volcanology" } });
    assert.equal(none.isError, undefined);
    assert.deepEqual(none.structuredContent.results, []);

    const tool = buildSearchPodcastMcpTool({ podcastData: broken, metrics, requestId: "t" });
    const outage = await tool.handler({ arguments: { query: "women veterans" } });
    assert.equal(outage.isError, true);
  });

  it("rejects an empty or stop-word query", async () => {
    for (const query of ["", "a", "the and"]) {
      const result = await searchTool.handler({ arguments: { query } });
      assert.equal(result.isError, true, `query ${JSON.stringify(query)}`);
    }
  });
});
