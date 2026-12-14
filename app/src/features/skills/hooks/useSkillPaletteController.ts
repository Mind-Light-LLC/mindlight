/**
 * @module features/skills/hooks/useSkillPaletteController
 *
 * Owns the palette's open/close state and the global keyboard triggers:
 *   - cmd+k (or ctrl+k) toggles the palette from anywhere
 *   - `/` opens it, but only when the user is NOT typing in a field
 * Also exposes active-index navigation helpers (arrow keys + wrap) for the list.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

/** True when focus is in an editable field, so a bare `/` should type, not open. */
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

export type SkillPaletteController = {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  /** Active row index into the flattened visible list. */
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  /** Move the active row by a delta, wrapping within [0, count). */
  moveActive: (delta: number, count: number) => void;
  /** Reset the active row to the top (call when the query changes). */
  resetActive: () => void;
};

export function useSkillPaletteController(): SkillPaletteController {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const open = useCallback(() => {
    setActiveIndex(0);
    setIsOpen(true);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);
  const resetActive = useCallback(() => setActiveIndex(0), []);

  const moveActive = useCallback((delta: number, count: number) => {
    setActiveIndex((current) => {
      if (count <= 0) return 0;
      return (current + delta + count) % count;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isCmdK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
      if (isCmdK) {
        event.preventDefault();
        setIsOpen((current) => !current);
        if (!isOpenRef.current) setActiveIndex(0);
        return;
      }

      if (event.key === '/' && !isOpenRef.current && !isEditableTarget(event.target)) {
        event.preventDefault();
        setActiveIndex(0);
        setIsOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return { isOpen, open, close, activeIndex, setActiveIndex, moveActive, resetActive };
}
