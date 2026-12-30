import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useNavigate } from 'react-router';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { useFiltersOpen } from './useFiltersOpen';

afterEach(cleanup);

const setup = () =>
  renderHook(
    () => {
      const [open, setOpen] = useFiltersOpen();
      return { open, setOpen, navigate: useNavigate() };
    },
    { wrapper: ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter> },
  );

describe('useFiltersOpen', () => {
  it('closes on any navigation, also to the same path, and stays closed on Back', () => {
    const { result } = setup();
    act(() => result.current.setOpen(true));
    expect(result.current.open).toBe(true);
    act(() => void result.current.navigate('/notes/1'));
    expect(result.current.open).toBe(false);
    act(() => result.current.setOpen(true));
    act(() => void result.current.navigate('/notes/1'));
    expect(result.current.open).toBe(false);
    act(() => void result.current.navigate(-1));
    act(() => void result.current.navigate(-1));
    expect(result.current.open).toBe(false);
  });
});
