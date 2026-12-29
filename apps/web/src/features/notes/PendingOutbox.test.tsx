import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import type { OutboxEntry } from '../offline/outbox';
import { PendingOutbox } from './PendingOutbox';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

const entry = (clientId: string, body: string): OutboxEntry => ({
  clientId,
  body,
  createdAt: '2026-01-01T00:00:00Z',
  hasAudio: false,
});

describe('PendingOutbox', () => {
  it('lists the waiting notes under a count, with a voice-note label for empty bodies', () => {
    render(<PendingOutbox entries={[entry('a', 'Buy milk'), entry('b', '')]} onDelete={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Waiting to be sent (2)' })).toBeTruthy();
    expect(screen.getByText('Buy milk')).toBeTruthy();
    expect(screen.getByText('Voice note')).toBeTruthy();
  });
});
