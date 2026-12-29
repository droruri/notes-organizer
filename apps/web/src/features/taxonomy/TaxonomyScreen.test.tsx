import type { CategoryColor } from '@notes/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { api, ApiRequestError } from '../../lib/api';
import { i18n } from '../../lib/i18n';
import { TaxonomyScreen } from './TaxonomyScreen';

const C1 = '00000000-0000-4000-8000-000000000001';
const C2 = '00000000-0000-4000-8000-000000000002';
const T1 = '00000000-0000-4000-8000-0000000000a1';
const T2 = '00000000-0000-4000-8000-0000000000a2';

beforeEach(async () => {
  await i18n.changeLanguage('he');
  document.documentElement.dir = 'rtl';
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const taxonomy = (color1: CategoryColor = 'slate') => ({
  categories: [
    {
      id: C1,
      name: 'עבודה',
      deleted: false,
      importance: null,
      color: color1,
      pinned: false,
      tags: [
        { id: T1, categoryId: C1, name: 'דחוף', deleted: false },
        { id: T2, categoryId: C1, name: 'ישן', deleted: true },
      ],
    },
    {
      id: C2,
      name: 'בית',
      deleted: true,
      importance: null,
      color: 'slate' as const,
      pinned: false,
      tags: [],
    },
  ],
});

function setup(overrides: Record<string, unknown> = {}) {
  const spies = {
    taxonomy: vi.fn(async () => taxonomy()),
    createCategory: vi.fn(async () => ({
      id: C1,
      name: 'x',
      deleted: false,
      importance: null,
      color: 'slate' as const,
      pinned: false,
    })),
    renameCategory: vi.fn(async () => ({
      id: C1,
      name: 'x',
      deleted: false,
      importance: null,
      color: 'slate' as const,
      pinned: false,
    })),
    setCategoryPinned: vi.fn(async () => ({
      id: C1,
      name: 'עבודה',
      deleted: false,
      importance: null,
      color: 'slate' as const,
      pinned: true,
    })),
    setCategoryColor: vi.fn(async () => ({
      id: C1,
      name: 'עבודה',
      deleted: false,
      importance: null,
      color: 'red' as const,
      pinned: false,
    })),
    setCategoryImportance: vi.fn(async () => ({
      id: C1,
      name: 'עבודה',
      deleted: false,
      importance: null,
      color: 'slate' as const,
      pinned: false,
    })),
    deleteCategory: vi.fn(async () => undefined),
    restoreCategory: vi.fn(async () => ({
      id: C2,
      name: 'בית',
      deleted: false,
      importance: null,
      color: 'slate' as const,
      pinned: false,
    })),
    createTag: vi.fn(async () => ({ id: T1, categoryId: C1, name: 'x', deleted: false })),
    renameTag: vi.fn(async () => ({ id: T1, categoryId: C1, name: 'x', deleted: false })),
    deleteTag: vi.fn(async () => undefined),
    restoreTag: vi.fn(async () => ({ id: T2, categoryId: C1, name: 'ישן', deleted: false })),
    ...overrides,
  };
  const taxonomyApi = {
    taxonomy: vi.spyOn(api, 'taxonomy').mockImplementation(spies.taxonomy),
    createCategory: vi.spyOn(api, 'createCategory').mockImplementation(spies.createCategory),
    renameCategory: vi.spyOn(api, 'renameCategory').mockImplementation(spies.renameCategory),
    setCategoryPinned: vi
      .spyOn(api, 'setCategoryPinned')
      .mockImplementation(spies.setCategoryPinned),
    setCategoryColor: vi.spyOn(api, 'setCategoryColor').mockImplementation(spies.setCategoryColor),
    setCategoryImportance: vi
      .spyOn(api, 'setCategoryImportance')
      .mockImplementation(spies.setCategoryImportance),
    deleteCategory: vi.spyOn(api, 'deleteCategory').mockImplementation(spies.deleteCategory),
    restoreCategory: vi.spyOn(api, 'restoreCategory').mockImplementation(spies.restoreCategory),
    createTag: vi.spyOn(api, 'createTag').mockImplementation(spies.createTag),
    renameTag: vi.spyOn(api, 'renameTag').mockImplementation(spies.renameTag),
    deleteTag: vi.spyOn(api, 'deleteTag').mockImplementation(spies.deleteTag),
    restoreTag: vi.spyOn(api, 'restoreTag').mockImplementation(spies.restoreTag),
  };
  const onTag = vi.fn();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <TaxonomyScreen onBack={() => undefined} onTag={onTag} />
    </QueryClientProvider>,
  );
  return { taxonomyApi, onTag };
}

/** Picks a category in the list, so its editor shows. */
const select = async (name: string) =>
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${name}`) }));

/** jsdom has no matchMedia, which reads as desktop; this makes the screen a phone. */
const phone = () =>
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value } });

describe('TaxonomyScreen', () => {
  it('adds a category, then refreshes the list', async () => {
    const { taxonomyApi } = setup();
    await screen.findByRole('heading', { level: 2, name: 'עבודה' });
    type('קטגוריה חדשה', 'כספים');
    fireEvent.click(screen.getByRole('button', { name: 'הוספת קטגוריה' }));
    await waitFor(() => expect(taxonomyApi.createCategory).toHaveBeenCalledWith('כספים'));
    await waitFor(() => expect(taxonomyApi.taxonomy).toHaveBeenCalledTimes(2));
  });

  it('clears the added name, but keeps a next one typed before the list refetch ends', async () => {
    const { taxonomyApi } = setup();
    await screen.findByRole('heading', { level: 2, name: 'עבודה' });
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'קטגוריה חדשה' });
    const add = screen.getByRole<HTMLButtonElement>('button', { name: 'הוספת קטגוריה' });
    let finishRefetch = () => {};
    taxonomyApi.taxonomy.mockImplementationOnce(
      () => new Promise((resolve) => (finishRefetch = () => resolve(taxonomy()))),
    );
    type('קטגוריה חדשה', 'כספים');
    fireEvent.click(add);
    await waitFor(() => expect(taxonomyApi.taxonomy).toHaveBeenCalledTimes(2));
    type('קטגוריה חדשה', 'בריאות');
    finishRefetch();
    await waitFor(() => expect(add.disabled).toBe(false));
    expect(input.value).toBe('בריאות');

    fireEvent.click(add);
    await waitFor(() => expect(input.value).toBe(''));
  });

  it('adds a tag to a category', async () => {
    const { taxonomyApi } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'הוספת תגית לעבודה' }));
    type('תגית חדשה בעבודה', 'לקוח');
    fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
    await waitFor(() => expect(taxonomyApi.createTag).toHaveBeenCalledWith(C1, 'לקוח'));
    await waitFor(() => expect(taxonomyApi.taxonomy).toHaveBeenCalledTimes(2));
  });

  it('renames a category and a tag', async () => {
    const { taxonomyApi } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'שינוי שם של עבודה' }));
    type('שם חדש לעבודה', 'משרד');
    fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
    await waitFor(() => expect(taxonomyApi.renameCategory).toHaveBeenCalledWith(C1, 'משרד'));
    await waitFor(() => expect(taxonomyApi.taxonomy).toHaveBeenCalledTimes(2));
    fireEvent.click(await screen.findByRole('button', { name: 'שינוי שם של דחוף' }));
    type('שם חדש לדחוף', 'חשוב');
    fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
    await waitFor(() => expect(taxonomyApi.renameTag).toHaveBeenCalledWith(T1, 'חשוב'));
  });

  it('deletes a category and a tag', async () => {
    const { taxonomyApi } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'מחיקת דחוף' }));
    await waitFor(() => expect(taxonomyApi.deleteTag).toHaveBeenCalledWith(T1));
    fireEvent.click(screen.getByRole('button', { name: 'מחיקת עבודה' }));
    await waitFor(() => expect(taxonomyApi.deleteCategory).toHaveBeenCalledWith(C1));
    await waitFor(() => expect(taxonomyApi.taxonomy).toHaveBeenCalledTimes(3));
  });

  it('restores deleted ones, shown muted', async () => {
    const { taxonomyApi } = setup();
    await select('בית');
    fireEvent.click(screen.getByRole('button', { name: 'שחזור בית' }));
    await waitFor(() => expect(taxonomyApi.restoreCategory).toHaveBeenCalledWith(C2));
    await select('עבודה');
    fireEvent.click(screen.getByRole('button', { name: 'שחזור ישן' }));
    await waitFor(() => expect(taxonomyApi.restoreTag).toHaveBeenCalledWith(T2));
    await waitFor(() => expect(taxonomyApi.taxonomy).toHaveBeenCalledTimes(3));
  });

  it('shows the name-exists error on a 409 and does not refresh', async () => {
    const createCategory = vi.fn(async () => {
      throw new ApiRequestError(409, 'name_taken', 'conflict');
    });
    const { taxonomyApi } = setup({ createCategory });
    await screen.findByRole('heading', { level: 2, name: 'עבודה' });
    type('קטגוריה חדשה', 'עבודה');
    fireEvent.click(screen.getByRole('button', { name: 'הוספת קטגוריה' }));
    expect((await screen.findByRole('alert')).textContent).toBe('השם כבר קיים.');
    expect(taxonomyApi.taxonomy).toHaveBeenCalledTimes(1);
  });

  it('shows the category-deleted error on a 422', async () => {
    const createTag = vi.fn(async () => {
      throw new ApiRequestError(422, 'category_deleted', 'unprocessable');
    });
    setup({ createTag });
    fireEvent.click(await screen.findByRole('button', { name: 'הוספת תגית לעבודה' }));
    type('תגית חדשה בעבודה', 'x');
    fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
    expect((await screen.findByRole('alert')).textContent).toBe('הקטגוריה נמחקה.');
  });

  it('opens the notes list for a tapped tag', async () => {
    const { onTag } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'דחוף' }));
    expect(onTag).toHaveBeenCalledWith(T1);
  });

  it('saves a category color with one tap and shows the swatch as checked', async () => {
    const { taxonomyApi } = setup();
    await screen.findByRole('heading', { level: 2, name: 'עבודה' });
    expect(screen.getByRole('radiogroup', { name: 'צבע של עבודה' })).toBeTruthy();
    expect(
      screen.getAllByRole('radio', { name: /^(כחול|ירוק|סגול|כתום|טורקיז|ורוד|אדום|אפור)$/ }),
    ).toHaveLength(8);
    expect(screen.getByRole('radio', { name: 'אפור' }).getAttribute('aria-checked')).toBe('true');
    taxonomyApi.taxonomy.mockResolvedValue(taxonomy('red'));
    fireEvent.click(screen.getByRole('radio', { name: 'אדום' }));
    await waitFor(() => expect(taxonomyApi.setCategoryColor).toHaveBeenCalledWith(C1, 'red'));
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: 'אדום' }).getAttribute('aria-checked')).toBe('true'),
    );
  });

  it('toggles a category pin with aria-pressed', async () => {
    const { taxonomyApi } = setup();
    await screen.findByRole('heading', { level: 2, name: 'עבודה' });
    const pin = screen.getByRole('button', { name: 'נעיצת עבודה' });
    expect(pin.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(pin);
    await waitFor(() => expect(taxonomyApi.setCategoryPinned).toHaveBeenCalledWith(C1, true));
  });

  it('sets, changes and clears a category importance with one tap', async () => {
    const { taxonomyApi } = setup();
    await screen.findByRole('heading', { level: 2, name: 'עבודה' });
    const group = screen.getByRole('radiogroup', { name: 'חשיבות ברירת מחדל לעבודה' });
    expect(group).toBeTruthy();
    const none = screen.getByRole('radio', { name: 'ללא' });
    expect(none.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'חשוב' }));
    await waitFor(() =>
      expect(taxonomyApi.setCategoryImportance).toHaveBeenCalledWith(C1, 'important'),
    );
    fireEvent.click(screen.getByRole('radio', { name: 'לא חשוב' }));
    await waitFor(() =>
      expect(taxonomyApi.setCategoryImportance).toHaveBeenCalledWith(C1, 'not_important'),
    );
  });

  it('clears the level by tapping none, and shows deleted categories a pill instead', async () => {
    const { taxonomyApi } = setup({
      taxonomy: vi.fn(async () => ({
        categories: [
          {
            id: C1,
            name: 'עבודה',
            deleted: false,
            importance: 'important',
            color: 'slate' as const,
            pinned: false,
            tags: [],
          },
          {
            id: C2,
            name: 'בית',
            deleted: true,
            importance: 'not_important',
            color: 'slate' as const,
            pinned: false,
            tags: [],
          },
        ],
      })),
    });
    await screen.findByRole('heading', { level: 2, name: 'עבודה' });
    fireEvent.click(screen.getByRole('radio', { name: 'ללא' }));
    await waitFor(() => expect(taxonomyApi.setCategoryImportance).toHaveBeenCalledWith(C1, null));
    await select('בית');
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: 'צבע של בית' })).toBeNull();
    expect(screen.getByText('ברירת מחדל: לא חשוב')).toBeTruthy();
  });

  const two = (ids: [string, string][]) => ({
    categories: ids.map(([id, name]) => ({
      id,
      name,
      deleted: false,
      importance: null,
      color: 'slate' as const,
      pinned: false,
      tags: [],
    })),
  });
  const both = () =>
    two([
      [C1, 'עבודה'],
      [C2, 'בית'],
    ]);

  it('keeps one category open in the phone accordion', async () => {
    phone();
    setup({ taxonomy: vi.fn(async () => both()) });
    const work = await screen.findByRole('button', { name: 'עבודה' });
    expect(work.getAttribute('aria-expanded')).toBe('true');
    await select('בית');
    expect(work.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getAllByRole('radiogroup', { name: /^צבע/ })).toHaveLength(1);
    expect(screen.getByRole('radiogroup', { name: 'צבע של בית' })).toBeTruthy();
    await select('בית');
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('opens a new category for editing', async () => {
    const createCategory = vi.fn(async () => ({
      id: C2,
      name: 'כספים',
      deleted: false,
      importance: null,
      color: 'slate' as const,
      pinned: false,
    }));
    const { taxonomyApi } = setup({
      createCategory,
      taxonomy: vi.fn(async () => two([[C1, 'עבודה']])),
    });
    await screen.findByRole('heading', { level: 2, name: 'עבודה' });
    taxonomyApi.taxonomy.mockResolvedValue(
      two([
        [C1, 'עבודה'],
        [C2, 'כספים'],
      ]),
    );
    type('קטגוריה חדשה', 'כספים');
    fireEvent.click(screen.getByRole('button', { name: 'הוספת קטגוריה' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'כספים' })).toBeTruthy();
  });

  it('keeps an unfinished rename with its own category', async () => {
    setup({ taxonomy: vi.fn(async () => both()) });
    fireEvent.click(await screen.findByRole('button', { name: 'שינוי שם של עבודה' }));
    type('שם חדש לעבודה', 'משר');
    await select('בית');
    expect(screen.queryByRole('textbox', { name: /^שם חדש/ })).toBeNull();
    await select('עבודה');
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'שם חדש לעבודה' }).value).toBe(
      'משר',
    );
  });

  it('keeps an open rename when another write succeeds', async () => {
    const { taxonomyApi } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'שינוי שם של עבודה' }));
    type('שם חדש לעבודה', 'משר');
    const pin = screen.getByRole<HTMLButtonElement>('button', { name: 'נעיצת עבודה' });
    fireEvent.click(pin);
    await waitFor(() => expect(taxonomyApi.taxonomy).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(pin.disabled).toBe(false));
    expect(screen.getByRole('textbox', { name: 'שם חדש לעבודה' })).toBeTruthy();
  });

  it('does not close a newer form when an earlier rename lands', async () => {
    let finish = () => {};
    const renameCategory = vi.fn(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(both().categories[0]);
        }),
    );
    const { taxonomyApi } = setup({ renameCategory, taxonomy: vi.fn(async () => both()) });
    fireEvent.click(await screen.findByRole('button', { name: 'שינוי שם של עבודה' }));
    fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
    await waitFor(() => expect(renameCategory).toHaveBeenCalled());
    await select('בית');
    // The row buttons are disabled while the save is pending, so only cancel and reopen can race.
    finish();
    await waitFor(() => expect(taxonomyApi.taxonomy).toHaveBeenCalledTimes(2));
    await select('עבודה');
    await waitFor(() => expect(screen.queryByRole('textbox', { name: /^שם חדש ל/ })).toBeNull());
  });
});
