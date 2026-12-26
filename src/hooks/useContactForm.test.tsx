import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { MemoryRouter, useLocation, type InitialEntry } from 'react-router-dom';
import {
  CONTACT_FIELD_LIMITS,
  CONTACT_SEND_TIMEOUT_MS,
  contactDetailLines,
  contactErrorMessage,
  readContactPrefill,
  useContactForm,
  validateContactForm,
  type ContactEventDetails,
} from './useContactForm';
import { VerificationError } from '../utils/turnstile';
import { VERIFICATION_OUTCOMES, verificationFailedText } from '../utils/verificationFallback';
import { CONTACT_FORM_ANCHOR, contactHref } from '../data/contactIntents';

const { mockGetTurnstileToken, mockTrackEvent } = vi.hoisted(() => ({
  mockGetTurnstileToken: vi.fn(),
  mockTrackEvent: vi.fn(),
}));

// The real module keeps VerificationError and isVerificationError; only the
// token acquisition is replaced.
vi.mock('../utils/turnstile', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils/turnstile')>()),
  getTurnstileToken: mockGetTurnstileToken,
}));
vi.mock('../utils/analytics', () => ({ trackEvent: mockTrackEvent }));

const NO_EVENT: ContactEventDetails = { organization: '', eventDate: '', audienceSize: '', eventFormat: '' };
const VALID = { name: 'Ada Lovelace', email: 'ada@example.com', message: 'A message long enough to send.' };

describe('validateContactForm', () => {
  it('accepts a complete form', () => {
    expect(validateContactForm(VALID)).toEqual({});
  });

  it('flags each field out of its limits, measuring trimmed text', () => {
    expect(validateContactForm({ name: ' A ', email: 'not-an-email', message: '  short   ' })).toEqual({
      name: 'Name must be between 2 and 100 characters',
      email: 'Please enter a valid email address',
      message: 'Message must be between 10 and 5000 characters',
    });
    expect(
      validateContactForm({
        ...VALID,
        name: 'x'.repeat(CONTACT_FIELD_LIMITS.name.max + 1),
        message: 'x'.repeat(CONTACT_FIELD_LIMITS.message.max + 1),
      }),
    ).toEqual({
      name: expect.any(String),
      message: expect.any(String),
    });
  });
});

describe('contactDetailLines', () => {
  it('sends nothing extra for a general inquiry', () => {
    expect(contactDetailLines('general', { ...NO_EVENT, organization: 'Ignored' })).toEqual([]);
  });

  it("names any other intent by its label and leaves out event fields that don't apply", () => {
    expect(contactDetailLines('podcast', { ...NO_EVENT, organization: 'Ignored' })).toEqual([
      'Intent: Podcast invitation',
    ]);
  });

  it('adds the event fields a speaking request filled in, trimmed', () => {
    expect(
      contactDetailLines('speaking', {
        organization: '  AWS Summit ',
        eventDate: '',
        audienceSize: '200-500',
        eventFormat: 'Keynote',
      }),
    ).toEqual([
      'Intent: Speaking engagement',
      'Organization: AWS Summit',
      'Audience size: 200-500',
      'Event format: Keynote',
    ]);
  });
});

describe('contactErrorMessage', () => {
  it('distinguishes rate limiting and rejected input from other failures', () => {
    expect(contactErrorMessage(429)).toMatch(/too many requests/i);
    expect(contactErrorMessage(400)).toMatch(/check your contact details/i);
    expect(contactErrorMessage(500)).toMatch(/could not be sent/i);
  });
});

describe('readContactPrefill', () => {
  it('reads the query and cuts text to the input limits', () => {
    const params = new URLSearchParams({ subject: 's'.repeat(300), message: 'Hello', intent: 'speaking' });
    expect(readContactPrefill(null, params)).toEqual({
      subject: 's'.repeat(CONTACT_FIELD_LIMITS.subject.max),
      message: 'Hello',
      intent: 'speaking',
    });
  });

  it("prefers Alti's draft in router state over the query, field by field", () => {
    const params = new URLSearchParams({ subject: 'From query', message: 'Query message', intent: 'media' });
    expect(readContactPrefill({ draft: { subject: 'From draft', intent: 'podcast' } }, params)).toEqual({
      subject: 'From draft',
      message: 'Query message',
      intent: 'podcast',
    });
  });

  it('ignores an unknown intent, non-string draft fields and empty values', () => {
    const params = new URLSearchParams({ intent: '<script>', subject: '' });
    expect(readContactPrefill({ draft: { message: 42 } }, params)).toEqual({});
    expect(readContactPrefill('not an object', new URLSearchParams())).toEqual({});
  });
});

/** Renders the hook under a router at `entry`, exposing the current location too. */
function renderContactForm(entry: InitialEntry = '/contact') {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>
  );
  return renderHook(() => ({ form: useContactForm(), location: useLocation() }), { wrapper });
}

const change = (name: string, value: string) =>
  ({ target: { name, value } }) as unknown as ChangeEvent<HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement>;
const submitEvent = () => ({ preventDefault: vi.fn() }) as unknown as FormEvent;

function fillValid(result: { current: { form: ReturnType<typeof useContactForm> } }) {
  act(() => {
    result.current.form.handleChange(change('name', VALID.name));
    result.current.form.handleChange(change('email', ` ${VALID.email} `));
    result.current.form.handleChange(change('message', VALID.message));
  });
}

const jsonResponse = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('useContactForm', () => {
  let fetchSpy: MockInstance<typeof fetch>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetTurnstileToken.mockResolvedValue('turnstile-token');
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    vi.useRealTimers();
  });

  it('starts empty, as a general inquiry, with no dialog open', () => {
    const { result } = renderContactForm();
    expect(result.current.form.formData).toEqual({ name: '', email: '', subject: '', message: '', website: '' });
    expect(result.current.form.intent).toBe('general');
    expect(result.current.form.formStatus).toEqual({ type: 'idle', message: '' });
    expect(result.current.form.sentFrom).toBeNull();
  });

  it('prefills from the query on the first render, then drops subject and message from the URL', () => {
    const { result } = renderContactForm('/contact?subject=Hi&message=Hello%20there&intent=speaking');
    expect(result.current.form.formData.subject).toBe('Hi');
    expect(result.current.form.formData.message).toBe('Hello there');
    expect(result.current.form.intent).toBe('speaking');
    expect(result.current.location.pathname).toBe('/contact');
    expect(result.current.location.search).toBe('');
  });

  it('keeps an intent-only link as it is', () => {
    const { result } = renderContactForm('/contact?intent=project');
    expect(result.current.form.intent).toBe('project');
    expect(result.current.location.search).toBe('?intent=project');
  });

  it("reads the intent from contactHref's link and leaves its form anchor in the URL", () => {
    const { result } = renderContactForm(contactHref('consulting'));
    expect(result.current.form.intent).toBe('consulting');
    expect(result.current.location.search).toBe('?intent=consulting');
    expect(result.current.location.hash).toBe(`#${CONTACT_FORM_ANCHOR}`);
  });

  it('keeps the fragment when it drops subject and message, so the visit stays on the form', () => {
    const { result } = renderContactForm(
      `/contact?subject=Hi&message=Hello%20there&intent=speaking#${CONTACT_FORM_ANCHOR}`,
    );
    expect(result.current.form.formData.subject).toBe('Hi');
    expect(result.current.form.intent).toBe('speaking');
    expect(result.current.location.search).toBe('');
    expect(result.current.location.hash).toBe(`#${CONTACT_FORM_ANCHOR}`);
  });

  it("prefills from Alti's draft in router state", () => {
    const { result } = renderContactForm({
      pathname: '/contact',
      state: { draft: { subject: 'Draft subject', message: 'Draft message', intent: 'consulting' } },
    });
    expect(result.current.form.formData.subject).toBe('Draft subject');
    expect(result.current.form.formData.message).toBe('Draft message');
    expect(result.current.form.intent).toBe('consulting');
  });

  it('sets per-field errors, focuses the first invalid field and sends nothing', async () => {
    const email = document.createElement('input');
    email.id = 'email';
    document.body.appendChild(email);
    const { result } = renderContactForm();
    act(() => {
      result.current.form.handleChange(change('name', VALID.name));
      result.current.form.handleChange(change('message', VALID.message));
    });

    await act(() => result.current.form.handleSubmit(submitEvent()));

    expect(result.current.form.fieldErrors).toEqual({ email: 'Please enter a valid email address' });
    expect(document.activeElement).toBe(email);
    expect(fetchSpy).not.toHaveBeenCalled();
    email.remove();
  });

  it("clears a field's error as the visitor edits it", async () => {
    const { result } = renderContactForm();
    await act(() => result.current.form.handleSubmit(submitEvent()));
    expect(Object.keys(result.current.form.fieldErrors)).toEqual(['name', 'email', 'message']);

    act(() => result.current.form.handleChange(change('email', 'a')));
    expect(Object.keys(result.current.form.fieldErrors)).toEqual(['name', 'message']);
  });

  it('sends the trimmed form with its details and Turnstile token, then clears it and opens the dialog', async () => {
    fetchSpy.mockResolvedValue(jsonResponse(200, { ok: true }));
    const { result } = renderContactForm('/contact?intent=speaking');
    fillValid(result);
    act(() => result.current.form.handleEventDetailChange(change('audienceSize', '500+')));

    await act(() => result.current.form.handleSubmit(submitEvent()));

    expect(mockGetTurnstileToken).toHaveBeenCalledWith('contact');
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe(import.meta.env.VITE_CONTACT_ENDPOINT);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      name: VALID.name,
      email: VALID.email,
      message: VALID.message,
      subject: '',
      details: 'Intent: Speaking engagement\nAudience size: 500+',
      website: '',
      turnstileToken: 'turnstile-token',
    });
    expect(result.current.form.sentFrom).toBe(VALID.email);
    expect(result.current.form.formData).toEqual({ name: '', email: '', subject: '', message: '', website: '' });
    expect(result.current.form.eventDetails).toEqual(NO_EVENT);
    expect(result.current.form.formStatus.type).toBe('idle');
    expect(mockTrackEvent).toHaveBeenCalledWith('Contact Submit');

    act(() => result.current.form.closeSuccess());
    expect(result.current.form.sentFrom).toBeNull();
  });

  it('keeps the text and reports the failure when the endpoint refuses it', async () => {
    fetchSpy.mockResolvedValue(jsonResponse(429, { error: 'rate_limited' }));
    const { result } = renderContactForm();
    fillValid(result);

    await act(() => result.current.form.handleSubmit(submitEvent()));

    expect(result.current.form.formStatus).toEqual({ type: 'error', message: contactErrorMessage(429) });
    expect(result.current.form.formData.message).toBe(VALID.message);
    expect(result.current.form.sentFrom).toBeNull();
  });

  it('reports a network failure', async () => {
    fetchSpy.mockRejectedValue(new TypeError('Failed to fetch'));
    const { result } = renderContactForm();
    fillValid(result);

    await act(() => result.current.form.handleSubmit(submitEvent()));

    expect(result.current.form.formStatus.message).toMatch(/network error/i);
  });

  it('says the browser could not be verified, not that the network failed, and sends nothing', async () => {
    mockGetTurnstileToken.mockRejectedValue(new VerificationError('timeout', 'turnstile token timeout'));
    const { result } = renderContactForm();
    fillValid(result);

    await act(() => result.current.form.handleSubmit(submitEvent()));

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.current.form.formStatus).toEqual({
      type: 'verification',
      message: verificationFailedText(VERIFICATION_OUTCOMES.contact),
    });
    expect(result.current.form.formStatus.message).not.toMatch(/network error/i);
    expect(result.current.form.formData.message).toBe(VALID.message);
  });

  it('gives up on a send that outlasts its timeout', async () => {
    vi.useFakeTimers();
    fetchSpy.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          // A browser's fetch rejects with an AbortError DOMException, which is an
          // Error there (jsdom's is not, so build the browser's shape).
          init?.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
          );
        }),
    );
    const { result } = renderContactForm();
    fillValid(result);

    let sending: Promise<void> | undefined;
    act(() => {
      sending = result.current.form.handleSubmit(submitEvent());
    });
    expect(result.current.form.formStatus.type).toBe('loading');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CONTACT_SEND_TIMEOUT_MS);
      await sending;
    });

    expect(result.current.form.formStatus.message).toMatch(/timed out/i);
  });

  it('asks before the tab closes only while the form holds text', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { result } = renderContactForm();
    const beforeUnloadAdds = () => addSpy.mock.calls.filter(([type]) => type === 'beforeunload');
    expect(beforeUnloadAdds()).toHaveLength(0);

    act(() => result.current.form.handleChange(change('name', 'A')));
    expect(beforeUnloadAdds()).toHaveLength(1);

    act(() => result.current.form.handleChange(change('name', '')));
    expect(removeSpy.mock.calls.filter(([type]) => type === 'beforeunload')).toHaveLength(1);
    addSpy.mockRestore();
    removeSpy.mockRestore();
  });
});
