import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { BreakableUrl } from './BreakableUrl';

const URL = 'https://thechrisgrey.com/blog/building-an-ai-chat-experience-for-your-personal-website';

describe('BreakableUrl', () => {
  it('reads as the URL unchanged, with a break opportunity after each / and - past the scheme', () => {
    const { container } = render(<BreakableUrl url={URL} className="font-mono" />);
    const text = container.firstElementChild as HTMLElement;
    expect(text.textContent).toBe(URL);
    // thechrisgrey.com/ | blog/ | building- an- ai- chat- experience- for- your- personal- website
    expect(text.querySelectorAll('wbr')).toHaveLength(10);
    expect(text.innerHTML).toContain('https://thechrisgrey.com/<wbr>blog/<wbr>building-<wbr>an-');
  });

  it('never breaks inside the scheme, and never mid-word on purpose', () => {
    const { container } = render(<BreakableUrl url={URL} />);
    const text = container.firstElementChild as HTMLElement;
    expect(text.innerHTML.startsWith('https://thechrisgrey.com/<wbr>')).toBe(true);
    expect(text.className).toContain('break-words');
    expect(text.className).not.toContain('break-all');
  });
});
