import React, { useEffect, useRef, useState } from 'react';
import { GRANT_WORKSPACE_TOKENS, GRANTS_ACCENT } from '../../workspace-v2/grantWorkspaceTokens';
import styles from './philDrafter.module.css';

export interface PassageSelection {
  text: string;
  /** Position for a popover, relative to the reveal's own box. */
  left: number;
  top: number;
}

export interface DraftRevealProps {
  text: string;
  /** Reveal speed. The draft is already complete; this is how fast the sheet shows it. */
  charsPerSecond?: number;
  /** Dim the text while a revise of it is in flight. */
  dimmed?: boolean;
  /** Fires when the person selects a run of the draft (mouse up with a non-empty selection). */
  onSelectPassage?: (selection: PassageSelection | null) => void;
  /** Fires when the person edits words directly inside the revealed draft. */
  onInlineEdit?: (updatedText: string) => void;
}

/**
 * Reveal is instant when the person asked the OS for less motion, and in any
 * environment with no media queries (tests, SSR), so the complete draft is the
 * resting state everywhere the animation cannot be seen.
 */
function revealInstantly(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** How many leading characters two drafts share. */
export function commonPrefixLength(a: string, b: string): number {
  const max = Math.min(a.length, b.length);
  let i = 0;
  while (i < max && a.charCodeAt(i) === b.charCodeAt(i)) i += 1;
  return i;
}

/** The selected text when the selection lives inside `host`, else null. */
function readSelection(host: HTMLElement): PassageSelection | null {
  if (typeof window === 'undefined' || typeof window.getSelection !== 'function') return null;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!host.contains(range.commonAncestorContainer)) return null;
  const text = sel.toString().trim();
  if (text.length < 8) return null;
  // No layout (tests, SSR): the popover sits at the top-left of the draft.
  if (typeof range.getClientRects !== 'function') return { text, left: 0, top: -46 };
  const rects = range.getClientRects();
  const first = rects.length > 0 ? rects[0] : range.getBoundingClientRect();
  const hostBox = host.getBoundingClientRect();
  return { text, left: Math.max(0, first.left - hostBox.left), top: first.top - hostBox.top - 46 };
}

/**
 * DraftReveal: the grounded draft, written into the sheet at reading pace.
 *
 * Honest about what it is. The `grant_draft` skill returns each section whole,
 * so this is not token streaming; it is the finished, cited draft arriving on
 * the page in the same type the author writes in, instead of appearing all at
 * once in a panel below. `aria-busy` is true until the last character lands,
 * and the full text is in the DOM from the first frame for assistive tech.
 */
export function DraftReveal({
  text,
  charsPerSecond = 220,
  dimmed = false,
  onSelectPassage,
  onInlineEdit,
}: DraftRevealProps) {
  const [shown, setShown] = useState(() => (revealInstantly() ? text.length : 0));
  const [editingInline, setEditingInline] = useState(false);
  const [inlineDraft, setInlineDraft] = useState(text);
  const host = useRef<HTMLDivElement | null>(null);
  const previous = useRef('');

  useEffect(() => {
    setInlineDraft(text);
  }, [text]);

  useEffect(() => {
    if (revealInstantly()) {
      previous.current = text;
      setShown(text.length);
      return undefined;
    }
    // A revise keeps what did not change: reveal from the first character that
    // differs from the draft that was on the sheet, not from the top again.
    const from = commonPrefixLength(previous.current, text);
    previous.current = text;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const n = Math.min(text.length, from + Math.floor(((now - start) / 1000) * charsPerSecond));
      setShown(n);
      if (n < text.length) raf = requestAnimationFrame(tick);
    };
    setShown(from);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, charsPerSecond]);

  const done = shown >= text.length;
  const paragraphs = text.slice(0, shown).split(/\n{2,}/);

  const handleParagraphBlur = (index: number, nextParagraph: string) => {
    if (!onInlineEdit) return;
    const updated = paragraphs.map((p, idx) => (idx === index ? nextParagraph : p)).join('\n\n');
    if (updated !== text) {
      setInlineDraft(updated);
      onInlineEdit(updated);
    }
  };

  return (
    <div
      ref={host}
      data-testid="phil-draft-text"
      aria-live="polite"
      aria-busy={!done}
      onMouseUp={() => {
        if (!onSelectPassage || !host.current || !done) return;
        onSelectPassage(readSelection(host.current));
      }}
      style={{
        position: 'relative',
        fontSize: '1.0625rem',
        lineHeight: 1.75,
        letterSpacing: '-0.003em',
        color: GRANT_WORKSPACE_TOKENS.ink,
        fontFamily: GRANT_WORKSPACE_TOKENS.font,
        opacity: dimmed ? 0.55 : 1,
        transition: 'opacity 0.3s ease',
      }}
    >
      {paragraphs.map((p, i) => (
        <p
          key={i}
          contentEditable={done && !dimmed && Boolean(onInlineEdit)}
          suppressContentEditableWarning
          onBlur={(e) => handleParagraphBlur(i, e.currentTarget.textContent ?? '')}
          style={{
            margin: i === 0 ? 0 : '1.1em 0 0',
            whiteSpace: 'pre-wrap',
            outline: 'none',
          }}
        >
          {p}
          {i === paragraphs.length - 1 && !done && (
            <span
              aria-hidden
              className={styles.caret}
              style={{ ['--phil-accent' as string]: GRANTS_ACCENT }}
            />
          )}
        </p>
      ))}
      {!done && <span className={styles.srOnly}>{text.slice(shown)}</span>}
      {done && !dimmed && onInlineEdit && (
        <div style={{ marginTop: 10 }}>
          {editingInline ? (
            <div style={{ display: 'grid', gap: 8 }}>
              <textarea
                data-testid="draft-inline-editor"
                aria-label="Edit draft inline"
                value={inlineDraft}
                onChange={(e) => {
                  const next = e.target.value;
                  setInlineDraft(next);
                  onInlineEdit(next);
                }}
                style={{
                  width: '100%',
                  minHeight: 110,
                  padding: '0.65rem 0.75rem',
                  borderRadius: 8,
                  border: `1px solid ${GRANT_WORKSPACE_TOKENS.borderStrong}`,
                  background: GRANT_WORKSPACE_TOKENS.bgSurface,
                  color: GRANT_WORKSPACE_TOKENS.ink,
                  fontFamily: GRANT_WORKSPACE_TOKENS.font,
                  fontSize: '0.98rem',
                  lineHeight: 1.65,
                  resize: 'vertical',
                }}
              />
              <div>
                <button
                  type="button"
                  data-testid="done-inline-edit-button"
                  onClick={() => setEditingInline(false)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 6,
                    border: `1px solid ${GRANT_WORKSPACE_TOKENS.borderSubtle}`,
                    background: 'transparent',
                    color: GRANT_WORKSPACE_TOKENS.muted,
                    fontSize: 11,
                    fontWeight: 600,
                    fontFamily: GRANT_WORKSPACE_TOKENS.font,
                    cursor: 'pointer',
                  }}
                >
                  Done editing
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              data-testid="edit-draft-inline-button"
              onClick={() => setEditingInline(true)}
              style={{
                padding: '3px 8px',
                borderRadius: 6,
                border: `1px solid ${GRANT_WORKSPACE_TOKENS.borderSubtle}`,
                background: 'transparent',
                color: GRANT_WORKSPACE_TOKENS.muted,
                fontSize: 11,
                fontWeight: 600,
                fontFamily: GRANT_WORKSPACE_TOKENS.font,
                cursor: 'pointer',
              }}
            >
              Edit directly
            </button>
          )}
        </div>
      )}
    </div>
  );
}
