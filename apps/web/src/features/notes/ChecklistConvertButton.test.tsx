import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { ChecklistConvertButton } from './ChecklistConvertButton';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

describe('ChecklistConvertButton', () => {
  it('shows the count, or Undo', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <ChecklistConvertButton undo={false} count={3} onClick={onClick} />,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalled();
    expect(screen.getByRole('button').textContent).toContain('3');
    rerender(<ChecklistConvertButton undo count={3} onClick={onClick} />);
    expect(screen.getByRole('button').textContent).toBe(i18n.t('notes.checklist.undo'));
  });
});
