import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../../lib/i18n';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { PendingRow } from './PendingRow';

afterEach(cleanup);

describe('PendingRow', () => {
  it('shows a spinner and no retry while uploading', () => {
    render(<PendingRow name="a.pdf" error={null} onRetry={vi.fn()} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('a.pdf')).toBeTruthy();
  });

  it('shows the error and calls onRetry from the retry button', () => {
    const onRetry = vi.fn();
    render(<PendingRow name="a.pdf" error="boom" onRetry={onRetry} />);
    expect(screen.getByRole('alert').textContent).toBe('boom');
    fireEvent.click(screen.getByRole('button'));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
