const baseFontFamily = '"Montserrat Variable", Montserrat, "Segoe UI", system-ui, sans-serif';
const baseFontWeight = 500;
const bodyFontWeight = 400;
const baseLetterSpacing = '-0.025em';

export const typography = {
  heroHeader: {
    fontFamily: baseFontFamily,
    fontWeight: baseFontWeight,
    letterSpacing: baseLetterSpacing,
    fontSize: 'clamp(2.25rem, 5vw, 4rem)',
    lineHeight: 1.2,
  },
  sectionHeader: {
    fontFamily: baseFontFamily,
    fontWeight: baseFontWeight,
    letterSpacing: baseLetterSpacing,
    fontSize: 'clamp(1.75rem, 3.5vw, 2.75rem)',
    lineHeight: 1.2,
  },
  cardTitleLarge: {
    fontFamily: baseFontFamily,
    fontWeight: baseFontWeight,
    letterSpacing: baseLetterSpacing,
    fontSize: 'clamp(1.375rem, 2vw, 1.75rem)',
    lineHeight: 1.3,
  },
  cardTitleSmall: {
    fontFamily: baseFontFamily,
    fontWeight: baseFontWeight,
    letterSpacing: baseLetterSpacing,
    fontSize: 'clamp(1.25rem, 2vw, 1.5rem)',
    lineHeight: 1.3,
  },
  subtitle: {
    fontFamily: baseFontFamily,
    fontWeight: baseFontWeight,
    letterSpacing: baseLetterSpacing,
    fontSize: 'clamp(1rem, 2vw, 1.5rem)',
    lineHeight: 1.65,
  },
  // Lead paragraph: a page's opening summary. Tops out at 20px. The summaries
  // used `subtitle`, which reaches 24px and made 40-80 word paragraphs read as
  // headings next to 17px article text.
  leadText: {
    fontFamily: baseFontFamily,
    fontWeight: bodyFontWeight,
    letterSpacing: '-0.01em',
    fontSize: 'clamp(1.0625rem, 0.95rem + 0.5vw, 1.25rem)',
    lineHeight: 1.6,
  },
  // Long-form reading text: biography paragraphs and blog article bodies share
  // this one size (17px on phones, 19px on desktop) so prose reads the same on
  // every page.
  readingText: {
    fontFamily: baseFontFamily,
    fontWeight: bodyFontWeight,
    letterSpacing: '0',
    fontSize: 'clamp(1.0625rem, 0.96rem + 0.4vw, 1.1875rem)',
    lineHeight: 1.7,
  },
  bodyText: {
    fontFamily: baseFontFamily,
    fontWeight: bodyFontWeight,
    letterSpacing: '0',
    fontSize: 'clamp(1rem, 1.2vw, 1.125rem)',
    lineHeight: 1.65,
  },
  smallText: {
    fontFamily: baseFontFamily,
    fontWeight: bodyFontWeight,
    letterSpacing: '0',
    fontSize: '0.875rem',
    lineHeight: 1.65,
  },
} as const;
