import { useEffect, useState } from 'react';
import { ROUTES } from '../shell/routes';
import { checkSharedFiles } from '../share/checkSharedFiles';
import { clearShare, readShare } from '../share/shareTarget';

/** Files shared from another app, and the valid ones handed to the editor of the note created. */
export function useSharedFiles() {
  const [sharedFiles, setSharedFiles] = useState<File[]>([]);
  const [handoff, setHandoff] = useState<{ noteId: string; files: File[] } | null>(null);
  return {
    sharedFiles,
    handoff,
    removeFile: (f: File) => setSharedFiles((cur) => cur.filter((x) => x !== f)),
    /** Compose is cancelled: forget the share. */
    discard: () => {
      void clearShare();
      setSharedFiles([]);
    },
    /** The draft is ready: keep the valid shared files for its review editor. */
    handOffTo: (noteId: string) => {
      const problems = checkSharedFiles(sharedFiles);
      const files = sharedFiles.filter((_, i) => problems[i] === null);
      setHandoff(files.length > 0 ? { noteId, files } : null);
      setSharedFiles([]);
      void clearShare();
    },
    setSharedFiles,
  };
}

/**
 * A share from another app (kept across sign-in) opens the add-note editor with the shared text.
 * The stash stays until the note is created, compose is cancelled, or the user signs out.
 */
export function useShareIntake({
  pathname,
  setSharedFiles,
  setText,
  openCompose,
}: {
  pathname: string;
  setSharedFiles: (files: File[]) => void;
  setText: (update: (current: string) => string) => void;
  openCompose: () => void;
}) {
  useEffect(() => {
    let live = true;
    void readShare().then((share) => {
      if (!live || !share) return;
      if (share.files.length > 0) setSharedFiles(share.files);
      if (share.text !== undefined) setText((current) => current || (share.text ?? ''));
      if (pathname !== ROUTES.compose) openCompose();
    });
    return () => {
      live = false;
    };
    // Once per mount: the pending share is read when the screen first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
