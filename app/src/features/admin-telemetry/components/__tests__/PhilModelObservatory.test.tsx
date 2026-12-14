import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import PhilModelObservatory from '../PhilModelObservatory';
import PhilScorecardSection from '../PhilScorecardSection';

describe('PhilModelObservatory', () => {
  // 2026-11-01 the page showed typed percentages under "Zero Hardcoded Metrics"
  // and dataset hashes found in no file. Nothing unmeasured may read as measured.
  it('says "Not measured" for every invariant until a scorecard exists', () => {
    render(<PhilModelObservatory theme="light" />);

    const page = screen.getByTestId('phil-model-observatory');
    expect(page).not.toHaveTextContent('Zero Hardcoded Metrics');
    expect(page).not.toHaveTextContent('94.6%');
    expect(page).not.toHaveTextContent('3f982b0c849f');
    expect(screen.getByTestId('phil-model-hero')).toHaveTextContent('Scorecard: not measured yet');
    expect(screen.getByTestId('phil-model-hero')).toHaveTextContent('55 questions / 1,080 rows');

    const scorecard = screen.getByTestId('phil-heldout-scorecard');
    expect(scorecard).toHaveTextContent('Not measured yet');
    expect(scorecard.querySelectorAll('tbody tr')).toHaveLength(5);
    expect(scorecard).toHaveTextContent('No eval exists yet');

    expect(screen.getByTestId('phil-safety-parameters')).toHaveTextContent(
      'Monetary & Award-vs-Spend FidelityNot measured',
    );
    expect(screen.getByTestId('phil-effectiveness-parameters')).toHaveTextContent(
      'Data: 8 of 9 tool names not in packs.ts',
    );
    const files = screen.getByTestId('phil-provenance-attestations');
    expect(files).toHaveTextContent('unified_v5_all_stages_sft.jsonl');
    expect(files).toHaveTextContent(
      '37ee60f4a54bfc451b0da132d5cf5cf4eba6edc84195a6ae5b135ee02f340d11',
    );
  });

  it('shows measured counts per model once a scorecard exists', () => {
    render(
      <PhilScorecardSection
        cardClass=""
        subTextClass=""
        mutedTextClass=""
        scorecard={{
          evaluatedAt: '2026-11-03',
          casePackSha256: 'c'.repeat(64),
          rows: [
            {
              modelId: 'phil-v4.0-gemma4-e4b',
              adapterSha256: 'a'.repeat(64),
              checks: { figure_provenance: { passed: 50, total: 56 } },
            },
          ],
        }}
      />,
    );
    const scorecard = screen.getByTestId('phil-heldout-scorecard');
    expect(scorecard).toHaveTextContent('Measured 2026-11-03 on case pack cccccccccccc');
    expect(scorecard).toHaveTextContent('phil-v4.0-gemma4-e4b');
    expect(scorecard).toHaveTextContent('50/56');
    expect(scorecard).toHaveTextContent('Not measured');
  });

  it('switches between Donor, Volunteer, and Admin principal conditioning views', () => {
    render(<PhilModelObservatory theme="dark" />);

    expect(screen.getByTestId('phil-principal-explorer')).toHaveTextContent(
      'Supporter & Donor (/giving Portal & iMessage)',
    );

    fireEvent.click(screen.getByTestId('principal-tab-volunteer'));
    expect(screen.getByTestId('phil-principal-explorer')).toHaveTextContent(
      'Enrolled Volunteer & Field Worker',
    );

    fireEvent.click(screen.getByTestId('principal-tab-admin'));
    expect(screen.getByTestId('phil-principal-explorer')).toHaveTextContent(
      'Nonprofit Admin & Staff',
    );
  });

  it('explores all 9 generative UI blocks and toggles the continual tuning CLI drawer', () => {
    render(<PhilModelObservatory />);

    fireEvent.click(screen.getByRole('button', { name: /4\. metric/i }));
    expect(screen.getByTestId('phil-ui-block-explorer')).toHaveTextContent(
      'Remaining Award Balance',
    );

    expect(screen.queryByTestId('phil-tuning-cli-drawer')).toBeNull();
    fireEvent.click(screen.getByTestId('toggle-tuning-cli-drawer'));
    expect(screen.getByTestId('phil-tuning-cli-drawer')).toHaveTextContent(
      'gemma4_phil_align.heldout_scorecard --train_jsonl',
    );
    expect(screen.getByTestId('phil-tuning-cli-drawer')).toHaveTextContent(
      'gemma4_phil_align.promotion_gate --adapter_dir',
    );
  });
});
