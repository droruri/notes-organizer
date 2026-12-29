import type { Note, Taxonomy } from '@notes/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate } from './formatDate';
import { CategoryLabels } from './CategoryLabels';
import { noteTags } from './noteTags';
import { TagBoxes } from './TagBoxes';

/** The note page's label/value rows. Desktop adds status, categories and tags. */
export function NoteFacts({
  note,
  categories,
  workspaceName,
  wide,
}: {
  note: Note;
  /** This note's categories, in taxonomy order. */
  categories: Taxonomy['categories'];
  workspaceName: string | undefined;
  wide: boolean;
}) {
  const { t, i18n } = useTranslation();
  const tags = noteTags(note, categories);
  const rows: [string, ReactNode][] = [];
  if (note.dueDate) rows.push([t('notes.dueDate'), formatDate(note.dueDate, i18n.language)]);
  if (wide && note.status && note.status !== 'draft')
    rows.push([
      t('filters.status'),
      <span key="status" className="pill">
        {t(`notes.status.${note.status}`)}
      </span>,
    ]);
  if (wide && categories.length > 0)
    rows.push([
      t('notes.picker.categories'),
      <CategoryLabels key="categories" categories={categories} />,
    ]);
  if (wide && tags.length > 0)
    rows.push([t('notes.picker.tags'), <TagBoxes key="tags" tags={tags} />]);
  if (workspaceName) rows.push([t('notes.workspace'), workspaceName]);
  if (rows.length === 0) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
