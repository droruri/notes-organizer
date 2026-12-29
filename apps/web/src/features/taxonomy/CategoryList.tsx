import type { Category, Tag } from '@notes/shared';
import { CategoryEditor } from './CategoryEditor';
import { CategoryRow } from './CategoryRow';
import type { RowActions } from './taxonomyActions';

/** The categories, one open: list beside editor on desktop, an accordion on the phone. */
export function CategoryList({
  categories,
  wide,
  openId,
  revealId,
  onSelect,
  actions,
  onTag,
}: {
  categories: (Category & { tags: Tag[] })[];
  wide: boolean;
  openId: string | null | undefined;
  revealId: string | null;
  onSelect: (id: string | null) => void;
  actions: RowActions;
  onTag: (tagId: string) => void;
}) {
  const selected = categories.find((c) => c.id === openId);
  const editor = selected && (
    <CategoryEditor
      key={selected.id}
      category={selected}
      actions={actions}
      onTag={onTag}
      titled={wide}
    />
  );
  return (
    <div className={wide ? 'grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-4' : undefined}>
      <ul className="group-list">
        {categories.map((c) => (
          <CategoryRow
            key={c.id}
            category={c}
            wide={wide}
            open={c.id === openId}
            reveal={c.id === revealId}
            onSelect={() => onSelect(!wide && c.id === openId ? null : c.id)}
          >
            {editor}
          </CategoryRow>
        ))}
      </ul>
      {wide && editor && (
        <div className="card sticky top-0 max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain">
          {editor}
        </div>
      )}
    </div>
  );
}
