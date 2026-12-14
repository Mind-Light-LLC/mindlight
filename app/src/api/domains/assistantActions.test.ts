import { describe, it, expect, vi, beforeEach } from 'vitest';
import { assistantActions } from './assistantActions';

// Mock dependencies
import { eventsApi } from './events';
import { grantsApi } from './grants';
import { campaignsApi } from './campaigns';
import { financialsApi } from './financials';
import { teamApi } from './team';
import { volunteerOpportunitiesApi } from './volunteerOpportunities';

const assistantActionsClientMocks = vi.hoisted(() => {
  const tableResponses = {
    grant_opportunities: { data: null, error: null },
    nonprofit_grant_applications: { data: null, error: null },
    grant_sources: { data: null, error: null },
  };

  // Mirrors public.nonprofit_team_role_tier. The gate asks Postgres for the
  // tier rather than mirroring the ladder in the bundle, so the mock stands in
  // for the RPC, not for a client-side table.
  const ROLE_TIERS: Record<string, number> = {
    owner: 0,
    executive_director: 0,
    admin: 1,
    director: 2,
    manager: 3,
    staff: 4,
    volunteer: 5,
  };

  /** The caller the capability gate will see. Default: an active owner. */
  const caller: {
    profileId: string | null;
    role: string | null;
    status: string;
    grantedCapabilities: string[] | 'all';
    rpcFails: boolean;
  } = {
    profileId: 'user-1',
    role: 'owner',
    status: 'active',
    grantedCapabilities: 'all',
    rpcFails: false,
  };

  const from = vi.fn((table) => {
    if (table === 'nonprofit_team') {
      const filters: Record<string, unknown> = {};
      const membership = {
        select: vi.fn(() => membership),
        eq: vi.fn((column: string, value: unknown) => {
          filters[column] = value;
          return membership;
        }),
        limit: vi.fn(() => membership),
        // The row only comes back when the caller's own filters match, so a
        // deactivated member is invisible exactly as it is under the real query.
        maybeSingle: vi.fn(async () => {
          const matches =
            filters.profile_id === caller.profileId &&
            filters.status === caller.status &&
            !!caller.role;
          return { data: matches ? { role: caller.role } : null, error: null };
        }),
      };
      return membership;
    }
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      maybeSingle: vi.fn(async () => tableResponses[table] || { data: null, error: null }),
    };
    return builder;
  });

  const rpc = vi.fn(async (fnName: string, params: Record<string, unknown>) => {
    if (caller.rpcFails) return { data: null, error: new Error('rpc unavailable') };
    if (fnName === 'user_has_capability') {
      const required = String(params.required_cap);
      return {
        data: caller.grantedCapabilities === 'all' || caller.grantedCapabilities.includes(required),
        error: null,
      };
    }
    if (fnName === 'nonprofit_team_role_tier') {
      return { data: ROLE_TIERS[String(params.input_role)] ?? 99, error: null };
    }
    return { data: null, error: null };
  });

  const getUser = vi.fn(async () => ({
    data: { user: caller.profileId ? { id: caller.profileId } : null },
    error: null,
  }));

  const resetCaller = () => {
    caller.profileId = 'user-1';
    caller.role = 'owner';
    caller.status = 'active';
    caller.grantedCapabilities = 'all';
    caller.rpcFails = false;
  };

  return { tableResponses, from, rpc, getUser, caller, resetCaller };
});

vi.mock('./events', () => ({
  eventsApi: {
    create: vi.fn(),
    list: vi.fn(),
    listRsvps: vi.fn(),
  },
}));
vi.mock('./grants', () => ({
  grantsApi: {
    create: vi.fn(),
    list: vi.fn(),
    generateProposal: vi.fn(),
    queryGoals: vi.fn(),
    upsertApplication: vi.fn(),
  },
}));
vi.mock('./campaigns', () => ({
  campaignsApi: {
    create: vi.fn(),
    listOrdered: vi.fn(),
    fetchDonations: vi.fn(),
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
vi.mock('./team', () => ({
  teamApi: {
    list: vi.fn(),
    sendInvitation: vi.fn(),
  },
}));
vi.mock('./volunteerOpportunities', () => ({
  volunteerOpportunitiesApi: {
    create: vi.fn(),
    list: vi.fn(),
    update: vi.fn(),
    countActiveVolunteers: vi.fn(),
  },
}));

const intelligenceMocks = vi.hoisted(() => ({
  mockLogAction: vi.fn().mockResolvedValue({}),
  mockResolveCapabilityRoute: vi.fn().mockResolvedValue({ data: null, error: null }),
  mockCreateWorkItem: vi.fn().mockResolvedValue({ data: { id: 'work-1' }, error: null }),
  mockGetWorkItemById: vi.fn(),
  mockApproveWorkItem: vi.fn().mockResolvedValue({ data: {}, error: null }),
  mockRejectWorkItem: vi.fn().mockResolvedValue({ data: {}, error: null }),
  mockLoadOperationalOrg: vi.fn().mockResolvedValue({
    data: { positions: [], assignments: [], capabilityRoutes: [], reportingLines: [] },
    error: null,
  }),
  mockGetOrgInsights: vi.fn().mockResolvedValue({
    data: {
      uncoveredCapabilities: [],
      missingBackups: [],
      vacantCriticalSeats: [],
      singlePointsOfFailure: [],
      overloadedLeaders: [],
    },
    error: null,
  }),
}));
const authorizeMocks = vi.hoisted(() => ({
  authorizeModelWrite: vi.fn(),
}));
const executeModelWriteMocks = vi.hoisted(() => ({
  executeModelWrite: vi.fn(),
}));
vi.mock('./assistantActions/authorizeModelWrite', () => ({
  authorizeModelWrite: authorizeMocks.authorizeModelWrite,
}));
vi.mock('./assistantActions/executeModelWrite', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./assistantActions/executeModelWrite')>();
  return {
    ...actual,
    executeModelWrite: executeModelWriteMocks.executeModelWrite,
  };
});

vi.mock('./intelligence', () => ({
  intelligenceApi: {
    logAction: intelligenceMocks.mockLogAction,
    resolveCapabilityRoute: intelligenceMocks.mockResolveCapabilityRoute,
    createWorkItem: intelligenceMocks.mockCreateWorkItem,
    getWorkItemById: intelligenceMocks.mockGetWorkItemById,
    approveWorkItem: intelligenceMocks.mockApproveWorkItem,
    rejectWorkItem: intelligenceMocks.mockRejectWorkItem,
    loadOperationalOrg: intelligenceMocks.mockLoadOperationalOrg,
    getOrgInsights: intelligenceMocks.mockGetOrgInsights,
  },
}));

vi.mock('@api/client', () => ({
  default: {
    get: vi.fn(),
    rpc: assistantActionsClientMocks.rpc,
    supabase: {
      from: assistantActionsClientMocks.from,
      auth: { getUser: assistantActionsClientMocks.getUser },
    },
  },
}));
import originalApi from '@api/client';
const api = originalApi as any;

describe('assistantActions Api', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    assistantActionsClientMocks.tableResponses.grant_opportunities = { data: null, error: null };
    assistantActionsClientMocks.tableResponses.nonprofit_grant_applications = {
      data: null,
      error: null,
    };
    assistantActionsClientMocks.tableResponses.grant_sources = { data: null, error: null };
    assistantActionsClientMocks.resetCaller();
    authorizeMocks.authorizeModelWrite.mockResolvedValue({
      allowed: false,
      writeAction: 'event-create',
      actor: 'model',
      level: 'approve',
      autonomy: 'ask',
      reason: 'autonomy_forbids_model_commit',
      message: 'This change needs your approval before Phil can make it.',
    });
    executeModelWriteMocks.executeModelWrite.mockResolvedValue({
      decision: {
        allowed: false,
        writeAction: 'event-create',
        actor: 'model',
        level: 'approve',
        autonomy: 'ask',
        reason: 'autonomy_forbids_model_commit',
        message: 'This change needs your approval before Phil can make it.',
      },
      result: null,
    });
    // Spying on console.error so tests stay clean
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('hasAction works correctly', () => {
    expect(assistantActions.hasAction('event-create')).toBe(true);
    expect(assistantActions.hasAction('unknown-action')).toBe(false);
  });

  it('execute returns error message for unknown action', async () => {
    const result = await assistantActions.execute('missing', {}, 'np-1');
    expect(result.success).toBe(false);
  });

  // The LOI vertical (T018) is declared in WRITE_ACTIONS but deliberately not mounted.
  // What a user must never see is a quiet success for a letter that was never written,
  // so the handler lookup has to refuse before any of the draft or work-item machinery
  // runs. The rest of the deferral is pinned in
  // `assistantActions/loiVerticalDeferred.test.ts`.
  it.each(['create-application-folder', 'generate-loi-docx'])(
    'execute refuses the deferred LOI action %s instead of reporting success',
    async (action) => {
      const result = await assistantActions.execute(action, { opportunity_id: 'opp-1' }, 'np-1');
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.message).toContain(action);
    },
  );

  describe('execute - NINA (Events)', () => {
    it('event-create works', async () => {
      vi.mocked(eventsApi.create).mockResolvedValue({ data: { id: 1 }, error: null });
      const result = await assistantActions.execute(
        'event-create',
        { name: 'Test', executeImmediately: true },
        'np-1',
        {},
        { allowUnsafePayloadKeys: true },
      );
      expect(result.success).toBe(true);
      expect(eventsApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Test',
          event_type: 'free',
          event_date: expect.any(String),
        }),
      );
    });

    it('event-list handles empty case', async () => {
      vi.mocked(eventsApi.list).mockResolvedValue({ data: [], error: null, count: 0 });
      const result = await assistantActions.execute(
        'event-list',
        {},
        'np-1',
        { userId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' },
        { allowUnsafePayloadKeys: true },
      );
      expect(result.isEmpty).toBe(true);
      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action_name: 'event-list',
          result: expect.objectContaining({ itemCount: 0, success: true }),
        }),
      );
    });
  });

  describe('execute - MEI (Donors)', () => {
    it('donor-add works', async () => {
      vi.mocked(financialsApi.recordIncome).mockResolvedValue({
        data: { results: [{ success: true }] },
        error: null,
      } as never);
      const result = await assistantActions.execute(
        'donor-add',
        { name: 'John', amount_cents: 10000, executeImmediately: true },
        'np-1',
        {},
        { allowUnsafePayloadKeys: true },
      );
      expect(result.success).toBe(true);
      expect(financialsApi.recordIncome).toHaveBeenCalledWith(
        'np-1',
        expect.objectContaining({
          transaction: expect.objectContaining({ donor_name: 'John', amount: 100 }),
        }),
      );
    });
  });

  describe('execute - ANNIE (Grants)', () => {
    it('grant-create works', async () => {
      vi.mocked(grantsApi.create).mockResolvedValue({ data: { id: 1 }, error: null });
      const result = await assistantActions.execute(
        'grant-create',
        { funder: 'Foundation', executeImmediately: true },
        'np-1',
        {},
        { allowUnsafePayloadKeys: true },
      );
      expect(result.success).toBe(true);
      expect(grantsApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ funder_name: 'Foundation' }),
      );
    });
  });

  describe('execute - ZARA (Campaigns)', () => {
    it('campaign-create works', async () => {
      vi.mocked(campaignsApi.create).mockResolvedValue({ data: { id: 1 }, error: null });
      const result = await assistantActions.execute(
        'campaign-create',
        { name: 'Q4 Run', goal: 50000, executeImmediately: true },
        'np-1',
        {},
        { allowUnsafePayloadKeys: true },
      );
      expect(result.success).toBe(true);
      expect(campaignsApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Q4 Run',
          goal: 50000,
          campaign_type: 'annual-fund',
          status: 'draft',
          nonprofit_id: 'np-1',
        }),
      );
      const payload = vi.mocked(campaignsApi.create).mock.calls[0][0] as Record<string, unknown>;
      expect(payload).not.toHaveProperty('goal_amount');
      expect(payload).not.toHaveProperty('created_via');
      expect(payload).not.toHaveProperty('type');
    });
  });

  describe('execute - SID (Financials)', () => {
    it('financial-budget handles missing data', async () => {
      vi.mocked(financialsApi.getActiveBudget).mockResolvedValue({
        data: null as any,
        error: null,
        count: 0,
      });
      const result = await assistantActions.execute('financial-budget', {}, 'np-1');
      expect(result.isEmpty).toBe(true);
    });
  });

  describe('execute - PHIL (Team)', () => {
    it('team-chart returns smart response', async () => {
      vi.mocked(teamApi.list).mockResolvedValue({
        data: [{ id: 1, full_name: 'Founder' }] as any,
        error: null,
        count: 1,
      });
      vi.mocked(api.get).mockResolvedValue({ data: { org_chart: { nodes: [] } }, error: null });

      const result = await assistantActions.execute('team-chart', {}, 'np-1');
      expect(result.success).toBe(true);
    });

    it('team-invite handles missing email', async () => {
      const result = await assistantActions.execute('team-invite', {}, 'np-1');
      expect(result.success).toBe(false);
      expect(result.message).toContain('need an email');
    });
  });

  describe('execute - PHIL (Volunteers)', () => {
    it('volunteer-opportunity-create publishes active by default and persists full shift, address, and outreach fields', async () => {
      vi.mocked(volunteerOpportunitiesApi.create).mockResolvedValue({
        data: { id: 'opp-1' } as never,
        error: null,
      });
      vi.mocked(volunteerOpportunitiesApi.countActiveVolunteers).mockResolvedValueOnce({
        count: 0,
        error: null,
      });

      const result = await assistantActions.execute(
        'volunteer-opportunity-create',
        {
          title: 'Wednesday Community Food Drive',
          location: 'San Lorenzo Family Help Center',
          address: '450 Paseo Grande',
          city: 'San Lorenzo',
          state: 'CA',
          zip: '94580',
          startDate: '2026-12-16',
          startTime: '8:00 AM',
          endTime: '5:00 PM',
          roles: 'Sorting donations, packing grocery boxes',
          requirements: 'Closed-toe shoes required; able to lift 20 lbs.',
          contactName: 'Maria Lopez',
          contactEmail: 'maria@mindlight.studio',
          volunteersNeeded: 10,
          notifyVolunteerList: true,
          executeImmediately: true,
        },
        'np-1',
        {},
        { allowUnsafePayloadKeys: true },
      );

      expect(result.success).toBe(true);
      expect(volunteerOpportunitiesApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofit_id: 'np-1',
          title: 'Wednesday Community Food Drive',
          category: 'food_distribution',
          icon: '🍽️',
          location: 'San Lorenzo Family Help Center',
          address: '450 Paseo Grande',
          city: 'San Lorenzo',
          state: 'CA',
          zip: '94580',
          is_virtual: false,
          start_date: '2026-12-16',
          end_date: '2026-12-16',
          volunteers_needed: 10,
          status: 'active',
          skills_needed: ['Sorting donations', 'packing grocery boxes'],
          requirements: 'Closed-toe shoes required; able to lift 20 lbs.',
          contact_name: 'Maria Lopez',
          contact_email: 'maria@mindlight.studio',
          recurrence_details: expect.objectContaining({
            source: 'phil_orchestration',
            startTime: '8:00 AM',
            endTime: '5:00 PM',
            notifyVolunteerList: true,
          }),
        }),
      );
      expect(result.message).toContain('/volunteer/np-1');
      expect(result.message).toContain('Volunteers > Import Volunteers');
    });

    it('volunteer-opportunity-create reports active volunteer roster count when volunteers exist', async () => {
      vi.mocked(volunteerOpportunitiesApi.create).mockResolvedValue({
        data: { id: 'opp-2' } as never,
        error: null,
      });
      vi.mocked(volunteerOpportunitiesApi.countActiveVolunteers).mockResolvedValueOnce({
        count: 14,
        error: null,
      });

      const result = await assistantActions.execute(
        'volunteer-opportunity-create',
        {
          eventName: 'Annual Gala',
          roles: 'Check-in, cleanup',
          capacity: 12,
          status: 'draft',
          notifyVolunteerList: true,
          executeImmediately: true,
        },
        'np-1',
        {},
        { allowUnsafePayloadKeys: true },
      );

      expect(result.success).toBe(true);
      expect(volunteerOpportunitiesApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofit_id: 'np-1',
          title: 'Volunteer signup for Annual Gala',
          volunteers_needed: 12,
          status: 'draft',
          skills_needed: ['Check-in', 'cleanup'],
        }),
      );
      expect(result.message).toContain('**14** active volunteers');
    });
  });

  describe('execute - logging behavior', () => {
    it('logs write actions when user context provided', async () => {
      vi.mocked(eventsApi.create).mockResolvedValue({ data: { id: 1 }, error: null });
      await assistantActions.execute(
        'event-create',
        { executeImmediately: true },
        'np-1',
        { userId: 'user-1' },
        { allowUnsafePayloadKeys: true },
      );

      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({ action_name: 'event-create', reversible: true }),
      );
    });

    it('includes conversation and task correlation when provided', async () => {
      vi.mocked(eventsApi.create).mockResolvedValue({ data: { id: 1 }, error: null });
      const conv = 'bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee';
      await assistantActions.execute(
        'event-create',
        { executeImmediately: true, name: 'Gala' },
        'np-1',
        { userId: 'user-1', conversationId: conv, taskId: 'task-99' },
        { allowUnsafePayloadKeys: true },
      );
      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({
          conversation_id: conv,
          result: expect.objectContaining({ taskId: 'task-99' }),
        }),
      );
    });

    it('logs when approval draft storage fails', async () => {
      intelligenceMocks.mockCreateWorkItem.mockResolvedValueOnce({
        data: null,
        error: new Error('queue offline'),
      });
      await assistantActions.execute('event-create', { name: 'Gala' }, 'np-1', {
        userId: 'user-1',
        assistantKey: 'events',
      });
      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({ action_name: 'event-create-draft-failed' }),
      );
    });

    it('logs failed writes with a failed action_name suffix', async () => {
      vi.mocked(eventsApi.create).mockResolvedValue({
        data: null,
        error: new Error('rls'),
      });
      await assistantActions.execute(
        'event-create',
        { name: 'Gala', executeImmediately: true },
        'np-1',
        { userId: 'user-1' },
        { allowUnsafePayloadKeys: true },
      );
      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({ action_name: 'event-create-failed', reversible: false }),
      );
    });
  });

  describe('capability enforcement', () => {
    const caller = assistantActionsClientMocks.caller;

    it('refuses a staff-tier caller who does not hold the capability, and says why', async () => {
      caller.role = 'staff';
      // The default staff capability set from nonprofit_team_default_capabilities:
      // no financial_command_center, which is what `donations` RLS requires.
      caller.grantedCapabilities = [
        'feature:core_dashboard',
        'feature:impact_crm',
        'feature:volunteer_management',
        'feature:phil_ai',
        'feature:impact_reporting',
      ];

      const result = await assistantActions.execute(
        'donor-add',
        { name: 'John', amount: 100, executeImmediately: true },
        'np-1',
        { userId: 'user-1', assistantKey: 'donors' },
        { allowUnsafePayloadKeys: true },
      );

      // A clean, renderable refusal: not a throw, not a silent no-op, and the
      // message names the permission so the UI can tell the user what to ask for.
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.message).toContain('donors.record');
      expect(result.message).toContain('feature:financial_command_center');
      // Neither the write nor the approval draft happened.
      expect(financialsApi.createDonations).not.toHaveBeenCalled();
      expect(financialsApi.recordIncome).not.toHaveBeenCalled();
      expect(intelligenceMocks.mockCreateWorkItem).not.toHaveBeenCalled();
      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action_name: 'donor-add-capability-denied',
          result: expect.objectContaining({
            success: false,
            reason: 'missing_capability',
            capabilityKey: 'donors.record',
          }),
        }),
      );
    });

    it('refuses on the role floor even when the capability was granted explicitly', async () => {
      // Settings can grant a capability to anyone. The tier floor is what stops
      // a staff row from reaching an owner-tier action anyway.
      caller.role = 'staff';
      caller.grantedCapabilities = 'all';

      const result = await assistantActions.execute(
        'sid-vendor-add',
        { name: 'Acme Supplies', executeImmediately: true },
        'np-1',
        { userId: 'user-1', assistantKey: 'financial' },
        { allowUnsafePayloadKeys: true },
      );

      expect(result.success).toBe(false);
      expect(result.message).toContain('staff');
      expect(result.message).toContain('financials.vendors');
      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action_name: 'sid-vendor-add-capability-denied',
          result: expect.objectContaining({ reason: 'role_tier_too_low' }),
        }),
      );
    });

    it('refuses a deactivated member who still holds an owner row', async () => {
      caller.role = 'owner';
      caller.status = 'inactive';

      const result = await assistantActions.execute(
        'campaign-create',
        { name: 'Q4 Run', executeImmediately: true },
        'np-1',
        { userId: 'user-1', assistantKey: 'campaigns' },
        { allowUnsafePayloadKeys: true },
      );

      expect(result.success).toBe(false);
      expect(result.message).toContain('active membership');
      expect(campaignsApi.create).not.toHaveBeenCalled();
    });

    it('refuses when the caller is not authenticated', async () => {
      caller.profileId = null;

      const result = await assistantActions.execute(
        'event-create',
        { name: 'Gala', executeImmediately: true },
        'np-1',
        {},
        { allowUnsafePayloadKeys: true },
      );

      expect(result.success).toBe(false);
      expect(eventsApi.create).not.toHaveBeenCalled();
    });

    it('fails closed when the capability RPC errors', async () => {
      caller.rpcFails = true;

      const result = await assistantActions.execute(
        'event-create',
        { name: 'Gala', executeImmediately: true },
        'np-1',
        {},
        { allowUnsafePayloadKeys: true },
      );

      expect(result.success).toBe(false);
      expect(eventsApi.create).not.toHaveBeenCalled();
    });

    it('leaves read actions untouched', async () => {
      caller.role = 'volunteer';
      caller.grantedCapabilities = [];
      vi.mocked(eventsApi.list).mockResolvedValue({ data: [], error: null, count: 0 });

      const result = await assistantActions.execute('event-list', {}, 'np-1');
      expect(result.isEmpty).toBe(true);
    });
  });

  describe('draft + approval flow', () => {
    it('drafts write actions into a work item by default', async () => {
      const result = await assistantActions.execute(
        'event-create',
        { name: 'Board Dinner' },
        'np-1',
        {
          userId: 'user-1',
          assistantKey: 'events',
        },
      );

      expect(result.success).toBe(true);
      expect(intelligenceMocks.mockCreateWorkItem).toHaveBeenCalled();
      expect(eventsApi.create).not.toHaveBeenCalled();
    });

    it('strips approvalAssigneeProfileId from draft payload and sets assigned_to', async () => {
      const approver = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
      intelligenceMocks.mockResolveCapabilityRoute.mockResolvedValueOnce({
        data: { owner: { assignment: { profile_id: 'profile-owner' } } },
        error: null,
      });

      await assistantActions.execute(
        'event-create',
        { name: 'Gala', approvalAssigneeProfileId: approver },
        'np-1',
        { userId: 'user-1', assistantKey: 'events' },
      );

      expect(intelligenceMocks.mockCreateWorkItem).toHaveBeenCalledWith(
        expect.objectContaining({
          assigned_to: approver,
          draft_action: expect.objectContaining({
            payload: expect.objectContaining({ name: 'Gala' }),
          }),
        }),
      );
      const call = intelligenceMocks.mockCreateWorkItem.mock.calls[0][0] as {
        draft_action: { payload: Record<string, unknown> };
      };
      expect(call.draft_action.payload).not.toHaveProperty('approvalAssigneeProfileId');
    });

    it('ignores skipApproval in payload unless explicitly trusted', async () => {
      const result = await assistantActions.execute(
        'event-create',
        { name: 'Injected', skipApproval: true },
        'np-1',
        { userId: 'user-1', assistantKey: 'events' },
      );

      expect(result.success).toBe(true);
      expect(intelligenceMocks.mockCreateWorkItem).toHaveBeenCalled();
      expect(eventsApi.create).not.toHaveBeenCalled();
    });

    it('sanitizes AI-originated volunteer signup payloads, preserves active status, and keeps them in approval', async () => {
      const result = await assistantActions.execute(
        'volunteer-opportunity-create',
        {
          eventName: 'Annual Gala',
          executeImmediately: true,
          skipApproval: true,
          status: 'active',
        },
        'np-1',
        { userId: 'user-1', assistantKey: 'volunteers' },
        { fromAiToolSuggestion: true, allowUnsafePayloadKeys: true },
      );

      expect(result.success).toBe(true);
      expect(intelligenceMocks.mockCreateWorkItem).toHaveBeenCalledWith(
        expect.objectContaining({
          assistant_key: 'volunteers',
          capability_key: 'volunteers.intake',
          draft_action: expect.objectContaining({
            actionName: 'volunteer-opportunity-create',
            payload: expect.objectContaining({
              eventName: 'Annual Gala',
              status: 'active',
            }),
          }),
        }),
      );
      const queued = intelligenceMocks.mockCreateWorkItem.mock.calls.at(-1)?.[0] as {
        draft_action: { payload: Record<string, unknown> };
      };
      expect(queued.draft_action.payload).not.toHaveProperty('executeImmediately');
      expect(queued.draft_action.payload).not.toHaveProperty('skipApproval');
      expect(volunteerOpportunitiesApi.create).not.toHaveBeenCalled();
    });

    it('executes a queued work item on approval', async () => {
      intelligenceMocks.mockGetWorkItemById.mockResolvedValueOnce({
        data: {
          id: 'work-1',
          nonprofit_id: 'np-1',
          assistant_key: 'events',
          status: 'pending_approval',
          conversation_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          task_id: 'task-wi',
          draft_action: {
            actionName: 'event-create',
            nonprofitId: 'np-1',
            payload: { name: 'Annual Gala' },
          },
        },
        error: null,
      });
      vi.mocked(eventsApi.create).mockResolvedValue({ data: { id: 3 }, error: null });

      const result = await assistantActions.executeWorkItem('work-1', { userId: 'approver-1' });

      expect(result.success).toBe(true);
      expect(eventsApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Annual Gala' }),
      );
      expect(intelligenceMocks.mockApproveWorkItem).toHaveBeenCalled();
      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action_name: 'event-create',
          conversation_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          result: expect.objectContaining({ taskId: 'task-wi', workItemId: 'work-1' }),
        }),
      );
    });

    it('logs work item execution when handler fails', async () => {
      intelligenceMocks.mockGetWorkItemById.mockResolvedValueOnce({
        data: {
          id: 'work-2',
          nonprofit_id: 'np-1',
          assistant_key: 'events',
          status: 'pending_approval',
          draft_action: {
            actionName: 'event-create',
            nonprofitId: 'np-1',
            payload: { name: 'Fail' },
          },
        },
        error: null,
      });
      vi.mocked(eventsApi.create).mockResolvedValue({
        data: null,
        error: new Error('blocked'),
      });
      const result = await assistantActions.executeWorkItem('work-2', { userId: 'approver-1' });
      expect(result.success).toBe(false);
      // The approval gate runs before the handler, so approve is called exactly
      // once to claim the decision. The handler then fails, so the outcome is
      // never recorded: no second call carrying an executedResult. The item is
      // left approved and un-executed.
      expect(intelligenceMocks.mockApproveWorkItem).toHaveBeenCalledTimes(1);
      expect(intelligenceMocks.mockApproveWorkItem).not.toHaveBeenCalledWith(
        expect.objectContaining({ executedResult: expect.anything() }),
      );
      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({ action_name: 'event-create-execute-failed' }),
      );
    });

    it('does not run the handler when the approval gate rejects the caller', async () => {
      // The governance invariant: `work-item-approve` enforces the approver
      // floor server-side (requireOperatorAccess(..., 'approver')). If it
      // rejects, the drafted side effect must never happen. Regression guard for
      // the ordering bug where the handler ran first and the rejection was
      // swallowed, landing the write for a member below the floor.
      intelligenceMocks.mockGetWorkItemById.mockResolvedValueOnce({
        data: {
          id: 'work-3',
          nonprofit_id: 'np-1',
          assistant_key: 'events',
          status: 'pending_approval',
          draft_action: {
            actionName: 'event-create',
            nonprofitId: 'np-1',
            payload: { name: 'Unauthorised Gala' },
          },
        },
        error: null,
      });
      intelligenceMocks.mockApproveWorkItem.mockResolvedValueOnce({
        data: null,
        error: new Error('Your role does not allow this Phil operator action.'),
      });

      const result = await assistantActions.executeWorkItem('work-3', { userId: 'volunteer-1' });

      expect(result.success).toBe(false);
      expect(eventsApi.create).not.toHaveBeenCalled();
      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({ action_name: 'event-create-approval-denied' }),
      );
    });

    it('refuses to re-execute a work item that is already executed', async () => {
      // The stale-UI guard: another approver already decided (and ran) this row,
      // so a stale Approve button must never re-run the side effect. The freshly
      // fetched status is `executed`, which is not executable here.
      intelligenceMocks.mockGetWorkItemById.mockResolvedValueOnce({
        data: {
          id: 'work-4',
          nonprofit_id: 'np-1',
          assistant_key: 'events',
          status: 'executed',
          draft_action: {
            actionName: 'event-create',
            nonprofitId: 'np-1',
            payload: { name: 'Already Ran Gala' },
          },
        },
        error: null,
      });

      const result = await assistantActions.executeWorkItem('work-4', { userId: 'approver-1' });

      expect(result.success).toBe(false);
      expect(result.message).toContain('already been decided');
      expect(eventsApi.create).not.toHaveBeenCalled();
      expect(intelligenceMocks.mockApproveWorkItem).not.toHaveBeenCalled();
    });

    it('refuses to re-execute a work item that has been rejected', async () => {
      intelligenceMocks.mockGetWorkItemById.mockResolvedValueOnce({
        data: {
          id: 'work-5',
          nonprofit_id: 'np-1',
          assistant_key: 'events',
          status: 'rejected',
          draft_action: {
            actionName: 'event-create',
            nonprofitId: 'np-1',
            payload: { name: 'Rejected Gala' },
          },
        },
        error: null,
      });

      const result = await assistantActions.executeWorkItem('work-5', { userId: 'approver-1' });

      expect(result.success).toBe(false);
      expect(result.message).toContain('already been decided');
      expect(eventsApi.create).not.toHaveBeenCalled();
      expect(intelligenceMocks.mockApproveWorkItem).not.toHaveBeenCalled();
    });

    it('refuses to re-execute a work item that is already approved', async () => {
      intelligenceMocks.mockGetWorkItemById.mockResolvedValueOnce({
        data: {
          id: 'work-6',
          nonprofit_id: 'np-1',
          assistant_key: 'events',
          status: 'approved',
          draft_action: {
            actionName: 'event-create',
            nonprofitId: 'np-1',
            payload: { name: 'Approved Gala' },
          },
        },
        error: null,
      });

      const result = await assistantActions.executeWorkItem('work-6', { userId: 'approver-1' });

      expect(result.success).toBe(false);
      expect(result.message).toContain('already been decided');
      expect(eventsApi.create).not.toHaveBeenCalled();
      expect(intelligenceMocks.mockApproveWorkItem).not.toHaveBeenCalled();
    });

    it('rejects grant-save drafts when the decision is not pursue', async () => {
      const result = await assistantActions.execute(
        'grant-save-to-workspace',
        {
          grantOpportunityId: 'grant-1',
          pursuitAssessment: {
            decisionStatus: 'monitor',
            missingVerifiedInputs: [],
          },
        },
        'np-1',
      );

      expect(result.success).toBe(false);
      expect(result.message).toContain('verified pursue recommendation');
      expect(intelligenceMocks.mockCreateWorkItem).not.toHaveBeenCalled();
    });

    it('drafts grant-save-to-workspace through the approval queue after validation', async () => {
      assistantActionsClientMocks.tableResponses.grant_opportunities = {
        data: {
          id: 'grant-1',
          title: 'Education Innovation Grant',
          amount_min: 10000,
          amount_max: 50000,
          processing_state: 'ready',
          grant_source_id: 'source-1',
          source_id: 'external-1',
          funder_name: 'Ford Foundation',
        },
        error: null,
      };
      assistantActionsClientMocks.tableResponses.nonprofit_grant_applications = {
        data: null,
        error: null,
      };
      assistantActionsClientMocks.tableResponses.grant_sources = {
        data: {
          id: 'source-1',
          name: 'California State Grants',
          enabled: true,
          last_run_stats: { probe_status: 'passed' },
        },
        error: null,
      };
      intelligenceMocks.mockResolveCapabilityRoute.mockResolvedValue({
        data: {
          owner: { assignment: { profile_id: 'profile-owner' } },
          approver: { assignment: { profile_id: 'profile-approver' } },
        },
        error: null,
      });

      const result = await assistantActions.execute(
        'grant-save-to-workspace',
        {
          title: 'Education Innovation Grant',
          grantOpportunityId: 'grant-1',
          pursuitAssessment: {
            decisionStatus: 'pursue',
            missingVerifiedInputs: [],
            verifiedReasons: ['Verified grant fit.'],
            verifiedBlockers: [],
            verifiedMetrics: [],
          },
        },
        'np-1',
        {
          userId: 'user-1',
          assistantKey: 'grants',
        },
      );

      expect(result.success).toBe(true);
      expect(intelligenceMocks.mockCreateWorkItem).toHaveBeenCalledWith(
        expect.objectContaining({
          assistant_key: 'grants',
          capability_key: 'grants.submission',
          draft_action: expect.objectContaining({
            actionName: 'grant-save-to-workspace',
          }),
        }),
      );
      expect(vi.mocked(grantsApi.upsertApplication)).not.toHaveBeenCalled();
    });

    it('executes grant-save-to-workspace from an approved work item', async () => {
      assistantActionsClientMocks.tableResponses.grant_opportunities = {
        data: {
          id: 'grant-1',
          title: 'Education Innovation Grant',
          amount_min: 10000,
          amount_max: 50000,
          processing_state: 'ready',
          grant_source_id: 'source-1',
          source_id: 'external-1',
          funder_name: 'Ford Foundation',
        },
        error: null,
      };
      assistantActionsClientMocks.tableResponses.nonprofit_grant_applications = {
        data: {
          id: 'app-1',
          status: 'identified',
          writing_progress: { existing: true },
        },
        error: null,
      };
      assistantActionsClientMocks.tableResponses.grant_sources = {
        data: {
          id: 'source-1',
          name: 'California State Grants',
          enabled: true,
          last_run_stats: { probe_status: 'passed' },
        },
        error: null,
      };
      intelligenceMocks.mockResolveCapabilityRoute.mockResolvedValue({
        data: {
          owner: { assignment: { profile_id: 'profile-owner' } },
          approver: { assignment: { profile_id: 'profile-approver' } },
        },
        error: null,
      });
      intelligenceMocks.mockGetWorkItemById.mockResolvedValueOnce({
        data: {
          id: 'work-2',
          nonprofit_id: 'np-1',
          assistant_key: 'grants',
          status: 'pending_approval',
          draft_action: {
            actionName: 'grant-save-to-workspace',
            nonprofitId: 'np-1',
            payload: {
              grantOpportunityId: 'grant-1',
              selectedByUserAt: '2026-03-31T00:00:00.000Z',
              pursuitAssessment: {
                decisionStatus: 'pursue',
                missingVerifiedInputs: [],
                verifiedReasons: ['Verified grant fit.'],
                verifiedBlockers: [],
                verifiedMetrics: [],
                assistantRunId: 'run-1',
              },
            },
          },
        },
        error: null,
      });
      vi.mocked(grantsApi.upsertApplication).mockResolvedValue({
        data: { id: 'app-1' },
        error: null,
      });

      const result = await assistantActions.executeWorkItem('work-2', { userId: 'approver-1' });

      expect(result.success).toBe(true);
      expect(vi.mocked(grantsApi.upsertApplication)).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'app-1',
          nonprofit_id: 'np-1',
          grant_opportunity_id: 'grant-1',
          amount_requested: 50000,
          writing_progress: expect.objectContaining({
            existing: true,
            philPursuit: expect.objectContaining({
              decisionStatus: 'pursue',
              assistantRunId: 'run-1',
            }),
          }),
        }),
        'nonprofit_id,grant_opportunity_id',
      );
      expect(intelligenceMocks.mockApproveWorkItem).toHaveBeenCalledWith(
        expect.objectContaining({ workItemId: 'work-2' }),
      );
    });
  });

  describe('model write gate (C1.1 / C1.2)', () => {
    it('drafts when the server refuses a model commit at ask, and records the levels', async () => {
      const result = await assistantActions.execute('event-create', { name: 'Gala' }, 'np-1', {
        userId: 'user-1',
        assistantKey: 'events',
      });

      expect(result.success).toBe(true);
      expect(eventsApi.create).not.toHaveBeenCalled();
      expect(intelligenceMocks.mockCreateWorkItem).toHaveBeenCalled();
      expect(executeModelWriteMocks.executeModelWrite).toHaveBeenCalledWith({
        action: 'event-create',
        nonprofitId: 'np-1',
        payload: { name: 'Gala' },
      });
      expect(authorizeMocks.authorizeModelWrite).not.toHaveBeenCalled();
      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action_name: 'event-create-draft',
          result: expect.objectContaining({
            autonomy_level: 'ask',
            write_level: 'approve',
            actor: 'model',
            gate_reason: 'autonomy_forbids_model_commit',
          }),
        }),
      );
    });

    it('executes on Edge when the server allows a model commit, not via the client handler', async () => {
      authorizeMocks.authorizeModelWrite.mockResolvedValue({
        allowed: true,
        writeAction: 'event-create',
        actor: 'model',
        level: 'approve',
        autonomy: 'full',
        reason: null,
        message: '',
      });
      executeModelWriteMocks.executeModelWrite.mockResolvedValue({
        decision: {
          allowed: true,
          writeAction: 'event-create',
          actor: 'model',
          level: 'approve',
          autonomy: 'full',
          reason: null,
          message: '',
        },
        result: {
          success: true,
          data: { id: 'evt-1' },
          message: 'created',
        },
      });

      const result = await assistantActions.execute('event-create', { name: 'Gala' }, 'np-1', {
        userId: 'user-1',
        assistantKey: 'events',
      });

      expect(result.success).toBe(true);
      expect(executeModelWriteMocks.executeModelWrite).toHaveBeenCalledWith({
        action: 'event-create',
        nonprofitId: 'np-1',
        payload: { name: 'Gala' },
      });
      expect(eventsApi.create).not.toHaveBeenCalled();
      expect(intelligenceMocks.mockCreateWorkItem).not.toHaveBeenCalled();
      expect(intelligenceMocks.mockLogAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action_name: 'event-create',
          result: expect.objectContaining({
            autonomy_level: 'full',
            write_level: 'approve',
            actor: 'model',
          }),
        }),
      );
    });

    it('commits campaign-create on Edge, not via the client handler', async () => {
      executeModelWriteMocks.executeModelWrite.mockResolvedValue({
        decision: {
          allowed: true,
          writeAction: 'campaign-create',
          actor: 'model',
          level: 'approve',
          autonomy: 'full',
          reason: null,
          message: '',
        },
        result: {
          success: true,
          data: { id: 'cmp-1' },
          message: 'created',
        },
      });

      const result = await assistantActions.execute(
        'campaign-create',
        { name: 'Spring Drive' },
        'np-1',
        { userId: 'user-1', assistantKey: 'campaigns' },
      );

      expect(result.success).toBe(true);
      expect(executeModelWriteMocks.executeModelWrite).toHaveBeenCalledWith({
        action: 'campaign-create',
        nonprofitId: 'np-1',
        payload: { name: 'Spring Drive' },
      });
      expect(campaignsApi.create).not.toHaveBeenCalled();
      expect(intelligenceMocks.mockCreateWorkItem).not.toHaveBeenCalled();
    });

    it('does not consult the model gate for a trusted human run-now', async () => {
      vi.mocked(eventsApi.create).mockResolvedValue({ data: { id: 1 }, error: null });
      await assistantActions.execute(
        'event-create',
        { executeImmediately: true, name: 'Gala' },
        'np-1',
        { userId: 'user-1' },
        { allowUnsafePayloadKeys: true },
      );
      expect(authorizeMocks.authorizeModelWrite).not.toHaveBeenCalled();
      expect(executeModelWriteMocks.executeModelWrite).not.toHaveBeenCalled();
      expect(eventsApi.create).toHaveBeenCalled();
    });
  });
});

describe('canExecuteWorkItemDraft', () => {
  /**
   * The read-side twin of `executeWorkItem`. It exists so the trail can stop
   * offering Approve on rows that would answer "this draft action no longer has
   * an execution handler", which is what every work item bridged between
   * 2026-07-25 and 2026-07-29 does.
   */
  it('says yes only when the stored draft names a handler that really exists', () => {
    expect(
      assistantActions.canExecuteWorkItemDraft({
        id: 'wi-1',
        nonprofit_id: 'org-1',
        draft_action: { actionName: 'event-create', payload: {}, nonprofitId: 'org-1' },
      }),
    ).toBe(true);
  });

  it('says no to the verbatim task-action shape the July bridge wrote', () => {
    expect(
      assistantActions.canExecuteWorkItemDraft({
        id: 'wi-2',
        nonprofit_id: 'org-1',
        draft_action: { target: 'map.visibility.program', params: { programId: 'p1' } },
      }),
    ).toBe(false);
  });

  it('says no when the draft names an action nobody implements', () => {
    expect(
      assistantActions.canExecuteWorkItemDraft({
        id: 'wi-3',
        nonprofit_id: 'org-1',
        draft_action: {
          actionName: 'grant-application-compose',
          payload: {},
          nonprofitId: 'org-1',
        },
      }),
    ).toBe(false);
  });

  it('fails closed on an empty, absent or malformed draft', () => {
    expect(assistantActions.canExecuteWorkItemDraft({ id: 'a', draft_action: {} })).toBe(false);
    expect(assistantActions.canExecuteWorkItemDraft({ id: 'b' })).toBe(false);
    expect(assistantActions.canExecuteWorkItemDraft({ id: 'c', draft_action: [] })).toBe(false);
    expect(assistantActions.canExecuteWorkItemDraft({ id: 'd', draft_action: null })).toBe(false);
  });
});
