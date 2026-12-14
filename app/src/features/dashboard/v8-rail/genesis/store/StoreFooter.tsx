import { useId } from 'react';
import { Eye, Plus, Sparkles } from 'lucide-react';
import { useMlScene } from '@hooks/useMlScene';
import { customWorkspaceRailVars } from '@lib/workspaceVisualIdentity';
import v8Styles from '../../v8Rail.module.css';
import { STORE_COPY } from './storeCopy';
import styles from './storePane.module.css';

export interface StoreFooterProps {
  sentence: string;
  hasSelection: boolean;
  canUse: boolean;
  disabledReason: string | null;
  previewExpanded?: boolean;
  accentColorId?: string | null;
  onPreviewCards: () => void;
  onUse: () => void;
}

export function StoreFooter({
  sentence,
  hasSelection,
  canUse,
  disabledReason,
  previewExpanded = false,
  accentColorId,
  onPreviewCards,
  onUse,
}: StoreFooterProps) {
  const rawReasonId = useId();
  const reasonId = `store-disabled-reason-${rawReasonId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const evening = useMlScene() === 'evening';
  const accentVars = accentColorId ? customWorkspaceRailVars(accentColorId, evening) : undefined;

  return (
    <footer className={styles.footer} style={accentVars}>
      <div className={styles.footerNote} aria-live="polite">
        <Sparkles size={14} aria-hidden="true" className={styles.footerSparkle} />
        <span>{sentence}</span>
      </div>
      <div className={styles.footerActions}>
        <button
          type="button"
          className={v8Styles.btnSm}
          disabled={!hasSelection}
          aria-pressed={previewExpanded}
          onClick={onPreviewCards}
        >
          <Eye size={14} aria-hidden="true" />
          <span>{STORE_COPY.previewCards}</span>
        </button>
        <button
          type="button"
          className={`${v8Styles.btnSm} ${v8Styles.btnAccent}`}
          disabled={!hasSelection || !canUse}
          aria-describedby={disabledReason ? reasonId : undefined}
          onClick={onUse}
        >
          <Plus size={14} aria-hidden="true" />
          <span>{STORE_COPY.useThisWorkspace}</span>
        </button>
      </div>
      {disabledReason ? (
        <p id={reasonId} className={styles.footerReason}>
          {disabledReason}
        </p>
      ) : null}
    </footer>
  );
}
