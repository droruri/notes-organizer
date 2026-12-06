import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { EditorActions } from './EditorActions';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

describe('EditorActions', () => {
  it('disables Submit when it cannot submit, and cancels', () => {
    const onCancel = vi.fn();
    render(<EditorActions busy={false} canSubmit={false} onCancel={onCancel} />);
    expect((screen.getByText(i18n.t('notes.submit')) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText(i18n.t('notes.cancel')));
    expect(onCancel).toHaveBeenCalled();
  });
});
