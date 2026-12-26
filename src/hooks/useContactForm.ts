import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { contactIntentLabel, isContactIntent, type ContactIntent } from '../data/contactIntents';
import { trackEvent } from '../utils/analytics';
import { createLogger } from '../utils/logger';
import { withTraceId } from '../utils/traceId';
import { getTurnstileToken, isVerificationError } from '../utils/turnstile';
import { VERIFICATION_OUTCOMES, verificationFailedText } from '../utils/verificationFallback';
import { isValidEmail } from '../utils/validators';

const log = createLogger('Contact');

/** The fields the form validates before sending, in the order a visitor meets them. */
export type ContactField = 'name' | 'email' | 'message';
export type ContactFieldErrors = Partial<Record<ContactField, string>>;

const VALIDATED_FIELDS: readonly ContactField[] = ['name', 'email', 'message'];

export interface ContactFormData {
  name: string;
  email: string;
  subject: string;
  message: string;
  /** Honeypot: hidden from people, so anything in it marks a bot (the contact Lambda drops it). */
  website: string;
}

/** The extra fields of a speaking request. */
export interface ContactEventDetails {
  organization: string;
  eventDate: string;
  audienceSize: string;
  eventFormat: string;
}

export interface ContactFormStatus {
  /** 'verification': Turnstile could not verify the browser (the page shows the email and /llms.txt as links). */
  type: 'idle' | 'loading' | 'error' | 'verification';
  message: string;
}

/** Length limits, shared by validation, the prefill and the inputs' own attributes. */
export const CONTACT_FIELD_LIMITS = {
  name: { min: 2, max: 100 },
  email: { max: 255 },
  subject: { max: 200 },
  message: { min: 10, max: 5000 },
  organization: { max: 200 },
} as const;

/** How long a send may take before it is abandoned as timed out. */
export const CONTACT_SEND_TIMEOUT_MS = 10_000;

const EMPTY_FORM: ContactFormData = { name: '', email: '', subject: '', message: '', website: '' };
const EMPTY_EVENT_DETAILS: ContactEventDetails = { organization: '', eventDate: '', audienceSize: '', eventFormat: '' };
const IDLE: ContactFormStatus = { type: 'idle', message: '' };

/** Per-field errors for what the visitor typed; empty when it can be sent. */
export function validateContactForm(form: Pick<ContactFormData, ContactField>): ContactFieldErrors {
  const errors: ContactFieldErrors = {};
  const name = form.name.trim();
  if (name.length < CONTACT_FIELD_LIMITS.name.min || name.length > CONTACT_FIELD_LIMITS.name.max) {
    errors.name = `Name must be between ${CONTACT_FIELD_LIMITS.name.min} and ${CONTACT_FIELD_LIMITS.name.max} characters`;
  }
  if (!isValidEmail(form.email)) {
    errors.email = 'Please enter a valid email address';
  }
  const message = form.message.trim();
  if (message.length < CONTACT_FIELD_LIMITS.message.min || message.length > CONTACT_FIELD_LIMITS.message.max) {
    errors.message = `Message must be between ${CONTACT_FIELD_LIMITS.message.min} and ${CONTACT_FIELD_LIMITS.message.max} characters`;
  }
  return errors;
}

/**
 * The free-text `details` the contact Lambda forwards: the intent's label (not
 * for a general inquiry) and, for a speaking request, the event fields given.
 */
export function contactDetailLines(intent: ContactIntent, eventDetails: ContactEventDetails): string[] {
  const lines = [intent !== 'general' ? `Intent: ${contactIntentLabel(intent) ?? intent}` : ''];
  if (intent === 'speaking') {
    lines.push(
      eventDetails.organization.trim() && `Organization: ${eventDetails.organization.trim()}`,
      eventDetails.eventDate.trim() && `Event date: ${eventDetails.eventDate.trim()}`,
      eventDetails.audienceSize && `Audience size: ${eventDetails.audienceSize}`,
      eventDetails.eventFormat && `Event format: ${eventDetails.eventFormat}`,
    );
  }
  return lines.filter(Boolean);
}

/** What a failed send tells the visitor, by HTTP status. */
export function contactErrorMessage(status: number): string {
  if (status === 429) return 'Too many requests. Please try again in a few minutes.';
  if (status === 400) return 'Please check your contact details and message length.';
  return 'Your message could not be sent. Please try again later or use the email link below.';
}

export interface ContactPrefill {
  subject?: string;
  message?: string;
  intent?: ContactIntent;
}

/**
 * The prefill a visit arrives with: Alti's draft_message handoff in router
 * state (`{ draft: { subject, message, intent } }`) wins over the
 * `?subject=&message=&intent=` query. Text is cut to the inputs' limits; an
 * unknown intent is ignored.
 */
export function readContactPrefill(state: unknown, searchParams: URLSearchParams): ContactPrefill {
  const draft =
    typeof state === 'object' && state !== null && 'draft' in state
      ? ((state as { draft?: unknown }).draft as Record<string, unknown> | undefined)
      : undefined;
  const pick = (key: 'subject' | 'message' | 'intent') =>
    typeof draft?.[key] === 'string' ? (draft[key] as string) : searchParams.get(key);

  const prefill: ContactPrefill = {};
  const subject = pick('subject');
  const message = pick('message');
  const intent = pick('intent');
  if (subject) prefill.subject = subject.slice(0, CONTACT_FIELD_LIMITS.subject.max);
  if (message) prefill.message = message.slice(0, CONTACT_FIELD_LIMITS.message.max);
  if (isContactIntent(intent)) prefill.intent = intent;
  return prefill;
}

/**
 * The /contact form: its fields, the speaking-request details, validation,
 * the send (Turnstile token, 10s timeout, trace id) and the success hand-off.
 *
 * A visit can arrive prefilled (readContactPrefill). The prefill is applied
 * during render, not in an effect, so a second handoff while the page is
 * already mounted still lands, and the subject and message are then dropped
 * from the URL so a reload or a shared link does not carry them. While the
 * form holds text or a send is in flight, closing the tab asks first.
 */
export function useContactForm() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [formData, setFormData] = useState<ContactFormData>(EMPTY_FORM);
  const [intent, setIntent] = useState<ContactIntent>('general');
  const [eventDetails, setEventDetails] = useState<ContactEventDetails>(EMPTY_EVENT_DETAILS);
  const [formStatus, setFormStatus] = useState<ContactFormStatus>(IDLE);
  const [fieldErrors, setFieldErrors] = useState<ContactFieldErrors>({});
  // The address the last message was sent from while its success dialog is
  // open (the form itself is cleared on success); null when it is closed.
  const [sentFrom, setSentFrom] = useState<string | null>(null);

  const paramsKey = `${location.key}:${searchParams.toString()}`;
  const [appliedParamsKey, setAppliedParamsKey] = useState<string | null>(null);
  if (appliedParamsKey !== paramsKey) {
    setAppliedParamsKey(paramsKey);
    const prefill = readContactPrefill(location.state, searchParams);
    if (prefill.subject || prefill.message) {
      setFormData((prev) => ({
        ...prev,
        subject: prefill.subject ?? prev.subject,
        message: prefill.message ?? prev.message,
      }));
    }
    if (prefill.intent) setIntent(prefill.intent);
  }

  useEffect(() => {
    if (location.search.includes('subject=') || location.search.includes('message=')) {
      // The fragment stays: without it this replace would scroll a visit that
      // landed on the form (contactHref's anchor) back to the top of the page.
      navigate({ pathname: '/contact', hash: location.hash }, { replace: true, state: location.state });
    }
  }, [location.search, location.hash, location.state, navigate]);

  const isDirty = !!(
    formData.name.trim() ||
    formData.email.trim() ||
    formData.subject.trim() ||
    formData.message.trim() ||
    Object.values(eventDetails).some((value) => value.trim())
  );

  useEffect(() => {
    if (!isDirty && formStatus.type !== 'loading') return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty, formStatus.type]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    // Per-field errors, and focus on the first invalid field.
    const errors = validateContactForm(formData);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstInvalid = VALIDATED_FIELDS.find((field) => errors[field]);
      if (firstInvalid) document.getElementById(firstInvalid)?.focus();
      return;
    }
    setFieldErrors({});
    setFormStatus({ type: 'loading', message: 'Sending...' });

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const turnstileToken = await getTurnstileToken('contact');
      const controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), CONTACT_SEND_TIMEOUT_MS);
      const response = await fetch(
        import.meta.env.VITE_CONTACT_ENDPOINT,
        withTraceId({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: formData.name.trim(),
            email: formData.email.trim(),
            message: formData.message.trim(),
            subject: formData.subject.trim(),
            details: contactDetailLines(intent, eventDetails).join('\n'),
            website: formData.website,
            turnstileToken,
          }),
          signal: controller.signal,
        }),
      );

      await response.json();

      if (response.ok) {
        setSentFrom(formData.email.trim());
        setFormData(EMPTY_FORM);
        setEventDetails(EMPTY_EVENT_DETAILS);
        setFormStatus(IDLE);
        trackEvent('Contact Submit');
      } else {
        setFormStatus({ type: 'error', message: contactErrorMessage(response.status) });
      }
    } catch (error) {
      log.error('send_failed', { error: error instanceof Error ? error.message : String(error) });
      if (isVerificationError(error)) {
        setFormStatus({ type: 'verification', message: verificationFailedText(VERIFICATION_OUTCOMES.contact) });
        return;
      }
      setFormStatus({
        type: 'error',
        message:
          error instanceof Error && error.name === 'AbortError'
            ? 'Request timed out. Please try again.'
            : 'Network error. Please check your connection and try again.',
      });
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    // Clear this field's error as the visitor corrects it.
    if (fieldErrors[name as ContactField]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name as ContactField];
        return next;
      });
    }
  };

  const handleEventDetailChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setEventDetails((prev) => ({ ...prev, [name]: value }));
  };

  return {
    formData,
    intent,
    setIntent,
    eventDetails,
    formStatus,
    fieldErrors,
    sentFrom,
    closeSuccess: () => setSentFrom(null),
    handleChange,
    handleEventDetailChange,
    handleSubmit,
  };
}
