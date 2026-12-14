/**
 * Keyboard handlers for the Use Cases dropdown in NavContent.
 *
 * Spec-scoped: this hook wires arrow keys, Enter, and Escape on the
 * dropdown trigger and its child links. Only the Use Cases dropdown
 * adopts this in v0.1; Product, Resources, and Trust are not retrofitted.
 *
 * The hook is intentionally tiny so NavContent stays under its existing
 * line budget. It returns four event handlers the caller wires onto the
 * trigger button and each child Link.
 */
import { useCallback } from 'react';

interface UseDropdownKeyboardArgs {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  containerRef: { current: HTMLDivElement | null };
}

interface DropdownKeyboardHandlers {
  /** Handler for the dropdown trigger button. */
  onTriggerKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  /** Handler for child links inside the open popover. */
  onChildKeyDown: (event: React.KeyboardEvent<HTMLAnchorElement>) => void;
}

export const useDropdownKeyboard = ({
  isOpen,
  setOpen,
  containerRef,
}: UseDropdownKeyboardArgs): DropdownKeyboardHandlers => {
  const focusFirstChild = useCallback(() => {
    const root = containerRef.current;
    if (!root) return;
    const first = root.querySelector<HTMLAnchorElement>('a[role="menuitem"]');
    if (first) first.focus();
  }, [containerRef]);

  const focusSiblingChild = useCallback(
    (current: HTMLAnchorElement, direction: 1 | -1): void => {
      const root = containerRef.current;
      if (!root) return;
      const items = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[role="menuitem"]'));
      if (items.length === 0) return;
      const idx = items.indexOf(current);
      if (idx === -1) return;
      const next = items[(idx + direction + items.length) % items.length];
      next?.focus();
    },
    [containerRef],
  );

  const focusTrigger = useCallback(() => {
    const root = containerRef.current;
    if (!root) return;
    const trigger = root.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
    if (trigger) trigger.focus();
  }, [containerRef]);

  const onTriggerKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setOpen(true);
        window.setTimeout(focusFirstChild, 0);
      } else if (event.key === 'Escape' && isOpen) {
        event.preventDefault();
        setOpen(false);
      }
    },
    [isOpen, setOpen, focusFirstChild],
  );

  const onChildKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLAnchorElement>) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        focusSiblingChild(event.currentTarget, 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        focusSiblingChild(event.currentTarget, -1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        focusTrigger();
      }
    },
    [setOpen, focusSiblingChild, focusTrigger],
  );

  return { onTriggerKeyDown, onChildKeyDown };
};
