import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import en from '../../locales/en.json';
import he from '../../locales/he.json';
import { ExportSheet } from './ExportSheet';
import { makeNote } from './noteFixture';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'clipboard');
});

const sheet = (notes = [makeNote(1), makeNote(2)]) => (
  <ExportSheet notes={notes} taxonomy={{ categories: [] }} workspaces={[]} onClose={() => {}} />
);

const setClipboard = (value: { writeText: (text: string) => Promise<void> } | undefined) =>
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
const stubClipboard = (writeText: (text: string) => Promise<void>) => setClipboard({ writeText });

const clickCopy = () =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /^(Copy text|Copied)$/ }));
  });

describe('ExportSheet', () => {
  it('shows the note count, the size and the privacy line', () => {
    render(sheet());
    screen.getByText(/^2 notes, about \d+ characters$/);
    screen.getByText('Anyone you give this text to can read these notes.');
  });

  it('copies the text, shows and announces "Copied", then reverts after 2s', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(async (_text: string) => {});
    stubClipboard(writeText);
    render(sheet());
    await clickCopy();
    expect(writeText.mock.calls[0]?.[0]).toContain('Notes: 2\n');
    screen.getByRole('button', { name: 'Copied' });
    expect(screen.getByRole('status').textContent).toBe('Copied');
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    screen.getByRole('button', { name: 'Copy text' });
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it.each([
    ['a rejected', { writeText: () => Promise.reject(new Error('denied')) }],
    ['a missing', undefined],
  ])('shows the failure notice with %s clipboard', async (_name, clipboard) => {
    setClipboard(clipboard);
    render(sheet());
    await clickCopy();
    expect(screen.getByRole('alert').textContent).toBe(
      'Copying failed. Download the file instead.',
    );
  });

  it('downloads the copied text as a dated .md file and revokes the URL', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 27, 12) });
    const writeText = vi.fn(async (_text: string) => {});
    stubClipboard(writeText);
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:notes';
    });
    const revoke = vi.fn();
    URL.revokeObjectURL = revoke;
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    render(sheet());
    await clickCopy();
    fireEvent.click(screen.getByRole('button', { name: 'Download file' }));
    vi.useRealTimers();
    expect(names).toEqual(['notes-2026-12-27.md']);
    expect(blobs[0]?.type).toBe('text/markdown;charset=utf-8');
    expect(await blobs[0]?.text()).toBe(writeText.mock.calls[0]?.[0]);
    expect(revoke).toHaveBeenCalledWith('blob:notes');
  });

  it('keeps its count and text when the notes change while open', async () => {
    const writeText = vi.fn(async (_text: string) => {});
    stubClipboard(writeText);
    const { rerender } = render(sheet());
    rerender(sheet([makeNote(3)]));
    screen.getByText(/^2 notes/);
    await clickCopy();
    expect(writeText.mock.calls[0]?.[0]).toContain('title: note 1\n');
    expect(writeText.mock.calls[0]?.[0]).not.toContain('title: note 3\n');
  });

  it('has the same export keys in Hebrew and English', () => {
    const keys = (strings: Record<string, string>) =>
      [...new Set(Object.keys(strings).map((k) => k.replace(/_(one|two|many|other)$/, '')))].sort();
    expect(keys(he.export)).toEqual(keys(en.export));
  });
});
