import type { Category, Tag } from '@notes/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { CategoryEditor } from './CategoryEditor';
import type { RowActions } from './taxonomyActions';

const C1 = '00000000-0000-4000-8000-000000000001';
const T1 = '00000000-0000-4000-8000-0000000000a1';

beforeEach(async () => {
  await i18n.changeLanguage('he');
  document.documentElement.dir = 'rtl';
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const category = (overrides: Partial<Category> = {}, tags: Tag[] = []) => ({
  id: C1,
  name: 'עבודה',
  deleted: false,
  importance: null,
  color: 'slate' as const,
  pinned: false,
  ...overrides,
  tags,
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

function renderEditor(c: ReturnType<typeof category>, a: RowActions, titled = false) {
  return render(<CategoryEditor category={c} actions={a} onTag={vi.fn()} titled={titled} />);
}

describe('CategoryEditor', () => {
  it('renames and deletes a live category through its buttons', () => {
    const a = actions();
    renderEditor(category(), a);
    fireEvent.click(
      screen.getByRole('button', { name: i18n.t('taxonomy.renameItem', { name: 'עבודה' }) }),
    );
    expect(a.startRename).toHaveBeenCalledWith('category', C1, 'עבודה');
    fireEvent.click(
      screen.getByRole('button', { name: i18n.t('taxonomy.deleteItem', { name: 'עבודה' }) }),
    );
    expect(a.remove).toHaveBeenCalledWith('category', C1);
  });

  it('pins the category with the toggled state', () => {
    const a = actions();
    renderEditor(category({ pinned: false }), a);
    fireEvent.click(
      screen.getByRole('button', {
        pressed: false,
        name: i18n.t('taxonomy.pin.pin', { name: 'עבודה' }),
      }),
    );
    expect(a.setPinned).toHaveBeenCalledWith(C1, true);
  });

  it('restores a deleted category and offers no add-tag button', () => {
    const a = actions();
    renderEditor(category({ deleted: true }), a, true);
    expect(screen.getByText(i18n.t('taxonomy.deleted'))).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: i18n.t('taxonomy.restoreItem', { name: 'עבודה' }) }),
    );
    expect(a.restore).toHaveBeenCalledWith('category', C1);
    expect(
      screen.queryByRole('button', { name: i18n.t('taxonomy.addTagTo', { name: 'עבודה' }) }),
    ).toBeNull();
  });

  it('starts the add-tag form for a live category', () => {
    const a = actions();
    renderEditor(category(), a);
    fireEvent.click(
      screen.getByRole('button', { name: i18n.t('taxonomy.addTagTo', { name: 'עבודה' }) }),
    );
    expect(a.startAddTag).toHaveBeenCalledWith(C1);
  });

  it('renders its tags as rows', () => {
    renderEditor(
      category({}, [{ id: T1, categoryId: C1, name: 'דחוף', deleted: false }]),
      actions(),
    );
    expect(screen.getByRole('button', { name: 'דחוף' })).toBeTruthy();
  });

  it('shows the name as a heading only when titled', () => {
    renderEditor(category(), actions());
    expect(screen.queryByRole('heading')).toBeNull();
    cleanup();
    renderEditor(category(), actions(), true);
    expect(screen.getByRole('heading', { name: 'עבודה' })).toBeTruthy();
  });
});
