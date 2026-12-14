import React from 'react';
import { usePhilFirstTurn } from '../contexts/PhilFirstTurnContext';
import { usePhilHostWorkspace } from '../contexts/PhilHostWorkspaceContext';
import { accentForTab } from '../shell/navigation';
import { philPurposeForTab } from '../shell/philWindowPurpose';
import { PhilFirstTurnEmpty } from './PhilFirstTurnEmpty';

interface PhilEmptyStateProps {
  /**
   * Hosting window's nav accent for the small rule over the heading. Null/absent
   * resolves from the host workspace context, falling back to brand gold.
   */
  accentHex?: string | null;
}

/**
 * The resting state for a fresh Phil thread: one serif line naming what Phil
 * does in the hosting window. It shows for the moment before Phil's opening
 * message lands (`PhilOpenerSeed`), and stays when no opener can be written.
 *
 * 2026-12-01: the "Waiting on you / Waiting on the team" card list that used to
 * replace this line (`PhilRestingBrief`) is gone. Phil now says what is waiting,
 * and what he remembers, as his first message in the thread, so the person can
 * answer it instead of scanning a widget.
 *
 * Every color reads a --ml-color token so the panel follows the workspace scene
 * in both light and dark. No literals, no motion.
 */
export const PhilEmptyState = ({ accentHex = null }: PhilEmptyStateProps) => {
  const host = usePhilHostWorkspace();
  const firstTurn = usePhilFirstTurn();
  const modeKey = host?.modeKey ?? null;
  const accent =
    accentHex ?? (modeKey ? accentForTab(modeKey) : 'var(--ml-color-accent-gold, #8b6c2f)');
  const purpose = philPurposeForTab(modeKey);

  if (firstTurn) {
    return <PhilFirstTurnEmpty record={firstTurn} accent={accent} />;
  }

  return (
    <section
      aria-label="Phil is ready"
      style={{
        width: '100%',
        boxSizing: 'border-box',
        padding: '2.4rem 1.2rem 1.2rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.65rem',
        textAlign: 'center',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: '1.6rem',
          height: '2px',
          borderRadius: '999px',
          background: accent,
        }}
      />
      <h2
        style={{
          margin: 0,
          fontFamily: '"Fraunces", Georgia, "Times New Roman", serif',
          fontOpticalSizing: 'auto',
          fontSize: '1.02rem',
          fontWeight: 500,
          lineHeight: 1.35,
          color: 'var(--ml-color-text-primary, #1a1a17)',
        }}
      >
        {purpose.heading}
      </h2>
      <p
        style={{
          margin: 0,
          maxWidth: '30rem',
          fontSize: '0.76rem',
          lineHeight: 1.55,
          color: 'var(--ml-color-text-muted, #6b6a64)',
        }}
      >
        {purpose.detail}
      </p>
    </section>
  );
};
