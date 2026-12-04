import { AuthClient, isAuthRetryableFetchError } from '@supabase/auth-js';
import { z } from 'zod';

// Only the Supabase auth client is shipped (not supabase-js); all data goes through lib/api.ts.

const SupabaseEnv = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_ANON_KEY: z.string().min(1),
});

/** Same key supabase-js derives (`sb-<project ref>-auth-token`), so existing sessions survive. */
export function authStorageKey(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
}

function supabaseEnv() {
  const env = SupabaseEnv.safeParse(import.meta.env);
  if (!env.success) throw new Error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set');
  return env.data;
}

const StoredSession = z.object({ user: z.object({ id: z.string().min(1) }) });

/** The user id of the session auth-js keeps in localStorage, or null. Never throws. */
export function storedUserId(): string | null {
  try {
    const raw = localStorage.getItem(authStorageKey(supabaseEnv().VITE_SUPABASE_URL));
    if (raw === null) return null;
    const parsed = StoredSession.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      console.warn('stored session: unexpected shape');
      return null;
    }
    return parsed.data.user.id;
  } catch (err) {
    console.warn('stored session: unreadable', err);
    return null;
  }
}

/** Removes the stored session (an offline sign-out leaves it behind). Never throws. */
export function forgetStoredSession(): void {
  try {
    localStorage.removeItem(authStorageKey(supabaseEnv().VITE_SUPABASE_URL));
  } catch (err) {
    console.warn('stored session: could not remove', err);
  }
}

type Auth = InstanceType<typeof AuthClient>;

let client: Auth | undefined;

/** Created on first use so importing this module never needs the env (tests). */
export function auth(): Auth {
  if (client) return client;
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = supabaseEnv();
  // Mirrors supabase-js createClient: /auth/v1 under the base URL, apikey + Bearer headers,
  // and its default auth options.
  client = new AuthClient({
    url: new URL('auth/v1', url.endsWith('/') ? url : `${url}/`).href,
    headers: { Authorization: `Bearer ${key}`, apikey: key },
    storageKey: authStorageKey(url),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    flowType: 'implicit',
  });
  return client;
}

/** The access token, or null without a session. Throws an auth-js retryable fetch error when the refresh can't reach Supabase. */
export async function accessToken(): Promise<string | null> {
  const { data, error } = await auth().getSession();
  // The token refresh couldn't reach Supabase: throw so the caller treats it as a network failure.
  if (isAuthRetryableFetchError(error)) throw error;
  return data.session?.access_token ?? null;
}
