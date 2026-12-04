import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { AuthApiError, AuthRetryableFetchError } from '@supabase/auth-js';
import { accessToken, auth, authStorageKey, forgetStoredSession, storedUserId } from './supabase';

describe('authStorageKey', () => {
  it('keeps the key supabase-js used, so signed-in users stay signed in', () => {
    expect(authStorageKey('https://abcdref.supabase.co')).toBe('sb-abcdref-auth-token');
    expect(authStorageKey('http://127.0.0.1:54321')).toBe('sb-127-auth-token');
  });
});

describe('stored session', () => {
  const key = 'sb-abcdref-auth-token';
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abcdref.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('returns the stored user id', () => {
    localStorage.setItem(key, JSON.stringify({ access_token: 't', user: { id: 'u1' } }));
    expect(storedUserId()).toBe('u1');
  });

  it('returns null, without throwing, when missing, malformed or the wrong shape', () => {
    expect(storedUserId()).toBeNull();
    localStorage.setItem(key, '{not json');
    expect(storedUserId()).toBeNull();
    localStorage.setItem(key, JSON.stringify({ user: {} }));
    expect(storedUserId()).toBeNull();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('stored session'), ...[]);
  });

  it('returns null when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(storedUserId()).toBeNull();
  });

  it('forgetStoredSession removes the key and never throws', () => {
    localStorage.setItem(key, '{}');
    forgetStoredSession();
    expect(localStorage.getItem(key)).toBeNull();
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => forgetStoredSession()).not.toThrow();
  });
});

describe('accessToken', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abcdref.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('throws a retryable fetch error', async () => {
    const err = new AuthRetryableFetchError('offline', 0);
    vi.spyOn(auth(), 'getSession').mockResolvedValue({ data: { session: null }, error: err });
    await expect(accessToken()).rejects.toBe(err);
  });

  it('returns null for another error or a missing session', async () => {
    const spy = vi.spyOn(auth(), 'getSession');
    spy.mockResolvedValue({
      data: { session: null },
      error: new AuthApiError('bad', 400, 'bad_jwt'),
    });
    expect(await accessToken()).toBeNull();
    spy.mockResolvedValue({ data: { session: null }, error: null });
    expect(await accessToken()).toBeNull();
  });
});
