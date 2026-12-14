import React from 'react';
import { FileUp, PlugZap, UserCheck } from 'lucide-react';
import styles from './philSimpleLiquidGlassBar.module.css';

export interface PhilComposerPlusPopoverProps {
  onClose: () => void;
  onUploadFile: () => void;
  onConnectTool: () => void;
  onRouteForApproval: () => void;
}

/**
 * Three-row Apple Liquid Glass action popover anchored to the `[ + ]` button in
 * `PhilSimpleLiquidGlassBar`. Keeps attachments, connector Vault onboarding, and
 * human approval routing one calm tap away without cluttering the idle composer.
 */
export function PhilComposerPlusPopover({
  onClose,
  onUploadFile,
  onConnectTool,
  onRouteForApproval,
}: PhilComposerPlusPopoverProps) {
  const menuRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (menuRef.current && target && !menuRef.current.parentElement?.contains(target)) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Composer actions"
      data-testid="phil-composer-plus-popover"
      className={styles.popover}
    >
      <button
        type="button"
        role="menuitem"
        className={styles.popoverItem}
        onClick={() => {
          onClose();
          onUploadFile();
        }}
      >
        <span className={styles.popoverIcon} aria-hidden>
          <FileUp size={16} />
        </span>
        <span className={styles.popoverCopy}>
          <span className={styles.popoverTitle}>Upload file or CSV</span>
          <span className={styles.popoverHint}>Attach a PDF, donor CSV, or receipt</span>
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        className={styles.popoverItem}
        onClick={() => {
          onClose();
          onConnectTool();
        }}
      >
        <span className={styles.popoverIcon} aria-hidden>
          <PlugZap size={16} />
        </span>
        <span className={styles.popoverCopy}>
          <span className={styles.popoverTitle}>Connect a tool</span>
          <span className={styles.popoverHint}>Submittable, QuickBooks, Plaid, Givebutter</span>
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        className={styles.popoverItem}
        onClick={() => {
          onClose();
          onRouteForApproval();
        }}
      >
        <span className={styles.popoverIcon} aria-hidden>
          <UserCheck size={16} />
        </span>
        <span className={styles.popoverCopy}>
          <span className={styles.popoverTitle}>Route for approval</span>
          <span className={styles.popoverHint}>Choose who reviews before execution</span>
        </span>
      </button>
    </div>
  );
}
