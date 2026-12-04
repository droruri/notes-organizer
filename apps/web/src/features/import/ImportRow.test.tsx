import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../../lib/i18n';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { ImportRow } from './ImportRow';

afterEach(cleanup);

const row = {
  body: 'wash up',
  suggestion: {
    categoryIds: [],
    tagIds: [],
    newCategories: [],
    newTags: [],
    dueDate: null,
    importance: null,
    urgency: null,
    title: null,
    workspaceId: null,
    tracksStatus: true,
    unreadLinks: [],
    checklist: [],
  },
} satisfies { body: string; suggestion: Record<string, unknown> };

describe('ImportRow', () => {
  it('toggles selection and opens the editor from its buttons', () => {
    const onToggle = vi.fn();
    const onEdit = vi.fn();
    render(<ImportRow row={row} selected={false} onToggle={onToggle} onEdit={onEdit} />);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button'));
    expect(onToggle).toHaveBeenCalledOnce();
    expect(onEdit).toHaveBeenCalledOnce();
    expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(false);
  });
});
