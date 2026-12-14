import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GenesisProposalV1 } from './genesisTypes';
import { DescribePane } from './DescribePane';

const mockPropose = vi.fn();

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    workspaceGenesisApi: {
      propose: (...args: unknown[]) => mockPropose(...args),
    },
  };
});

vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));

const HOUSING_PROPOSAL: GenesisProposalV1 = {
  version: 1,
  kind: 'proposal',
  name: 'Housing Placements',
  iconId: 'housing',
  colorId: 'cyan',
  cards: [
    {
      key: 'households-searching',
      title: 'Households searching',
      reason: 'Shows households between referral and a signed lease.',
      source: { kind: 'record', page: 'programs', fromLabel: 'Case Management' },
      spec: { kind: 'view', dataset: 'cases_caseload', mark: 'funnel' },
    },
    {
      key: 'landlords-to-call',
      title: 'Landlords to call',
      reason: 'Lists landlords from your sheet.',
      source: { kind: 'sheet', fileName: 'Landlords.xlsx', rowCount: 214 },
      spec: { kind: 'list', listName: 'Landlords', mark: 'table' },
    },
  ],
  cannotShow: [
    {
      topic: 'Unit inspections',
      reason: 'no_data_source',
      detail: 'No record holds unit inspections yet.',
    },
  ],
  provenance: {
    provider: 'openai',
    modelId: 'fixture-model',
    promptSha256: 'a'.repeat(64),
    proposedAt: '2026-12-02T18:00:00.000Z',
  },
};

describe('DescribePane', () => {
  beforeEach(() => {
    mockPropose.mockReset();
  });

  it('focuses description on open, never proposes on keystroke, and proposes on Enter or Ask Phil', async () => {
    mockPropose.mockResolvedValueOnce({ ok: true, proposal: HOUSING_PROPOSAL });
    const onCreateGenesis = vi.fn();

    render(
      <DescribePane
        onClose={vi.fn()}
        onCreateGenesis={onCreateGenesis}
        nonprofitId="00000000-0000-4000-8000-000000000001"
      />,
    );

    const textarea = screen.getByTestId('genesis-describe-input');
    expect(document.activeElement).toBe(textarea);

    fireEvent.change(textarea, {
      target: { value: 'Track families from referral to a signed lease.' },
    });
    expect(mockPropose).not.toHaveBeenCalled();

    fireEvent.keyDown(textarea, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByTestId('grid-new-provenance')).toBeInTheDocument();
    });

    expect(mockPropose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('grid-new-name')).toHaveValue('Housing Placements');
    expect(screen.getByTestId('grid-new-phil-pick')).toBeInTheDocument();
    expect(screen.getByTestId('grid-new-provenance')).toHaveTextContent(
      'Proposed by Phil from your words. Nothing is saved until you create it.',
    );

    // Clicking another swatch removes Phil's pick and switches provenance to edited wording
    fireEvent.click(screen.getByTestId('grid-new-color-emerald'));
    expect(screen.queryByTestId('grid-new-phil-pick')).toBeNull();
    expect(screen.getByTestId('grid-new-provenance')).toHaveTextContent(
      'Proposed by Phil, then changed by you. Nothing is saved until you create it.',
    );

    // Unchecking the record card leaves 0 checked cards in payload
    fireEvent.click(screen.getByRole('checkbox', { name: 'Households searching' }));
    fireEvent.click(screen.getByTestId('grid-new-create'));

    expect(onCreateGenesis).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Housing Placements',
        iconId: 'housing',
        colorId: 'emerald',
        payload: expect.objectContaining({
          cards: [],
          provenance: HOUSING_PROPOSAL.provenance,
          editedFields: ['colorId', 'cards'],
        }),
      }),
    );
  });

  it('supports legacy name-only create with no payload', () => {
    const onCreateGenesis = vi.fn();
    render(
      <DescribePane
        onClose={vi.fn()}
        onCreateGenesis={onCreateGenesis}
        nonprofitId="00000000-0000-4000-8000-000000000001"
      />,
    );

    fireEvent.change(screen.getByTestId('grid-new-name'), {
      target: { value: '  Food Pantry  ' },
    });
    fireEvent.click(screen.getByTestId('grid-new-create'));

    expect(onCreateGenesis).toHaveBeenCalledWith({
      name: 'Food Pantry',
      iconId: 'pantry',
      colorId: 'emerald',
    });
  });

  it('renders cannot_build state and error state with retry', async () => {
    mockPropose.mockResolvedValueOnce({
      ok: true,
      proposal: {
        version: 1,
        kind: 'cannot_build',
        reason: 'Phil cannot send emails from a card.',
        provenance: HOUSING_PROPOSAL.provenance,
      },
    });

    render(
      <DescribePane
        onClose={vi.fn()}
        onCreateGenesis={vi.fn()}
        nonprofitId="00000000-0000-4000-8000-000000000001"
      />,
    );

    const textarea = screen.getByTestId('genesis-describe-input');
    fireEvent.change(textarea, { target: { value: 'Email every landlord automatically.' } });
    fireEvent.click(screen.getByTestId('genesis-ask-phil'));

    await waitFor(() => {
      expect(screen.getByTestId('genesis-cannot-build')).toBeInTheDocument();
    });
    expect(screen.getByText('Phil cannot send emails from a card.')).toBeInTheDocument();

    // Edit description and fail with quota_exhausted
    mockPropose.mockResolvedValueOnce({ ok: false, error: 'quota_exhausted' });
    fireEvent.change(textarea, { target: { value: 'Track housing placements.' } });
    fireEvent.click(screen.getByTestId('genesis-ask-phil'));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Your monthly Phil credit allowance is used up.',
      );
    });
  });
});
