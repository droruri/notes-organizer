import { noteHeading, type Note } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';
import { useIsWide } from '../../ui/useIsWide';
import { loadEditor } from './loadEditor';

/** The card's title button (opens the note) and, on desktop, the expand chevron. */
export function NoteCardHeader({
  note,
  heading,
  expanded,
  detailsId,
  onOpen,
  onToggle,
}: {
  note: Note;
  heading: ReturnType<typeof noteHeading>;
  expanded: boolean;
  detailsId: string;
  onOpen: (note: Note) => void;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const wide = useIsWide();
  return (
    <div className="flex items-start gap-1">
      <button
        type="button"
        onClick={() => onOpen(note)}
        onPointerEnter={() => void loadEditor()}
        onFocus={() => void loadEditor()}
        className="block min-w-0 flex-1 rounded-md text-start pointer-coarse:-my-2 pointer-coarse:py-2 max-lg:after:absolute max-lg:after:inset-0 max-lg:active:scale-none"
      >
        <span
          dir="auto"
          className={`block text-[1.0625rem] leading-relaxed wrap-anywhere whitespace-pre-wrap ${
            note.status === 'done' || heading.fallback ? 'text-muted' : 'font-semibold'
          } ${heading.fallback ? 'truncate' : ''}`}
        >
          {heading.text}
        </span>
      </button>
      {wide && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={expanded ? detailsId : undefined}
          aria-label={t(expanded ? 'notes.collapse' : 'notes.expand')}
          onClick={onToggle}
          className="-my-2 -me-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted"
        >
          <span
            className={`motion-safe:transition-transform motion-safe:duration-150 ${
              expanded ? 'rotate-180' : ''
            }`}
          >
            <Icon name="chevron" size={20} />
          </span>
        </button>
      )}
    </div>
  );
}
