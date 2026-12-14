import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

/**
 * The routing pin.
 *
 * `PhilMessageStructuredActions` special-cases `program_intake` and `surface_edit`
 * and sends everything else to `PhilStagedCommitCard`. That denylist is why
 * `expense_categorize` renders without the router knowing about it, and it is also
 * why a future kind could be added to the deny side by accident and vanish.
 *
 * A staged proposal that parses but never mounts is the exact shape of the dead
 * domain action cards deleted in 9ef093529: a surface that looks wired, passes its
 * unit tests, and renders nothing. This test asserts the money card actually reaches
 * the DOM through the real router.
 */

vi.mock('../hooks/usePhilStagedCommitApproval', () => ({
  usePhilStagedCommitApproval: () =>
    vi.fn().mockResolvedValue({
      ok: true,
      disabled: false,
      text: 'Tagged.',
    }),
}));

import { PhilMessageStructuredActions } from './PhilMessageStructuredActions';
import type { PhilMessage } from '../types';

function messageWithExpenseProposal(): PhilMessage {
  return {
    role: 'assistant',
    content: 'Which functional class should this be?',
    draftAction: {
      kind: 'expense_categorize',
      transactionId: '8f2c1d4e-0000-4000-8000-000000000001',
      proposal: {
        transactionId: '8f2c1d4e-0000-4000-8000-000000000001',
        currentFunctionType: 'management',
        description: 'SYSCO FOOD SERVICE',
        amount: 412.8,
        transactionDate: '2026-08-12',
        vendorName: 'Sysco',
      },
    },
  } as unknown as PhilMessage;
}

function renderRouter(msg: PhilMessage) {
  return render(
    <PhilMessageStructuredActions
      msg={msg}
      nonprofitId="np-1"
      conversationId="conv-1"
      userId="u-1"
      userEmail="ed@example.org"
      userName="ED"
      allowSubmit
    />,
  );
}

describe('PhilMessageStructuredActions with a staged expense proposal', () => {
  it('mounts the staged commit card for expense_categorize', () => {
    renderRouter(messageWithExpenseProposal());
    expect(screen.getByTestId('phil-staged-commit')).toBeInTheDocument();
    expect(screen.getByTestId('phil-staged-commit-class-inputs')).toBeInTheDocument();
  });

  it('offers all three classes and no default', () => {
    renderRouter(messageWithExpenseProposal());
    for (const cls of ['program', 'management', 'fundraising']) {
      expect(screen.getByTestId(`phil-staged-commit-class-${cls}`)).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    }
    expect(screen.getByTestId('phil-staged-commit-approve')).toBeDisabled();
  });

  it('mounts nothing for the commit mirror, which is not an approvable proposal', () => {
    const msg = {
      role: 'assistant',
      content: 'Ready to tag this expense as program.',
      draftAction: {
        kind: 'expense_categorize',
        transactionId: '8f2c1d4e-0000-4000-8000-000000000001',
        payload: {
          transactionId: '8f2c1d4e-0000-4000-8000-000000000001',
          nonprofitId: 'np-1',
          runId: 'run-1',
          functionType: 'program',
        },
      },
    } as unknown as PhilMessage;
    renderRouter(msg);
    expect(screen.queryByTestId('phil-staged-commit')).not.toBeInTheDocument();
  });
});
