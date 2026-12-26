import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ARMY_SERVICE, UNIVERSITY } from './biography';
import { aboutFAQs, linksFAQs } from '../utils/schemas';

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const { start, end, specialForcesYears } = ARMY_SERVICE;
const span = `${NUMBER_WORDS[end - start]} years in the Army, ${NUMBER_WORDS[specialForcesYears]} of them in Special Forces`;

/** A page's source as running text: tags and JSX spacing out, line breaks folded. */
const prose = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\{' '\}/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ');

const answer = (faqs: typeof aboutFAQs, question: string) => faqs.find((faq) => faq.question === question)?.answer;

describe('the service record', () => {
  it('is told with the same years in the /about story', () => {
    const about = prose('src/pages/About.tsx');
    expect(about).toContain(`eyebrow: '${start}–${end} · U.S. Army'`);
    expect(about).toContain(`In ${start}, I joined the Army`);
    expect(about).toContain(`After ${span}, I received an Honorable Discharge in ${end}.`);
  });

  it('is told with the same years in the essay author box', () => {
    expect(prose('src/pages/BlogPost.tsx')).toContain(span);
  });

  it('is told as finished in the /about FAQ', () => {
    const military = answer(aboutFAQs, "What is Christian Perez's military background?");
    expect(military).toContain(
      `from ${start} to ${end}, ${NUMBER_WORDS[specialForcesYears]} of those years in Special Forces`,
    );
    expect(military).not.toMatch(/present/i);
  });
});

describe('the university', () => {
  it('is where he studies, never where he teaches or graduated', () => {
    const online = answer(linksFAQs, 'Where can I find Christian Perez online?');
    expect(online).toContain(`${UNIVERSITY.name}, where he is an enrolled student`);
    expect(online).not.toMatch(/faculty|alumn/i);
  });
});
