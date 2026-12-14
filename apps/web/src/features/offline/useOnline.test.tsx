import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vite-plus/test';
import { ApiNetworkError, ApiRequestError } from '../../lib/api';
import {
  reportNetworkFailure,
  reportResult,
  reportServerReachable,
  serverFailing,
  useOnline,
} from './useOnline';

describe('useOnline', () => {
  it('comes back online when the server is reported reachable', () => {
    const { result } = renderHook(() => useOnline());
    expect(result.current).toBe(true);
    act(() => reportNetworkFailure());
    expect(result.current).toBe(false);
    expect(serverFailing()).toBe(true);
    act(() => reportServerReachable());
    expect(result.current).toBe(true);
    expect(serverFailing()).toBe(false);
  });
});

describe('reportResult', () => {
  it('a success or an HTTP answer ends the offline window', () => {
    const { result } = renderHook(() => useOnline());
    act(() => reportNetworkFailure());
    act(() => reportResult());
    expect(result.current).toBe(true);
    act(() => reportNetworkFailure());
    act(() => reportResult(new ApiRequestError(500, undefined, 'boom')));
    expect(result.current).toBe(true);
  });

  it('a network error starts it', () => {
    const { result } = renderHook(() => useOnline());
    act(() => reportResult(new ApiNetworkError('down')));
    expect(result.current).toBe(false);
    act(() => reportServerReachable());
  });

  it('any other error changes nothing', () => {
    const { result } = renderHook(() => useOnline());
    act(() => reportResult(new Error('bug')));
    expect(result.current).toBe(true);
    act(() => reportNetworkFailure());
    act(() => reportResult(new Error('bug')));
    expect(result.current).toBe(false);
    act(() => reportServerReachable());
  });
});
