import { MessagesSquare, X } from 'lucide-react';
import styles from './islandDock.module.css';

/**
 * The Phil sheet's title bar.
 *
 * It used to read "Phil", on every sheet, forever. You already know it is Phil:
 * you pressed the Phil button. What you could not see was WHICH conversation you
 * were in, which matters the moment you can arrive in a thread picked from a
 * list of fourteen.
 *
 * So the primary line is the conversation, and the assistant and the
 * organization are demoted to a second line. Each control is its own quiet 30px
 * circle on a faint ink fill with a 44px hit area, and the header sits on a
 * hairline shadow instead of a rule; see islandDock.module.css.
 *
 * Founder direction, 2026-11-12: the head carries the conversation and two
 * controls, history and close, and nothing else.
 *  - The orb left: it repeated the one on the composer below, and two lit
 *    spheres in one sheet read as decoration rather than state.
 *  - "Working on it" left: the reply already shows its own thinking line and
 *    step pills, so a working turn said it was thinking twice.
 *  - New conversation left: the Chats window carries New chat, and a send from
 *    the collapsed capsule already starts a fresh thread.
 *  - Flag it left: it keeps its other doors (the error card, and Suggest a
 *    feature under a reply Phil could not finish).
 *
 * One history (2026-11-13): the history button opens the Chats window, the same
 * list the rail's Chats button opens, rather than a list of the sheet's own. The
 * sheet has one pane, so the back button that pane needed is gone too.
 *
 * Extracted from `PhilIslandDock` to keep both files under the modularity cap.
 */

export interface PhilIslandSheetHeadProps {
  /**
   * Conversation title, already resolved through
   * `resolveConversationSidebarTitle`. Null when no thread is active (a brand
   * new chat), in which case the assistant's own name is the honest title.
   */
  conversationTitle: string | null;
  /**
   * The organization Phil is operating on. This header showed who was working
   * and what thread you were in, and never WHOSE RECORDS were in scope, which
   * for an agent with read authority over an entire nonprofit's finances is the
   * one fact a person cannot afford to assume. Null hides it rather than
   * guessing.
   */
  organizationName?: string | null;
  /** Opens the Chats window. Without it the head draws no history button. */
  onOpenHistory?: () => void;
  onClose: () => void;
}

export function PhilIslandSheetHead({
  conversationTitle,
  organizationName = null,
  onOpenHistory,
  onClose,
}: PhilIslandSheetHeadProps) {
  const title = conversationTitle ?? 'Phil';

  // The second line is built from the parts that are actually present, joined,
  // rather than interpolated, so no combination can leave a dangling middot.
  //
  // Naming Phil here is what lets the first line be the conversation. When
  // there is no conversation the first line already says Phil, so it is omitted
  // rather than shown twice.
  const scope = organizationName?.trim() ?? '';
  const subtitle = [conversationTitle ? 'Phil' : '', scope].filter(Boolean).join(' · ');

  return (
    <div className={styles.sheetHead}>
      <span className={styles.sheetTitleStack}>
        <span className={styles.sheetTitle} data-testid="phil-island-title" title={title}>
          {title}
        </span>
        <span className={styles.sheetStatus}>{subtitle}</span>
      </span>

      <span className={styles.sheetControls}>
        {onOpenHistory ? (
          <button
            type="button"
            className={styles.sheetButton}
            onClick={onOpenHistory}
            title="All conversations"
            aria-label="All conversations"
            data-testid="phil-island-history"
          >
            <MessagesSquare size={15} />
          </button>
        ) : null}
        <button
          type="button"
          className={styles.sheetButton}
          onClick={onClose}
          title="Close"
          aria-label="Close"
          data-testid="phil-island-close"
        >
          <X size={15} />
        </button>
      </span>
    </div>
  );
}
