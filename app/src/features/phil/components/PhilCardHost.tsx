import React from 'react';
import { PhilMessageStructuredActions } from './PhilMessageStructuredActions';
import { resolvePhilInlineCards } from '../runtime/resolvePhilInlineCard';

export type PhilCardHostProps = React.ComponentProps<typeof PhilMessageStructuredActions>;

const hostContainerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.5rem',
};

/**
 * Canonical inline card host for an assistant PhilMessage.
 *
 * Resolves the message's inline card descriptors through `resolvePhilInlineCards`,
 * returns null when zero cards apply, and annotates the wrapper with
 * `data-phil-card-kinds` for deterministic mount verification.
 */
export function PhilCardHost(props: PhilCardHostProps) {
  const cards = React.useMemo(() => resolvePhilInlineCards(props.msg), [props.msg]);
  if (cards.length === 0) return null;

  return (
    <div
      data-testid="phil-card-host"
      data-phil-card-kinds={cards.map((card) => card.kind).join(',')}
      style={hostContainerStyle}
    >
      <PhilMessageStructuredActions {...props} />
    </div>
  );
}
