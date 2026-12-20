import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SectionHeading } from './PagePrimitives';
import NumberedQA from './NumberedQA';
import { typography } from '../../utils/typography';
import { slugify } from '../../utils/slugify';

const QUESTION = 'What is the Altivum ecosystem?';

describe('SectionHeading keyword', () => {
  it('sets the word above the heading, hidden from assistive technology', () => {
    render(<SectionHeading keyword="Structure">{QUESTION}</SectionHeading>);

    const word = screen.getByText('Structure');
    expect(word).toHaveAttribute('aria-hidden', 'true');
    expect(word).toHaveAttribute('data-poster-keyword');
    const heading = screen.getByRole('heading', { level: 2 });
    expect(word.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps the whole question as the heading, with its level and slug id', () => {
    render(
      <SectionHeading as="h3" keyword="Imperatives">
        {"What are Altivum's imperatives?"}
      </SectionHeading>,
    );

    const heading = screen.getByRole('heading', { level: 3 });
    expect(heading).toHaveAccessibleName("What are Altivum's imperatives?");
    // The id every DisplayHeading and h2 of this text carried before.
    expect(heading).toHaveAttribute('id', slugify("What are Altivum's imperatives?"));
  });

  it('drops the question to sectionHeader size and makes it the scroll target under the word', () => {
    render(
      <SectionHeading eyebrow="Founder & President" keyword="Origin">
        Why did I build the Foundation?
      </SectionHeading>,
    );

    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveAttribute('data-keyword-target');
    // jsdom drops clamp() font sizes, so check the rest of the sectionHeader style.
    expect(heading.style.lineHeight).toBe(String(typography.sectionHeader.lineHeight));
    expect(heading.style.textTransform).toBe(typography.sectionHeader.textTransform);
    expect(heading).not.toHaveClass('type-display');
    expect(heading).not.toHaveClass('scroll-mt-7');

    const scope = heading.parentElement as HTMLElement;
    expect(scope).toHaveAttribute('data-keyword-scope', 'band');
    expect(scope.style.getPropertyValue('--keyword-chars')).toBe('6');
    // The eyebrow row sits above the word, so the scroll margin covers it too.
    expect(scope.style.getPropertyValue('--keyword-above')).toBe('1.75rem');
    expect(screen.getByText('Founder & President')).toBeInTheDocument();
  });

  it('counts characters, not UTF-16 units, for the fit', () => {
    render(<SectionHeading keyword="Ruée">{QUESTION}</SectionHeading>);

    const scope = screen.getByRole('heading').parentElement as HTMLElement;
    expect(scope.style.getPropertyValue('--keyword-chars')).toBe('4');
  });

  it('renders the plain heading, as before, without a keyword', () => {
    const { container } = render(<SectionHeading eyebrow="Episodes">Latest episodes</SectionHeading>);

    expect(container.querySelector('[data-poster-keyword], [data-keyword-scope]')).toBeNull();
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveClass('scroll-mt-7', 'type-display');
    expect(heading).toHaveAttribute('id', 'latest-episodes');
  });
});

describe('NumberedQA keyword', () => {
  const ANSWER = 'A programme for builders.';

  it('sets the word above the question in its column and keeps the question h2 and id', () => {
    render(
      <NumberedQA index={0} keyword="Program" question="What is the AWS Community Builders program?">
        {ANSWER}
      </NumberedQA>,
    );

    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveAccessibleName('What is the AWS Community Builders program?');
    expect(heading).toHaveAttribute('id', 'what-is-the-aws-community-builders-program');
    expect(heading).toHaveAttribute('data-keyword-target');
    expect(screen.getByText('Program')).toHaveAttribute('aria-hidden', 'true');

    const scope = heading.parentElement as HTMLElement;
    expect(scope).toHaveAttribute('data-keyword-scope', 'row');
    expect(scope).toHaveClass('lg:col-span-5');
    // Nothing sits above the word inside a row's column.
    expect(scope.style.getPropertyValue('--keyword-above')).toBe('');
    expect(screen.getByText(ANSWER)).toBeInTheDocument();
  });

  it('renders the plain numbered question without a keyword', () => {
    const { container } = render(
      <NumberedQA index={1} question="What does being a Community Builder mean?">
        {ANSWER}
      </NumberedQA>,
    );

    expect(container.querySelector('[data-poster-keyword], [data-keyword-scope]')).toBeNull();
    expect(screen.getByRole('heading', { level: 2 })).toHaveClass('lg:col-span-5');
    expect(screen.getByText('02')).toHaveAttribute('aria-hidden', 'true');
  });
});
