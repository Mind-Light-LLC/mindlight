/**
 * PhilLetterEditor: the sheet a letter Phil drafted is finished and sent from.
 *
 * WHAT CHANGED 2026-09-07, AND WHY. The sheet opened the letter, let you rewrite
 * it, and ended at "Copy text / Export PDF / Close". That is a dead end: Phil had
 * written the thing and the only way to use it was to copy the words into another
 * program. A send did exist, `PhilLetterSend`, but it sat behind
 * `VITE_PHIL_LETTER_SEND`, which is set in no environment, so in practice the
 * letter had no door out.
 *
 * That popover is deleted rather than un-flagged. It called the `letter-send`
 * action, which reaches `emailApi.send` with no `nonprofitId`, and `send-email`
 * builds its consent guard as `nonprofitId ? guardClient() : null`. Un-flagging
 * it would have shipped a send that skipped the opt-out check and carried an
 * empty compliance footer. The panel here queues through `mailer-send` with the
 * org id, as a list of one, which is the same governed path the donor mailer
 * uses. See `useLetterSend` for the full reasoning.
 *
 * The guided rail, the fill-in palette and sending to a list are the follow-up
 * cell; the model and the hook underneath already take arrays.
 *
 * On the Modal contract since 2026-09-02 (D1.1c): portalled to `document.body`,
 * layered on the `modal` rung and promoted above the Phil sheet when raised from
 * inside it, focus on the first control and restored to the opener on close, Tab
 * kept inside the panel, body scroll locked through the shared counter. Escape
 * goes through the same dirty guard as the backdrop and the top-right X, and
 * closes the topmost overlay only.
 *
 * No `any`. Imports stay inside the Phil feature plus `src/lib` and `@api`.
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Copy as CopyIcon,
  Download as DownloadIcon,
  X as CloseIcon,
  ChevronLeft,
  Send as SendIcon,
} from 'lucide-react';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { focusableWithin } from '@components/ui/modal/overlayRuntime';
import type { PhilLetterModel } from './letterModel';
import { exportLetterPdf } from './exportLetterPdf';
import { LetterFormatToolbar } from './LetterFormatToolbar';
import { LetterSendPanel } from './LetterSendPanel';
import { useLetterSend } from './useLetterSend';
import {
  BRONZE,
  INK,
  MUTED,
  PROSE_CSS,
  editorAreaStyle,
  footStyle,
  ghostIconStyle,
  goBtnStyle,
  headStyle,
  panelStyle,
  secBtnStyle,
} from './philLetterEditorChrome';

// The one raw fixed layer this file keeps: the scrim behind the panel. Its
// z-index comes from the overlay stack at render time.
const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(26,26,23,0.45)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '3vh 4vw',
};

export function PhilLetterEditor({
  letter,
  onClose,
  nonprofitId,
  conversationId,
  userId,
}: {
  letter: PhilLetterModel;
  onClose: () => void;
  nonprofitId?: string;
  conversationId?: string | null;
  userId?: string | null;
}) {
  const [dirty, setDirty] = React.useState(false);
  const [status, setStatus] = React.useState<string | null>(null);
  // Mirrors the editor's plain text into React state. TipTap mutates its own
  // document without re-rendering this tree, so without this mirror the send
  // panel's preview would go stale the moment you typed.
  const [bodyText, setBodyText] = React.useState(letter.bodyMarkdown ?? '');
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const firstControlRef = React.useRef<HTMLElement | null>(null);

  const editor = useEditor({
    extensions: [StarterKit],
    content: letter.bodyHtml,
    immediatelyRender: false,
    onUpdate: ({ editor: instance }) => {
      setDirty(true);
      setBodyText(instance.getText());
    },
  });

  const send = useLetterSend({
    bodyText,
    defaultSubject: letter.title,
    nonprofitId,
    conversationId,
    userId,
  });

  const flash = React.useCallback((message: string) => {
    setStatus(message);
    window.setTimeout(() => setStatus(null), 1800);
  }, []);

  // Accidental dismissals (backdrop / Escape / the top-right X) are guarded when
  // there are unsaved edits: this slice has no persistence, so they no-op with a
  // hint instead of silently dropping a rewritten letter. The footer button is
  // the deliberate way out.
  const guardedDismiss = React.useCallback(() => {
    if (dirty && !send.queued) {
      flash('Queue, copy or export to keep your edits before closing');
      return;
    }
    onClose();
  }, [dirty, send.queued, flash, onClose]);

  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(true, depth);
  useScrollLock(true);
  useEscapeToClose(true, overlayId, guardedDismiss, true);
  React.useLayoutEffect(() => {
    firstControlRef.current = panelRef.current
      ? (focusableWithin(panelRef.current)[0] ?? null)
      : null;
  }, []);
  useFocusTrap(true, panelRef, firstControlRef);

  const handleCopy = React.useCallback(async () => {
    if (!editor) return;
    try {
      await navigator.clipboard.writeText(editor.getText());
      flash('Copied');
    } catch {
      flash('Copy failed. Select the text and copy manually');
    }
  }, [editor, flash]);

  const handleExport = React.useCallback(() => {
    if (!editor) return;
    const opened = exportLetterPdf(letter.title, editor.getHTML());
    if (!opened) flash('Allow pop-ups to export, or use Copy text');
  }, [editor, letter.title, flash]);

  // Insert at the cursor and mirror the result, so the send panel's rendered
  // drafts pick the new token up on the same tick rather than on the next
  // keystroke.
  const insertFillIn = React.useCallback(
    (token: string) => {
      if (!editor) return;
      editor.chain().focus().insertContent(token).run();
      setBodyText(editor.getText());
      setDirty(true);
    },
    [editor],
  );

  const canQueue = !send.queueing && send.problems.length === 0;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <div
        style={{ ...overlayStyle, zIndex: resolvedZIndex }}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) guardedDismiss();
        }}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Edit ${letter.title}`}
          tabIndex={-1}
          style={panelStyle}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <style>{PROSE_CSS}</style>
          <header style={headStyle}>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: '0.6rem',
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: BRONZE,
                }}
              >
                {send.open ? 'Send letter' : 'Draft letter'}
              </div>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: INK, marginTop: 2 }}>
                {letter.title}
              </div>
            </div>
            <button
              type="button"
              aria-label="Close editor"
              onClick={guardedDismiss}
              style={ghostIconStyle}
            >
              <CloseIcon size={16} />
            </button>
          </header>

          {editor && !send.open ? (
            <LetterFormatToolbar editor={editor} onInsert={insertFillIn} />
          ) : null}

          <div className="phil-letter-editor" style={editorAreaStyle}>
            {/* Kept mounted while the send panel is open: unmounting TipTap
                would drop the document the panel is previewing. */}
            <div style={{ display: send.open ? 'none' : 'block' }}>
              {editor ? (
                <EditorContent editor={editor} />
              ) : (
                <div style={{ color: MUTED, fontSize: '0.85rem' }}>Preparing the editor…</div>
              )}
            </div>
            {send.open ? <LetterSendPanel send={send} /> : null}
          </div>

          <footer style={footStyle}>
            <span
              role={status ? 'status' : undefined}
              style={{ fontSize: '0.68rem', color: MUTED, maxWidth: '46%' }}
            >
              {status ??
                (send.open
                  ? 'Nothing sends until a person approves it.'
                  : 'Edits stay in this letter. Saving to your workspace is coming next.')}
            </span>
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
              {send.open && !send.queued ? (
                <button type="button" onClick={() => send.setOpen(false)} style={secBtnStyle}>
                  <ChevronLeft size={13} /> Back to the letter
                </button>
              ) : null}
              <button type="button" onClick={handleCopy} style={secBtnStyle}>
                <CopyIcon size={13} /> Copy text
              </button>
              <button type="button" onClick={handleExport} style={secBtnStyle}>
                <DownloadIcon size={13} /> Export PDF
              </button>
              {send.queued ? (
                <button type="button" onClick={onClose} style={goBtnStyle}>
                  Done
                </button>
              ) : send.open ? (
                <button
                  type="button"
                  onClick={() => void send.queue()}
                  disabled={!canQueue}
                  style={{
                    ...goBtnStyle,
                    opacity: canQueue ? 1 : 0.5,
                    cursor: canQueue ? 'pointer' : 'not-allowed',
                  }}
                >
                  <SendIcon size={13} /> {send.queueing ? 'Queuing…' : 'Queue for approval'}
                </button>
              ) : (
                <button type="button" onClick={() => send.setOpen(true)} style={goBtnStyle}>
                  <SendIcon size={13} /> Send this letter
                </button>
              )}
            </div>
          </footer>
        </div>
      </div>
    </ModalDepthContext.Provider>,
    document.body,
  );
}
