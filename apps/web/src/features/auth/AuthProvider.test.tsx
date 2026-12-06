import { act, cleanup, render, screen } from '@testing-library/react';
import type { Session } from '@supabase/auth-js';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { ApiNetworkError, ApiRequestError } from '../../lib/api';

type Listener = (event: string, session: Session | null) => void;
const h = vi.hoisted(() => ({
  listener: null as null | ((e: string, s: Session | null) => void),
  me: vi.fn(),
  clear: vi.fn(),
  del: vi.fn(async () => {}),
  stored: null as string | null,
  signOutResult: { error: null } as { error: unknown },
  forget: vi.fn(),
  clearShare: vi.fn(async () => {}),
  client: null as null | { getQueryCache: () => { clear: () => void } },
}));

vi.mock('@tanstack/react-query', async (orig) => {
  const lib = await orig<typeof import('@tanstack/react-query')>();
  // A real client (AuthProvider fetches `me` through it); only clear() is observed.
  const client = new lib.QueryClient();
  client.clear = h.clear;
  h.client = client;
  return { ...lib, useQueryClient: () => client };
});
// Only the IndexedDB store is faked; clearCache runs for real and must delete the stored key.
vi.mock('idb-keyval', () => ({ del: h.del, get: vi.fn(), set: vi.fn() }));

vi.mock('../share/shareTarget', () => ({ clearShare: h.clearShare }));
vi.mock('../../lib/supabase', () => ({
  auth: () => ({
    onAuthStateChange: (cb: Listener) => {
      h.listener = cb;
      return { data: { subscription: { unsubscribe: () => {} } } };
    },
    signOut: async () => h.signOutResult,
  }),
  storedUserId: () => h.stored,
  forgetStoredSession: h.forget,
}));
vi.mock('../../lib/api', async (orig) => ({
  ...(await orig<typeof import('../../lib/api')>()),
  api: { me: h.me },
}));

import { AuthGate } from './AuthGate';
import { AuthProvider } from './AuthProvider';
import { useAuth } from './authContext';

const session = { access_token: 't', user: { id: 'u1' } } as Session;
const otherSession = { access_token: 't2', user: { id: 'u2' } } as Session;

const mounts = vi.fn();
function Probe() {
  const { state, isAdmin } = useAuth();
  useEffect(() => {
    mounts();
  }, []);
  return <div data-testid="p">{`${state}:${isAdmin}`}</div>;
}

async function fire(event: string, s: Session | null) {
  await act(async () => {
    h.listener?.(event, s);
    await new Promise((r) => setTimeout(r, 5));
  });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  h.me.mockReset();
  h.stored = null;
  h.signOutResult = { error: null };
  h.forget.mockReset();
  // A never-settling /me from one test must not be joined by the next test's fetch.
  h.client?.getQueryCache().clear();
});

describe('AuthProvider', () => {
  it('assumes allowed, not admin, when /me fails at network level with a session', async () => {
    h.me.mockRejectedValue(new ApiNetworkError('Failed to fetch'));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await fire('INITIAL_SESSION', session);
    expect(screen.getByTestId('p').textContent).toBe('allowed:false');
  });

  it('403 is notAllowed; no session is signedOut', async () => {
    h.me.mockRejectedValue(new ApiRequestError(403, undefined, 'no'));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await fire('INITIAL_SESSION', session);
    expect(screen.getByTestId('p').textContent).toBe('notAllowed:false');
    await fire('SIGNED_OUT', null);
    expect(screen.getByTestId('p').textContent).toBe('signedOut:false');
  });

  it('a token refresh keeps the state (no loading) and keeps access when offline', async () => {
    h.me.mockResolvedValue({ isAdmin: true });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await fire('INITIAL_SESSION', session);
    expect(screen.getByTestId('p').textContent).toBe('allowed:true');
    h.me.mockReturnValue(new Promise(() => {}));
    await act(async () => {
      h.listener?.('TOKEN_REFRESHED', session);
      await new Promise((r) => setTimeout(r, 5));
    });
    expect(screen.getByTestId('p').textContent).toBe('allowed:true');
    h.me.mockRejectedValue(new ApiNetworkError('offline'));
    await fire('TOKEN_REFRESHED', session);
    expect(screen.getByTestId('p').textContent).toBe('allowed:true');
  });

  it('a token refresh does not unmount the children, even if /me fails with a 500', async () => {
    h.me.mockResolvedValue({ isAdmin: false });
    mounts.mockClear();
    render(
      <AuthProvider>
        <AuthGate>
          <Probe />
        </AuthGate>
      </AuthProvider>,
    );
    await fire('INITIAL_SESSION', session);
    expect(screen.getByTestId('p')).toBeTruthy();
    h.me.mockRejectedValue(new ApiRequestError(500, undefined, 'boom'));
    await fire('TOKEN_REFRESHED', session);
    expect(screen.getByTestId('p')).toBeTruthy();
    expect(mounts).toHaveBeenCalledTimes(1);
  });

  it('a same-user SIGNED_IN (tab refocus) keeps the children mounted while /me is pending', async () => {
    h.me.mockResolvedValue({ isAdmin: false });
    mounts.mockClear();
    render(
      <AuthProvider>
        <AuthGate>
          <Probe />
        </AuthGate>
      </AuthProvider>,
    );
    await fire('INITIAL_SESSION', session);
    h.me.mockReturnValue(new Promise(() => {}));
    await fire('SIGNED_IN', session);
    expect(screen.getByTestId('p')).toBeTruthy();
    expect(mounts).toHaveBeenCalledTimes(1);
  });

  it('a same-user SIGNED_IN keeps the children mounted and signed in when /me fails with a 500', async () => {
    h.me.mockResolvedValue({ isAdmin: false });
    mounts.mockClear();
    render(
      <AuthProvider>
        <AuthGate>
          <Probe />
        </AuthGate>
      </AuthProvider>,
    );
    await fire('INITIAL_SESSION', session);
    h.me.mockRejectedValue(new ApiRequestError(500, undefined, 'boom'));
    await fire('SIGNED_IN', session);
    expect(screen.getByTestId('p').textContent).toBe('allowed:false');
    expect(mounts).toHaveBeenCalledTimes(1);
  });

  it('a 403 on a quiet re-check moves to notAllowed', async () => {
    h.me.mockResolvedValue({ isAdmin: false });
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await fire('INITIAL_SESSION', session);
    h.me.mockRejectedValue(new ApiRequestError(403, undefined, 'no'));
    await fire('SIGNED_IN', session);
    expect(screen.getByTestId('p').textContent).toBe('notAllowed:false');
  });

  it('clears the in-memory and persisted cache on sign-out and on any signed-out transition', async () => {
    h.me.mockResolvedValue({ isAdmin: false });
    h.clear.mockClear();
    h.del.mockClear();
    const grabbed: { signOut: () => Promise<void> } = { signOut: async () => {} };
    function Grab() {
      const auth = useAuth();
      useEffect(() => {
        grabbed.signOut = auth.signOut;
      });
      return null;
    }
    render(
      <AuthProvider>
        <Grab />
      </AuthProvider>,
    );
    await fire('INITIAL_SESSION', session);
    expect(h.clear).not.toHaveBeenCalled();
    await act(async () => {
      await grabbed.signOut();
    });
    expect(h.clear).toHaveBeenCalledTimes(1);
    expect(h.del).toHaveBeenCalledWith('notes-query-cache-v1');
    await fire('SIGNED_OUT', null);
    expect(h.clear).toHaveBeenCalledTimes(2);
    expect(h.del).toHaveBeenCalledTimes(2);
  });

  it('drops the share stash on sign-out, but not on boot while signed out', async () => {
    h.me.mockResolvedValue({ isAdmin: false });
    h.clearShare.mockClear();
    const grabbed: { signOut: () => Promise<void> } = { signOut: async () => {} };
    function Grab() {
      const auth = useAuth();
      useEffect(() => {
        grabbed.signOut = auth.signOut;
      });
      return null;
    }
    render(
      <AuthProvider>
        <Grab />
      </AuthProvider>,
    );
    // Boot with no session: a share stashed while signed out must survive until sign-in.
    await fire('INITIAL_SESSION', null);
    expect(h.clearShare).not.toHaveBeenCalled();
    await fire('SIGNED_IN', session);
    await act(async () => {
      await grabbed.signOut();
    });
    expect(h.clearShare).toHaveBeenCalled();
  });

  it('a different user signing in on the same device clears the previous cache', async () => {
    h.me.mockResolvedValue({ isAdmin: false });
    h.clear.mockClear();
    h.del.mockClear();
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await fire('INITIAL_SESSION', session);
    expect(h.clear).not.toHaveBeenCalled();
    await fire('SIGNED_IN', otherSession);
    expect(h.clear).toHaveBeenCalledTimes(1);
    expect(h.del).toHaveBeenCalledWith('notes-query-cache-v1');
  });

  describe('last known access', () => {
    const store = (userId: string, isAdmin: boolean) =>
      localStorage.setItem('notes-last-access-v1', JSON.stringify({ userId, isAdmin }));

    it('renders children before /me resolves, with isAdmin from the record', async () => {
      store('u1', true);
      h.stored = 'u1';
      h.me.mockReturnValue(new Promise(() => {}));
      render(
        <AuthProvider>
          <AuthGate>
            <Probe />
          </AuthGate>
        </AuthProvider>,
      );
      await fire('INITIAL_SESSION', session);
      expect(screen.getByTestId('p').textContent).toBe('allowed:true');
    });

    it('with a stored session and a matching record, renders before any auth event', () => {
      store('u1', true);
      h.stored = 'u1';
      render(
        <AuthProvider>
          <AuthGate>
            <Probe />
          </AuthGate>
        </AuthProvider>,
      );
      expect(screen.getByTestId('p').textContent).toBe('allowed:true');
    });

    it('stays loading before any event with no record or another user record', () => {
      h.stored = 'u1';
      store('u2', true);
      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
      expect(screen.getByTestId('p').textContent).toBe('loading:false');
    });

    it('a null session with a stored session keeps the notes and warns', async () => {
      store('u1', true);
      h.stored = 'u1';
      h.clear.mockClear();
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
      await fire('INITIAL_SESSION', null);
      expect(screen.getByTestId('p').textContent).toBe('allowed:true');
      expect(h.clear).not.toHaveBeenCalled();
      expect(h.me).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('token refresh did not reach'));
      warn.mockRestore();
    });

    it('a null session with a stored session and no record is allowed, not admin, nothing saved', async () => {
      h.stored = 'u1';
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
      await fire('INITIAL_SESSION', null);
      expect(screen.getByTestId('p').textContent).toBe('allowed:false');
      expect(localStorage.getItem('notes-last-access-v1')).toBeNull();
    });

    it('a null session with nothing stored signs out and wipes the cache', async () => {
      store('u1', true);
      h.clear.mockClear();
      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
      await fire('INITIAL_SESSION', null);
      expect(screen.getByTestId('p').textContent).toBe('signedOut:false');
      expect(h.clear).toHaveBeenCalled();
    });

    it('a sign-out that returns an error forgets the stored session and wipes', async () => {
      h.me.mockResolvedValue({ isAdmin: false });
      h.signOutResult = { error: new Error('offline') };
      h.clear.mockClear();
      const grabbed: { signOut: () => Promise<void> } = { signOut: async () => {} };
      function Grab() {
        const a = useAuth();
        useEffect(() => {
          grabbed.signOut = a.signOut;
        });
        return null;
      }
      render(
        <AuthProvider>
          <Probe />
          <Grab />
        </AuthProvider>,
      );
      await fire('INITIAL_SESSION', session);
      await act(async () => {
        await grabbed.signOut();
      });
      expect(h.forget).toHaveBeenCalled();
      expect(screen.getByTestId('p').textContent).toBe('signedOut:false');
      expect(h.clear).toHaveBeenCalled();
      expect(localStorage.getItem('notes-last-access-v1')).toBeNull();
    });

    it('a different user than the seeded one wipes the previous copy', async () => {
      store('u1', true);
      h.stored = 'u1';
      h.clear.mockClear();
      h.me.mockResolvedValue({ isAdmin: false });
      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
      await fire('INITIAL_SESSION', otherSession);
      expect(h.clear).toHaveBeenCalled();
    });

    it('a 403 on the background check clears the record and the cache', async () => {
      store('u1', false);
      h.stored = 'u1';
      h.clear.mockClear();
      h.me.mockRejectedValue(new ApiRequestError(403, undefined, 'no'));
      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
      await fire('INITIAL_SESSION', session);
      expect(screen.getByTestId('p').textContent).toBe('notAllowed:false');
      expect(localStorage.getItem('notes-last-access-v1')).toBeNull();
      expect(h.clear).toHaveBeenCalled();
    });

    it('shows loading first with no record or a record for another user', async () => {
      for (const setup of [() => {}, () => store('u2', true)]) {
        localStorage.clear();
        setup();
        h.me.mockReturnValue(new Promise(() => {}));
        h.client?.getQueryCache().clear();
        render(
          <AuthProvider>
            <Probe />
          </AuthProvider>,
        );
        await fire('INITIAL_SESSION', session);
        expect(screen.getByTestId('p').textContent).toBe('loading:false');
        cleanup();
      }
    });

    it('a successful check saves the record; sign-out clears it', async () => {
      h.me.mockResolvedValue({ isAdmin: true });
      render(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
      await fire('INITIAL_SESSION', session);
      expect(JSON.parse(localStorage.getItem('notes-last-access-v1') ?? 'null')).toEqual({
        userId: 'u1',
        isAdmin: true,
      });
      await fire('SIGNED_OUT', null);
      expect(localStorage.getItem('notes-last-access-v1')).toBeNull();
    });
  });
});
