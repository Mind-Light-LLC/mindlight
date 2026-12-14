import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearinghouseApi,
  findStakeholderRoom,
  grantsApi,
  roomsForStakeholder,
  stakeholderPrincipalsApi,
  stakeholderWorkspacesApi,
  type StakeholderCardDefinition,
  type TeamVolunteerShiftHold,
} from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from '../stakeholderCardProjections';
import { resolveActionsForCard } from './cardActionRegistry';
import type { CardActionExecutionContext } from './cardActionTypes';
import { NONPROFIT_CARD_ACTIONS } from './nonprofitCardActions';

function buildCtx(
  card: StakeholderCardDefinition,
  overrides?: Partial<CardActionExecutionContext>,
): CardActionExecutionContext {
  return {
    principalKind: 'nonprofit',
    principalId: 'prin-nonprofit-1',
    workspaceScopeId: 'mind-light-test-nonprofit:preview:nonprofit',
    targetNonprofitId: 'mind-light-test-nonprofit',
    orgName: 'San Lorenzo Family Help Center',
    card,
    data: deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE),
    formValues: {},
    ...overrides,
  };
}

function findCard(roomKey: string, cardKey: string): StakeholderCardDefinition {
  const room = findStakeholderRoom('nonprofit', roomKey);
  if (!room) throw new Error(`Missing nonprofit room ${roomKey}`);
  const card = room.cards.find((c) => c.key === cardKey);
  if (!card) throw new Error(`Missing card ${cardKey} in room ${roomKey}`);
  return card;
}

describe('NONPROFIT_CARD_ACTIONS end-to-end across all 8 rooms and 33 cards', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves explicit NONPROFIT_CARD_ACTIONS (zero fallback) and executes every card across all 8 rooms', async () => {
    const rooms = roomsForStakeholder('nonprofit').filter(
      (r) => r.key !== 'settings' && r.key !== 'fiduciary-log',
    );
    expect(rooms.map((r) => r.key)).toEqual([
      'home',
      'financials',
      'grants',
      'donors',
      'programs',
      'events',
      'verification',
      'team',
    ]);

    const nonprofitIds = new Set(NONPROFIT_CARD_ACTIONS.map((s) => s.id));
    let cardSlotsVerified = 0;

    for (const room of rooms) {
      for (const card of room.cards) {
        cardSlotsVerified += 1;
        const resolved = resolveActionsForCard('nonprofit', card);
        expect(resolved.length).toBeGreaterThan(0);
        expect(resolved.every((a) => !a.id.startsWith('record-entry-'))).toBe(true);

        const explicit = resolved.find((a) => nonprofitIds.has(a.id));
        expect(
          explicit,
          `Expected explicit nonprofit spec for ${room.key}/${card.key}`,
        ).toBeDefined();
        if (!explicit) continue;

        const ctx = buildCtx(card);
        const label = explicit.buttonLabel(ctx);
        expect(label.length).toBeGreaterThan(3);
        expect(label).not.toContain('\u2014');

        const env = explicit.buildEnvelope(ctx);
        expect(env.title).not.toContain('\u2014');
        expect(env.subtitle).not.toContain('\u2014');
        expect(env.citations.length).toBeGreaterThan(0);
        expect(env.beforeDiff[0]?.value.length).toBeGreaterThan(0);
        expect(env.afterDiff[0]?.value.length).toBeGreaterThan(0);

        const res = await explicit.execute(ctx);
        expect(res.ok).toBe(true);
        expect(res.summary.length).toBeGreaterThan(4);
        expect(res.summary).not.toContain('\u2014');
        expect(res.appendedRow).toBeDefined();
        expect(res.appendedRow?.title.length).toBeGreaterThan(2);
        expect(res.appendedRow?.amountDisplay.length).toBeGreaterThan(0);
      }
    }

    expect(cardSlotsVerified).toBe(33);
    expect(NONPROFIT_CARD_ACTIONS.length).toBe(31);
  });

  it('enforces Important Task categories, Form 990 workpaper labeling, Zero-PII intake, and zero SMS YES policy', async () => {
    const byKey = (roomKey: string, cardKey: string) => {
      const card = findCard(roomKey, cardKey);
      const spec = resolveActionsForCard('nonprofit', card).find((a) =>
        NONPROFIT_CARD_ACTIONS.some((n) => n.id === a.id),
      );
      if (!spec) throw new Error(`No nonprofit spec for ${cardKey}`);
      return { card, spec };
    };

    expect(byKey('financials', 'approve-bill').spec.importantTask).toBe('money_movement');
    expect(byKey('financials', 'restricted-funds').spec.importantTask).toBe(
      'restricted_fund_release',
    );
    expect(byKey('grants', 'grant-report-prep').spec.importantTask).toBe('grant_submission');
    expect(byKey('grants', 'stakeholder-partners').spec.importantTask).toBe(
      'role_or_access_change',
    );
    expect(byKey('events', 'publish-shifts').spec.importantTask).toBe('external_publication');
    expect(byKey('team', 'people').spec.importantTask).toBe('role_or_access_change');

    const workpaper = byKey('verification', 'charity-990-part9-preview');
    const wpRes = await workpaper.spec.execute(buildCtx(workpaper.card));
    expect(wpRes.summary).toContain('Form 990 tax filing workpaper');
    expect(wpRes.appendedRow?.title).toContain('Form 990 tax filing workpaper');

    const intake = byKey('programs', 'charity-intake-velocity');
    const intakeRes = await intake.spec.execute(
      buildCtx(intake.card, { formValues: { scans: '112' } }),
    );
    expect(intakeRes.summary).toContain('Zero-PII');
    expect(intakeRes.appendedRow?.amountDisplay).toBe('112 QR check-ins');

    const policy = byKey('team', 'charity-approver-matrix');
    const policyEnv = policy.spec.buildEnvelope(
      buildCtx(policy.card, { formValues: { threshold: '5000' } }),
    );
    expect(policyEnv.title).toContain('$5,000');
    expect(policyEnv.subtitle).toContain('zero SMS YES keyword approvals');

    const smsSeat = byKey('team', 'charity-imessage-seats');
    const smsRes = await smsSeat.spec.execute(
      buildCtx(smsSeat.card, { formValues: { phone: '+14155550199', holder: 'Finance Lead' } }),
    );
    expect(smsRes.summary).toContain('+14155550199');
    expect(smsRes.summary).toContain('authenticated web verification links');
  });

  it('wires real @api mutations on live scopes and fails closed when writes fail or target IDs are missing', async () => {
    vi.spyOn(stakeholderWorkspacesApi, 'listCustomWorkspaces').mockResolvedValue([]);
    const createWsSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'createCustomWorkspace')
      .mockResolvedValue({
        id: 'ws-np-live-1',
        workspaceScopeId: 'np-live-1',
        scopeKind: 'nonprofit',
        slug: 'cold-chain-ledger',
        label: 'Cold Chain Ledger',
        iconName: 'Layers',
        colorId: 'iris',
        sourceMode: 'csv',
        schemaColumns: [],
        provenanceSummary: 'Authenticated workspace',
        sortOrder: 0,
        createdBy: 'u-1',
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      });
    vi.spyOn(grantsApi, 'listApplications').mockResolvedValue({
      data: [{ id: 'app-live-44' }],
      error: null,
      count: 1,
      hasMore: false,
    });
    const snapshotSpy = vi
      .spyOn(clearinghouseApi, 'submitUnifiedGrantSnapshot')
      .mockResolvedValue({ data: null, error: null });
    const inviteSpy = vi
      .spyOn(stakeholderPrincipalsApi, 'issueStakeholderInviteLink')
      .mockResolvedValue({ data: null, error: null });

    const mockHold: TeamVolunteerShiftHold = {
      id: 'hold-live-9',
      corporate_principal_id: 'corp-1',
      nonprofit_id: 'np-live-1',
      tenant_id: 'np-live-1',
      opportunity_id: null,
      shift_title: 'Acme Pantry Team',
      shift_starts_at: '2026-12-20T17:00:00.000Z',
      spots_held: 12,
      staged_grant_cents: 300000,
      source_channel: 'web',
      ab488_verified: true,
      status: 'approved',
      governed_action_id: null,
      requested_by: 'u-1',
      approved_by: 'u-2',
      hold_expires_at: null,
      receipt_digest: 'sha256-ok',
      created_at: '2026-12-10T10:00:00.000Z',
      updated_at: '2026-12-10T12:00:00.000Z',
      deleted_at: null,
    };
    const holdSpy = vi
      .spyOn(clearinghouseApi, 'approveTeamVolunteerShiftHold')
      .mockResolvedValue({ data: mockHold, error: null });

    const liveOverrides: Partial<CardActionExecutionContext> = {
      workspaceScopeId: 'np-live-1',
      targetNonprofitId: 'np-live-1',
    };

    const runLiveCard = async (
      roomKey: string,
      cardKey: string,
      formValues: Record<string, string> = {},
      extraOverrides?: Partial<CardActionExecutionContext>,
    ) => {
      const card = findCard(roomKey, cardKey);
      const spec = NONPROFIT_CARD_ACTIONS.find((a) => a.cardKeys.includes(cardKey));
      if (!spec) throw new Error(`Missing spec ${cardKey}`);
      return spec.execute(buildCtx(card, { ...liveOverrides, formValues, ...extraOverrides }));
    };

    const wsRes = await runLiveCard('home', 'custom-workspaces', {
      label: 'Cold Chain Ledger',
      mode: 'csv',
    });
    expect(wsRes.ok).toBe(true);
    expect(createWsSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceScopeId: 'np-live-1',
        scopeKind: 'nonprofit',
        label: 'Cold Chain Ledger',
        sourceMode: 'csv',
      }),
    );

    const grantRes = await runLiveCard('grants', 'grant-report-prep', { drawdown: '18000' });
    expect(grantRes.ok).toBe(true);
    expect(snapshotSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'np-live-1',
        grantApplicationId: 'app-live-44',
        requestedAmountCents: 1800000,
      }),
    );

    const partnerRes = await runLiveCard('grants', 'stakeholder-partners', {
      email: 'program-officer@mindlight.studio',
      kind: 'foundation',
    });
    expect(partnerRes.ok).toBe(true);
    expect(inviteSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        issuerNonprofitId: 'np-live-1',
        targetPrincipalKind: 'foundation',
        relationshipKind: 'foundation_grantee_room',
        invitedEmail: 'program-officer@mindlight.studio',
      }),
    );

    const holdCard = findCard('events', 'charity-corp-group-requests');
    const baseData = deriveStakeholderCardData(holdCard, EMPTY_STAKEHOLDER_BUNDLE);
    const holdRes = await runLiveCard(
      'events',
      'charity-corp-group-requests',
      {},
      { data: { ...baseData, stagedShiftHold: mockHold } },
    );
    expect(holdRes.ok).toBe(true);
    expect(holdSpy).toHaveBeenCalledWith({ holdId: 'hold-live-9', ab488Verified: true });
    expect(holdRes.updatedShiftHold?.id).toBe('hold-live-9');

    // Fail-closed assertions: missing holdId, missing grantApplicationId, and @api errors
    const missingHoldRes = await runLiveCard('events', 'charity-corp-group-requests');
    expect(missingHoldRes.ok).toBe(false);
    expect(missingHoldRes.appendedRow).toBeUndefined();
    expect(missingHoldRes.errorMessage).toContain('No staged CSR volunteer shift hold');

    vi.spyOn(grantsApi, 'listApplications').mockResolvedValueOnce({
      data: [],
      error: null,
      count: 0,
      hasMore: false,
    });
    const missingAppRes = await runLiveCard('grants', 'grant-report-prep');
    expect(missingAppRes.ok).toBe(false);
    expect(missingAppRes.errorMessage).toContain('Select or create an active grant application');

    inviteSpy.mockResolvedValueOnce({ data: null, error: new Error('Invite service unavailable') });
    const failedInviteRes = await runLiveCard('grants', 'stakeholder-partners');
    expect(failedInviteRes.ok).toBe(false);
    expect(failedInviteRes.errorMessage).toBe('Invite service unavailable');
  });
});
