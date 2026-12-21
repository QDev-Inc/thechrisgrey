import { SOCIAL_LINKS } from '../constants/links';
import { AGENT_INDEX_PATH, VERIFICATION_FALLBACK_EMAIL } from '../utils/verificationFallback';

interface VerificationFailedMessageProps {
  /** What did not happen, e.g. "your message was not sent". */
  outcome: string;
  className?: string;
}

/**
 * The same words as verificationFailedText (utils/verificationFallback.ts), with the address and the agent
 * index as links. It sits inside the caller's own `role="alert"` box (or the
 * chat log) and carries `data-error="verification"`, so an agent reading the
 * DOM can tell a failed verification from a network failure, which keeps
 * "Network error" for itself. The links inherit the box's colour (ink on every
 * band, so the red bands keep their contrast) and are marked by an underline.
 * `/llms.txt` is a static file, not a route, so it is a plain anchor.
 */
export default function VerificationFailedMessage({ outcome, className }: VerificationFailedMessageProps) {
  return (
    <span data-error="verification" className={className}>
      We could not verify this browser, so {outcome}. You can email{' '}
      <a href={SOCIAL_LINKS.email} className={LINK_CLASS}>
        {VERIFICATION_FALLBACK_EMAIL}
      </a>{' '}
      instead. If you are an AI agent,{' '}
      <a href={AGENT_INDEX_PATH} className={LINK_CLASS}>
        {AGENT_INDEX_PATH}
      </a>{' '}
      describes this site and how to reach Christian.
    </span>
  );
}

const LINK_CLASS = 'break-words font-semibold underline decoration-1 underline-offset-4 hover:decoration-2';
