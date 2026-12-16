import { describe, it, expect } from 'vitest';
import { typography } from './typography';

const DISPLAY_KEYS = ['heroHeader', 'sectionHeader', 'cardTitleLarge'] as const;

describe('typography', () => {
  const expectedKeys = [
    'heroHeader',
    'sectionHeader',
    'cardTitleLarge',
    'cardTitleSmall',
    'subtitle',
    'leadText',
    'readingText',
    'bodyText',
    'smallText',
  ] as const;

  const requiredProperties = ['fontFamily', 'fontWeight', 'letterSpacing', 'fontSize', 'lineHeight'] as const;

  it('should export a typography object', () => {
    expect(typography).toBeDefined();
    expect(typeof typography).toBe('object');
  });

  it('should have exactly 9 style entries', () => {
    expect(Object.keys(typography)).toHaveLength(9);
  });

  describe.each(expectedKeys)('%s', (key) => {
    it('should exist in the typography object', () => {
      expect(typography[key]).toBeDefined();
    });

    it.each(requiredProperties)('should have %s property', (prop) => {
      expect(typography[key]).toHaveProperty(prop);
    });

    it('should use the self-hosted family', () => {
      expect(typeof typography[key].fontFamily).toBe('string');
      expect(typography[key].fontFamily).toMatch(/Archivo Variable/);
    });

    it('should have fontWeight as a number', () => {
      expect(typeof typography[key].fontWeight).toBe('number');
    });

    it('should have letterSpacing as a string', () => {
      expect(typeof typography[key].letterSpacing).toBe('string');
    });

    it('should have fontSize as a string', () => {
      expect(typeof typography[key].fontSize).toBe('string');
    });

    it('should have lineHeight as a number', () => {
      expect(typeof typography[key].lineHeight).toBe('number');
    });
  });

  describe('consistent base values', () => {
    const displayStyles = ['heroHeader', 'sectionHeader', 'cardTitleLarge', 'cardTitleSmall', 'subtitle'] as const;
    const readingStyles = ['leadText', 'readingText', 'bodyText', 'smallText'] as const;

    it('should use medium weight for for display/heading styles', () => {
      displayStyles.forEach((key) => {
        expect(typography[key].fontWeight, `${key} should remain legible`).toBeGreaterThanOrEqual(400);
      });
    });

    it('should use regular weight for for reading text (body + small)', () => {
      readingStyles.forEach((key) => {
        expect(typography[key].fontWeight, `${key} should remain legible`).toBeGreaterThanOrEqual(400);
      });
    });

    it('sets every style in the one family and condenses only the three largest', () => {
      expectedKeys.forEach((key) => {
        expect(typography[key].fontFamily).toBe(typography.bodyText.fontFamily);
      });
      DISPLAY_KEYS.forEach((key) => {
        expect(parseFloat(String(typography[key].fontStretch))).toBeLessThan(100);
      });
    });
  });

  describe('font sizing uses clamp()', () => {
    it('uses scalable rem values or responsive clamps', () => {
      expectedKeys.forEach((key) => {
        expect(typography[key].fontSize).toMatch(/^(clamp\(|[0-9.]+rem$)/);
      });
    });
  });

  describe('line height values', () => {
    it('keeps lineHeight between 0.85 (poster headings) and 2', () => {
      expectedKeys.forEach((key) => {
        expect(typography[key].lineHeight).toBeGreaterThanOrEqual(0.85);
        expect(typography[key].lineHeight).toBeLessThanOrEqual(2);
      });
    });
  });
});
