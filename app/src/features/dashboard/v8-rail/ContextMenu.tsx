// dialog-contract: exempt -- cursor-anchored non-modal context menu popover (light-dismiss, Escape closes, arrow-key navigation); modal trap and scroll lock do not apply
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import styles from './ContextMenu.module.css';

export interface ContextMenuSwatchOption {
  id: string;
  label: string;
  hex: string;
}

export interface ContextMenuIconOption {
  id: string;
  label: string;
  icon: ReactNode;
}

export type ContextMenuEntry =
  | {
      kind: 'action';
      id: string;
      label: string;
      icon?: ReactNode;
      hint?: string;
      danger?: boolean;
      disabled?: boolean;
      testId?: string;
      onSelect: () => void;
    }
  | { kind: 'separator'; id: string }
  | {
      kind: 'swatches';
      id: string;
      label: string;
      selectedId: string;
      options: readonly ContextMenuSwatchOption[];
      onSelect: (id: string) => void;
    }
  | {
      kind: 'icons';
      id: string;
      label: string;
      selectedId: string;
      options: readonly ContextMenuIconOption[];
      onSelect: (id: string) => void;
    };

export interface ContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  label: string;
  header?: string;
  entries: readonly ContextMenuEntry[];
  onClose: () => void;
  returnFocusEl?: HTMLElement | null;
  testId?: string;
}

const EDGE_MARGIN = 12;
const SCROLL_IGNORE_MS = 160;

export function clampContextMenuPoint(
  x: number,
  y: number,
  w = 248,
  h = 320,
): { left: number; top: number } {
  if (typeof window === 'undefined') return { left: x, top: y };
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const maxLeft = Math.max(EDGE_MARGIN, vw - w - EDGE_MARGIN);
  const maxTop = Math.max(EDGE_MARGIN, vh - h - EDGE_MARGIN);
  const preferredLeft = x + w + EDGE_MARGIN > vw && x - w >= EDGE_MARGIN ? x - w : x;
  const preferredTop = y + h + EDGE_MARGIN > vh && y - h >= EDGE_MARGIN ? y - h : y;
  return {
    left: Math.min(Math.max(EDGE_MARGIN, preferredLeft), maxLeft),
    top: Math.min(Math.max(EDGE_MARGIN, preferredTop), maxTop),
  };
}

type PopoverEl = HTMLDivElement & {
  showPopover?: () => void;
  hidePopover?: () => void;
};

export function ContextMenu({
  open,
  x,
  y,
  label,
  header,
  entries,
  onClose,
  returnFocusEl,
  testId = 'context-menu',
}: ContextMenuProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !popoverRef.current) return;
    const popover = popoverRef.current as PopoverEl;
    const initial = clampContextMenuPoint(x, y);
    popover.style.left = `${initial.left}px`;
    popover.style.top = `${initial.top}px`;

    if (typeof popover.showPopover === 'function') {
      try {
        popover.showPopover();
      } catch {
        /* already open */
      }
    }
    if (typeof window !== 'undefined') {
      const rect = popover.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const fit = clampContextMenuPoint(x, y, rect.width, rect.height);
        popover.style.left = `${fit.left}px`;
        popover.style.top = `${fit.top}px`;
      }
    }
    groupRef.current
      ?.querySelector<HTMLButtonElement>('button:not(:disabled)')
      ?.focus({ preventScroll: true });
  }, [open, x, y]);

  useEffect(() => {
    if (!open) return undefined;
    const popover = popoverRef.current as PopoverEl | null;
    const openedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    let closed = false;
    const closeMenu = (restore: boolean) => {
      if (closed) return;
      closed = true;
      try {
        popover?.hidePopover?.();
      } catch {
        /* ignore */
      }
      onClose();
      if (restore && returnFocusEl && document.contains(returnFocusEl)) {
        returnFocusEl.focus({ preventScroll: true });
      }
    };
    const onPointerDown = (e: PointerEvent | MouseEvent) => {
      if (popover && e.target instanceof Node && !popover.contains(e.target)) closeMenu(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
      } else if (e.key === 'Tab') {
        closeMenu(false);
      }
    };
    const onToggle = (e: Event) => {
      if ((e as Event & { newState?: string }).newState === 'closed') closeMenu(false);
    };
    const onResize = () => closeMenu(false);
    const onScroll = (e: Event) => {
      if (nowMs() - openedAt < SCROLL_IGNORE_MS) return;
      if (popover && e.target instanceof Node && popover.contains(e.target)) return;
      closeMenu(false);
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    popover?.addEventListener('toggle', onToggle);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
      popover?.removeEventListener('toggle', onToggle);
    };
  }, [onClose, open, returnFocusEl]);

  if (!open) return null;

  const handleGroupKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = Array.from(
      groupRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [],
    ).filter((btn) => !btn.disabled && btn.getAttribute('aria-disabled') !== 'true');
    if (items.length === 0) return;
    const cur = items.indexOf(document.activeElement as HTMLButtonElement);
    const nextIdx =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : cur < 0
            ? 0
            : (cur + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
    event.preventDefault();
    event.stopPropagation();
    items[nextIdx]?.focus({ preventScroll: true });
  };

  const focusSelf = (e: { currentTarget: HTMLButtonElement }) =>
    e.currentTarget.focus({ preventScroll: true });

  return (
    <div
      ref={popoverRef}
      className={styles.popover}
      data-testid={testId}
      {...({ popover: 'auto' } as Record<string, unknown>)}
    >
      <div
        ref={groupRef}
        className={styles.menuGroup}
        aria-label={label}
        role="menu"
        onKeyDown={handleGroupKeyDown}
      >
        {header ? <div className={styles.header}>{header}</div> : null}
        {entries.map((entry) => {
          if (entry.kind === 'separator') return <hr key={entry.id} className={styles.separator} />;
          if (entry.kind === 'swatches' || entry.kind === 'icons') {
            const isSwatch = entry.kind === 'swatches';
            return (
              <div key={entry.id} role="group" aria-label={entry.label}>
                <div className={styles.sectionLabel}>{entry.label}</div>
                <div className={isSwatch ? styles.swatchGrid : styles.iconGrid}>
                  {entry.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={entry.selectedId === opt.id}
                      aria-label={opt.label}
                      title={opt.label}
                      data-testid={isSwatch ? `context-swatch-${opt.id}` : `context-icon-${opt.id}`}
                      className={isSwatch ? styles.swatchBtn : styles.iconChoiceBtn}
                      style={isSwatch ? { backgroundColor: opt.hex } : undefined}
                      onPointerMove={focusSelf}
                      onClick={() => {
                        entry.onSelect(opt.id);
                        onClose();
                      }}
                    >
                      {isSwatch ? null : opt.icon}
                    </button>
                  ))}
                </div>
              </div>
            );
          }
          return (
            <button
              key={entry.id}
              type="button"
              role="menuitem"
              disabled={entry.disabled}
              data-testid={entry.testId}
              className={entry.danger ? `${styles.item} ${styles.itemDanger}` : styles.item}
              onPointerMove={(e) => !entry.disabled && focusSelf(e)}
              onClick={() => {
                if (entry.disabled) return;
                entry.onSelect();
                onClose();
              }}
            >
              {entry.icon ? (
                <span className={styles.itemIcon} aria-hidden="true">
                  {entry.icon}
                </span>
              ) : null}
              <span className={styles.itemLabel}>{entry.label}</span>
              {entry.hint ? (
                <span className={styles.hint} aria-hidden="true">
                  {entry.hint}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
