import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PhilThinkingLogDisclosure } from './PhilThinkingLogDisclosure';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';

const steps: PhilLiveToolStep[] = [
  {
    toolInvocationId: 't1',
    toolName: 'list_open_grants',
    label: 'checking your grants',
    status: 'done',
    ok: true,
    toolClass: 'read',
  },
  {
    toolInvocationId: 't2',
    toolName: 'get_financial_summary',
    label: 'reading your financials',
    status: 'done',
    ok: true,
    toolClass: 'read',
  },
];

describe('PhilThinkingLogDisclosure', () => {
  it('renders nothing when there is no retained thinking', () => {
    const { container } = render(<PhilThinkingLogDisclosure thinkingLog={[]} />);
    expect(container).toBeEmptyDOMElement();
    const { container: c2 } = render(<PhilThinkingLogDisclosure />);
    expect(c2).toBeEmptyDOMElement();
  });

  it('folds the retained steps into one pill that opens to "What Phil did"', () => {
    render(<PhilThinkingLogDisclosure thinkingLog={steps} footer="2 sources" />);

    const toggle = screen.getByTestId('phil-thinking-log-toggle');
    // Folded by default: the pill counts the steps and the rows are hidden.
    expect(toggle).toHaveTextContent('Phil worked through 2 steps');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('phil-thinking-log')).toBeNull();

    fireEvent.click(toggle);

    // Opened: the same rows, flat (two plain reads are not skill runs), then the footer.
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('phil-thinking-log')).toHaveTextContent('What Phil did');
    expect(screen.queryByTestId('phil-tool-run-toggle')).toBeNull();
    expect(screen.getByText('checking your grants')).toBeInTheDocument();
    expect(screen.getByText('reading your financials')).toBeInTheDocument();
    expect(screen.getByTestId('phil-steps-fold-footer')).toHaveTextContent('2 sources');
  });

  it('keeps a section per run when the turn spans two or more skill runs', () => {
    const skillTurn: PhilLiveToolStep[] = [
      { ...steps[0], toolInvocationId: 's1', toolName: 'run_skill', toolClass: 'skill' },
      steps[0],
      { ...steps[1], toolInvocationId: 's2', toolName: 'generate_loi', toolClass: 'skill' },
    ];
    render(<PhilThinkingLogDisclosure thinkingLog={skillTurn} />);
    fireEvent.click(screen.getByTestId('phil-thinking-log-toggle'));
    expect(screen.getAllByTestId('phil-tool-run-toggle')).toHaveLength(2);
  });

  it('mounts for a tool-free turn that carries a lifecycle trail, and drops malformed rows', () => {
    const trail: unknown[] = [
      { kind: 'phase', seq: 1, phase: 'routing', label: 'Working out what you need' },
      {
        kind: 'gate',
        seq: 2,
        action: 'grant_draft',
        status: 'ready_for_review',
        summary: 'Ready for your review.',
        reasons: [],
      },
      { kind: 'phase', label: 'no seq, dropped' },
      'not an entry',
    ];
    render(<PhilThinkingLogDisclosure thinkingLog={[]} activityTrail={trail} />);

    fireEvent.click(screen.getByTestId('phil-thinking-log-toggle'));
    expect(screen.getByTestId('phil-activity-trail')).toBeInTheDocument();
    expect(screen.getAllByTestId('phil-live-activity-phase')).toHaveLength(1);
    expect(screen.getByTestId('phil-live-activity-gate')).toHaveTextContent(
      'Ready for your review.',
    );
    expect(screen.queryByText('no seq, dropped')).toBeNull();
    expect(screen.queryByTestId('phil-live-tool-row-toggle')).toBeNull();
  });

  it('lists the rows first, then the retained trail, inside "What Phil did"', () => {
    render(
      <PhilThinkingLogDisclosure
        thinkingLog={steps.slice(0, 1)}
        activityTrail={[{ kind: 'phase', seq: 1, phase: 'complete', label: 'Done' }]}
      />,
    );
    fireEvent.click(screen.getByTestId('phil-thinking-log-toggle'));
    const log = screen.getByTestId('phil-thinking-log');
    const trail = screen.getByTestId('phil-activity-trail');
    const firstRow = screen.getAllByTestId('phil-live-tool-row-toggle')[0];
    expect(log).toContainElement(trail);
    expect(firstRow.compareDocumentPosition(trail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('mounts for a turn whose only evidence is the receipt, and renders all three lines', () => {
    render(
      <PhilThinkingLogDisclosure
        turnReceipt={{
          toolsOffered: ['list_awarded_grants', 'get_burn_summary', 'navigate_user'],
          toolsCalled: ['list_awarded_grants', 'get_burn_summary'],
          recordsConsulted: [
            { tool: 'list_awarded_grants', records: 3 },
            { tool: 'get_burn_summary', records: 1 },
          ],
          handback: { skill: 'grant_review', reason: 'could not find that application' },
        }}
      />,
    );
    fireEvent.click(screen.getByTestId('phil-thinking-log-toggle'));
    expect(screen.getByTestId('phil-turn-receipt-records')).toHaveTextContent(
      'Read 4 records across 2 reads',
    );
    expect(screen.getByTestId('phil-turn-receipt-records')).toHaveTextContent(
      'list awarded grants (3)',
    );
    expect(screen.getByTestId('phil-turn-receipt-tools')).toHaveTextContent(
      'Offered 3 tools, called list awarded grants, get burn summary',
    );
    expect(screen.getByTestId('phil-turn-receipt-handback')).toHaveTextContent(
      'grant review stepped back: could not find that application',
    );
  });

  it('renders nothing for a malformed receipt on a turn with no other evidence', () => {
    const { container } = render(<PhilThinkingLogDisclosure turnReceipt={{ latencyMs: 4 }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('says "called none" when tools were offered and none ran', () => {
    render(
      <PhilThinkingLogDisclosure
        turnReceipt={{ toolsOffered: ['list_open_grants'], toolsCalled: [], recordsConsulted: [] }}
      />,
    );
    fireEvent.click(screen.getByTestId('phil-thinking-log-toggle'));
    expect(screen.getByTestId('phil-turn-receipt-tools')).toHaveTextContent(
      'Offered 1 tool, called none',
    );
    expect(screen.queryByTestId('phil-turn-receipt-records')).toBeNull();
  });
});
