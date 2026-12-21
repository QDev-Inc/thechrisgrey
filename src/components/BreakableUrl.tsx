import { Fragment } from 'react';

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

/**
 * A URL as text that wraps at its separators: a `<wbr>` after each `/` and `-`
 * past the scheme, so a long address breaks between path segments and slug
 * words instead of mid-word (`break-all` split "websi" / "te"). The text, and
 * so a selection or copy of it, is the URL unchanged. A single run longer than
 * the line still wraps (`break-words`) rather than overflow.
 */
export function BreakableUrl({ url, className = '' }: { url: string; className?: string }) {
  const scheme = url.match(SCHEME)?.[0] ?? '';
  const pieces = url.slice(scheme.length).split(/(?<=[/-])/);
  return (
    <span className={`break-words ${className}`.trim()}>
      {scheme}
      {pieces.map((piece, index) => (
        // Pieces of a fixed string, in order: the index is their identity.
        <Fragment key={index}>
          {index > 0 && <wbr />}
          {piece}
        </Fragment>
      ))}
    </span>
  );
}
