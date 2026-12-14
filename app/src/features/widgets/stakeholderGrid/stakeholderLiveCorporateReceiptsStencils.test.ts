import { describe, expect, it } from 'vitest';
import type { CorporateCsrLiveDataset } from './corporateCsrLiveProjectionHelpers';
import { makeResolvedCard } from './foundationLiveProjectionCards';
import { buildCorporateReceiptsAndChannelsStencil } from './stakeholderLiveCorporateReceiptsStencils';

describe('stakeholderLiveCorporateReceiptsStencils', () => {
  it('builds stencils for Receipts and Slack/MCP corporate cards', () => {
    const ds: CorporateCsrLiveDataset = {
      corporateName: 'Acme Corp',
      fiscalYear: 2026,
      policy: {
        id: 'pol-1',
        principal_id: 'corp-1',
        tenant_id: 'corp-1',
        annual_pool_cents: 1000000,
        deployed_cents: 500000,
        match_ratio: 1,
        per_employee_cap_cents: 500000,
        team_grant_auto_limit_cents: 250000,
        cover_processing_fees: true,
        require_ca_ab488_verified: true,
        slack_team_id: 'T09',
        mcp_enabled: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-11-30T00:00:00Z',
        deleted_at: null,
      },
      employees: [],
      matchRequests: [],
      payoutBatches: [],
      volunteerLogs: [],
      shiftHolds: [],
    };
    const resolved = makeResolvedCard({
      isEmpty: false,
      headlineValue: 'Guarded',
      headlineUnit: 'Read + Stage',
      subline: 'MCP active',
      provenanceBadge: 'Verified ledger',
      chart: null,
      citationToken: 'mcp',
      tableName: 'Enterprise Agent Policy',
      syncedAtIso: '2026-11-30T00:00:00Z',
      fields: [],
    });

    const mcp = buildCorporateReceiptsAndChannelsStencil(
      'corp-mcp-agent-policy',
      ds,
      resolved,
      '2026-11-30T00:00:00Z',
    );
    expect(mcp?.kind).toBe('checklist');
    const slack = buildCorporateReceiptsAndChannelsStencil(
      'corp-slack-bot-feed',
      ds,
      resolved,
      '2026-11-30T00:00:00Z',
    );
    expect(slack?.kind).toBe('feed');
  });
});
