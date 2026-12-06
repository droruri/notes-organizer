import { useState } from 'react';
import { useTimeout } from '../../ui/useTimeout';
import { useNotesSync } from '../offline/syncStatus';

/** How long a card counts as fresh after the sync that changed it (the CSS fade is 1.2 s). */
const FRESH_MS = 1500;

/** Ids of the cards to flash after a sync changed them; null when nothing is fresh. */
export function useFreshIds(): ReadonlySet<string> | null {
  const { result } = useNotesSync();
  // A result already older than the window when this list mounted must not flash.
  const [mountedAt] = useState(() => Date.now());
  const [expiredAt, setExpiredAt] = useState<number | null>(null);
  const syncAt = result && !result.failed ? result.at : null;
  useTimeout(syncAt, () => setExpiredAt(syncAt), FRESH_MS);
  return result && !result.failed && expiredAt !== result.at && result.at > mountedAt - FRESH_MS
    ? result.changedIds
    : null;
}
