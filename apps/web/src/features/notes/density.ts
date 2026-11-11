import { useSyncExternalStore } from 'react';
import { z } from 'zod';

export const Density = z.enum(['comfortable', 'compact']);
export type Density = z.infer<typeof Density>;

const KEY = 'listDensity';
const DEFAULT: Density = 'comfortable';
const listeners = new Set<() => void>();

/** Untrusted storage: a missing, invalid or unreadable value is the default. */
function readStored(): Density {
  try {
    const parsed = Density.safeParse(localStorage.getItem(KEY));
    return parsed.success ? parsed.data : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

// Read once; after that the variable is the truth, so a blocked storage still keeps the choice.
let current: Density = readStored();

/** Apply the choice now, remember it on this device, and tell every `useDensity` reader. */
export function setDensity(next: Density): void {
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Blocked or full storage: the choice still applies for this session.
  }
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
const getSnapshot = () => current;

export function useDensity(): Density {
  return useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT);
}
