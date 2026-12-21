/**
 * The chat endpoint refuses a request before anything streams with a real
 * status (401 for a missing or rejected session token, 429 over the hourly
 * limit) and a JSON body whose `error` is copy written for the visitor
 * (lambda/chat-stream/refusal.mjs). This reads that copy so the transcript
 * shows it as a notice, as it did when refusals arrived as system messages.
 */

// Longer than any refusal the endpoint writes; anything past it is not ours.
const MAX_NOTICE_CHARS = 300;

export class ChatRefusalError extends Error {
  readonly status: number;
  /** The visitor-facing copy from the refusal body, or null to use the generic error. */
  readonly notice: string | null;

  constructor(status: number, notice: string | null) {
    super(`Chat request refused (${status})`);
    this.name = 'ChatRefusalError';
    this.status = status;
    this.notice = notice;
  }
}

/**
 * The refusal a non-OK response stands for. Only a 4xx body is read: a 5xx
 * comes from the runtime or a proxy, not from the handler's refusal copy.
 */
export async function chatRefusalFrom(response: Response): Promise<ChatRefusalError> {
  let notice: string | null = null;
  if (response.status >= 400 && response.status < 500) {
    try {
      const body: unknown = await response.json();
      const error = body && typeof body === 'object' ? (body as { error?: unknown }).error : undefined;
      if (typeof error === 'string') {
        const text = error.trim();
        if (text && text.length <= MAX_NOTICE_CHARS) notice = text;
      }
    } catch {
      // Not JSON (a throttle from the Function URL, a proxy page): the generic copy stands.
    }
  }
  return new ChatRefusalError(response.status, notice);
}
