import type { ChatRequest } from '@notes/shared';
import { AuthApiError, AuthRetryableFetchError } from '@supabase/auth-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const token = vi.hoisted(() => ({ next: async (): Promise<string | null> => null }));
vi.mock('./supabase', () => ({ accessToken: () => token.next() }));

import {
  api,
  ApiNetworkError,
  ApiRequestError,
  GIVE_UP_MS,
  PROBE_MS,
  SLOW_SAVE_MS,
  withServerWatch,
} from './api';

beforeEach(() => {
  token.next = async () => null;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('createVoiceNote', () => {
  it('sends the title field only when there is one', async () => {
    const bodies: FormData[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        if (init.body instanceof FormData) bodies.push(init.body);
        return new Response('{}', { status: 500 });
      }),
    );
    const meta = { clientId: crypto.randomUUID(), today: '2026-10-26', locale: 'en' as const };
    await api.createVoiceNote(new Blob(['a']), { ...meta, title: 'Dentist' }).catch(() => null);
    await api.createVoiceNote(new Blob(['a']), meta).catch(() => null);
    expect(bodies.map((b) => b.get('title'))).toEqual(['Dentist', null]);
  });
});

describe('withServerWatch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  /** A send that settles when `settle` is called, and rejects on abort. */
  function pending<T>() {
    let signal: AbortSignal | undefined;
    let resolve: (v: T) => void = () => undefined;
    const send = (s: AbortSignal) =>
      new Promise<T>((res, rej) => {
        signal = s;
        resolve = res;
        s.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
      });
    return { send, resolve: (v: T) => resolve(v), signal: () => signal };
  }

  it('resolves an early answer without probing', async () => {
    const health = vi.spyOn(api, 'health');
    const p = withServerWatch(async () => 'ok');
    await expect(p).resolves.toBe('ok');
    await vi.advanceTimersByTimeAsync(SLOW_SAVE_MS * 2);
    expect(health).not.toHaveBeenCalled();
  });

  it('keeps waiting when health answers', async () => {
    const health = vi.spyOn(api, 'health').mockResolvedValue({ ok: true });
    const s = pending<string>();
    const p = withServerWatch(s.send);
    await vi.advanceTimersByTimeAsync(SLOW_SAVE_MS + 1);
    expect(health).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(s.signal()?.aborted).toBe(false);
    s.resolve('late');
    await expect(p).resolves.toBe('late');
  });

  it('aborts and rejects with ApiNetworkError when health fails', async () => {
    vi.spyOn(api, 'health').mockRejectedValue(new ApiNetworkError('down'));
    const s = pending<string>();
    const p = withServerWatch(s.send);
    const assertion = expect(p).rejects.toBeInstanceOf(ApiNetworkError);
    await vi.advanceTimersByTimeAsync(SLOW_SAVE_MS + 1);
    await assertion;
    expect(s.signal()?.aborted).toBe(true);
  });

  /** A `/health` probe that never answers; it rejects with a TimeoutError when its signal fires. */
  const hangingProbe = () =>
    vi
      .spyOn(api, 'health')
      .mockImplementation(
        (signal) =>
          new Promise((_, rej) =>
            signal?.addEventListener('abort', () => rej(new DOMException('t', 'TimeoutError'))),
          ),
      );

  it('keeps waiting when the probe hangs, and gives up only at GIVE_UP_MS', async () => {
    hangingProbe();
    const s = pending<string>();
    const p = withServerWatch(s.send);
    const assertion = expect(p).rejects.toBeInstanceOf(ApiNetworkError);
    await vi.advanceTimersByTimeAsync(SLOW_SAVE_MS + PROBE_MS + 1);
    expect(s.signal()?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS - SLOW_SAVE_MS - PROBE_MS);
    await assertion;
    expect(s.signal()?.aborted).toBe(true);
  });

  it('keeps waiting when the probe rejects with a non-network error', async () => {
    vi.spyOn(api, 'health').mockRejectedValue(new DOMException('t', 'TimeoutError'));
    const s = pending<string>();
    const p = withServerWatch(s.send);
    await vi.advanceTimersByTimeAsync(SLOW_SAVE_MS + 1);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(s.signal()?.aborted).toBe(false);
    s.resolve('late');
    await expect(p).resolves.toBe('late');
  });

  it('quick: a hanging probe gives up at SLOW_SAVE_MS + PROBE_MS', async () => {
    hangingProbe();
    const s = pending<string>();
    const p = withServerWatch(s.send, { quick: true });
    const assertion = expect(p).rejects.toBeInstanceOf(ApiNetworkError);
    await vi.advanceTimersByTimeAsync(SLOW_SAVE_MS + PROBE_MS + 1);
    await assertion;
    expect(s.signal()?.aborted).toBe(true);
  });

  it('quick: a probe that answers keeps waiting', async () => {
    vi.spyOn(api, 'health').mockResolvedValue({ ok: true });
    const s = pending<string>();
    const p = withServerWatch(s.send, { quick: true });
    await vi.advanceTimersByTimeAsync(SLOW_SAVE_MS + PROBE_MS + 1);
    expect(s.signal()?.aborted).toBe(false);
    s.resolve('late');
    await expect(p).resolves.toBe('late');
  });

  it('passes a real ApiRequestError through unchanged', async () => {
    const err = new ApiRequestError(500, undefined, 'boom');
    await expect(withServerWatch(() => Promise.reject(err))).rejects.toBe(err);
  });
});

describe('token refresh that cannot reach Supabase', () => {
  const chatInput: ChatRequest = { messages: [], today: '2026-10-26', locale: 'he' };
  const calls = {
    json: () => api.notes(),
    blob: () => api.noteAudio('n1'),
    chat: () => api.chat(chatInput, () => undefined),
  };

  it.each(Object.entries(calls))('%s: ApiNetworkError and no fetch', async (_name, call) => {
    const err = new AuthRetryableFetchError('offline', 0);
    token.next = async () => {
      throw err;
    };
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(call()).rejects.toBeInstanceOf(ApiNetworkError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lets any other auth error through untouched', async () => {
    const err = new AuthApiError('bad', 400, 'bad_jwt');
    token.next = async () => {
      throw err;
    };
    vi.stubGlobal('fetch', vi.fn());
    const got = await api.notes().catch((e: unknown) => e);
    expect(got).toBe(err);
  });

  it('sends the request without a token when there is no session', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(api.notes()).rejects.toBeInstanceOf(ApiRequestError);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
