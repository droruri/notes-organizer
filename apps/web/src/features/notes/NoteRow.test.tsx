import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Category, Note } from '@notes/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { NoteRow } from './NoteRow';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

const note = (o: Partial<Note> = {}): Note => ({
  id: '00000000-0000-4000-8000-000000000001',
  clientId: '00000000-0000-4000-8000-100000000001',
  title: 'Plan',
  body: '- [x] a\n- [ ] b',
  status: 'todo',
  workspaceId: '00000000-0000-4000-8000-0000000000f1',
  importance: null,
  urgency: null,
  dueDate: null,
  snoozedUntil: null,
  remindAt: null,
  proposed: null,
  unreadLinks: [],
  categoryIds: [],
  tagIds: [],
  hasAudio: false,
  attachments: [],
  checklist: [],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...o,
});
const cat: Category = {
  id: '00000000-0000-4000-8000-0000000000c1',
  name: 'Home',
  deleted: false,
  importance: null,
  color: 'blue',
  pinned: false,
};
const row = (n: Note, extra: Partial<Parameters<typeof NoteRow>[0]> = {}) => {
  const onStatus = vi.fn();
  const onOpen = vi.fn();
  render(
    <ul>
      <NoteRow
        note={n}
        categories={[]}
        today="2026-10-25"
        onOpen={onOpen}
        onStatus={onStatus}
        hiddenStatuses={[]}
        {...extra}
      />
    </ul>,
  );
  return { onStatus, onOpen };
};

describe('NoteRow', () => {
  it('opens the note from the title and shows checklist progress', () => {
    const { onOpen } = row(note());
    fireEvent.click(screen.getByRole('button', { name: 'Plan' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    screen.getByText('1/2');
  });

  it('advances the status with the card label and disables while saving', () => {
    const { onStatus } = row(note());
    fireEvent.click(screen.getByRole('button', { name: /To do — move to/ }));
    expect(onStatus).toHaveBeenCalledWith(expect.anything(), 'in_progress');
    cleanup();
    row(note(), { statusPending: true });
    expect(screen.getByRole('button', { name: /To do — move to/ }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('disables the status mark while offline', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      row(note());
      expect(screen.getByRole('button', { name: /To do — move to/ }).hasAttribute('disabled')).toBe(
        true,
      );
    } finally {
      online.mockRestore();
    }
  });

  it('gives each status a distinct mark, a draft a pill and no status a spacer', () => {
    const { container } = render(
      <ul>
        {(['todo', 'in_progress', 'done'] as const).map((s) => (
          <NoteRow
            key={s}
            note={note({ status: s })}
            categories={[]}
            today="2026-10-25"
            onOpen={vi.fn()}
            onStatus={vi.fn()}
            hiddenStatuses={[]}
          />
        ))}
      </ul>,
    );
    const marks = [...container.querySelectorAll('li button:first-child')].map((b) => b.innerHTML);
    expect(new Set(marks).size).toBe(3);
    cleanup();
    row(note({ status: 'draft' }));
    screen.getByText('Draft');
    expect(screen.queryByRole('button', { name: /move to/ })).toBeNull();
  });

  it('announces an overdue date and shows the first category as text', () => {
    row(note({ dueDate: '2026-10-01', categoryIds: [cat.id] }), { categories: [cat] });
    expect(screen.getByText(/Overdue/).className).toContain('sr-only');
    expect(screen.getByText('Home').className).not.toContain('sr-only');
  });
});
