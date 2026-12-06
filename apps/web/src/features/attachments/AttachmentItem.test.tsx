import type { Attachment } from '@notes/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../../lib/i18n';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { AttachmentItem } from './AttachmentItem';

afterEach(cleanup);

const file: Attachment = {
  id: 'f1',
  name: 'plan.pdf',
  mime: 'application/pdf',
  size: 10,
} as Attachment;

function show(props: Partial<Parameters<typeof AttachmentItem>[0]> = {}) {
  const handlers = { onDownload: vi.fn(), onRemove: vi.fn(), onBlurRemove: vi.fn() };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ul>
        <AttachmentItem noteId="n1" a={file} editable confirming={false} {...handlers} {...props} />
      </ul>
    </QueryClientProvider>,
  );
  return handlers;
}

describe('AttachmentItem', () => {
  it('has no remove button when not editable', () => {
    show({ editable: false });
    // only the open/download control remains
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('calls onRemove and onBlurRemove from the remove button', () => {
    const h = show();
    const buttons = screen.getAllByRole('button');
    const remove = buttons.at(-1);
    if (!remove) throw new Error('no remove button');
    fireEvent.click(remove);
    fireEvent.blur(remove);
    expect(h.onRemove).toHaveBeenCalledOnce();
    expect(h.onBlurRemove).toHaveBeenCalledOnce();
  });
});
