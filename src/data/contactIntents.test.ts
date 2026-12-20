import { describe, it, expect } from 'vitest';
import { CONTACT_INTENTS, contactHref, contactIntentLabel, isContactIntent } from './contactIntents';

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

  it('build the preselecting /contact URL', () => {
    expect(contactHref('project')).toBe('/contact?intent=project');
  });
});
