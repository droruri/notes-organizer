import type { Category } from '@notes/shared';
import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';

/** One category in the list: the accordion header on the phone, the list item on desktop. */
export function CategoryRow({
  category: c,
  wide,
  open,
  reveal,
  onSelect,
  children,
}: {
  category: Category;
  wide: boolean;
  open: boolean;
  /** Scroll this row into view: it was just picked or created. */
  reveal: boolean;
  onSelect: () => void;
  /** The editor shown under the header of the open phone row. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    // Opening a row closes the one above it, which can push this one off screen.
    if (reveal) ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [reveal]);
  return (
    <li ref={ref} className="scroll-mt-16">
      <h3>
        <button
          type="button"
          aria-expanded={wide ? undefined : open}
          aria-current={wide && open ? true : undefined}
          className={`flex min-h-11 w-full items-center gap-3 px-4 py-2 text-start font-semibold transition-colors duration-150 hover:bg-surface-hover ${wide && open ? 'bg-surface-hover' : ''} ${c.deleted ? 'text-muted' : ''}`}
          onClick={onSelect}
        >
          <span
            aria-hidden="true"
            className="size-3 shrink-0 rounded-full border"
            style={{
              backgroundColor: `var(--cat-${c.color}-tint)`,
              borderColor: `var(--cat-${c.color}-ink)`,
            }}
          />
          <span className="min-w-0 wrap-anywhere">{c.name}</span>
          {c.deleted && <span className="pill">{t('taxonomy.deleted')}</span>}
          {c.pinned && <Icon name="pin" size={14} aria-hidden="true" />}
        </button>
      </h3>
      {!wide && open && children}
    </li>
  );
}
