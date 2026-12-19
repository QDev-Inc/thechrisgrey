// Archivo (self-hosted, see index.css) carries the whole site. Its width axis is
// what separates the voices: headlines run condensed and heavy, body copy runs
// at normal width and weight. `fontStretch` drives that axis.
// Keep in step with --font-sans in index.css: the two "Archivo Fallback" families
// are metric-matched stand-ins shown until Archivo loads.
const baseFontFamily =
  '"Archivo Variable", "Archivo Fallback", "Archivo Fallback Android", Archivo, "Helvetica Neue", Arial, system-ui, sans-serif';
const displayFontFamily = baseFontFamily;
const displayFontWeight = 800;
const displayFontStretch = '80%';
const displayLetterSpacing = '-0.035em';
const baseFontWeight = 600;
const bodyFontWeight = 400;
const baseLetterSpacing = '-0.015em';

export const typography = {
  heroHeader: {
    fontFamily: displayFontFamily,
    fontWeight: displayFontWeight,
    fontStretch: displayFontStretch,
    letterSpacing: displayLetterSpacing,
    fontSize: 'clamp(3rem, 1.6rem + 6.4vw, 7rem)',
    lineHeight: 0.9,
    textTransform: 'uppercase',
  },
  sectionHeader: {
    fontFamily: displayFontFamily,
    fontWeight: displayFontWeight,
    fontStretch: displayFontStretch,
    letterSpacing: displayLetterSpacing,
    fontSize: 'clamp(2.25rem, 1.4rem + 3.6vw, 4.5rem)',
    lineHeight: 0.92,
    textTransform: 'uppercase',
  },
  cardTitleLarge: {
    fontFamily: displayFontFamily,
    fontWeight: 700,
    fontStretch: '88%',
    letterSpacing: '-0.025em',
    fontSize: 'clamp(1.375rem, 2vw, 1.875rem)',
    lineHeight: 1.1,
  },
  cardTitleSmall: {
    fontFamily: baseFontFamily,
    fontWeight: baseFontWeight,
    letterSpacing: baseLetterSpacing,
    fontSize: 'clamp(1.125rem, 1.6vw, 1.375rem)',
    lineHeight: 1.25,
  },
  subtitle: {
    fontFamily: baseFontFamily,
    fontWeight: 500,
    letterSpacing: baseLetterSpacing,
    fontSize: 'clamp(1rem, 2vw, 1.5rem)',
    lineHeight: 1.5,
  },
  // Lead paragraph: a page's opening summary. Tops out at 20px. The summaries
  // used `subtitle`, which reaches 24px and made 40-80 word paragraphs read as
  // headings next to 17px article text.
  leadText: {
    fontFamily: baseFontFamily,
    fontWeight: bodyFontWeight,
    letterSpacing: '-0.005em',
    fontSize: 'clamp(1.0625rem, 0.95rem + 0.5vw, 1.25rem)',
    lineHeight: 1.55,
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
    lineHeight: 1.6,
  },
  smallText: {
    fontFamily: baseFontFamily,
    fontWeight: bodyFontWeight,
    letterSpacing: '0',
    fontSize: '0.875rem',
    lineHeight: 1.6,
  },
} as const;
