import React, { useEffect, useId, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { WorkspaceMark } from '@components/ui/WorkspaceMark';
import { SettingsCtaButton } from '../components/settingsUi/SettingsCtaButton';
import { STORE_SHARING_COPY } from './storeSharingCopy';
import type { ShareableWorkspace } from './storeSharingTypes';
import styles from './storeSharing.module.css';

export interface ShareWorkspaceMenuProps {
  options: readonly ShareableWorkspace[];
  disabled: boolean;
  disabledReason: string | null;
  onPick: (workspaceId: string) => void;
}

export const ShareWorkspaceMenu: React.FC<ShareWorkspaceMenuProps> = ({
  options,
  disabled,
  disabledReason,
  onPick,
}) => {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        wrapRef.current?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (disabled && open) {
      setOpen(false);
    }
  }, [disabled, open]);

  const handleTriggerClick = () => {
    if (disabled) return;
    setOpen((prev) => !prev);
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (options.length === 0) return;
    const activeIndex = itemRefs.current.findIndex((el) => el === document.activeElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = activeIndex < 0 ? 0 : (activeIndex + 1) % options.length;
      itemRefs.current[next]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const next = activeIndex <= 0 ? options.length - 1 : activeIndex - 1;
      itemRefs.current[next]?.focus();
    }
  };

  return (
    <div ref={wrapRef} className={styles.menuWrap}>
      <SettingsCtaButton
        variant="secondary"
        size="compact"
        icon={<Plus size={14} aria-hidden />}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-disabled={disabled || undefined}
        title={disabled && disabledReason ? disabledReason : undefined}
        className={styles.focusable}
        style={{
          padding: '6px 12px',
          fontSize: '12.8px',
          opacity: disabled ? 0.55 : 1,
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
        onClick={handleTriggerClick}
      >
        {STORE_SHARING_COPY.shareButton}
      </SettingsCtaButton>

      {disabled && disabledReason ? <p className={styles.privateHint}>{disabledReason}</p> : null}

      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={STORE_SHARING_COPY.shareMenuLabel}
          className={styles.menuList}
          onKeyDown={handleMenuKeyDown}
        >
          {options.length === 0 ? (
            <div className={styles.menuEmpty}>{STORE_SHARING_COPY.shareMenuEmpty}</div>
          ) : (
            options.map((option, index) => (
              <button
                key={option.id}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                role="menuitem"
                className={styles.menuItem}
                onClick={() => {
                  setOpen(false);
                  onPick(option.id);
                }}
              >
                <WorkspaceMark iconId={option.iconId} colorId={option.colorId} size={24} />
                <span>{option.name}</span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
};
