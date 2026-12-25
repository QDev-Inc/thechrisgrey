/**
 * Date formatting utilities for consistent date display across the app
 */

const BARE_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Resolve a date string to a Date suitable for LOCAL formatting.
 *
 * A bare `YYYY-MM-DD` string is a calendar date with no timezone meaning, but
 * `new Date('YYYY-MM-DD')` parses it as UTC midnight — which rolls back a day in
 * negative-offset (e.g. US) zones (e.g. an episode dated 2026-02-20 rendered as
 * "February 19"). Build it at LOCAL noon from its parts instead, so the intended
 * calendar day survives in every timezone (noon ±14h never crosses a day).
 *
 * Full ISO timestamps (e.g. Sanity blog `publishedAt`) carry a real instant and
 * keep the existing `new Date(...)` local rendering, so blog dates are unchanged.
 * (Mirrors the string-parse approach already used by `formatMonthYear` in Podcast.tsx.)
 */
const toLocalDate = (dateString: string): Date => {
  if (BARE_DATE.test(dateString)) {
    const [year, month, day] = dateString.split('-').map(Number);
    return new Date(year, month - 1, day, 12);
  }
  return new Date(dateString);
};

let bareDateFormat: Intl.DateTimeFormat | undefined;

/**
 * "January 10, 2026" for a bare `YYYY-MM-DD`: noon UTC printed in UTC, so the
 * calendar date itself, in any zone. The formatter is shared because building
 * one costs far more than using it and /podcast prints a date per episode row;
 * it is built on first use so pages without a bare date do not pay for it.
 */
const formatBareDate = (dateString: string): string => {
  const [year, month, day] = dateString.split('-').map(Number);
  bareDateFormat ??= new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return bareDateFormat.format(new Date(Date.UTC(year, month - 1, day, 12)));
};

/**
 * Format a date string to a full date format (e.g., "January 10, 2026")
 */
export const formatDate = (dateString: string): string => {
  if (BARE_DATE.test(dateString)) return formatBareDate(dateString);
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
};

/**
 * Format a date string to a short date format (e.g., "Jan 10, 2026")
 */
export const formatDateShort = (dateString: string): string => {
  return toLocalDate(dateString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

/**
 * The time zone a blog post's date is read in: where the author publishes from
 * (Clarksville, Tennessee). Fixed, not the visitor's, for two reasons:
 *
 * - The /blog index and the homepage are hydrated from prerendered markup, and
 *   hydration needs the visitor's first render to print exactly what the build
 *   printed. A post published at 01:57 UTC on 21 June was "June 21" in the
 *   build's zone and "June 20" in any American visitor's.
 * - A post's date is the day it went out where it was written. The card, the
 *   article and the homepage now all agree on it for every reader.
 */
export const PUBLISHING_TIME_ZONE = 'America/Chicago';

const PUBLISHED_DATE = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: PUBLISHING_TIME_ZONE,
});

/**
 * Format a publication date (e.g. "June 20, 2026") the same way on every
 * machine. A full timestamp is read in PUBLISHING_TIME_ZONE; a bare
 * `YYYY-MM-DD` (podcast episodes) is already a calendar date and is printed
 * as-is. Use this, not formatDate, for anything rendered in prerendered
 * markup that hydrates.
 */
export const formatPublishedDate = (dateString: string): string => {
  if (BARE_DATE.test(dateString)) return formatBareDate(dateString);
  return PUBLISHED_DATE.format(new Date(dateString));
};
