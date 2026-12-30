import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_NOTE_FORM } from '@notes/shared';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { api } from '../../lib/api';
import { i18n } from '../../lib/i18n';
import { NoteFormSettings } from './NoteFormSettings';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('NoteFormSettings (app settings sheet)', () => {
  it('saves field settings and quick actions in one call', async () => {
    vi.spyOn(api, 'settings').mockResolvedValue({
      noteSort: 'urgency',
      noteForm: DEFAULT_NOTE_FORM,
      quickActions: ['record'],
    });
    const saved = {
      noteSort: 'urgency' as const,
      noteForm: { ...DEFAULT_NOTE_FORM, hiddenFields: ['urgency' as const] },
      quickActions: ['workspaces' as const, 'record' as const],
    };
    const save = vi.spyOn(api, 'saveSettings').mockResolvedValue(saved);
    const onClose = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NoteFormSettings onClose={onClose} />
      </QueryClientProvider>,
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('switch', { name: /Text/ })).toBeNull();
    const record = await within(dialog).findByRole<HTMLInputElement>('switch', {
      name: 'Show Record',
    });
    await waitFor(() => expect(record.checked).toBe(true));
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Show Urgency' }));
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Show Workspaces' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith({
      noteForm: { ...DEFAULT_NOTE_FORM, hiddenFields: ['urgency'] },
      quickActions: ['workspaces', 'record'],
    });
  });

  it('sends hidden statuses when In progress is switched off', async () => {
    vi.spyOn(api, 'settings').mockResolvedValue({
      noteSort: 'urgency',
      noteForm: DEFAULT_NOTE_FORM,
      quickActions: ['record'],
    });
    const save = vi.spyOn(api, 'saveSettings').mockResolvedValue({
      noteSort: 'urgency',
      noteForm: DEFAULT_NOTE_FORM,
      quickActions: ['record'],
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NoteFormSettings onClose={vi.fn()} />
      </QueryClientProvider>,
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Statuses')).toBeTruthy();
    const sw = within(dialog).getByRole<HTMLInputElement>('switch', { name: 'Show In progress' });
    expect(sw.checked).toBe(true);
    fireEvent.click(sw);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0]?.[0].noteForm?.status).toEqual({ hiddenValues: ['in_progress'] });
  });

  it('disables the last offered value chip', async () => {
    vi.spyOn(api, 'settings').mockResolvedValue({
      noteSort: 'urgency',
      noteForm: {
        ...DEFAULT_NOTE_FORM,
        importance: { display: 'dropdown', hiddenValues: ['not_important'] },
      },
      quickActions: ['record'],
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NoteFormSettings onClose={() => undefined} />
      </QueryClientProvider>,
    );
    const dialog = await screen.findByRole('dialog');
    await waitFor(() =>
      expect(
        within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Important' }).disabled,
      ).toBe(true),
    );
  });

  const stored = {
    noteSort: 'urgency' as const,
    noteForm: DEFAULT_NOTE_FORM,
    quickActions: ['record' as const],
  };
  const renderSheet = async () => {
    vi.spyOn(api, 'settings').mockResolvedValue(stored);
    const save = vi.spyOn(api, 'saveSettings').mockResolvedValue(stored);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NoteFormSettings onClose={vi.fn()} />
      </QueryClientProvider>,
    );
    const dialog = await screen.findByRole('dialog');
    await waitFor(() =>
      expect(
        within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Save settings' }).disabled,
      ).toBe(false),
    );
    return { dialog, save };
  };

  it('hides the display and values controls of a field switched off, and marks it Hidden', async () => {
    const { dialog } = await renderSheet();
    expect(within(dialog).getAllByRole('radiogroup', { name: 'Show as' })).toHaveLength(2);
    expect(within(dialog).queryByText('Hidden')).toBeNull();
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Show Importance' }));
    expect(within(dialog).getAllByRole('radiogroup', { name: 'Show as' })).toHaveLength(1);
    expect(within(dialog).queryByRole('button', { name: 'Not important' })).toBeNull();
    expect(within(dialog).getAllByText('Hidden')).toHaveLength(1);
    expect(within(dialog).getByText('Always shown')).toBeTruthy();
  });

  it('saves the display mode per field', async () => {
    const { dialog, save } = await renderSheet();
    const urgency = within(dialog).getAllByRole('radiogroup', { name: 'Show as' })[1];
    if (!urgency) throw new Error('no urgency display group');
    fireEvent.click(within(urgency).getByRole('radio', { name: 'Buttons' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const form = save.mock.calls[0]?.[0].noteForm;
    expect(form?.urgency.display).toBe('buttons');
    expect(form?.importance.display).toBe(DEFAULT_NOTE_FORM.importance.display);
  });

  it('saves hidden values in canonical order and re-offers a value on a second click', async () => {
    const { dialog, save } = await renderSheet();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Urgent' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Not critical' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Urgent' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0]?.[0].noteForm?.urgency.hiddenValues).toEqual(['not_critical']);
    expect(save.mock.calls[0]?.[0].noteForm?.importance.hiddenValues).toEqual([]);
  });

  it('saves quick actions switched off and keeps Save disabled until settings load', async () => {
    vi.spyOn(api, 'settings').mockReturnValue(new Promise(() => undefined));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NoteFormSettings onClose={vi.fn()} />
      </QueryClientProvider>,
    );
    const pending = await screen.findByRole('dialog');
    expect(
      within(pending).getByRole<HTMLButtonElement>('button', { name: 'Save settings' }).disabled,
    ).toBe(true);
    cleanup();
    vi.restoreAllMocks();
    const { dialog, save } = await renderSheet();
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Show Record' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0]?.[0].quickActions).toEqual([]);
  });

  it('groups the settings under labelled sections', async () => {
    vi.spyOn(api, 'settings').mockResolvedValue({
      noteSort: 'urgency',
      noteForm: DEFAULT_NOTE_FORM,
      quickActions: ['record'],
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NoteFormSettings onClose={vi.fn()} />
      </QueryClientProvider>,
    );
    const dialog = await screen.findByRole('dialog');
    for (const name of ['Form fields', 'Statuses', 'Home screen buttons (mobile)', 'Reminders']) {
      expect(within(dialog).getByRole('region', { name })).toBeTruthy();
    }
  });
});
