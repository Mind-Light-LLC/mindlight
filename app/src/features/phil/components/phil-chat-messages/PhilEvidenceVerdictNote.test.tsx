import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilEvidenceVerdictNote } from './PhilEvidenceVerdictNote';
import type { PhilTurnEvidenceVerdict } from '../../runtime/assistant-session/boundEvidenceVerdictClient';

function verdict(overrides: Partial<PhilTurnEvidenceVerdict> = {}): PhilTurnEvidenceVerdict {
  return {
    enforced: true,
    ok: true,
    reason: null,
    factualClaimCount: 2,
    citedClaimCount: 2,
    valueFidelity: { enforced: false, resolved: false, ok: true, divergentClaimKeys: [] },
    ...overrides,
  };
}

describe('PhilEvidenceVerdictNote', () => {
  it('renders nothing for a turn that carried no verdict', () => {
    const { container } = render(<PhilEvidenceVerdictNote verdict={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when the turn asserted no factual claim', () => {
    const { container } = render(
      <PhilEvidenceVerdictNote verdict={verdict({ enforced: false })} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('states grounded with its counts', () => {
    render(<PhilEvidenceVerdictNote verdict={verdict()} />);
    const row = screen.getByTestId('phil-evidence-verdict');
    expect(row).toHaveAttribute('data-grounding', 'grounded');
    expect(row).toHaveTextContent('Grounded');
    expect(row).toHaveTextContent('2 of 2 claims cited');
    expect(screen.queryByTestId('phil-evidence-divergence')).toBeNull();
  });

  it('states an ungrounded turn distinctly from a grounded one', () => {
    render(
      <PhilEvidenceVerdictNote
        verdict={verdict({ ok: false, citedClaimCount: 0, reason: 'Uncited factual claim(s).' })}
      />,
    );
    const row = screen.getByTestId('phil-evidence-verdict');
    expect(row).toHaveAttribute('data-grounding', 'ungrounded');
    expect(row).toHaveTextContent('Not fully grounded');
  });

  it('warns on a monetary figure that diverged from its cited record', () => {
    render(
      <PhilEvidenceVerdictNote
        verdict={verdict({
          valueFidelity: {
            enforced: true,
            resolved: true,
            ok: true,
            divergentClaimKeys: ['revenue_total'],
          },
        })}
      />,
    );
    expect(screen.getByTestId('phil-evidence-verdict')).toHaveAttribute('data-divergent', 'true');
    expect(screen.getByTestId('phil-evidence-divergence')).toHaveTextContent('revenue_total');
  });
});
