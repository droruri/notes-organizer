import type { CategoryColor } from '@notes/shared';
import { useTranslation } from 'react-i18next';
import { Icon } from '../../ui/Icon';

/** A toggle chip; `isNew` adds the "new" badge for names Claude proposed. */
export function Chip({
  label,
  selected,
  isNew = false,
  deleted = false,
  tag = false,
  color,
  disabled = false,
  className = '',
  onClick,
}: {
  label: string;
  selected: boolean;
  isNew?: boolean;
  /** Soft-deleted taxonomy: greyed, but still selectable as a filter. */
  deleted?: boolean;
  /** Tag look: a pill with a CSS-drawn `#`, which tells it apart from a category. */
  tag?: boolean;
  /** Category palette key: the chip takes the category's colors, and a ring plus a check when selected. */
  color?: CategoryColor;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      {...(color && { 'data-color': color })}
      className={`chip ${tag ? 'chip-tag ' : ''}${deleted ? 'text-muted line-through opacity-60 ' : ''}${className}`}
    >
      {color && selected && <Icon name="check" size={14} />}
      {label}
      {isNew && (
        <span className="marker" aria-hidden={tag || undefined}>
          {t('notes.picker.new')}
        </span>
      )}
    </button>
  );
}
