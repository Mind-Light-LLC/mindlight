/**
 * Keyboard behaviour for the shared dropdown.
 *
 * WHY THIS EXISTS. The control was a `<button>` that opened a `<div>` of
 * `<button>`s. It had no roles, no `aria-expanded`, and no key handling, so the
 * only way to change any of the 62 dropdowns in the product was to point at one
 * and click. Tabbing into a closed select and pressing Enter submitted the
 * surrounding form instead of opening it.
 *
 * Follows the WAI-ARIA combobox/listbox pattern: the trigger owns focus the whole
 * time and `aria-activedescendant` names the highlighted row, so the highlight
 * moves without focus ever leaving the trigger. That is what makes Escape able to
 * restore the previous state reliably, and it is why the options are not
 * separately tabbable.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CustomSelectOption } from './types';

/** Typeahead buffer lifetime. Long enough to type a word, short enough to reset. */
const TYPEAHEAD_RESET_MS = 600;

interface UseSelectKeyboardArgs {
  options: CustomSelectOption[];
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  selectedIndex: number;
  onSelect: (option: CustomSelectOption) => void;
}

/** First selectable index from either end. -1 when every row is disabled. */
function edge(options: CustomSelectOption[], side: 'first' | 'last'): number {
  const from = side === 'first' ? 0 : options.length - 1;
  const direction = side === 'first' ? 1 : -1;
  for (let i = from; i >= 0 && i < options.length; i += direction) {
    if (!options[i]?.disabled) return i;
  }
  return -1;
}

/** Next selectable index in `direction`, skipping disabled rows and wrapping once. */
function step(options: CustomSelectOption[], from: number, direction: 1 | -1): number {
  const count = options.length;
  if (count === 0) return -1;
  // Nothing highlighted yet (empty or all-disabled list, or a fresh open that
  // could not land on a value): enter from the end the key is travelling toward.
  if (from < 0) return edge(options, direction === 1 ? 'first' : 'last');
  for (let i = 1; i <= count; i += 1) {
    const next = (((from + direction * i) % count) + count) % count;
    if (!options[next]?.disabled) return next;
  }
  return from;
}

export function useSelectKeyboard({
  options,
  isOpen,
  setIsOpen,
  selectedIndex,
  onSelect,
}: UseSelectKeyboardArgs) {
  const [highlighted, setHighlighted] = useState(-1);
  const typeahead = useRef({ buffer: '', at: 0 });

  /**
   * Read through a ref, NOT through the effect's dep list.
   *
   * Almost every caller passes `options={[...]}` as an inline literal, so the
   * array is a new identity on every render. Depending on it here would re-run
   * the initializer on every render while the menu is open, snapping the
   * highlight back to the selected row between one arrow key and the next, and
   * the keyboard would look like it did nothing at all.
   */
  const latest = useRef({ selectedIndex, options });
  latest.current = { selectedIndex, options };

  // Fires only when the menu actually opens or closes. Opening lands the
  // highlight on the current value, so the first ArrowDown moves one PAST what
  // is selected rather than jumping to the top of the list.
  useEffect(() => {
    if (!isOpen) {
      setHighlighted(-1);
      return;
    }
    const { selectedIndex: index, options: rows } = latest.current;
    setHighlighted(index >= 0 ? index : edge(rows, 'first'));
  }, [isOpen]);

  const matchTypeahead = useCallback(
    (char: string, now: number) => {
      const fresh = now - typeahead.current.at > TYPEAHEAD_RESET_MS;
      const buffer = (fresh ? '' : typeahead.current.buffer) + char.toLowerCase();
      typeahead.current = { buffer, at: now };
      const hit = options.findIndex(
        (option) =>
          !option.disabled &&
          typeof option.label === 'string' &&
          option.label.toLowerCase().startsWith(buffer),
      );
      if (hit >= 0) setHighlighted(hit);
    },
    [options],
  );

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      const { key } = event;

      if (!isOpen) {
        // Space is deliberately included: a closed custom combobox that ignores
        // it feels broken next to a native <select>, which opens on Space.
        if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') {
          event.preventDefault();
          setIsOpen(true);
        }
        return;
      }

      switch (key) {
        case 'Escape':
          event.preventDefault();
          // stopPropagation, because a select inside a modal must not close the
          // modal on the same Escape that closes the select.
          event.stopPropagation();
          setIsOpen(false);
          return;
        case 'Tab':
          // Tab commits nothing and moves on, matching a native select.
          setIsOpen(false);
          return;
        case 'ArrowDown':
          event.preventDefault();
          setHighlighted((current) => step(options, current, 1));
          return;
        case 'ArrowUp':
          event.preventDefault();
          setHighlighted((current) => step(options, current, -1));
          return;
        case 'Home':
          event.preventDefault();
          setHighlighted(edge(options, 'first'));
          return;
        case 'End':
          event.preventDefault();
          setHighlighted(edge(options, 'last'));
          return;
        case 'Enter':
        case ' ': {
          event.preventDefault();
          const option = options[highlighted];
          if (option && !option.disabled) onSelect(option);
          return;
        }
        default:
          if (key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
            // Not preventDefault'd: a single printable key has no default here,
            // and swallowing it would break IME composition.
            matchTypeahead(key, event.timeStamp);
          }
      }
    },
    [isOpen, options, highlighted, onSelect, setIsOpen, matchTypeahead],
  );

  return { highlighted, setHighlighted, onKeyDown };
}
