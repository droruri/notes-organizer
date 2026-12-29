import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { useKeyboardInset } from './useKeyboardInset';

class FakeViewport extends EventTarget {
  height = window.innerHeight;
  offsetTop = 0;
  scale = 1;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useKeyboardInset', () => {
  it('is 0 without a visual viewport', () => {
    vi.stubGlobal('visualViewport', null);
    expect(renderHook(() => useKeyboardInset()).result.current).toBe(0);
  });

  it('follows the height the keyboard covers, and ignores pinch zoom', () => {
    const viewport = new FakeViewport();
    vi.stubGlobal('visualViewport', viewport);
    const { result } = renderHook(() => useKeyboardInset());
    expect(result.current).toBe(0);
    act(() => {
      viewport.height = window.innerHeight - 300;
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(300);
    act(() => {
      viewport.offsetTop = 100;
      viewport.dispatchEvent(new Event('scroll'));
    });
    expect(result.current).toBe(200);
    act(() => {
      viewport.scale = 2;
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(0);
  });
});
