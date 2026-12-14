/**
 * PhilLetterCard: the "Open and edit" action under any letter Phil drafts.
 *
 * Renders beneath a recipe-letter answer (thank-you, appeal, impact story,
 * board agenda, and so on) as Phil's one action card, in its `ready` state: a
 * draft that exists and waits for a person to read and change it. Inert on
 * every non-letter row, so the host can mount it unconditionally. "Open and
 * edit" opens the letter in the full editor, where sending stays behind the
 * editor's own review and confirm steps; nothing sends from this card.
 *
 * No `any`. Feature-internal imports only.
 */
import React from 'react';
import { PenLine } from 'lucide-react';
import { PhilActionCard } from '../blocks/PhilActionCard';
import { letterModelFromMessage, type PhilLetterModel } from './letterModel';

const LazyPhilLetterEditor = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- Lazy-load the TipTap letter editor sheet so closed letter cards keep TipTap out of the shared workspace chunk.
  import('./PhilLetterEditor').then((m) => ({ default: m.PhilLetterEditor })),
);

export function PhilLetterCard({
  msg,
  nonprofitId,
  conversationId,
  userId,
}: {
  msg: unknown;
  nonprofitId?: string;
  conversationId?: string | null;
  userId?: string | null;
}) {
  const letter = React.useMemo<PhilLetterModel | null>(() => letterModelFromMessage(msg), [msg]);
  const [open, setOpen] = React.useState(false);

  if (!letter) return null;

  return (
    <>
      <PhilActionCard
        state="ready"
        icon={PenLine}
        eyebrow="Draft · nothing sends yet"
        title={letter.title}
        detail="Read it, change any line, then send from the editor."
        editLabel="Open and edit"
        onEdit={() => setOpen(true)}
        data-testid="phil-letter-card"
      />
      {open ? (
        <React.Suspense fallback={null}>
          <LazyPhilLetterEditor
            letter={letter}
            onClose={() => setOpen(false)}
            nonprofitId={nonprofitId}
            conversationId={conversationId}
            userId={userId}
          />
        </React.Suspense>
      ) : null}
    </>
  );
}

/** A letter Phil drafted, as a client-side block in the core registry. */
export interface PhilLetterClientBlock {
  kind: 'letter';
  /** The assistant row the letter is read from (`letterModelFromMessage`). */
  message: unknown;
  nonprofitId?: string;
  conversationId?: string | null;
  userId?: string | null;
}

/** The registry entry for `letter`: the same card, fed from the block. */
export function PhilLetterBlock({ block }: { block: PhilLetterClientBlock }) {
  return (
    <PhilLetterCard
      msg={block.message}
      nonprofitId={block.nonprofitId}
      conversationId={block.conversationId}
      userId={block.userId}
    />
  );
}
