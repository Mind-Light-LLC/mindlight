import { useLayoutEffect, useState, type RefObject } from 'react';

/** ~one line of text at 0.92rem / 1.4 line-height + vertical padding */
const MULTI_LINE_THRESHOLD_PX = 44;

/**
 * Grows the textarea with content (no inner scrollbar). Keeps overflow hidden so only the outer composer grows.
 */
export function usePhilComposerTextareaAutosize(
  textareaRef: RefObject<HTMLTextAreaElement | null>,
  value: string,
  attachmentFingerprint: string | null = null,
) {
  const [isMultiLine, setIsMultiLine] = useState(false);

  useLayoutEffect(() => {
    const sync = () => {
      const el = textareaRef.current;
      if (!el) return;

      el.style.height = 'auto';
      el.style.overflow = 'hidden';
      el.style.overflowY = 'hidden';
      const h = el.scrollHeight;
      el.style.height = `${h}px`;
      setIsMultiLine(h > MULTI_LINE_THRESHOLD_PX);
    };

    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [value, textareaRef, attachmentFingerprint]);

  return { isMultiLine };
}
