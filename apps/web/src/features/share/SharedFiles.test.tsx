import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { i18n } from '../../lib/i18n';
import { ComposeForm } from '../notes/ComposeForm';
import { SharedFiles } from './SharedFiles';

beforeEach(async () => {
  await i18n.changeLanguage('en');
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

const png = new File(['x'], 'a.png', { type: 'image/png' });
const pdf = new File(['x'], 'b.pdf', { type: 'application/pdf' });
const exe = new File(['x'], 'c.exe', { type: 'application/x-msdownload' });
const huge = new File(['x'], 'big.pdf', { type: 'application/pdf' });
Object.defineProperty(huge, 'size', { value: 11 * 1024 * 1024 });

describe('SharedFiles', () => {
  it('shows a tile per file, a thumbnail for images, and flags invalid ones', async () => {
    render(<SharedFiles files={[png, pdf, exe, huge]} onRemove={() => {}} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    // The thumbnail's object URL is created in an effect, so it appears after the first render.
    await waitFor(() => expect(document.querySelector('img')).toBeTruthy());
    expect(screen.getByText('Unsupported file type')).toBeTruthy();
    expect(screen.getByText('Larger than 10MB')).toBeTruthy();
    expect(screen.getByText('2 files will be saved with the note')).toBeTruthy();
  });

  it('remove reports the file', () => {
    const onRemove = vi.fn();
    render(<SharedFiles files={[png]} onRemove={onRemove} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove a.png' }));
    expect(onRemove).toHaveBeenCalledWith(png);
  });
});

describe('ComposeForm with shared files', () => {
  const form = (online: boolean, files: File[]) => (
    <ComposeForm
      title=""
      text="hi"
      onTitle={() => {}}
      onText={() => {}}
      online={online}
      suggesting={false}
      suggestFailed={false}
      voicePending={false}
      voiceFailed={false}
      saveFailed={false}
      autoRecord={false}
      files={files}
      onRemoveFile={() => {}}
      onSuggest={() => {}}
      onVoice={() => {}}
      onCancel={() => {}}
    />
  );
  it('disables save offline with valid files, and says why', () => {
    render(form(false, [png]));
    expect(screen.getByText('Saving files needs a connection.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /suggest|Suggest/ }).hasAttribute('disabled')).toBe(
      true,
    );
  });
  it('still allows a text-only share offline', () => {
    render(form(false, []));
    expect(screen.queryByText('Saving files needs a connection.')).toBeNull();
    expect(screen.getByRole('button', { name: /suggest|Suggest/ }).hasAttribute('disabled')).toBe(
      false,
    );
  });
});
