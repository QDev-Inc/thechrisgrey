import { describe, it, expect, vi, afterEach } from 'vitest';
import { VerificationError, isVerificationError } from './turnstile';

describe('VerificationError', () => {
  it('carries its reason and Cloudflare code', () => {
    const error = new VerificationError('challenge', 'turnstile error: 600010', '600010');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('VerificationError');
    expect(error.reason).toBe('challenge');
    expect(error.code).toBe('600010');
  });

  it('is told apart from a network failure', () => {
    expect(isVerificationError(new VerificationError('timeout', 'turnstile token timeout'))).toBe(true);
    expect(isVerificationError(new TypeError('Failed to fetch'))).toBe(false);
    expect(isVerificationError(Object.assign(new Error('Aborted'), { name: 'AbortError' }))).toBe(false);
    expect(isVerificationError('VerificationError')).toBe(false);
  });

  it('recognises one thrown by another copy of the module (a test that reset the module registry)', () => {
    const foreign = Object.assign(new Error('turnstile api unavailable'), { name: 'VerificationError' });
    expect(isVerificationError(foreign)).toBe(true);
  });
});

describe('getTurnstileToken', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    document.head.querySelectorAll('script[src*="challenges.cloudflare.com"]').forEach((s) => s.remove());
  });

  it('resolves "" without loading anything when no site key is configured', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    vi.resetModules();
    const { getTurnstileToken } = await import('./turnstile');
    await expect(getTurnstileToken('contact')).resolves.toBe('');
    expect(document.head.querySelector('script[src*="challenges.cloudflare.com"]')).toBeNull();
  });

  it('rejects with a VerificationError when the challenge script cannot load', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key');
    vi.resetModules();
    const { getTurnstileToken, isVerificationError: isFresh } = await import('./turnstile');
    const pending = getTurnstileToken('newsletter');
    const script = document.head.querySelector<HTMLScriptElement>('script[src*="challenges.cloudflare.com"]');
    expect(script).not.toBeNull();
    script!.onerror?.(new Event('error'));

    const error = await pending.catch((e: unknown) => e);
    expect(isFresh(error)).toBe(true);
    expect((error as VerificationError).reason).toBe('unavailable');
  });

  it("rejects with a VerificationError carrying Cloudflare's code when the challenge errors", async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key');
    vi.resetModules();
    type RenderOptions = { 'error-callback'?: (code?: string) => void };
    const render = vi.fn((_container: HTMLElement, opts: RenderOptions) => {
      queueMicrotask(() => opts['error-callback']?.('600010'));
      return 'widget-1';
    });
    vi.stubGlobal('turnstile', { render, execute: vi.fn(), remove: vi.fn() });
    try {
      const { getTurnstileToken } = await import('./turnstile');
      const error = await getTurnstileToken('session').catch((e: unknown) => e);
      expect(isVerificationError(error)).toBe(true);
      expect(error).toMatchObject({ reason: 'challenge', code: '600010' });
      // The widget's container is cleaned up after the failure.
      expect(document.body.querySelector('div[style*="2147483647"]')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
