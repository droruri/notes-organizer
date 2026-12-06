import { ATTACHMENT_MIMES, MAX_ATTACHMENTS_PER_NOTE, MAX_ATTACHMENT_BYTES } from '@notes/shared';

export type SharedFileProblem = 'unsupported' | 'tooLarge' | 'overCount';

/** The client-side check; the server still enforces the same limits. `null` = will be uploaded. */
export function checkSharedFiles(files: readonly File[]): (SharedFileProblem | null)[] {
  let accepted = 0;
  return files.map((f) => {
    if (!(ATTACHMENT_MIMES as readonly string[]).includes(f.type)) return 'unsupported';
    if (f.size > MAX_ATTACHMENT_BYTES) return 'tooLarge';
    if (accepted >= MAX_ATTACHMENTS_PER_NOTE) return 'overCount';
    accepted += 1;
    return null;
  });
}
