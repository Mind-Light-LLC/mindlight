import { describe, expect, it } from 'vitest';
import type { CorporateCsrLiveDataset } from './corporateCsrLiveProjectionHelpers';
import { deriveReceiptsAndChannelsCard } from './corporateCsrLiveProjectionsReceiptsChannels';

const emptyDs: CorporateCsrLiveDataset = {
  corporateName: 'Acme Corp',
  fiscalYear: 2026,
  policy: null,
  employees: [],
  matchRequests: [],
  payoutBatches: [],
  volunteerLogs: [],
  shiftHolds: [],
};

describe('corporateCsrLiveProjectionsReceiptsChannels', () => {
  it('returns "Not recorded" for unmeasured receipt and channel cards', () => {
    const keys = [
      'consolidated-receipts',
      'corp-irs-1771-audit',
      'corp-fee-coverage-ledger',
      'corp-controller-close-pack',
      'corp-slack-bot-feed',
      'corp-mcp-agent-policy',
    ];
    for (const key of keys) {
      const card = deriveReceiptsAndChannelsCard(key, emptyDs, '2026-12-07T00:00:00Z');
      expect(card).not.toBeNull();
      expect(card?.isEmpty).toBe(true);
      expect(card?.headlineValue).toBe('Not recorded');
    }
    expect(
      deriveReceiptsAndChannelsCard('unknown-key', emptyDs, '2026-12-07T00:00:00Z'),
    ).toBeNull();
  });

  it('computes Slack and MCP cards from corporate policy', () => {
    const ds: CorporateCsrLiveDataset = {
      ...emptyDs,
      policy: {
        id: 'pol-1',
        principal_id: 'corp-1',
        tenant_id: 'corp-1',
        annual_pool_cents: 1000000,
        deployed_cents: 0,
        match_ratio: 1,
        per_employee_cap_cents: 200000,
        team_grant_auto_limit_cents: 250000,
        cover_processing_fees: true,
        require_ca_ab488_verified: true,
        slack_team_id: 'T123',
        mcp_enabled: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
        deleted_at: null,
      },
    };
    const slack = deriveReceiptsAndChannelsCard('corp-slack-bot-feed', ds, '2026-12-07T00:00:00Z');
    const mcp = deriveReceiptsAndChannelsCard('corp-mcp-agent-policy', ds, '2026-12-07T00:00:00Z');
    expect(slack?.headlineValue).toBe('Connected');
    expect(mcp?.headlineValue).toBe('Guarded');
  });
});
