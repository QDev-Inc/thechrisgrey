import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useRefreshScrollOnChange } from './useRefreshScrollOnChange';

vi.mock('gsap/ScrollTrigger', async () => (await import('../test/gsapMock')).createScrollTriggerMock());

describe('useRefreshScrollOnChange', () => {
  beforeEach(() => vi.mocked(ScrollTrigger.refresh).mockClear());

  it('does not refresh on the first render', () => {
    renderHook(() => useRefreshScrollOnChange(['a']));
    expect(ScrollTrigger.refresh).not.toHaveBeenCalled();
  });

  it('refreshes once after the content changes, and not for a re-render with the same content', () => {
    const first = ['a'];
    const { rerender } = renderHook(({ content }) => useRefreshScrollOnChange(content), {
      initialProps: { content: first },
    });

    rerender({ content: first });
    expect(ScrollTrigger.refresh).not.toHaveBeenCalled();

    rerender({ content: ['a', 'b'] });
    expect(ScrollTrigger.refresh).toHaveBeenCalledTimes(1);
  });
});
