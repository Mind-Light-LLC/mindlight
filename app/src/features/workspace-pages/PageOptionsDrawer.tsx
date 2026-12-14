// dialog-contract: exempt -- delegates dialog contract to WorkspaceDrawerShell
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { WorkspaceDrawerShell } from '@components/ui/stencils';
import type { PageActionResult, PageActions, SavedWorkspacePage } from './pageTypes';
import styles from './pageOptions.module.css';

interface PageOptionsDrawerProps {
  open: boolean;
  mode: 'create' | 'manage';
  page: SavedWorkspacePage | null;
  accent: string;
  actions: PageActions;
  onClose: () => void;
  onStartCreate: () => void;
}

export function PageOptionsDrawer({
  open,
  mode,
  page,
  accent,
  actions,
  onClose,
  onStartCreate,
}: PageOptionsDrawerProps) {
  const [title, setTitle] = useState(page?.title ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(mode === 'create' ? '' : (page?.title ?? ''));
    setError(null);
    setConfirmArchive(false);
  }, [open, mode, page?.id, page?.title]);

  async function finish(action: () => Promise<PageActionResult>) {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      if (result.ok) onClose();
      else if ('error' in result) setError(result.error);
    } catch {
      setError('We could not confirm the page change. Refresh before retrying.');
    } finally {
      setBusy(false);
    }
  }

  function submitTitle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = title.trim();
    if (value.length < 1 || value.length > 80) {
      setError('Use a page name of 1 to 80 characters.');
      return;
    }
    if (mode === 'create') {
      void finish(() => actions.create(value));
    } else if (page) {
      const pageId = page.id;
      void finish(() => actions.rename(pageId, value));
    }
  }

  return (
    <WorkspaceDrawerShell
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={mode === 'create' ? 'New page' : 'Page options'}
      subtitle={mode === 'create' ? 'Give one workflow its own working page.' : page?.title}
      eyebrow="Workspace pages"
      accent={accent}
      width="440px"
    >
      {mode === 'create' || page ? (
        <form onSubmit={submitTitle} className={styles.pageForm}>
          <label htmlFor="workspace-page-title" className={styles.formLabel}>
            Page name
          </label>
          <input
            id="workspace-page-title"
            type="text"
            value={title}
            maxLength={80}
            required
            disabled={busy}
            onChange={(event) => setTitle(event.target.value)}
            className={styles.textInput}
            placeholder="For example, Grant reporting"
          />
          <button type="submit" className={styles.primaryButton} disabled={busy}>
            {mode === 'create' ? 'Create page' : 'Save name'}
          </button>
        </form>
      ) : (
        <div className={styles.optionGroup}>
          <p className={styles.optionCopy}>Overview holds the current workspace view.</p>
          <button type="button" className={styles.primaryButton} onClick={onStartCreate}>
            Create a page
          </button>
        </div>
      )}

      {mode === 'manage' && page ? (
        <>
          <div className={styles.optionGroup}>
            <h3 className={styles.optionTitle}>Keep this page handy</h3>
            <p className={styles.optionCopy}>
              Pinned pages appear first in this workspace&apos;s page tabs.
            </p>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={busy}
              onClick={() => void finish(() => actions.pin(page.id, !page.pinned))}
            >
              {page.pinned ? 'Unpin page' : 'Pin page'}
            </button>
          </div>
          <div className={styles.optionGroup}>
            <h3 className={styles.optionTitle}>Archive page</h3>
            {confirmArchive ? (
              <>
                <p className={styles.optionCopy}>
                  Widgets on this page stop running. The organization&apos;s records and past task
                  runs remain in its record.
                </p>
                <div className={styles.optionRow}>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    disabled={busy}
                    onClick={() => setConfirmArchive(false)}
                  >
                    Keep page
                  </button>
                  <button
                    type="button"
                    className={styles.dangerButton}
                    disabled={busy}
                    onClick={() => void finish(() => actions.archive(page.id))}
                  >
                    Confirm archive
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                className={styles.dangerButton}
                disabled={busy}
                onClick={() => setConfirmArchive(true)}
              >
                Archive page
              </button>
            )}
          </div>
        </>
      ) : null}
      {error ? (
        <p role="alert" className={styles.formError}>
          {error}
        </p>
      ) : null}
    </WorkspaceDrawerShell>
  );
}
