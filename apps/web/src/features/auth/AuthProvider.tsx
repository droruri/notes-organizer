import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/auth-js';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { meKeys, meQueryOptions } from '../../api';
import { ApiNetworkError, ApiRequestError } from '../../lib/api';
import { clearShare } from '../share/shareTarget';
import { clearCache } from '../../lib/queryPersist';
import { auth, forgetStoredSession, storedUserId } from '../../lib/supabase';
import { AuthContext, type AuthState } from './authContext';
import { clearLastAccess, readLastAccess, saveLastAccess } from './lastAccess';

/** Why a session was refused (or not): the API decides, via 403 not_allowed on /me. */
async function checkAccess(
  queryClient: QueryClient,
): Promise<{ state: AuthState; isAdmin: boolean }> {
  try {
    const me = await queryClient.fetchQuery(meQueryOptions);
    return { state: 'allowed', isAdmin: me.isAdmin };
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 403) {
      return { state: 'notAllowed', isAdmin: false };
    }
    throw err;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // After a reload, a stored session plus its last-access record open the saved notes at once,
  // without waiting for auth-js (which holds its first event while an expired token refreshes).
  const [seed] = useState(() => {
    const id = storedUserId();
    const last = id === null ? null : readLastAccess(id);
    return id !== null && last ? { id, isAdmin: last.isAdmin } : null;
  });
  const [state, setState] = useState<AuthState>(seed ? 'allowed' : 'loading');
  const [isAdmin, setIsAdmin] = useState(seed?.isAdmin ?? false);
  const queryClient = useQueryClient();
  const access = useRef<{ state: AuthState; isAdmin: boolean } | null>(
    seed ? { state: 'allowed', isAdmin: seed.isAdmin } : null,
  );
  const userId = useRef<string | null>(seed?.id ?? null);

  // Any way of ending up signed out wipes the cached notes (memory and disk).
  const signedOut = useCallback(() => {
    // A share stashed while signed out must survive the sign-in; only a signed-in user ending
    // their session drops it.
    if (userId.current !== null) void clearShare();
    access.current = null;
    userId.current = null;
    clearLastAccess();
    void clearCache(queryClient);
    setState('signedOut');
  }, [queryClient]);

  useEffect(() => {
    let cancelled = false;
    const apply = (event: string, session: Session | null) => {
      if (!session) {
        const stored = storedUserId();
        if (stored === null) return signedOut();
        // Another user's session stored (e.g. another tab): this device's copy is theirs to replace.
        if (userId.current !== null && userId.current !== stored) return signedOut();
        // auth-js removes the stored session before a real sign-out or a rejected token, so a
        // null with the session still stored is a failed refresh (network, 5xx): keep the copy.
        console.warn('auth: token refresh did not reach the server; keeping the saved session');
        userId.current ??= stored;
        access.current ??= { state: 'allowed', isAdmin: false };
        setIsAdmin(access.current.isAdmin);
        setState(access.current.state);
        return;
      }
      // Another user on this device: the cache and the last access belong to the previous one.
      if (userId.current !== null && userId.current !== session.user.id) {
        access.current = null;
        clearLastAccess();
        // Drop the previous user's /me synchronously: clearCache awaits IndexedDB first, and a
        // fetchQuery started meanwhile would otherwise join that user's in-flight request.
        queryClient.removeQueries({ queryKey: meKeys.all });
        void clearCache(queryClient);
      }
      userId.current = session.user.id;
      // Loading shows only while access for this user is unknown (first load without a saved
      // record, sign-in after sign-out, a different user). Otherwise re-check quietly so the
      // screens and typed text stay mounted.
      const quiet = access.current !== null;
      if (!quiet) setState('loading');
      // Only a real /me answer is stored; the offline fallback below is not verified.
      let verified = false;
      checkAccess(queryClient)
        .then((result) => {
          verified = true;
          return result;
        })
        .catch((err: unknown) => {
          // Offline with a session: keep the last known access, else assume allowed.
          // The API still checks every request, so this grants nothing server-side.
          // A quiet re-check never signs the user out over a transient failure (5xx, 429).
          if (quiet && access.current) return access.current;
          if (err instanceof ApiNetworkError)
            return access.current ?? { state: 'allowed' as const, isAdmin: false };
          throw err;
        })
        .then((result) => {
          if (cancelled) return;
          if (result.state === 'allowed') {
            if (verified) saveLastAccess(session.user.id, result.isAdmin);
          } else if (quiet) {
            // Access revoked: don't keep the device copy.
            clearLastAccess();
            void clearCache(queryClient);
          }
          access.current = result;
          setIsAdmin(result.isAdmin);
          setState(result.state);
        })
        .catch(() => !cancelled && signedOut());
    };
    const { data } = auth().onAuthStateChange((event, session) => {
      // Defer: auth-js forbids calling its own methods inside this callback.
      setTimeout(() => apply(event, session), 0);
    });
    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, [queryClient, signedOut]);

  const signOut = async () => {
    const { error } = await auth().signOut();
    if (error) {
      // Server unreachable: auth-js leaves the session stored, which would sign in again on reload.
      forgetStoredSession();
      signedOut();
      return;
    }
    void clearShare();
    await clearCache(queryClient);
  };

  return (
    <AuthContext.Provider value={{ state, isAdmin, signOut }}>{children}</AuthContext.Provider>
  );
}
