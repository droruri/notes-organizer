import type { ImportProposal } from '@notes/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../../lib/i18n';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { ImportReview } from './ImportReview';

afterEach(cleanup);

const suggestion = {
  categoryIds: [],
  tagIds: [],
  newCategories: [],
  newTags: [],
  dueDate: null,
  snoozedUntil: null,
  remindAt: null,
  importance: null,
  urgency: null,
  title: null,
  workspaceId: null,
  tracksStatus: true,
  unreadLinks: [],
  checklist: [],
};
const proposal: ImportProposal = {
  newCategories: ['Home'],
  newTags: [{ categoryName: 'Home', name: 'Chores' }],
  notes: [
    {
      body: 'wash up',
      suggestion: {
        ...suggestion,
        newCategories: ['Home'],
        newTags: [{ categoryName: 'Home', name: 'Chores' }],
      },
    },
    {
      body: 'read https://x.test/a',
      suggestion: { ...suggestion, unreadLinks: ['https://x.test/a'] },
    },
  ],
  links: { total: 47, read: 30 },
};

beforeAll(async () => {
  await i18n.changeLanguage('en');
});

function show(onConfirm = vi.fn()) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ImportReview
        proposal={proposal}
        taxonomy={{ categories: [] }}
        busy={false}
        failed={false}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />
    </QueryClientProvider>,
  );
  return onConfirm;
}

describe('ImportReview', () => {
  it('shows the not-read banner and the chip on affected rows', () => {
    show();
    expect(screen.getByRole('status').textContent).toContain(
      'Claude read 30 of 47 links. 1 note has links that were not read.',
    );
    expect(screen.getAllByText('Link not read')).toHaveLength(1);
  });

  it('confirms only the checked items', () => {
    const onConfirm = show();
    fireEvent.click(screen.getByRole('checkbox', { name: 'wash up' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Home' }));
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 note' }));
    expect(onConfirm).toHaveBeenCalledWith({
      categories: [],
      tags: [],
      notes: [expect.objectContaining({ body: 'read https://x.test/a', newCategories: [] })],
    });
  });

  it('drops a new tag whose category is unchecked', () => {
    const onConfirm = show();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Home' }));
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 notes' }));
    const body = onConfirm.mock.calls[0]?.[0];
    expect(body.categories).toEqual([]);
    expect(body.tags).toEqual([]);
    expect(body.notes[0].newTags).toEqual([]);
  });

  it('unchecking a new tag leaves it out of the confirm payload', () => {
    const onConfirm = show();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chores · Home' }));
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 notes' }));
    const body = onConfirm.mock.calls[0]?.[0];
    expect(body.categories).toEqual(['Home']);
    expect(body.tags).toEqual([]);
  });

  it('disables confirm when no note is selected', () => {
    show();
    fireEvent.click(screen.getByRole('checkbox', { name: 'wash up' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'read https://x.test/a' }));
    expect(screen.getByRole('button', { name: 'Import 0 notes' }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('edits a row in the editor and confirms the edited body', async () => {
    const onConfirm = show();
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0] as HTMLElement);
    const box = await screen.findByDisplayValue('wash up');
    fireEvent.change(box, { target: { value: 'wash the car' } });
    fireEvent.click(screen.getByRole('button', { name: /^(Save|Done|Apply)/ }));
    expect(await screen.findByRole('checkbox', { name: 'wash the car' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 notes' }));
    expect(onConfirm.mock.calls[0]?.[0].notes[0].body).toBe('wash the car');
  });

  it('calls onCancel', () => {
    const onCancel = vi.fn();
    render(
      <ImportReview
        proposal={proposal}
        taxonomy={{ categories: [] }}
        busy={false}
        failed={false}
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
