import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearinghouseApi,
  corporateCsrLiveApi,
  roomsForStakeholder,
  stakeholderWorkspacesApi,
  type BilateralArtifactSnapshot,
  type CorporateCsrPolicy,
  type CorporateEmployee,
  type CorporateMatchRequest,
  type CorporatePayoutBatch,
  type CorporateVolunteerLog,
  type StakeholderCardDefinition,
  type StakeholderCustomWorkspace,
  type StakeholderStoreRow,
  type TeamVolunteerShiftHold,
} from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from '../stakeholderCardProjections';
import { resolveActionsForCard } from './cardActionRegistry';
import type { CardActionExecutionContext } from './cardActionTypes';
import { CORPORATE_CARD_ACTIONS } from './corporateCardActions';

const EM_DASH = '\u2014';

function findCorporateCard(cardKey: string): StakeholderCardDefinition {
  const rooms = roomsForStakeholder('corporate').filter((r) => r.key !== 'settings');
  for (const room of rooms) {
    const found = room.cards.find((c) => c.key === cardKey);
    if (found) return found;
  }
  throw new Error(`Corporate card not found: ${cardKey}`);
}

function makeCtx(
  card: StakeholderCardDefinition,
  overrides?: Partial<CardActionExecutionContext>,
): CardActionExecutionContext {
  return {
    principalKind: 'corporate',
    principalId: 'corp-prin-acme',
    workspaceScopeId: 'corp-prin-acme:preview:corporate',
    targetNonprofitId: 'mind-light-test-nonprofit',
    orgName: 'Acme Cloud CSR',
    card,
    data: deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE),
    formValues: {},
    latestRecordUpdatedAtIso: '2026-12-11T08:00:00.000Z',
    ...overrides,
  };
}

describe('CORPORATE_CARD_ACTIONS (Cell 3: 7 tabs, 30 cards end-to-end)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('registers explicit domain specs for all 30 cards across all 7 Corporate rooms without fallback', async () => {
    const rooms = roomsForStakeholder('corporate').filter((r) => r.key !== 'settings');
    expect(rooms).toHaveLength(7);
    expect(CORPORATE_CARD_ACTIONS).toHaveLength(30);

    const seenKeys = new Set<string>();
    for (const room of rooms) {
      for (const card of room.cards) {
        seenKeys.add(card.key);
        const resolved = resolveActionsForCard('corporate', card);
        expect(resolved.length).toBeGreaterThan(0);

        const spec = resolved[0];
        expect(spec.id.startsWith('record-entry-')).toBe(false);
        expect(CORPORATE_CARD_ACTIONS.some((s) => s.id === spec.id)).toBe(true);
        expect(spec.disciplines).toEqual(['corporate']);

        const ctx = makeCtx(card);
        const label = spec.buttonLabel(ctx);
        expect(label.length).toBeGreaterThan(3);
        expect(label).not.toContain(EM_DASH);

        const envelope = spec.buildEnvelope(ctx);
        expect(envelope.title.length).toBeGreaterThan(3);
        expect(envelope.subtitle.length).toBeGreaterThan(3);
        expect(envelope.citations.length).toBeGreaterThan(0);
        expect(envelope.beforeDiff.length).toBeGreaterThan(0);
        expect(envelope.afterDiff.length).toBeGreaterThan(0);
        expect(envelope.title).not.toContain(EM_DASH);
        expect(envelope.subtitle).not.toContain(EM_DASH);

        const result = await spec.execute(ctx);
        expect(result.ok).toBe(true);
        expect(result.summary.length).toBeGreaterThan(5);
        expect(result.summary).not.toContain(EM_DASH);
        expect(result.appendedRow).toBeDefined();
        expect(result.appendedRow?.status).toBe('Verified');
        expect(result.appendedRow?.title.length).toBeGreaterThan(2);
      }
    }

    expect(seenKeys.size).toBe(30);
  });

  it('preserves shift-holds zero-field review trigger backward-compatibility and Important Task tiers', () => {
    const shiftSpec = resolveActionsForCard('corporate', findCorporateCard('shift-holds'))[0];
    expect(shiftSpec.testId).toBe('approve-shift-hold-trigger');
    expect(shiftSpec.fields).toBeUndefined();
    expect(shiftSpec.requiresReviewModal).toBe(true);
    expect(shiftSpec.importantTask).toBe('money_movement');

    expect(resolveActionsForCard('corporate', findCorporateCard('csr-pool'))[0].importantTask).toBe(
      'money_movement',
    );
    expect(
      resolveActionsForCard('corporate', findCorporateCard('corp-payout-batches'))[0].importantTask,
    ).toBe('money_movement');
    expect(
      resolveActionsForCard('corporate', findCorporateCard('corp-mcp-agent-policy'))[0]
        .importantTask,
    ).toBe('role_or_access_change');
  });

  it('dispatches live clearinghouseApi, corporateCsrLiveApi, and stakeholderWorkspacesApi mutations with undo on live scopes', async () => {
    const policySpy = vi.spyOn(clearinghouseApi, 'upsertCorporateCsrPolicy').mockResolvedValue({
      data: { principal_id: 'corp-prin-acme' } as CorporateCsrPolicy,
      error: null,
    });
    const stageShiftSpy = vi
      .spyOn(clearinghouseApi, 'stageTeamVolunteerShiftHold')
      .mockResolvedValue({ data: { id: 'hold-staged-1' } as TeamVolunteerShiftHold, error: null });
    const approvedHold = {
      id: 'hold-live-1',
      shift_title: 'Bay Pantry Shift',
      staged_grant_cents: 250000,
      spots_held: 15,
      status: 'approved',
    } as TeamVolunteerShiftHold;
    const approveShiftSpy = vi
      .spyOn(clearinghouseApi, 'approveTeamVolunteerShiftHold')
      .mockResolvedValue({ data: approvedHold, error: null });
    const matchSpy = vi
      .spyOn(corporateCsrLiveApi, 'submitEveryOrgAutoMatch')
      .mockResolvedValue({ data: { id: 'match-1' } as CorporateMatchRequest, error: null });
    const stageBatchSpy = vi
      .spyOn(corporateCsrLiveApi, 'stageCorporatePayoutBatch')
      .mockResolvedValue({ data: { id: 'batch-1' } as CorporatePayoutBatch, error: null });
    const approveBatchSpy = vi
      .spyOn(corporateCsrLiveApi, 'approveCorporatePayoutBatch')
      .mockResolvedValue({ data: { id: 'batch-1' } as CorporatePayoutBatch, error: null });
    const vtoSpy = vi
      .spyOn(corporateCsrLiveApi, 'logEmployeeVolunteerHours')
      .mockResolvedValue({ data: { id: 'vto-1' } as CorporateVolunteerLog, error: null });
    const empSpy = vi
      .spyOn(corporateCsrLiveApi, 'upsertCorporateEmployee')
      .mockResolvedValue({ data: { id: 'emp-1' } as CorporateEmployee, error: null });
    const glSpy = vi.spyOn(corporateCsrLiveApi, 'buildControllerGlCloseExport');
    vi.spyOn(corporateCsrLiveApi, 'listCorporatePayoutBatches').mockResolvedValue({
      data: [],
      error: null,
    });
    vi.spyOn(corporateCsrLiveApi, 'listCorporateMatchRequests').mockResolvedValue({
      data: [],
      error: null,
    });
    vi.spyOn(corporateCsrLiveApi, 'listCorporateEmployeeRoster').mockResolvedValue({
      data: [],
      error: null,
    });
    const wsSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'createCustomWorkspace')
      .mockResolvedValue({ id: 'ws-corp-1' } as StakeholderCustomWorkspace);
    const archiveWsSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'archiveCustomWorkspace')
      .mockResolvedValue(undefined);
    vi.spyOn(stakeholderWorkspacesApi, 'listCustomWorkspaces').mockResolvedValue([
      { id: 'ws-corp-1' } as StakeholderCustomWorkspace,
    ]);
    vi.spyOn(stakeholderWorkspacesApi, 'insertStoreRow').mockResolvedValue({
      id: 'row-corp-1',
    } as StakeholderStoreRow);
    const archiveRowSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'archiveStoreRow')
      .mockResolvedValue(undefined);
    const freezeSpy = vi
      .spyOn(clearinghouseApi, 'freezeBilateralArtifactSnapshot')
      .mockResolvedValue({ data: { id: 'snap-corp-1' } as BilateralArtifactSnapshot, error: null });
    const revokeSpy = vi
      .spyOn(clearinghouseApi, 'revokeBilateralSnapshot')
      .mockResolvedValue({ data: { id: 'snap-corp-1' } as BilateralArtifactSnapshot, error: null });

    const runLive = async (key: string) => {
      const card = findCorporateCard(key);
      const spec = resolveActionsForCard('corporate', card)[0];
      return spec.execute(makeCtx(card, { workspaceScopeId: 'corp-prin-acme' }));
    };

    expect((await runLive('corp-budget-pulse')).ok).toBe(true);
    expect((await runLive('csr-pool')).ok).toBe(true);
    expect((await runLive('corp-mcp-agent-policy')).ok).toBe(true);
    expect(policySpy).toHaveBeenCalledTimes(3);

    expect((await runLive('match-ledger')).ok).toBe(true);
    expect(matchSpy).toHaveBeenCalledOnce();

    expect((await runLive('corp-payout-batches')).ok).toBe(true);
    expect(stageBatchSpy).toHaveBeenCalledOnce();
    expect(approveBatchSpy).toHaveBeenCalledOnce();

    expect((await runLive('corp-vto-allowance')).ok).toBe(true);
    expect(vtoSpy).toHaveBeenCalledOnce();

    expect((await runLive('corp-upcoming-rosters')).ok).toBe(true);
    expect(stageShiftSpy).toHaveBeenCalledOnce();

    const holdRes = await runLive('shift-holds');
    expect(holdRes.ok).toBe(true);
    expect(approveShiftSpy).toHaveBeenCalledOnce();
    expect(holdRes.updatedShiftHold?.id).toBe('hold-live-1');

    const closeRes = await runLive('corp-controller-close-pack');
    expect(closeRes.ok).toBe(true);
    expect(glSpy).toHaveBeenCalledOnce();
    expect(closeRes.summary).toContain('balanced=true');

    expect((await runLive('people')).ok).toBe(true);
    expect(empSpy).toHaveBeenCalledOnce();

    const wsRes = await runLive('custom-workspaces');
    expect(wsRes.ok).toBe(true);
    expect(wsSpy).toHaveBeenCalledOnce();
    expect(wsRes.undo).toBeDefined();
    expect((await wsRes.undo?.())?.ok).toBe(true);
    expect(archiveWsSpy).toHaveBeenCalledWith('ws-corp-1', 'corp-prin-acme');

    const storeRes = await runLive('corp-holdback-exceptions');
    expect(storeRes.ok).toBe(true);
    expect(storeRes.createdStoreRowId).toBe('row-corp-1');
    expect((await storeRes.undo?.())?.ok).toBe(true);
    expect(archiveRowSpy).toHaveBeenCalledWith('row-corp-1', 'corp-prin-acme');

    const snapRes = await runLive('impact-proof-export');
    expect(snapRes.ok).toBe(true);
    expect(freezeSpy).toHaveBeenCalledOnce();
    expect((await snapRes.undo?.())?.ok).toBe(true);
    expect(revokeSpy).toHaveBeenCalledWith('snap-corp-1');
  });

  it('fails closed on live scopes when principalId is missing or an API returns an error', async () => {
    const policySpy = vi
      .spyOn(clearinghouseApi, 'upsertCorporateCsrPolicy')
      .mockResolvedValue({ data: null, error: new Error('RLS policy rejected write') });

    const budgetCard = findCorporateCard('corp-budget-pulse');
    const budgetSpec = resolveActionsForCard('corporate', budgetCard)[0];

    const missingPrincipal = await budgetSpec.execute(
      makeCtx(budgetCard, { workspaceScopeId: 'corp-prin-acme', principalId: null }),
    );
    expect(missingPrincipal.ok).toBe(false);
    expect(missingPrincipal.summary).toBe('');
    expect(missingPrincipal.errorMessage).toContain('Corporate principal ID');
    expect(policySpy).not.toHaveBeenCalled();

    const apiFailure = await budgetSpec.execute(
      makeCtx(budgetCard, { workspaceScopeId: 'corp-prin-acme', principalId: 'corp-prin-acme' }),
    );
    expect(apiFailure.ok).toBe(false);
    expect(apiFailure.summary).toBe('');
    expect(apiFailure.errorMessage).toBe('RLS policy rejected write');
    expect(policySpy).toHaveBeenCalledOnce();
  });
});
