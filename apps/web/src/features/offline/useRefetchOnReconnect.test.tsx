import { focusManager, QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { reportNetworkFailure, reportServerReachable } from './useOnline';
import { useRefetchOnReconnect } from './useRefetchOnReconnect';

function setup(opts: { fail: boolean }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const queryFn = vi.fn(async () => {
    if (opts.fail) throw new Error('down');
    return 1;
  });
  const observer = queryClient.getQueryCache().build(queryClient, { queryKey: ['k'], queryFn });
  return { queryClient, queryFn, observer };
}

afterEach(() => {
  reportServerReachable();
  focusManager.setFocused(undefined);
  vi.restoreAllMocks();
});

describe('useRefetchOnReconnect', () => {
  async function run(opts: { fail: boolean; focused: boolean; offlineFirst: boolean }) {
    const { queryClient, queryFn } = setup({ fail: opts.fail });
    const unsub = queryClient.getQueryCache().subscribe(() => {});
    // an active observer
    const o = new (await import('@tanstack/react-query')).QueryObserver(queryClient, {
      queryKey: ['k'],
      queryFn,
    });
    const stop = o.subscribe(() => {});
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalled());
    await vi.waitFor(() => expect(o.getCurrentResult().isFetching).toBe(false));
    queryFn.mockClear();
    focusManager.setFocused(opts.focused);
    if (opts.offlineFirst) act(() => reportNetworkFailure());
    renderHook(() => useRefetchOnReconnect(queryClient));
    return {
      queryFn,
      end: () => act(() => reportServerReachable()),
      cleanup: () => (stop(), unsub()),
    };
  }

  it('refetches errored active queries when the offline window ends', async () => {
    const t = await run({ fail: true, focused: true, offlineFirst: true });
    expect(t.queryFn).not.toHaveBeenCalled(); // nothing while offline
    t.end();
    await vi.waitFor(() => expect(t.queryFn).toHaveBeenCalledTimes(1));
    t.cleanup();
  });

  it('does not refetch while unfocused', async () => {
    const t = await run({ fail: true, focused: false, offlineFirst: true });
    t.end();
    await new Promise((r) => setTimeout(r, 20));
    expect(t.queryFn).not.toHaveBeenCalled();
    t.cleanup();
  });

  it('does not refetch when no query failed', async () => {
    const t = await run({ fail: false, focused: true, offlineFirst: true });
    t.end();
    await new Promise((r) => setTimeout(r, 20));
    expect(t.queryFn).not.toHaveBeenCalled();
    t.cleanup();
  });
});
