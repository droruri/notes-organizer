import { useState } from 'react';
import { useLocation } from 'react-router';

/** Whether the filters are open. Any navigation (opening a note included) closes them. */
export function useFiltersOpen() {
  const { key } = useLocation();
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  // Reset during render, so Back to the entry they were opened on does not reopen them.
  if (openedAt !== null && openedAt !== key) setOpenedAt(null);
  const setOpen = (open: boolean) => setOpenedAt(open ? key : null);
  return [openedAt === key, setOpen] as const;
}
