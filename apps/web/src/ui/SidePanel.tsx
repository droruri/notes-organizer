import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import { useEscape } from './useEscape';
import { useExit } from './useExit';

/** Space the list gives up when there is no reading pane: the docked panel and a gap. */
const ROOM = 'lg:pe-side-room!';

/**
 * The desktop sibling of {@link Sheet}: a non-modal panel over the reading pane, beside the
 * list. The list stays usable, so it takes no history entry. The covered pane stays mounted
 * (an unsaved edit survives) but inert. With no reading pane (the full-width board) it docks at
 * the end and the list makes room. Closes on Esc and the close button.
 */
export function SidePanel({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { closing, exit, onTransitionEnd } = useExit();
  const panel = useRef<HTMLDivElement>(null);
  const close = () => exit(onClose);
  const [covered] = useState(() => document.querySelector('[data-panes] > [data-slot="detail"]'));
  useEscape((e) => {
    // Already handled (search suggestions), or a modal dialog is open above the panel.
    if (!e.defaultPrevented && !document.querySelector('[aria-modal="true"]')) close();
  });

  useEffect(() => {
    const list = covered ? null : document.querySelector('[data-panes] > [data-slot="list"]');
    covered?.setAttribute('inert', '');
    list?.classList.add(ROOM);
    panel.current?.focus({ preventScroll: true });
    return () => {
      covered?.removeAttribute('inert');
      list?.classList.remove(ROOM);
    };
  }, [covered]);

  // Portaled to <body>, like Sheet: the blurred sticky header would otherwise trap it.
  // 42rem is the sidebar (16rem) plus the list column (26rem), see `[data-panes]`.
  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      onTransitionEnd={onTransitionEnd}
      className={`enter-drawer ${closing ? 'closing ' : ''}fixed top-[var(--banner-h,0px)] bottom-0 ${covered ? 'start-side-offset' : 'w-side-panel'} end-0 z-30 flex flex-col border-s border-line bg-surface text-fg outline-none`}
    >
      <div className="flex items-center gap-2 border-b border-line px-5 py-2">
        <h2 className="text-lg font-bold">{title}</h2>
        <button
          type="button"
          onClick={close}
          aria-label={t('sheet.close')}
          className="btn btn-ghost btn-icon min-h-11 min-w-11 ms-auto"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain [&>*]:shrink-0">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
