import type { ImportConfirm, ImportProposal, Note, Suggestion, Taxonomy } from '@notes/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NoteEditor } from '../notes/NoteEditor';
import { buildConfirm, categoryKey, namesOf, tagKey, type Row } from './proposal';
import { Notice } from '../../ui/Notice';
import { ExclusionList } from './ExclusionList';
import { ImportRow } from './ImportRow';
import { toggled } from './toggled';

const PLACEHOLDER_ID = '00000000-0000-4000-8000-000000000000';

const asNote = (row: Row): Note => ({
  id: PLACEHOLDER_ID,
  clientId: PLACEHOLDER_ID,
  title: row.suggestion.title,
  body: row.body,
  status: 'draft',
  workspaceId: PLACEHOLDER_ID,
  importance: row.suggestion.importance,
  urgency: row.suggestion.urgency,
  dueDate: row.suggestion.dueDate,
  snoozedUntil: null,
  remindAt: null,
  proposed: null,
  unreadLinks: row.suggestion.unreadLinks,
  categoryIds: row.suggestion.categoryIds,
  tagIds: row.suggestion.tagIds,
  hasAudio: false,
  attachments: [],
  checklist: [],
  createdAt: '',
  updatedAt: '',
});

/** One screen: new categories, new tags and notes with checkboxes; a note row opens the editor. */
export function ImportReview({
  proposal,
  taxonomy,
  busy,
  failed,
  onConfirm,
  onCancel,
}: {
  proposal: ImportProposal;
  taxonomy: Taxonomy;
  busy: boolean;
  failed: boolean;
  onConfirm: (body: ImportConfirm) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[]>(proposal.notes);
  const [selected, setSelected] = useState<ReadonlySet<number>>(
    () => new Set(proposal.notes.map((_, i) => i)),
  );
  const [excludedCategories, setExcludedCategories] = useState<ReadonlySet<string>>(new Set());
  const [excludedTags, setExcludedTags] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<number | null>(null);

  const editingRow = editing === null ? undefined : rows[editing];
  if (editing !== null && editingRow) {
    return (
      <NoteEditor
        key={editing}
        note={asNote(editingRow)}
        suggestion={editingRow.suggestion}
        taxonomy={taxonomy}
        busy={false}
        failed={false}
        onSubmit={(edit) => {
          const suggestion: Suggestion = {
            checklist: [],
            categoryIds: edit.categoryIds ?? [],
            tagIds: edit.tagIds ?? [],
            newCategories: edit.newCategories ?? [],
            newTags: edit.newTags ?? [],
            dueDate: edit.dueDate ?? null,
            importance: edit.importance ?? null,
            urgency: edit.urgency ?? null,
            title: edit.title ?? null,
            workspaceId: null,
            tracksStatus: edit.status !== null,
            unreadLinks: edit.unreadLinks ?? [],
          };
          setRows(
            rows.map((r, i) => (i === editing ? { body: edit.body ?? r.body, suggestion } : r)),
          );
          setEditing(null);
        }}
        onCancel={() => setEditing(null)}
      />
    );
  }

  const names = namesOf(rows);
  const unreadNotes = rows.filter((r, i) => selected.has(i) && r.suggestion.unreadLinks.length > 0);
  const label = (tag: (typeof names.tags)[number]) =>
    'categoryId' in tag
      ? `${tag.name} · ${taxonomy.categories.find((c) => c.id === tag.categoryId)?.name ?? ''}`
      : `${tag.name} · ${tag.categoryName}`;

  return (
    <section className="flex flex-col gap-4">
      {unreadNotes.length > 0 && (
        <p role="status" className="notice notice-danger">
          {t('import.banner', {
            count: unreadNotes.length,
            read: proposal.links.read,
            total: proposal.links.total,
          })}
        </p>
      )}
      <ExclusionList
        legend={t('import.newCategories')}
        items={names.categories.map((name) => ({ key: categoryKey(name), label: name }))}
        excluded={excludedCategories}
        onChange={setExcludedCategories}
      />
      <ExclusionList
        legend={t('import.newTags')}
        items={names.tags.map((tag) => ({ key: tagKey(tag), label: label(tag) }))}
        excluded={excludedTags}
        onChange={setExcludedTags}
      />
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2 text-sm font-medium text-muted">{t('import.notes')}</legend>
        {rows.length === 0 && <p className="text-muted">{t('import.none')}</p>}
        {rows.map((row, i) => (
          <ImportRow
            key={i}
            row={row}
            selected={selected.has(i)}
            onToggle={() => setSelected(toggled(selected, i))}
            onEdit={() => setEditing(i)}
          />
        ))}
      </fieldset>
      {failed && <Notice tone="danger">{t('import.confirmError')}</Notice>}
      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-line bg-bg/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md">
        <button
          type="button"
          disabled={busy || selected.size === 0}
          onClick={() =>
            onConfirm(
              buildConfirm(rows, selected, { categories: excludedCategories, tags: excludedTags }),
            )
          }
          className="btn btn-primary"
        >
          {busy && <span aria-hidden="true" className="spinner" />}
          {busy ? t('import.confirming') : t('import.confirm', { count: selected.size })}
        </button>
        <button type="button" onClick={onCancel} className="btn btn-ghost">
          {t('import.cancel')}
        </button>
      </div>
    </section>
  );
}
