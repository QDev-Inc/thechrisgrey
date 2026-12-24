// A read-only GROQ client: the one call the site makes, `fetch`, with the
// signature and errors of @sanity/client's. The library itself is about 28 KB
// gzipped on /blog, /podcast and every post, nearly all of it for writes,
// listeners and Studio features a visitor never uses. The build scripts still
// use it (scripts/lib/sanity-build-client.js), and client.test.ts holds the
// URLs built here to the ones it builds.

/** To the response's headers, then again for its body: fail fast if Sanity is down. */
const TIMEOUT_MS = 10_000;
const MAX_RETRIES = 2;
/** Rate limited, or an upstream hiccup: likely to pass on a second try. */
const RETRYABLE_STATUS = [429, 502, 503];
/** Where @sanity/client switches to POST, which this reader does not do. */
const MAX_QUERY_STRING_LENGTH = 11_264;

/** The fields classifySanityError (errors.ts) reads off a failure. */
interface FailureSignal {
  statusCode?: number;
  code?: string;
  isNetworkError?: boolean;
}

const failure = (message: string, signal: FailureSignal, cause?: unknown): Error & FailureSignal =>
  Object.assign(new Error(message, { cause }), signal);

/** What callers check for to ignore a request they cancelled themselves. */
const abortError = () => Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' });

/**
 * One GET. Rejects only for a caller's abort, a timeout or a request that never
 * completed; an HTTP error status is the caller's to read. (AbortSignal.any and
 * AbortSignal.timeout would do this, but are missing from older Safari.)
 */
async function get(url: string, signal?: AbortSignal): Promise<{ status: number; ok: boolean; text: string }> {
  if (signal?.aborted) throw abortError();

  const controller = new AbortController();
  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort);

  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const startTimer = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, TIMEOUT_MS);
  };

  try {
    startTimer();
    const response = await fetch(url, { signal: controller.signal });
    startTimer();
    return { status: response.status, ok: response.ok, text: await response.text() };
  } catch (error) {
    if (signal?.aborted) throw abortError();
    const { origin } = new URL(url);
    if (timedOut) throw failure(`Request to ${origin} timed out`, { code: 'ETIMEDOUT' }, error);
    // Flagged rather than left to its message: each browser words it
    // differently, and Safari's "Load failed" says nothing about a network.
    throw failure(`Request error while attempting to reach ${origin}`, { isNetworkError: true }, error);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forwardAbort);
  }
}

/** Sanity's own account of a rejected query, for the logs: `{ error: { type, description } }` or `{ message }`. */
function rejectionDetail(text: string): string {
  try {
    const { error, message } = JSON.parse(text);
    const detail = [error?.type, error?.description ?? message].filter(Boolean).join(': ');
    return detail ? ` (${detail})` : '';
  } catch {
    return '';
  }
}

async function runQuery(url: string, signal?: AbortSignal): Promise<unknown> {
  const { status, ok, text } = await get(url, signal);
  if (!ok) throw failure(`Sanity answered HTTP ${status}${rejectionDetail(text)}`, { statusCode: status });
  try {
    return JSON.parse(text).result;
  } catch (error) {
    throw failure('Sanity answered with invalid JSON', {}, error);
  }
}

const isRetryable = ({ isNetworkError, statusCode }: FailureSignal) =>
  isNetworkError === true || (statusCode !== undefined && RETRYABLE_STATUS.includes(statusCode));

/** Resolves after `ms`, or rejects at once if the caller aborts. */
const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

interface SanityReaderConfig {
  projectId: string;
  dataset: string;
  apiVersion: string;
  perspective: 'published';
}

function createReader({ projectId, dataset, apiVersion, perspective }: SanityReaderConfig) {
  const endpoint = `https://${projectId}.apicdn.sanity.io/v${apiVersion}/data/query/${dataset}`;

  return {
    async fetch<T>(
      query: string,
      params: Record<string, unknown> = {},
      { signal }: { signal?: AbortSignal } = {},
    ): Promise<T> {
      const search = new URLSearchParams({ query });
      for (const [name, value] of Object.entries(params)) {
        if (value !== undefined) search.append(`$${name}`, JSON.stringify(value));
      }
      search.append('returnQuery', 'false');
      search.append('perspective', perspective);

      const queryString = `?${search}`;
      if (queryString.length >= MAX_QUERY_STRING_LENGTH) {
        throw new Error(`GROQ query is too long for a GET request: ${queryString.length} characters`);
      }

      for (let attempt = 0; ; attempt++) {
        try {
          return (await runQuery(endpoint + queryString, signal)) as T;
        } catch (error) {
          if (attempt >= MAX_RETRIES || !isRetryable(error as FailureSignal)) throw error;
          await wait(100 * 2 ** attempt + Math.random() * 100, signal);
        }
      }
    },
  };
}

// `perspective` is pinned rather than inherited. The `production` dataset is
// public (aclMode `public`), and an unauthenticated `?perspective=drafts` request
// is served without a token — so which document versions the public site renders
// must be a decision this repo declares, not an unpinned Content Lake default
// that changed with API version v2025-02-19. Sanity Studio creates a
// `drafts.<id>` copy the moment anyone edits a published post, which is what
// would otherwise put an in-progress draft on the live blog index.
// `published` is CDN-compatible; the drafts perspectives are not served by
// apicdn, the host this reader always uses.
export const client = createReader({
  projectId: 'k5950b3w',
  dataset: 'production',
  apiVersion: '2024-01-01',
  perspective: 'published',
});

// The Vector Podcast project (separate Sanity project for podcast content)
export const podcastClient = createReader({
  projectId: 'uaxzdsfa',
  dataset: 'production',
  apiVersion: '2024-01-01',
  perspective: 'published', // Same reasoning as the blog client above.
});
