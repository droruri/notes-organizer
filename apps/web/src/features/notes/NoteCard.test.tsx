import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Note } from '@notes/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { api } from '../../lib/api';
import { i18n } from '../../lib/i18n';
import { loadEditor } from './loadEditor';
import { NoteCard } from './NoteCard';

vi.mock('./loadEditor', () => ({ loadEditor: vi.fn(() => Promise.resolve()) }));

const CAT = '11111111-1111-4111-8111-111111111111';
const note: Note = {
  id: '22222222-2222-4222-8222-222222222222',
  clientId: '33333333-3333-4333-8333-333333333333',
  title: 'Groceries',
  body: 'milk and eggs https://example.com/a',
  status: 'todo',
  workspaceId: '00000000-0000-4000-8000-0000000000f1',
  importance: null,
  urgency: null,
  dueDate: '2026-10-30',
  snoozedUntil: null,
  remindAt: null,
  proposed: null,
  unreadLinks: [],
  categoryIds: [CAT],
  tagIds: [],
  hasAudio: false,
  attachments: [],
  checklist: [],
  createdAt: '2026-10-20T10:00:00Z',
  updatedAt: '2026-10-20T10:00:00Z',
};
const taxonomy = {
  categories: [
    {
      id: CAT,
      name: 'Home',
      deleted: false,
      importance: null,
      color: 'blue' as const,
      pinned: false,
      tags: [],
    },
  ],
};

function renderCard(onOpen = vi.fn(), card: Note = note, fresh?: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ul>
        <NoteCard
          note={card}
          categories={taxonomy.categories}
          taxonomy={taxonomy}
          today="2026-10-25"
          onOpen={onOpen}
          onStatus={vi.fn()}
          hiddenStatuses={[]}
          {...(fresh === undefined ? {} : { fresh })}
        />
      </ul>
    </QueryClientProvider>,
  );
  return onOpen;
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  vi.spyOn(api, 'linkPreview').mockResolvedValue({
    kind: 'article',
    title: null,
    description: null,
    image: null,
    siteName: null,
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('NoteCard collapse', () => {
  it('starts collapsed and toggles with the chevron', () => {
    renderCard();
    screen.getByText('Groceries');
    screen.getByRole('button', { name: 'To do — move to In progress' });
    expect(screen.queryByText(/milk and eggs/)).toBeNull();
    const toggle = screen.getByRole('button', { name: 'Expand' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    screen.getByText(/milk and eggs/);
    const open = screen.getByRole('button', { name: 'Collapse' });
    expect(open.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(open);
    expect(screen.queryByText(/milk and eggs/)).toBeNull();
  });

  it('shows the category and tags while collapsed, without repeating them when expanded', () => {
    const TAG = '44444444-4444-4444-8444-444444444444';
    const client = new QueryClient();
    const tagged = {
      categories: [
        {
          id: CAT,
          name: 'Home',
          deleted: false,
          importance: null,
          color: 'blue' as const,
          pinned: false,
          tags: [{ id: TAG, categoryId: CAT, name: 'urgent-fix', deleted: false }],
        },
      ],
    };
    render(
      <QueryClientProvider client={client}>
        <ul>
          <NoteCard
            note={{ ...note, tagIds: [TAG] }}
            categories={tagged.categories}
            taxonomy={tagged}
            today="2026-10-25"
            onOpen={vi.fn()}
            onStatus={vi.fn()}
            hiddenStatuses={[]}
          />
        </ul>
      </QueryClientProvider>,
    );
    expect(screen.getByText('Home').getAttribute('data-color')).toBe('blue');
    screen.getByText('urgent-fix');
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    expect(screen.getAllByText('urgent-fix')).toHaveLength(1);
  });

  it('opens the editor from the title without expanding', () => {
    const onOpen = renderCard();
    fireEvent.click(screen.getByText('Groceries'));
    expect(onOpen).toHaveBeenCalledWith(note);
  });

  it('moves to the next status when the status button is clicked', () => {
    const onStatus = vi.fn();
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <ul>
          <NoteCard
            note={note}
            categories={taxonomy.categories}
            taxonomy={taxonomy}
            today="2026-10-25"
            onOpen={vi.fn()}
            onStatus={onStatus}
            hiddenStatuses={[]}
          />
        </ul>
      </QueryClientProvider>,
    );
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'To do — move to In progress' }));
    expect(onStatus).toHaveBeenCalledWith(note, 'in_progress');
  });

  it('shows a plain pill for a draft and a disabled button while saving', () => {
    renderCard(vi.fn(), { ...note, status: 'draft' });
    expect(screen.queryByRole('combobox')).toBeNull();
    cleanup();
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <ul>
          <NoteCard
            note={note}
            categories={taxonomy.categories}
            taxonomy={taxonomy}
            today="2026-10-25"
            onOpen={vi.fn()}
            onStatus={vi.fn()}
            hiddenStatuses={[]}
            statusPending
          />
        </ul>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('button', { name: /move to/ })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Mark done' })).toHaveProperty('disabled', true);
  });

  it('marks an open note done in one tap', () => {
    const onStatus = vi.fn();
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <ul>
          <NoteCard
            note={{ ...note, status: 'in_progress' }}
            categories={taxonomy.categories}
            taxonomy={taxonomy}
            today="2026-10-25"
            onOpen={vi.fn()}
            onStatus={onStatus}
            hiddenStatuses={[]}
          />
        </ul>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mark done' }));
    expect(onStatus).toHaveBeenCalledWith({ ...note, status: 'in_progress' }, 'done');
  });

  it('shows no done button on done, draft or untracked notes', () => {
    for (const status of ['done', 'draft', null] as const) {
      renderCard(vi.fn(), { ...note, status });
      expect(screen.queryByRole('button', { name: 'Mark done' })).toBeNull();
      cleanup();
    }
  });

  it('makes no link-preview request while collapsed', () => {
    renderCard();
    expect(api.linkPreview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    expect(api.linkPreview).toHaveBeenCalledWith('https://example.com/a');
  });
});

describe('NoteCard chips', () => {
  it('renders categories and tags with no literal # in the tag text', () => {
    const TAG = '44444444-4444-4444-8444-444444444444';
    const client = new QueryClient();
    const tagged = {
      categories: [
        {
          id: CAT,
          name: 'Home',
          deleted: false,
          importance: null,
          color: 'slate' as const,
          pinned: false,
          tags: [{ id: TAG, categoryId: CAT, name: 'urgent-fix', deleted: false }],
        },
      ],
    };
    render(
      <QueryClientProvider client={client}>
        <ul>
          <NoteCard
            note={{ ...note, tagIds: [TAG] }}
            categories={tagged.categories}
            taxonomy={tagged}
            today="2026-10-25"
            onOpen={vi.fn()}
            onStatus={vi.fn()}
            hiddenStatuses={[]}
          />
        </ul>
      </QueryClientProvider>,
    );
    expect(screen.getByText('Home').className).toContain('cat-pill');
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    const tag = screen.getByText('urgent-fix');
    expect(tag.className).toContain('tag-box');
    expect(tag.textContent).not.toContain('#');
  });
});

describe('NoteCard without status', () => {
  it('shows no status pill and uses the neutral slip', () => {
    renderCard(vi.fn(), { ...note, status: null });
    expect(screen.queryByRole('button', { name: /move to/ })).toBeNull();
    expect(document.querySelector('li.status-none')).not.toBeNull();
  });
});

describe('NoteCard updated date', () => {
  const expand = () => fireEvent.click(screen.getByRole('button', { name: 'Expand' }));

  it('shows Updated when updated on a later day than created', () => {
    renderCard(vi.fn(), { ...note, updatedAt: '2026-11-01T10:00:00Z' });
    expand();
    screen.getByText('Updated Nov 1, 2026');
  });

  it('shows only the created date when updated the same day', () => {
    renderCard(vi.fn(), { ...note, updatedAt: '2026-10-20T10:30:00Z' });
    expand();
    expect(screen.queryByText(/^Updated/)).toBeNull();
  });

  it('renders the Hebrew label', async () => {
    await i18n.changeLanguage('he');
    renderCard(vi.fn(), { ...note, updatedAt: '2026-11-01T10:00:00Z' });
    fireEvent.click(screen.getByRole('button', { name: 'הרחבה' }));
    screen.getByText(/^עודכן /);
  });
});

describe('NoteCard checklist', () => {
  const list: Note = { ...note, title: null, body: '- [x] milk\n- [ ] call Dan\nfree text' };
  function renderList(onToggleItem = vi.fn(), pending = false, body = list.body) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ul>
          <NoteCard
            note={{ ...list, body }}
            categories={taxonomy.categories}
            taxonomy={taxonomy}
            today="2026-10-25"
            onOpen={vi.fn()}
            onStatus={vi.fn()}
            onToggleItem={onToggleItem}
            hiddenStatuses={[]}
            statusPending={pending}
          />
        </ul>
      </QueryClientProvider>,
    );
    return onToggleItem;
  }

  it('shows progress and a heading without the prefix', () => {
    renderList();
    expect(screen.getByText('1/2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'milk' })).toBeTruthy();
  });

  it('toggles the tapped item when expanded', () => {
    const onToggle = renderList();
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'call Dan' }));
    expect(onToggle).toHaveBeenCalledWith(list, 1);
  });

  it('does not toggle when a link in an item is clicked', () => {
    const onToggle = renderList(vi.fn(), false, '- [ ] see https://a.com/x');
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    // Control: clicking the label's own text does toggle, so the harness can detect a leak.
    const label = screen.getByRole('checkbox').closest('label');
    if (!label) throw new Error('checklist item has no label');
    fireEvent.click(label);
    expect(onToggle).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('link', { name: 'https://a.com/x' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('renders the link in the expanded card', () => {
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    expect(
      screen.getAllByRole('link', { name: 'https://example.com/a' })[0]?.getAttribute('target'),
    ).toBe('_blank');
  });

  it('disables boxes while pending', () => {
    renderList(vi.fn(), true);
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    const box = screen.getByRole('checkbox', { name: 'call Dan' });
    expect(box instanceof HTMLInputElement && box.disabled).toBe(true);
  });

  it('starts the editor download on hover and focus', () => {
    vi.mocked(loadEditor).mockClear();
    renderCard();
    const open = screen.getByRole('button', { name: /Groceries/ });
    fireEvent.pointerEnter(open);
    fireEvent.focus(open);
    expect(loadEditor).toHaveBeenCalledTimes(2);
  });
});

describe('NoteCard fresh', () => {
  it('adds the highlight class only when fresh', () => {
    renderCard(vi.fn(), note, true);
    expect(document.querySelector('li.note-fresh')).not.toBeNull();
    cleanup();
    renderCard();
    expect(document.querySelector('li.note-fresh')).toBeNull();
  });
});

describe('NoteCard on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('has no expand arrow and opens the note from the title', () => {
    const onOpen = renderCard();
    expect(screen.queryByRole('button', { name: 'Expand' })).toBeNull();
    fireEvent.click(screen.getByText('Groceries'));
    expect(onOpen).toHaveBeenCalledWith(note);
    screen.getByRole('button', { name: 'Mark done' });
    screen.getByText('Home');
  });
});
