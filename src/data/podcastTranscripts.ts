import transcripts from './generatedPodcastTranscripts.json';

/**
 * The published transcript of each Vector Podcast episode that has one, from
 * the build-time list scripts/generate-podcast-transcripts.js writes (the same
 * run writes the files, under /podcast/transcripts/, after the bundle). A
 * plain-text file, not a route: link it with an <a>, never a router link.
 */
const TRANSCRIPT_PATHS: ReadonlyMap<string, string> = new Map(transcripts.map(({ id, path }) => [id, path]));

/** The site path of an episode's transcript, or undefined when it has none yet. */
export const transcriptPathFor = (episode: { id: string }): string | undefined => TRANSCRIPT_PATHS.get(episode.id);
