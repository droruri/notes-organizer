import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.resetModules();
});

const load = () => import('./density');

describe('density', () => {
  it('defaults to comfortable', async () => {
    const { renderHook } = await import('@testing-library/react');
    const { useDensity } = await load();
    expect(renderHook(() => useDensity()).result.current).toBe('comfortable');
  });

  it('reads a stored value once and persists changes', async () => {
    localStorage.setItem('listDensity', 'compact');
    const { setDensity } = await load();
    setDensity('comfortable');
    expect(localStorage.getItem('listDensity')).toBe('comfortable');
  });

  it('treats an invalid stored value as comfortable', async () => {
    localStorage.setItem('listDensity', 'huge');
    const { renderHook } = await import('@testing-library/react');
    const { useDensity } = await load();
    expect(renderHook(() => useDensity()).result.current).toBe('comfortable');
  });

  it('applies the choice for the session when storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { renderHook, act } = await import('@testing-library/react');
    const { useDensity, setDensity } = await load();
    const { result } = renderHook(() => useDensity());
    act(() => setDensity('compact'));
    expect(result.current).toBe('compact');
  });

  it('survives unreadable storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { renderHook } = await import('@testing-library/react');
    const { useDensity } = await load();
    expect(renderHook(() => useDensity()).result.current).toBe('comfortable');
  });
});
