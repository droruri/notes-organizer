import { useEffect, useEffectEvent, type ReactNode } from 'react';

const AUTO_CLOSE_MS = 6000;

/** A bottom toast: a message plus its action buttons. Announced politely; closes itself via `onClose`. */
export function Toast({
  children,
  actions,
  onClose,
}: {
  children: ReactNode;
  actions: ReactNode;
  onClose?: (() => void) | undefined;
}) {
  const close = useEffectEvent(() => onClose?.());
  const closable = onClose !== undefined;
  useEffect(() => {
    if (!closable) return;
    const timer = setTimeout(close, AUTO_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [closable]);
  return (
    // The toast is filled with --fg, where --accent-ink is under 3:1: its focus ring takes the text colour.
    <div role="status" className="toast enter-rise [&_:focus-visible]:outline-current">
      <span className="min-w-0">{children}</span>
      <span className="flex shrink-0 gap-2">{actions}</span>
    </div>
  );
}
