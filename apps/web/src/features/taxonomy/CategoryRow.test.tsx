import type { Category } from '@notes/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { CategoryRow } from './CategoryRow';

const C1 = '00000000-0000-4000-8000-000000000001';

beforeEach(async () => {
  await i18n.changeLanguage('he');
  document.documentElement.dir = 'rtl';
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const category = (overrides: Partial<Category> = {}) => ({
  id: C1,
  name: 'עבודה',
  deleted: false,
  importance: null,
  color: 'slate' as const,
  pinned: false,
  ...overrides,
  tags: [],
});

function renderRow(props: { wide: boolean; open: boolean; deleted?: boolean }) {
  const onSelect = vi.fn();
  render(
    <ul>
      <CategoryRow
        category={category({ deleted: props.deleted ?? false })}
        wide={props.wide}
        open={props.open}
        reveal={false}
        onSelect={onSelect}
      >
        <p>editor</p>
      </CategoryRow>
    </ul>,
  );
  return { onSelect, button: screen.getByRole('button', { name: /עבודה/ }) };
}

describe('CategoryRow', () => {
  it('is an accordion header on the phone, with the editor under it only when open', () => {
    const closed = renderRow({ wide: false, open: false });
    expect(closed.button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('editor')).toBeNull();
    fireEvent.click(closed.button);
    expect(closed.onSelect).toHaveBeenCalledOnce();
    cleanup();
    expect(renderRow({ wide: false, open: true }).button.getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(screen.getByText('editor')).toBeTruthy();
  });

  it('marks the current list item on desktop and holds no editor', () => {
    const { button } = renderRow({ wide: true, open: true });
    expect(button.getAttribute('aria-current')).toBe('true');
    expect(button.hasAttribute('aria-expanded')).toBe(false);
    expect(screen.queryByText('editor')).toBeNull();
  });

  it('says when the category is deleted', () => {
    renderRow({ wide: true, open: false, deleted: true });
    expect(screen.getByText(i18n.t('taxonomy.deleted'))).toBeTruthy();
  });
});
