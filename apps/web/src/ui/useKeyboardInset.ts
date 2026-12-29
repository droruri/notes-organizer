import { useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void) => {
  const viewport = window.visualViewport;
  viewport?.addEventListener('resize', onChange);
  viewport?.addEventListener('scroll', onChange);
  return () => {
    viewport?.removeEventListener('resize', onChange);
    viewport?.removeEventListener('scroll', onChange);
  };
};

const inset = () => {
  const viewport = window.visualViewport;
  // A pinch zoom also shrinks the visual viewport, and is not a keyboard.
  if (!viewport || viewport.scale > 1) return 0;
  return Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
};

/** Pixels the on-screen keyboard covers at the bottom; `fixed` elements don't move for it. */
export function useKeyboardInset(): number {
  return useSyncExternalStore(subscribe, inset);
}
