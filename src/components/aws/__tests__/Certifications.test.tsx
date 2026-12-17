import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import Certifications from '../Certifications';
import { AWS_CERTIFICATIONS, awsCertificationTitle } from '../../../data/awsCertifications';

vi.mock('gsap', async () => (await import('../../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../../test/gsapMock')).createScrollTriggerMock());

describe('Certifications', () => {
  it('shows a badge for every certification, with its full name as alt text', () => {
    render(<Certifications />);
    AWS_CERTIFICATIONS.forEach((certification) => {
      expect(screen.getByAltText(`${awsCertificationTitle(certification)} badge`)).toBeInTheDocument();
    });
  });

  it('shows the Early Adopter badges', () => {
    render(<Certifications />);
    const earlyAdopters = AWS_CERTIFICATIONS.filter((c) => c.earlyAdopterBadge);
    expect(earlyAdopters.length).toBeGreaterThan(0);
    expect(screen.getAllByAltText(/Early Adopter badge$/)).toHaveLength(earlyAdopters.length);
  });

  it('keeps the badges in colour', () => {
    render(<Certifications />);
    screen.getAllByRole('img').forEach((img) => expect(img.className).not.toMatch(/grayscale/));
  });

  it('states the count and renders nothing for an empty list', () => {
    const { container, unmount } = render(<Certifications />);
    expect(container).toHaveTextContent(String(AWS_CERTIFICATIONS.length).padStart(2, '0'));
    unmount();
    expect(render(<Certifications certifications={[]} />).container).toBeEmptyDOMElement();
  });
});
