import type { Tag } from '@notes/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { TagRow } from './TagRow';
import type { RowActions } from './taxonomyActions';

const T1 = '00000000-0000-4000-8000-0000000000a1';

beforeEach(async () => {
  await i18n.changeLanguage('he');
  document.documentElement.dir = 'rtl';
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const tag = (overrides: Partial<Tag> = {}): Tag => ({
  id: T1,
  categoryId: '00000000-0000-4000-8000-000000000001',
  name: 'דחוף',
  deleted: false,
  ...overrides,
});

function actions(overrides: Partial<RowActions> = {}): RowActions {
  return {
    busy: false,
    draft: '',
    setDraft: vi.fn(),
    cancel: vi.fn(),
    isRenaming: () => false,
    isAddingTag: () => false,
    startRename: vi.fn(),
    startAddTag: vi.fn(),
    submitRename: vi.fn(),
    submitTag: vi.fn(),
    remove: vi.fn(),
    restore: vi.fn(),
    setImportance: vi.fn(),
    setColor: vi.fn(),
    setPinned: vi.fn(),
    ...overrides,
  };
}

function renderRow(t: Tag, a: RowActions, onTag = vi.fn()) {
  return render(
    <ul>
      <TagRow tag={t} actions={a} onTag={onTag} />
    </ul>,
  );
}

describe('TagRow', () => {
  it('opens the notes filtered to the tag when its chip is clicked', () => {
    const onTag = vi.fn();
    renderRow(tag(), actions(), onTag);
    fireEvent.click(screen.getByRole('button', { name: 'דחוף' }));
    expect(onTag).toHaveBeenCalledWith(T1);
  });

  it('starts a rename from its rename button', () => {
    const a = actions();
    renderRow(tag(), a);
    fireEvent.click(
      screen.getByRole('button', { name: i18n.t('taxonomy.renameItem', { name: 'דחוף' }) }),
    );
    expect(a.startRename).toHaveBeenCalledWith('tag', T1, 'דחוף');
  });

  it('shows the deleted marker and restores a deleted tag', () => {
    const a = actions();
    renderRow(tag({ deleted: true }), a);
    expect(screen.getByText(i18n.t('taxonomy.deleted'))).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: i18n.t('taxonomy.restoreItem', { name: 'דחוף' }) }),
    );
    expect(a.restore).toHaveBeenCalledWith('tag', T1);
  });

  it('shows the inline rename form while this tag is being renamed', () => {
    renderRow(tag(), actions({ isRenaming: (kind, id) => kind === 'tag' && id === T1 }));
    expect(screen.getByRole('button', { name: i18n.t('taxonomy.save') })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /דחוף/ })).toBeNull();
  });
});
