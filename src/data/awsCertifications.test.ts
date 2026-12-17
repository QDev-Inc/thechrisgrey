import { describe, it, expect } from 'vitest';
import {
  AWS_CERTIFICATIONS,
  AWS_CERTIFICATION_LEVELS,
  awsCertificationTitle,
  awsCertificationsByLevel,
} from './awsCertifications';
import { CREDENTIALS } from './credentials';
import { AEO_SUMMARIES } from './aeoSummaries';
import { awsFAQs } from '../utils/schemas';

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const countWord = (n: number) => NUMBER_WORDS[n] ?? { 11: 'eleven', 12: 'twelve', 13: 'thirteen' }[n] ?? String(n);

describe('AWS_CERTIFICATIONS', () => {
  it('has a unique id and a badge for every certification', () => {
    const ids = AWS_CERTIFICATIONS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    AWS_CERTIFICATIONS.forEach((c) => expect(c.badge).toBeTruthy());
  });

  it('does not list Advanced Networking - Specialty, which Christian does not hold', () => {
    expect(AWS_CERTIFICATIONS.some((c) => /network/i.test(c.name))).toBe(false);
  });

  it('prints the level suffix only where AWS does', () => {
    const title = (id: string) => awsCertificationTitle(AWS_CERTIFICATIONS.find((c) => c.id === id)!);
    expect(title('solutions-architect-professional')).toBe('AWS Certified Solutions Architect - Professional');
    expect(title('security-specialty')).toBe('AWS Certified Security - Specialty');
    expect(title('cloud-practitioner')).toBe('AWS Certified Cloud Practitioner');
    expect(title('ai-business-strategist')).toBe('AWS Certified AI Business Strategist');
  });

  it('groups every certification under a level, in AWS level order', () => {
    const groups = awsCertificationsByLevel();
    expect(groups.flatMap((g) => g.certifications)).toHaveLength(AWS_CERTIFICATIONS.length);
    const order = groups.map((g) => AWS_CERTIFICATION_LEVELS.indexOf(g.level));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

describe('copy that states the certification count', () => {
  const word = countWord(AWS_CERTIFICATIONS.length);

  it('matches the list on the About credential, the /aws summary and the FAQ answer', () => {
    const credential = CREDENTIALS.find((c) => c.id === 'aws-certifications');
    const faq = awsFAQs.find((f) => f.question === 'What AWS certifications does Christian hold?');
    expect(credential?.description.toLowerCase()).toContain(`${word} active aws certifications`);
    expect(AEO_SUMMARIES['/aws'].toLowerCase()).toContain(`${word} active aws certifications`);
    expect(faq?.answer.toLowerCase()).toContain(`${word} active aws certifications`);
  });

  it('names every certification in the FAQ answer', () => {
    const answer = awsFAQs.find((f) => f.question === 'What AWS certifications does Christian hold?')!.answer;
    AWS_CERTIFICATIONS.forEach((c) => expect(answer).toContain(c.name));
  });
});
