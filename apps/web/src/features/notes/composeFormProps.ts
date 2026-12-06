import type { ComponentProps } from 'react';
import type { ComposeForm } from './ComposeForm';
import type { useNoteCapture } from './useNoteCapture';
import type { useSharedFiles } from './useSharedFiles';

/** The add-note form's props, from the capture hook and the shared files. */
export function composeFormProps({
  capture,
  shared,
  online,
  saveFailed,
  autoRecord,
  goBack,
}: {
  capture: ReturnType<typeof useNoteCapture>;
  shared: ReturnType<typeof useSharedFiles>;
  online: boolean;
  saveFailed: boolean;
  autoRecord: boolean;
  goBack: () => void;
}): ComponentProps<typeof ComposeForm> {
  return {
    title: capture.title,
    text: capture.text,
    onTitle: capture.setTitle,
    onText: capture.setText,
    online,
    suggesting: capture.textPending,
    suggestFailed: capture.textFailed,
    voicePending: capture.voicePending,
    voiceFailed: capture.voiceFailed,
    saveFailed,
    autoRecord,
    files: shared.sharedFiles,
    onRemoveFile: shared.removeFile,
    onSuggest: capture.submitText,
    onVoice: capture.submitVoice,
    onCancel: () => {
      shared.discard();
      goBack();
    },
  };
}
