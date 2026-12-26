import { describe, it, expect } from 'vitest';
import {
  CONTACT_FORM_ANCHOR,
  CONTACT_INTENTS,
  contactHref,
  contactIntentLabel,
  isContactIntent,
} from './contactIntents';

describe('contact intents', () => {
  it('include a project intent for QDEV work', () => {
    expect(contactIntentLabel('project')).toBe('Project / QDEV');
  });

  it('keep general first, the form default', () => {
    expect(CONTACT_INTENTS[0].value).toBe('general');
  });

  it('have unique values and labels', () => {
    expect(new Set(CONTACT_INTENTS.map((i) => i.value)).size).toBe(CONTACT_INTENTS.length);
    expect(new Set(CONTACT_INTENTS.map((i) => i.label)).size).toBe(CONTACT_INTENTS.length);
  });

  it('accept only listed values', () => {
    for (const { value } of CONTACT_INTENTS) expect(isContactIntent(value)).toBe(true);
    for (const value of ['', 'Project', 'sales', '<script>', null, undefined, 3]) {
      expect(isContactIntent(value)).toBe(false);
      expect(contactIntentLabel(value)).toBeUndefined();
    }
  });

  it('build the /contact URL that preselects the intent and lands on the form', () => {
    expect(contactHref('project')).toBe('/contact?intent=project#send-a-message');
    for (const { value } of CONTACT_INTENTS) {
      const url = new URL(contactHref(value), 'https://thechrisgrey.com');
      expect(url.pathname).toBe('/contact');
      // Only the intent is in the query: subject= or message= would make the
      // form rewrite the URL on arrival.
      expect([...url.searchParams]).toEqual([['intent', value]]);
      expect(url.hash).toBe(`#${CONTACT_FORM_ANCHOR}`);
    }
  });

  it('keep the form anchor a plain fragment id', () => {
    // Shared links depend on it; it needs no encoding in a URL.
    expect(CONTACT_FORM_ANCHOR).toBe('send-a-message');
    expect(CONTACT_FORM_ANCHOR).toMatch(/^[a-z][a-z0-9-]*$/);
  });
});
