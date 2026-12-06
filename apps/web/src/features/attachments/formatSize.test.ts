import { describe, expect, it } from 'vite-plus/test';
import { formatSize } from './formatSize';

describe('formatSize', () => {
  it('shows small sizes in KB, never below 1 KB', () => {
    expect(formatSize(0)).toBe('1 KB');
    expect(formatSize(2048)).toBe('2 KB');
  });

  it('shows sizes of 1 MB and up in MB with one decimal', () => {
    expect(formatSize(1024 * 1024)).toBe('1.0 MB');
    expect(formatSize(1.5 * 1024 * 1024)).toBe('1.5 MB');
  });
});
