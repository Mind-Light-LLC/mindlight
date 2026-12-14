import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilActivityTrail } from './PhilLiveActivityStrip';
import type { PhilLiveActivityEntry } from '../../hooks/philLiveActivity';

describe('PhilActivityTrail', () => {
  it('renders every retained entry in order with no spinner', () => {
    const entries: PhilLiveActivityEntry[] = [
      { kind: 'phase', seq: 1, phase: 'routing', label: 'Working out what you need' },
      { kind: 'phase', seq: 2, phase: 'reading', label: 'Reading your Grants', surface: 'Grants' },
      {
        kind: 'gate',
        seq: 3,
        action: 'grant_draft',
        status: 'ready_for_review',
        summary: 'Ready for your review.',
        reasons: [],
      },
      { kind: 'phase', seq: 4, phase: 'awaiting_review', label: 'Ready for your review' },
    ];
    render(<PhilActivityTrail entries={entries} />);
    const phases = screen.getAllByTestId('phil-live-activity-phase');
    expect(phases.map((el) => el.getAttribute('data-phase'))).toEqual([
      'routing',
      'reading',
      'awaiting_review',
    ]);
    expect(screen.getByTestId('phil-live-activity-gate')).toHaveTextContent(
      'Ready for your review.',
    );
    expect(screen.queryByTestId('phil-live-activity-spinner')).toBeNull();
  });

  it('renders nothing for an empty trail', () => {
    const { container } = render(<PhilActivityTrail entries={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the server label and the surface a read consulted', () => {
    render(
      <PhilActivityTrail
        entries={[
          {
            kind: 'phase',
            seq: 1,
            phase: 'reading',
            label: 'Reading your Donors',
            surface: 'Donors',
          },
        ]}
      />,
    );
    expect(screen.getByTestId('phil-live-activity-phase')).toHaveTextContent('Reading your Donors');
    expect(screen.getByTestId('phil-live-activity-surface')).toHaveTextContent('Donors');
  });

  it('omits duplicate surface text when label already equals Reading <surface>', () => {
    render(
      <PhilActivityTrail
        entries={[
          { kind: 'phase', seq: 1, phase: 'reading', label: 'Reading Home', surface: 'Home' },
        ]}
      />,
    );
    expect(screen.getByTestId('phil-live-activity-phase')).toHaveTextContent('Reading Home');
    expect(screen.queryByTestId('phil-live-activity-surface')).toBeNull();
  });

  it('keeps the gate in the server words and never says approved or sent', () => {
    render(
      <PhilActivityTrail
        entries={[
          {
            kind: 'gate',
            seq: 3,
            action: 'grant_draft',
            status: 'ready_for_review',
            summary:
              'Checked against your records and ready for your review. Nothing has been sent.',
            reasons: [],
          },
        ]}
      />,
    );
    const gate = screen.getByTestId('phil-live-activity-gate');
    expect(gate).toHaveAttribute('data-status', 'ready_for_review');
    expect(gate.textContent).toBe(
      'Checked against your records and ready for your review. Nothing has been sent.',
    );
    expect(gate.textContent ?? '').not.toMatch(/approved/i);
    expect(screen.queryByTestId('phil-live-activity-reasons')).toBeNull();
  });

  it('renders a held-back gate with its reason codes as readable words', () => {
    render(
      <PhilActivityTrail
        entries={[
          {
            kind: 'gate',
            seq: 4,
            action: 'outbound_letter',
            status: 'held_back',
            summary: 'Held back: a number in the draft is not in your records.',
            reasons: ['unsupported_quantitative_claim', 'missing-audience'],
          },
        ]}
      />,
    );
    expect(screen.getByTestId('phil-live-activity-gate')).toHaveAttribute(
      'data-status',
      'held_back',
    );
    expect(screen.getByTestId('phil-live-activity-reasons')).toHaveTextContent(
      'unsupported quantitative claim, missing audience',
    );
  });
});
