import { MAX_ATTACHMENTS_PER_NOTE, MAX_ATTACHMENT_BYTES } from '@notes/shared';
import { describe, expect, it } from 'vite-plus/test';
import { checkSharedFiles } from './checkSharedFiles';

const png = (name = 'a.png') => new File(['x'], name, { type: 'image/png' });

describe('checkSharedFiles', () => {
  it('accepts a supported file within the limits', () => {
    expect(checkSharedFiles([png()])).toEqual([null]);
  });

  it('flags an unsupported type', () => {
    expect(
      checkSharedFiles([new File(['x'], 'a.exe', { type: 'application/x-msdownload' })]),
    ).toEqual(['unsupported']);
  });

  it('flags a file over the size limit', () => {
    const big = png('big.png');
    Object.defineProperty(big, 'size', { value: MAX_ATTACHMENT_BYTES + 1 });
    expect(checkSharedFiles([big])).toEqual(['tooLarge']);
  });

  it('reports unsupported before too-large when both apply', () => {
    const big = new File(['x'], 'a.exe', { type: 'application/x-msdownload' });
    Object.defineProperty(big, 'size', { value: MAX_ATTACHMENT_BYTES + 1 });
    expect(checkSharedFiles([big])).toEqual(['unsupported']);
  });

  it('flags only the files past the per-note count, keeping the earlier ones', () => {
    const files = Array.from({ length: MAX_ATTACHMENTS_PER_NOTE + 2 }, (_, i) => png(`${i}.png`));
    const result = checkSharedFiles(files);
    expect(result.slice(0, MAX_ATTACHMENTS_PER_NOTE).every((p) => p === null)).toBe(true);
    expect(result.slice(MAX_ATTACHMENTS_PER_NOTE)).toEqual(['overCount', 'overCount']);
  });

  it('does not count rejected files toward the count', () => {
    const bad = new File(['x'], 'a.exe', { type: 'application/x-msdownload' });
    expect(checkSharedFiles([bad, png()])).toEqual(['unsupported', null]);
  });
});
