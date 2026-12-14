import { CheckCircle2 } from 'lucide-react';
import { GlassButton } from '@components/ui/glass';
import type { WorkspacePageCommitted } from '@api/domains/workspaceAgency';
import type { PreviewCardRow } from './workspacePreviewModel';
import styles from './philWorkspacePreview.module.css';

/**
 * What one Create made (thread 8), read only from the server's answer: the page,
 * the cards it added, and the cards it could not show. Open asks the rail to
 * pick up the new page and go to it. Nothing here claims more than the server
 * returned.
 */
export interface WorkspacePreviewReceiptProps {
  committed: WorkspacePageCommitted;
  /** The ready cards the person sent, in order, to name what a new page got. */
  sentCards: PreviewCardRow[];
  onOpen: () => void;
}

export function createdSummary(committed: WorkspacePageCommitted): string {
  const added = committed.placedCardKeys.length + committed.viewInstallIds.length;
  const cards = `${added} ${added === 1 ? 'card' : 'cards'}`;
  if (committed.alreadyExists) {
    return added > 0
      ? `${committed.title} already existed, so Phil added the ${cards} it was missing.`
      : `${committed.title} already existed with these cards. Nothing new was added.`;
  }
  return `Created ${committed.title} with ${cards}.`;
}

export function WorkspacePreviewReceipt({
  committed,
  sentCards,
  onOpen,
}: WorkspacePreviewReceiptProps) {
  const made = committed.alreadyExists ? [] : sentCards.filter((c) => c.ready);
  return (
    <div className={styles.receipt} data-testid="workspace-preview-receipt">
      <p className={styles.receiptLine}>
        <CheckCircle2 size={16} aria-hidden />
        <span>{createdSummary(committed)}</span>
      </p>
      {made.length > 0 ? (
        <ul className={styles.madeList} aria-label="Cards on the new page">
          {made.map((c) => (
            <li key={c.key}>{c.title}</li>
          ))}
        </ul>
      ) : null}
      {committed.cannotShow.length > 0 ? (
        <p className={styles.note}>Not created yet: {committed.cannotShow.join(', ')}.</p>
      ) : null}
      <div className={styles.controls}>
        <GlassButton
          type="button"
          size="md"
          tone="clear"
          onClick={onOpen}
          data-testid="workspace-preview-open"
        >
          Open {committed.title}
        </GlassButton>
      </div>
    </div>
  );
}
