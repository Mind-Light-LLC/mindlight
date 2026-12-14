import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GENESIS_ERROR_CODES,
  type GenesisErrorCode,
  type GenesisProposalV1,
  type GenesisProposeRequest,
} from '@lib/workspaceGenesis';

const invokeMock = vi.fn();

vi.mock('../../client', () => ({
  api: {
    supabase: {
      functions: {
        invoke: (...args: unknown[]) => invokeMock(...args),
      },
    },
  },
}));

import { workspaceGenesisApi } from './index';

const VALID_REQUEST: GenesisProposeRequest = {
  nonprofitId: '00000000-0000-4000-8000-000000000001',
  description: 'Track families from referral to a signed lease and the landlords we work with.',
  sheet: {
    fileName: 'Landlords.xlsx',
    sheetName: 'Sheet1',
    rowCount: 214,
    columns: [
      { header: 'Name', type: 'text' },
      { header: 'Phone', type: 'phone' },
    ],
  },
  catalogKeys: ['intake', 'enrolled'],
};

const VALID_PROPOSAL: GenesisProposalV1 = {
  version: 1,
  kind: 'proposal',
  name: 'Housing Placements',
  iconId: 'housing',
  colorId: 'cyan',
  cards: [
    {
      key: 'households-searching',
      title: 'Households searching',
      reason: 'Shows households at each stage.',
      source: { kind: 'record', page: 'programs', fromLabel: 'Case Management' },
      spec: { kind: 'view', dataset: 'cases_caseload', mark: 'funnel' },
    },
  ],
  cannotShow: [],
  provenance: {
    provider: 'openai',
    modelId: 'phil-31b-lam-ops',
    promptSha256: 'a'.repeat(64),
    proposedAt: '2026-12-02T18:00:00.000Z',
  },
};

describe('workspaceGenesisApi', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('never sends a request when description is empty or whitespace', async () => {
    const empty = await workspaceGenesisApi.propose({ ...VALID_REQUEST, description: '' });
    const spaces = await workspaceGenesisApi.propose({ ...VALID_REQUEST, description: '   ' });
    expect(empty).toEqual({ ok: false, error: 'invalid_request' });
    expect(spaces).toEqual({ ok: false, error: 'invalid_request' });
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('maps every known Edge error code from the error response context', async () => {
    for (const code of GENESIS_ERROR_CODES) {
      invokeMock.mockResolvedValueOnce({
        data: null,
        error: {
          message: 'Edge Function returned a non-2xx status code',
          context: new Response(JSON.stringify({ ok: false, error: code }), { status: 400 }),
        },
      });
      const result = await workspaceGenesisApi.propose(VALID_REQUEST);
      expect(result, code).toEqual({ ok: false, error: code as GenesisErrorCode });
    }
  });

  it('maps unknown error codes and thrown errors to unavailable', async () => {
    invokeMock.mockResolvedValueOnce({
      data: null,
      error: {
        message: 'boom',
        context: new Response(JSON.stringify({ ok: false, error: 'unexpected_code' }), {
          status: 500,
        }),
      },
    });
    expect(await workspaceGenesisApi.propose(VALID_REQUEST)).toEqual({
      ok: false,
      error: 'unavailable',
    });

    invokeMock.mockRejectedValueOnce(new Error('network down'));
    expect(await workspaceGenesisApi.propose(VALID_REQUEST)).toEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  it('returns invalid_proposal when the Edge reply fails browser contract validation', async () => {
    invokeMock.mockResolvedValueOnce({
      data: { ok: true, proposal: { ...VALID_PROPOSAL, iconId: 'invalid-icon' } },
      error: null,
    });
    const result = await workspaceGenesisApi.propose(VALID_REQUEST);
    expect(result).toEqual({ ok: false, error: 'invalid_proposal' });
  });

  it('returns the validated proposal on success and sends only column headers and types', async () => {
    invokeMock.mockResolvedValueOnce({
      data: { ok: true, proposal: VALID_PROPOSAL },
      error: null,
    });
    const result = await workspaceGenesisApi.propose(VALID_REQUEST);
    expect(result).toEqual({ ok: true, proposal: VALID_PROPOSAL });
    expect(invokeMock).toHaveBeenCalledWith('workspace-genesis', {
      body: {
        nonprofitId: VALID_REQUEST.nonprofitId,
        description: VALID_REQUEST.description,
        sheet: {
          fileName: 'Landlords.xlsx',
          sheetName: 'Sheet1',
          rowCount: 214,
          columns: [
            { header: 'Name', type: 'text' },
            { header: 'Phone', type: 'phone' },
          ],
        },
        catalogKeys: ['intake', 'enrolled'],
      },
    });
  });
});
