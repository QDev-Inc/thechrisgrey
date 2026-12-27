import { SMEE_INK, SMEE_PAPER } from './smeeColors';

/**
 * SMEE drawn flat: a small red book standing on two feet. The launcher shows it
 * wherever the 3D model (SmeeMascot.tsx) is not running, so the two keep the
 * same pose and proportions. Decorative; the launcher's button carries the name.
 */
const SmeeGlyph = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-smee-glyph="" className={className}>
    {/* Limbs, behind the book */}
    <g fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
      <path d="M15 34 8.5 41" />
      <path d="M49 32 55.5 24.5" />
      <path d="M25 49v7.5h-4" />
      <path d="M38 49v7.5h4" />
    </g>
    {/* Back cover, the block of pages, then the front cover */}
    <path d="M20 7h31v38l-6 5H20z" fill="currentColor" />
    <path d="M44 11.5 48.5 9v34L44 46.5z" fill={SMEE_PAPER} />
    <path d="M14 11h31v39H14z" fill="currentColor" />
    <path d="M18.5 11v39" stroke={SMEE_INK} strokeWidth="1" opacity="0.35" />
    {/* Face */}
    <g fill={SMEE_PAPER}>
      <circle cx="26" cy="25" r="5.5" />
      <circle cx="38" cy="25" r="5.5" />
    </g>
    <g fill={SMEE_INK}>
      <circle cx="26.8" cy="25.4" r="2.7" />
      <circle cx="37.2" cy="25.4" r="2.7" />
    </g>
    <path d="M27.5 36c2.4 3 6.6 3 9 0" fill="none" stroke={SMEE_INK} strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export default SmeeGlyph;
