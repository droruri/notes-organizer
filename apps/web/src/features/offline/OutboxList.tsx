import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import type { OutboxEntry } from './outbox';

const NAME_CHARS = 30;

/** The waiting notes, each with a delete button, and "delete all" when there are two or more. */
export function OutboxList({
  entries,
  onDelete,
  onOpen,
  disabled = false,
}: {
  entries: readonly OutboxEntry[];
  /** Deletes these notes; true when they were deleted (false: storage refused, the notes stay). */
  onDelete: (clientIds: string[]) => boolean;
  /** Makes each note's text a button that opens it. */
  onOpen?: (entry: OutboxEntry) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const listRef = useRef<HTMLUListElement>(null);

  const remove = (ids: string[]) => {
    if (onDelete(ids)) listRef.current?.focus();
  };
  const label = (e: OutboxEntry) => (e.hasAudio || !e.body ? t('offline.voiceNote') : e.body);

  return (
    <>
      <ul ref={listRef} tabIndex={-1} className="flex flex-col gap-2.5 outline-none">
        {entries.map((e) => (
          <li key={e.clientId} className="card slip status-draft flex items-center gap-1 p-2 ps-5">
            {onOpen ? (
              <button
                type="button"
                onClick={() => onOpen(e)}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-start"
              >
                {content(e, label(e))}
              </button>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-2 py-2 text-sm">
                {content(e, label(e))}
              </div>
            )}
            <button
              type="button"
              disabled={disabled}
              onClick={() => remove([e.clientId])}
              aria-label={t('offline.deleteItem', { name: label(e).slice(0, NAME_CHARS) })}
              className="btn btn-ghost btn-danger btn-icon min-h-11 min-w-11 shrink-0"
            >
              <Icon name="trash" size={18} />
            </button>
          </li>
        ))}
      </ul>
      {entries.length >= 2 && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => remove(entries.map((e) => e.clientId))}
          className="btn btn-ghost btn-danger self-start"
        >
          {t('offline.deleteAll')}
        </button>
      )}
    </>
  );
}

/** A plain render helper (not a component): the mic icon and the clamped text. */
function content(entry: OutboxEntry, text: string) {
  return (
    <>
      {entry.hasAudio && <Icon name="mic" size={16} className="shrink-0 text-muted" />}
      <span dir="auto" className="line-clamp-3 break-words">
        {text}
      </span>
    </>
  );
}
