import React from 'react';
import { LETTER_FILL_INS } from '@lib/letters/fillIns';
import { DRAFT_ACCENT, DRAFT_ACCENT_SOFT, HAIRLINE, MUTED } from './philLetterEditorChrome';

/**
 * The fill-in palette, sitting with the formatting controls above the letter.
 *
 * Fill-ins already worked before this: the send panel names the tokens and you
 * could type `{{first_name}}` yourself. That is a feature only somebody who has
 * read the hint can use, which makes personalising a mass letter a thing you
 * have to know about rather than a thing the sheet offers. Clicking a chip
 * inserts the token at the cursor, so the mechanism never has to be explained
 * as syntax.
 *
 * The two derived chips (first name, full name) say in their tooltip that they
 * need nothing further, because they resolve off the recipient list. The rest
 * ask for a value per person in the send panel, and that difference is worth
 * stating at the point of insertion rather than being discovered later.
 */
export function LetterFillInChips({ onInsert }: { onInsert: (token: string) => void }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem' }}>
      <span
        style={{
          fontSize: '0.62rem',
          fontWeight: 800,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: MUTED,
        }}
      >
        Fill-in
      </span>
      {LETTER_FILL_INS.map((field) => (
        <button
          key={field.id}
          type="button"
          // Keeps the editor selection, so the token lands where the cursor was
          // rather than at the end of the document.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onInsert(field.token)}
          title={
            field.derived
              ? `Inserts ${field.token}, filled from each recipient's name`
              : `Inserts ${field.token}, which you fill in per person before sending`
          }
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            fontFamily: 'inherit',
            color: DRAFT_ACCENT,
            background: DRAFT_ACCENT_SOFT,
            border: `1px solid ${HAIRLINE}`,
            borderRadius: 999,
            padding: '0.14rem 0.5rem',
            cursor: 'pointer',
          }}
        >
          {field.label}
        </button>
      ))}
    </div>
  );
}
