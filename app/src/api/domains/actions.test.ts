import { describe, it, expect, vi, beforeEach } from 'vitest';
import assistantActions from './assistantActions';

// Domain mocks
vi.mock('./events', () => ({
  eventsApi: {
    create: vi.fn(),
    list: vi.fn(),
    listRsvps: vi.fn(),
  },
}));
vi.mock('./financials', () => ({
  financialsApi: {
    createDonations: vi.fn(),
    recordIncome: vi.fn(),
    listAllDonations: vi.fn(),
    getActiveBudget: vi.fn(),
    listTransactions: vi.fn(),
    listFunds: vi.fn(),
  },
}));
vi.mock('./grants', () => ({
  grantsApi: {
    create: vi.fn(),
    list: vi.fn(),
    generateProposal: vi.fn(),
    queryGoals: vi.fn(),
  },
}));
vi.mock('./campaigns', () => ({
  campaignsApi: {
    create: vi.fn(),
    listOrdered: vi.fn(),
    fetchDonations: vi.fn(),
  },
}));
vi.mock('./team', () => ({
  teamApi: {
    list: vi.fn(),
    sendInvitation: vi.fn(() => ({ data: { id: 'inv-1' }, error: null })),
  },
}));
vi.mock('./intelligence', () => ({
  intelligenceApi: {
    resolveCapabilityRoute: vi.fn(() => ({ data: null, error: null })),
    createWorkItem: vi.fn(() => ({ data: { id: 'wi-1' }, error: null })),
    logAction: vi.fn(() => Promise.resolve()),
  },
}));

// Client mock. `execute` now runs a capability gate that resolves the caller's
// rights in Postgres (`user_has_capability` plus `nonprofit_team_role_tier` over
// the caller's active nonprofit_team row), so the client stands in for an active
// owner here and this file keeps covering handler delegation. Refusal paths are
// covered in assistantActions.test.ts.
vi.mock('@api/client', () => {
  const membershipQuery = () => {
    const builder = {
      select: () => builder,
      eq: () => builder,
      limit: () => builder,
      maybeSingle: async () => ({ data: { role: 'owner' }, error: null }),
    };
    return builder;
  };
  return {
    default: {
      get: vi.fn(() => ({ data: { org_chart: { nodes: [] } } })),
      rpc: vi.fn(async (fnName: string) =>
        fnName === 'user_has_capability' ? { data: true, error: null } : { data: 0, error: null },
      ),
      supabase: {
        from: () => membershipQuery(),
        auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) },
      },
    },
  };
});

import { eventsApi } from './events';
import { financialsApi } from './financials';
import { teamApi } from './team';

describe('assistantActionsApi', () => {
  const nonprofitId = 'np-1';

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  describe('execute', () => {
    it('event-create delegates to eventsApi and returns user-friendly message', async () => {
      (eventsApi.create as any).mockResolvedValue({ data: { id: 'e-1' }, error: null });

      const result = await assistantActions.execute(
        'event-create',
        { name: 'Gala', skipApproval: true },
        nonprofitId,
        {},
        { allowUnsafePayloadKeys: true },
      );

      expect(eventsApi.create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Gala' }));
      expect(result.success).toBe(true);
      expect(result.message).toContain('Gala');
    });

    it('event-list returns formatted empty state if no events', async () => {
      (eventsApi.list as any).mockResolvedValue({ data: [], error: null });

      const result = await assistantActions.execute('event-list', {}, nonprofitId);

      expect(result.isEmpty).toBe(true);
      expect(result.message).toContain('No events yet');
    });

    it('donor-add records the gift through financialsApi.recordIncome', async () => {
      vi.mocked(financialsApi.recordIncome).mockResolvedValue({
        data: { results: [{ success: true }] },
        error: null,
      } as never);

      const result = await assistantActions.execute(
        'donor-add',
        // Gifts are staged in integer cents and written only on the approved run.
        { name: 'John Doe', amount_cents: 5000, executeImmediately: true },
        nonprofitId,
        {},
        { allowUnsafePayloadKeys: true },
      );

      expect(financialsApi.recordIncome).toHaveBeenCalledWith(
        nonprofitId,
        expect.objectContaining({
          transaction: expect.objectContaining({ donor_name: 'John Doe', amount: 50 }),
        }),
      );
      expect(financialsApi.createDonations).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    it('financial-budget returns empty state if no budget found', async () => {
      (financialsApi.getActiveBudget as any).mockResolvedValue({ data: null, error: null });

      const result = await assistantActions.execute('financial-budget', {}, nonprofitId);

      expect(result.isEmpty).toBe(true);
      expect(result.message).toContain('No active budget');
    });

    it('team-invite requires email and delegates invitation', async () => {
      const resultNoEmail = await assistantActions.execute('team-invite', {}, nonprofitId);
      expect(resultNoEmail.success).toBe(false);
      expect(resultNoEmail.message).toContain('email address');

      // Now provide email
      (teamApi.sendInvitation as any).mockResolvedValueOnce({ data: { id: 'inv-1' }, error: null });
      const resultWithEmail = await assistantActions.execute(
        'team-invite',
        { email: 'test@test.com', skipApproval: true },
        nonprofitId,
        {},
        { allowUnsafePayloadKeys: true },
      );
      expect(resultWithEmail.success).toBe(true);
      expect(teamApi.sendInvitation).toHaveBeenCalled();
    });

    it('returns error message for unknown action', async () => {
      const result = await assistantActions.execute('not-exists', {}, nonprofitId);
      expect(result.success).toBe(false);
      expect(result.message).toContain('handler for "not-exists"');
    });
  });
});
