import { typography } from '@styles/tokens';

/**
 * The page-level heading for the Funds workplace.
 *
 * Slimmed 2026-09-14 (T376). It was a 44px icon tile, a Fraunces h2 and a
 * three-line paragraph sitting above four cards, the tallest heading in the
 * workspace on the tab whose real work (cash accounts, the register) sat
 * furthest down. The name stays, the sentence is one line, and the cards
 * below carry their own utility copy.
 */
const WorkplaceHeader = () => (
  <div style={{ marginBottom: '0.2rem' }}>
    <h2
      style={{
        margin: 0,
        fontSize: '1.35rem',
        fontWeight: 600,
        letterSpacing: '-0.015em',
        color: 'var(--ml-color-text-primary, #1a1a1a)',
        fontFamily: typography.serif,
      }}
    >
      Fund Balances
    </h2>
    <p
      style={{
        margin: '0.25rem 0 0',
        fontSize: '0.85rem',
        color: 'var(--ml-color-text-muted, #666)',
      }}
    >
      Recorded cash, the named fund register, and what each restriction class holds. Nothing here
      invents a balance.
    </p>
  </div>
);

export default WorkplaceHeader;
