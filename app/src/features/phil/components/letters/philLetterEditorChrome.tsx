import React from 'react';

/**
 * The letter editor's look: styles and the toolbar button, split out of
 * `PhilLetterEditor` on 2026-09-02 (D1.1c) so the editor file stays under the
 * modularity cap once it composes the Modal contract. Nothing here has
 * behaviour.
 *
 * PURPLE, AND WHY (2026-09-07). Drafting is Phil speaking, not a workspace
 * speaking, and until now this sheet borrowed the brand gold. On a cream canvas
 * that produced a sheet with no edge: gold label over gold prose over warm
 * paper. The drafting surfaces already had a purple precedent in
 * `philFrame.module.css`, which lights a whole sheet in an accent while Phil
 * writes. This file makes that the letter sheet's own accent rather than a
 * borrowed workspace one, so a letter reads as "Phil drafted this" wherever it
 * is opened from.
 *
 * The accent is NOT added to `workspaceAccent`. That map is mirrored in
 * `config/design/design-system.manifest.json` and pinned by the palette tests,
 * and `phil` there is deliberately brand gold because it shares Home's
 * identity. A letter sheet is one surface, not a workspace, so the accent is
 * scoped here the way `philFrame.module.css` scopes `--phil-accent`.
 *
 * TWO ARMS, BOTH MEASURED (DR-001, floor 4.5:1 for body text):
 *   morning  #6d28d9 on #fffefb paper  = 7.0:1
 *   evening  #c4b5fd on #3a3120 plate  = 6.9:1
 *   white ink on the #7c3aed fill      = 5.7:1  (DR-001/A1: measured against
 *                                                the fill, not the ground)
 *
 * THE BUG THIS FILE CARRIED. `INK` was `var(--ml-color-accent-gold, #1a1a17)`.
 * That variable IS defined (`#8b6c2f` morning, `#e8d48b` evening), so the
 * `#1a1a17` fallback never applied and `PROSE_CSS` painted every word of every
 * letter in bronze. `BRONZE` pointed at the same variable, so the label and the
 * body were literally one colour. That reads as a design choice in a screenshot
 * and it is not one: it is a find-and-replace that swapped literal hexes for
 * `var(--ml-color-*)` without checking which role each hex played. The same
 * slip is corrected in `PhilLetterCard` and in the editor's own footer.
 */

/** Accent ink: labels, active tools, step marks. Never a background. */
export const DRAFT_ACCENT = 'var(--ml-letter-accent, #6d28d9)';
/** Accent fill: solid buttons and step dots. Carries white ink only. */
export const DRAFT_ACCENT_FILL = 'var(--ml-letter-accent-fill, #7c3aed)';
/** Accent wash: active chips, the header band, the fill-in slot. */
export const DRAFT_ACCENT_SOFT = 'var(--ml-letter-accent-soft, rgba(124, 58, 237, 0.10))';

/** Body ink. The role this file used to hand to the gold variable. */
export const INK = 'var(--ml-color-text-primary, #1a1a17)';
/** Secondary ink: captions, counts, the footer status line. */
export const MUTED = 'var(--ml-color-text-muted, #6b6a64)';
/** Hairlines between the sheet's bands. */
export const HAIRLINE = 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.10))';

/**
 * Kept because `PhilLetterEditor` still imports the name. It is the accent now
 * rather than the gold, which is the whole point of the change.
 */
export const BRONZE = DRAFT_ACCENT;

export const panelStyle: React.CSSProperties = {
  width: 'min(760px, 100%)',
  maxHeight: '94vh',
  display: 'flex',
  flexDirection: 'column',
  // OPAQUE on purpose. This was `neutralGlass()`, a 66% white over a 45% scrim,
  // so the conversation behind the sheet showed through the letter and the two
  // texts interleaved. A letter is a document; you read it against paper.
  background: 'var(--ml-elev-2, #fffefb)',
  border: `1px solid ${HAIRLINE}`,
  borderRadius: 16,
  boxShadow: '0 24px 60px rgba(26,26,23,0.28)',
  overflow: 'hidden',
  outline: 'none',
  fontFamily: '"Manrope", system-ui, -apple-system, sans-serif',
};

export const headStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.75rem',
  padding: '0.85rem 1.05rem',
  borderBottom: `1px solid ${HAIRLINE}`,
  // The one place the accent paints a ground: a thin wash under the title, so
  // the sheet announces itself as a drafting surface before you read a word.
  background: DRAFT_ACCENT_SOFT,
};

export const toolbarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.25rem',
  padding: '0.4rem 1.05rem',
  borderBottom: `1px solid ${HAIRLINE}`,
  flexWrap: 'wrap',
};

export const editorAreaStyle: React.CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  padding: '1.1rem 1.2rem',
};

export const footStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.6rem',
  padding: '0.7rem 1.05rem',
  borderTop: `1px solid ${HAIRLINE}`,
  flexWrap: 'wrap',
};

export const ghostIconStyle: React.CSSProperties = {
  width: 30,
  height: 30,
  border: 'none',
  background: 'transparent',
  borderRadius: 8,
  color: MUTED,
  display: 'grid',
  placeItems: 'center',
  cursor: 'pointer',
};

export const secBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
  border: `1px solid ${HAIRLINE}`,
  background: 'transparent',
  color: INK,
  borderRadius: 999,
  padding: '0.38rem 0.8rem',
  fontSize: '0.74rem',
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: 'inherit',
};

export const goBtnStyle: React.CSSProperties = {
  ...secBtnStyle,
  border: 'none',
  background: DRAFT_ACCENT_FILL,
  color: '#fff',
  boxShadow: '0 2px 8px rgba(109, 40, 217, 0.35)',
};

/**
 * The prose rules for the letter body.
 *
 * The accent's two scene arms are NOT here. They live in
 * `src/styles/theme-contract.css`, which is the repo's one value source, and
 * `themeContract.contrast.test.ts` measures `--ml-letter-accent` against every
 * declared ground in both scenes. This file only ever references the token.
 *
 * They were briefly declared in this string instead, and `npm run design:gate`
 * refused it: "colour literal #6d28d9 is not the workspace accent or an allowed
 * neutral; move it into src/styles/tokens.ts". The gate was right, and for a
 * reason worth keeping written down: a component-scoped colour is invisible to
 * the contrast matrix, so the sheet would have been checked by nothing but the
 * arithmetic in a comment.
 */
export const PROSE_CSS = `
  .phil-letter-editor .ProseMirror { outline: none; min-height: 38vh; font-size: 0.92rem;
    line-height: 1.65; color: ${INK}; }
  .phil-letter-editor .ProseMirror:focus { outline: none; }
  .phil-letter-editor .ProseMirror p { margin: 0 0 0.75rem; }
  .phil-letter-editor .ProseMirror h2 { font-size: 1.05rem; font-weight: 800; margin: 0 0 0.55rem;
    color: ${INK}; }
  .phil-letter-editor .ProseMirror h3 { font-size: 0.95rem; font-weight: 700; margin: 0 0 0.45rem;
    color: ${INK}; }
  .phil-letter-editor .ProseMirror ul, .phil-letter-editor .ProseMirror ol { margin: 0 0 0.75rem 1.2rem; padding: 0; }
  .phil-letter-editor .ProseMirror li { margin: 0 0 0.25rem; }
  /* A fill-in reads as a slot rather than as prose, so an unresolved one is
     obvious on the page and not only in the review step. */
  .phil-letter-fill { background: ${DRAFT_ACCENT_SOFT}; color: ${DRAFT_ACCENT};
    border-radius: 5px; padding: 0 0.22em; font-weight: 700; }
`;

interface ToolButtonProps {
  label: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

export function ToolButton({ label, active, onClick, children }: ToolButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      style={{
        width: 30,
        height: 30,
        border: 'none',
        borderRadius: 8,
        cursor: 'pointer',
        display: 'grid',
        placeItems: 'center',
        color: active ? DRAFT_ACCENT : INK,
        background: active ? DRAFT_ACCENT_SOFT : 'transparent',
      }}
    >
      {children}
    </button>
  );
}
