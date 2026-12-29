import { cleanup, render, screen } from '@testing-library/react';
import type { Taxonomy } from '@notes/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { NoteLabels } from './NoteLabels';

const tag = (id: string, categoryId: string, deleted = false) => ({
  id,
  categoryId,
  name: id,
  deleted,
});
const category = (id: string, tags: string[], deleted = false) => ({
  id,
  name: `cat-${id}`,
  deleted,
  importance: null,
  color: 'green' as const,
  pinned: false,
  tags: tags.map((t) => tag(t, id)),
});
const categories: Taxonomy['categories'] = [
  category('a', ['t1', 't2', 't3']),
  category('b', ['t4', 't5', 'unused'], true),
];
const note = { tagIds: ['t5', 't4', 't3', 't2', 't1'] };

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

describe('NoteLabels', () => {
  it('shows tags in taxonomy order up to the limit, then the rest as +N', () => {
    render(<NoteLabels note={note} categories={categories} tagLimit={2} />);
    expect(screen.getAllByText(/^t\d$/).map((e) => e.textContent)).toEqual(['t1', 't2']);
    expect(screen.getByText('+3').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText('3 more tags').className).toContain('sr-only');
  });

  it('reads the hidden count in Hebrew', async () => {
    await i18n.changeLanguage('he');
    render(<NoteLabels note={note} categories={categories} tagLimit={2} />);
    screen.getByText('עוד 3 תגיות');
  });

  it('shows every tag and no count without a limit', () => {
    render(<NoteLabels note={note} categories={categories} />);
    expect(screen.getAllByText(/^t\d$/)).toHaveLength(5);
    expect(screen.queryByText(/^\+/)).toBeNull();
  });

  it('names every category as tinted text and strikes a deleted one', () => {
    render(<NoteLabels note={note} categories={categories} />);
    expect(screen.getByText('cat-a').getAttribute('data-color')).toBe('green');
    expect(screen.getByText('cat-a').className).not.toContain('line-through');
    expect(screen.getByText('cat-b').className).toContain('line-through');
  });

  it('renders nothing without categories', () => {
    const { container } = render(<NoteLabels note={note} categories={[]} />);
    expect(container.innerHTML).toBe('');
  });
});
