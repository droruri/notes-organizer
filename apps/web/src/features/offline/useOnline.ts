import { useSyncExternalStore } from 'react';
import { ApiNetworkError, ApiRequestError } from '../../lib/api';

/** How long a failed request keeps the app offline before it tries the network again. */
const RETRY_MS = 30_000;

let failed = false;
let retry: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Call when the server answered: ends an offline window early. */
export function reportServerReachable() {
  clearTimeout(retry);
  retry = undefined;
  if (!failed) return;
  failed = false;
  emit();
}

/** Call after a request failed at the network level. Offline until `online` fires or RETRY_MS passes. */
export function reportNetworkFailure() {
  if (!failed) {
    failed = true;
    emit();
  }
  clearTimeout(retry);
  retry = setTimeout(reportServerReachable, RETRY_MS);
}

/**
 * Reachability from a request's outcome: no error or an HTTP answer (`ApiRequestError`) means the
 * server is there, `ApiNetworkError` means it isn't, anything else says nothing. Wired to both
 * the query and the mutation cache in `App.tsx`.
 */
export function reportResult(err?: unknown) {
  if (err === undefined || err instanceof ApiRequestError) reportServerReachable();
  else if (err instanceof ApiNetworkError) reportNetworkFailure();
}

/** True during the RETRY_MS window after a request got no HTTP answer (read-only). */
export const serverFailing = () => failed;

function subscribe(listener: () => void) {
  const onOnline = () => {
    reportServerReachable();
    listener();
  };
  listeners.add(listener);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', listener);
  };
}

const snapshot = () => navigator.onLine && !failed;

/** Whether the device can reach the network (browser events, plus a failed request). */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => true);
}
