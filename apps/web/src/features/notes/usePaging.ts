import type { Note } from '@notes/shared';
import { useEffect, useRef, useState } from 'react';

export const PAGE = 50;

/** Page size state with an observer that loads the next page near the end of the list. */
export function usePaging(notes: Note[]) {
  const [shown, setShown] = useState(PAGE);
  // Back to the first page when the list changes, without remounting the cards.
  const [pagedFor, setPagedFor] = useState(notes);
  if (notes !== pagedFor) {
    setPagedFor(notes);
    setShown(PAGE);
  }
  const sentinel = useRef<HTMLLIElement>(null);
  const more = shown < notes.length;
  useEffect(() => {
    const el = sentinel.current;
    if (!more || !el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setShown((n) => n + PAGE);
      },
      { rootMargin: '800px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [more, shown]);
  return { shown, more, sentinel };
}
