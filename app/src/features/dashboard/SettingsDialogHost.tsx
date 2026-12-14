import { Suspense, useEffect, useState } from 'react';
import { LazySettingsDialog } from '@config/workspaceRegistry';
import type { SettingsDialogState } from '@hooks/useSettingsDialogRoute';

/**
 * Mounts the Settings pop-up for the whole workspace.
 *
 * Nothing loads until Settings is first opened: the dialog's chunk carries
 * every Settings panel, and most visits never open it. Once loaded it stays
 * mounted, so closing animates out and focus goes back to whatever opened it
 * (the rail button, the account menu) through the Modal's own restore.
 */
export function SettingsDialogHost({ open, panel, seq, close }: SettingsDialogState) {
  const [loaded, setLoaded] = useState(open);
  useEffect(() => {
    if (open) setLoaded(true);
  }, [open]);

  if (!open && !loaded) return null;
  return (
    <Suspense fallback={null}>
      <LazySettingsDialog isOpen={open} onClose={close} panel={panel} requestKey={seq} />
    </Suspense>
  );
}
