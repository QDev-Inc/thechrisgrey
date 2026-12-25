import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@sanity/client';
import { client, podcastClient } from './client';
import { classifySanityError } from './errors';
import { BLOG_LISTING_QUERY, PODCAST_GUESTS_QUERY, POST_BY_SLUG_QUERY } from './queries';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const answer = (result: unknown) => new Response(JSON.stringify({ ms: 1, result }));
const httpError = (status: number, body = '{}') => new Response(body, { status });

/** A request that stays open until it is aborted, as the browser's fetch does. */
const hang = (_url: string, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
  });

/** The rejection, with a handler attached before any timer runs. */
const rejection = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('expected a rejection');
    },
    (error: Error & { statusCode?: number; code?: string }) => error,
  );

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the request', () => {
  it('asks the API CDN for published content and returns the result', async () => {
    fetchMock.mockResolvedValue(answer([{ _id: 'a' }]));

    await expect(client.fetch('*[slug.current == $slug]', { slug: 'a "b" & c' })).resolves.toEqual([{ _id: 'a' }]);

    const [requested, init] = fetchMock.mock.calls[0];
    const url = new URL(requested);
    expect(url.origin + url.pathname).toBe('https://k5950b3w.apicdn.sanity.io/v2024-01-01/data/query/production');
    expect([...url.searchParams]).toEqual([
      ['query', '*[slug.current == $slug]'],
      ['$slug', '"a \\"b\\" & c"'],
      ['returnQuery', 'false'],
      ['perspective', 'published'],
    ]);
    // Nothing that would turn a simple cross-origin GET into a preflighted one.
    expect(Object.keys(init ?? {})).toEqual(['signal']);
  });

  it('returns null when Sanity finds nothing', async () => {
    fetchMock.mockResolvedValue(answer(null));
    await expect(client.fetch('*[0]')).resolves.toBeNull();
  });

  // Byte for byte, so the CDN keeps one cache entry per query and a query or
  // parameter this reader encodes differently shows up here. A query past the
  // length where the library switches to POST fails too.
  it.each([
    ['BLOG_LISTING_QUERY', client, 'k5950b3w', BLOG_LISTING_QUERY, {}],
    ['POST_BY_SLUG_QUERY', client, 'k5950b3w', POST_BY_SLUG_QUERY, { slug: 'a-slug-'.repeat(20) }],
    ['PODCAST_GUESTS_QUERY', podcastClient, 'uaxzdsfa', PODCAST_GUESTS_QUERY, {}],
    [
      'every kind of parameter',
      client,
      'k5950b3w',
      '*[a == $a && b in $b && c == $c]',
      { a: "é + 'x'", b: [1, 'two', null], c: false, d: undefined },
    ],
  ])('requests the URL @sanity/client requests: %s', async (_name, reader, projectId, query, params) => {
    vi.useRealTimers();
    fetchMock.mockImplementation(async () => answer(null));
    const library = createClient({
      projectId,
      dataset: 'production',
      apiVersion: '2024-01-01',
      perspective: 'published',
      useCdn: true,
    });

    // `cache` is what makes the library use fetch, the call recorded here (its
    // types offer the option only in a Next.js project).
    await library.fetch(query, params, { cache: 'default' } as object);
    await reader.fetch(query, params);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [[expected, libraryInit], [actual]] = fetchMock.mock.calls;
    expect(libraryInit?.method).toBe('GET');
    expect(actual).toBe(expected);
  });

  it('refuses a query too long for a GET request instead of sending it', async () => {
    await expect(client.fetch('x'.repeat(11_264))).rejects.toThrow(/too long/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('failures', () => {
  it.each([
    [404, 'not_found'],
    [500, 'network'],
    [403, 'unknown'],
  ])('reports HTTP %i without retrying', async (status, kind) => {
    fetchMock.mockImplementation(async () => httpError(status, 'not json'));
    const error = await rejection(client.fetch('*'));
    expect(error.statusCode).toBe(status);
    expect(classifySanityError(error).kind).toBe(kind);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("carries Sanity's reason for rejecting a query", async () => {
    const body = { error: { type: 'queryParseError', description: "expected ']' following expression" } };
    fetchMock.mockResolvedValue(httpError(400, JSON.stringify(body)));
    const error = await rejection(client.fetch('*['));
    expect(error.message).toBe("Sanity answered HTTP 400 (queryParseError: expected ']' following expression)");
    // Deterministic, so the page offers no Try Again.
    expect(classifySanityError(error).kind).toBe('malformed');
  });

  it('reports a body that is not JSON as malformed', async () => {
    fetchMock.mockResolvedValue(new Response('<!doctype html>'));
    expect(classifySanityError(await rejection(client.fetch('*'))).kind).toBe('malformed');
  });

  // Chrome, Firefox and Safari in turn.
  it.each(['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed'])(
    'reports a request that never completed as network, after two retries: %s',
    async (message) => {
      fetchMock.mockRejectedValue(new TypeError(message));
      const failed = rejection(client.fetch('*'));
      await vi.runAllTimersAsync();
      expect(classifySanityError(await failed).kind).toBe('network');
      expect(fetchMock).toHaveBeenCalledTimes(3);
    },
  );

  it.each([429, 502, 503])('retries HTTP %i and returns the answer that follows', async (status) => {
    fetchMock.mockResolvedValueOnce(httpError(status)).mockResolvedValueOnce(answer('ok'));
    const result = client.fetch('*');
    await vi.advanceTimersByTimeAsync(99);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(101);
    await expect(result).resolves.toBe('ok');
  });

  it('gives up after two retries with the last status', async () => {
    fetchMock.mockImplementation(async () => httpError(503));
    const failed = rejection(client.fetch('*'));
    await vi.runAllTimersAsync();
    expect((await failed).statusCode).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe('timeout and abort', () => {
  it('times out after 10 seconds without an answer, and does not retry', async () => {
    fetchMock.mockImplementation(hang);
    const failed = rejection(client.fetch('*'));
    await vi.advanceTimersByTimeAsync(9_999);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const error = await failed;
    expect(error.code).toBe('ETIMEDOUT');
    expect(classifySanityError(error).kind).toBe('timeout');
    await vi.runAllTimersAsync();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('times out on a body that never finishes', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      const response = answer(null);
      response.text = () => hang(url, init) as Promise<never>;
      return response;
    });
    const failed = rejection(client.fetch('*'));
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await failed).code).toBe('ETIMEDOUT');
  });

  it('rejects with AbortError when the caller aborts, and cancels the request', async () => {
    fetchMock.mockImplementation(hang);
    const controller = new AbortController();
    const failed = rejection(client.fetch('*', {}, { signal: controller.signal }));
    controller.abort();
    const error = await failed;
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('AbortError');
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('sends nothing for a signal that is already aborted', async () => {
    const error = await rejection(client.fetch('*', {}, { signal: AbortSignal.abort() }));
    expect(error.name).toBe('AbortError');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stops waiting to retry when the caller aborts', async () => {
    fetchMock.mockImplementation(async () => httpError(503));
    const controller = new AbortController();
    const failed = rejection(client.fetch('*', {}, { signal: controller.signal }));
    await vi.advanceTimersByTimeAsync(50);
    controller.abort();
    expect((await failed).name).toBe('AbortError');
    await vi.runAllTimersAsync();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
