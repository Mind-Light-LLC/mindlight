import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearinghouseApi,
  foundationGmsApi,
  roomsForStakeholder,
  stakeholderWorkspacesApi,
  type FoundationGrantTranche,
  type FoundationRfpSubmission,
  type StakeholderCardDefinition,
} from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from '../stakeholderCardProjections';
import { resolveActionsForCard } from './cardActionRegistry';
import type { CardActionExecutionContext } from './cardActionTypes';
import { FOUNDATION_CARD_ACTIONS } from './foundationCardActions';

function makeContext(
  card: StakeholderCardDefinition,
  overrides?: Partial<CardActionExecutionContext>,
): CardActionExecutionContext {
  return {
    principalKind: 'foundation',
    principalId: 'prin-foundation-1',
    workspaceScopeId: 'mind-light-test-nonprofit:preview:foundation',
    targetNonprofitId: 'mind-light-test-nonprofit',
    orgName: 'San Lorenzo Family Help Center',
    card,
    data: deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE),
    formValues: {},
    ...overrides,
  };
}

function findFoundationCard(cardKey: string): StakeholderCardDefinition {
  const rooms = roomsForStakeholder('foundation').filter((r) => r.key !== 'settings');
  for (const room of rooms) {
    const found = room.cards.find((c) => c.key === cardKey);
    if (found) return found;
  }
  throw new Error(`Foundation card not found: ${cardKey}`);
}

describe('FOUNDATION_CARD_ACTIONS', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves an explicit non-fallback FOUNDATION_CARD_ACTIONS spec for all 26 cards across all 8 rooms', async () => {
    const rooms = roomsForStakeholder('foundation').filter((r) => r.key !== 'settings');
    expect(rooms).toHaveLength(8);

    const registeredIds = new Set(FOUNDATION_CARD_ACTIONS.map((s) => s.id));
    let cardSlotsChecked = 0;

    for (const room of rooms) {
      for (const card of room.cards) {
        cardSlotsChecked += 1;
        const actions = resolveActionsForCard('foundation', card);
        expect(actions.length).toBeGreaterThan(0);

        const spec = actions[0]!;
        expect(spec.id.startsWith('record-entry-')).toBe(false);
        expect(registeredIds.has(spec.id)).toBe(true);
        expect(spec.disciplines).toContain('foundation');

        const ctx = makeContext(card);
        const buttonText = spec.buttonLabel(ctx);
        expect(buttonText.length).toBeGreaterThan(3);
        expect(buttonText).not.toContain('\u2014');

        const env = spec.buildEnvelope(ctx);
        expect(env.title.length).toBeGreaterThan(3);
        expect(env.subtitle.length).toBeGreaterThan(3);
        expect(env.citations.length).toBeGreaterThan(0);
        expect(env.title).not.toContain('\u2014');
        expect(env.subtitle).not.toContain('\u2014');
        expect(env.citations.join(' ')).not.toContain('\u2014');

        const res = await spec.execute(ctx);
        expect(res.ok).toBe(true);
        expect(res.summary.length).toBeGreaterThan(4);
        expect(res.summary).not.toContain('\u2014');
        expect(res.appendedRow).toBeDefined();
        expect(res.appendedRow?.provenanceSummary).not.toContain('\u2014');
      }
    }

    expect(cardSlotsChecked).toBe(26);
  });

  it('enforces Important Task categories, 5% payout math, >10% variance guard, compassionate appeal hold, and Zero-PII isolation', async () => {
    const rfpCard = findFoundationCard('rfp-list');
    const [rfpSpec] = resolveActionsForCard('foundation', rfpCard);
    expect(rfpSpec?.importantTask).toBe('external_publication');

    const trancheCard = findFoundationCard('approve-tranche');
    const [trancheSpec] = resolveActionsForCard('foundation', trancheCard);
    expect(trancheSpec?.importantTask).toBe('money_movement');
    const trancheRes = await trancheSpec!.execute(
      makeContext(trancheCard, {
        formValues: {
          amount: '90000',
          clearance: '24h Continuous Trust Clearance verified',
          ref: 'ACH-90K',
        },
      }),
    );
    expect(trancheRes.summary).toContain('$90,000');
    expect(trancheRes.appendedRow?.provenanceSummary).toContain('24h Continuous Trust Clearance');

    const wireCard = findFoundationCard('fnd-wire-disbursement-log');
    expect(resolveActionsForCard('foundation', wireCard)[0]?.importantTask).toBe('money_movement');

    const paceCard = findFoundationCard('fnd-payout-pace');
    const paceRes = await resolveActionsForCard('foundation', paceCard)[0]!.execute(
      makeContext(paceCard, { formValues: { assets: '20000000', payout: '1100000' } }),
    );
    expect(paceRes.summary).toContain('5.50%');
    expect(paceRes.summary).toContain('$1,000,000');

    const varianceCard = findFoundationCard('fnd-clause-variance-guard');
    const varianceRes = await resolveActionsForCard('foundation', varianceCard)[0]!.execute(
      makeContext(varianceCard, {
        formValues: { line: 'Equipment', approved: '100000', actual: '118000' },
      }),
    );
    expect(varianceRes.summary).toContain('18.0%');
    expect(varianceRes.appendedRow?.status).toBe('Staged');

    const standingCard = findFoundationCard('grantee-standing');
    const holdRes = await resolveActionsForCard('foundation', standingCard)[0]!.execute(
      makeContext(standingCard, { formValues: { disp: 'hold' } }),
    );
    expect(holdRes.summary).toContain('Compassionate appeal hold');
    expect(holdRes.appendedRow?.status).toBe('Staged');

    const piiCard = findFoundationCard('fnd-zero-pii-attestation');
    const piiRes = await resolveActionsForCard('foundation', piiCard)[0]!.execute(
      makeContext(piiCard, { formValues: { cohort: 'client@example.org' } }),
    );
    expect(piiRes.summary).toContain('Redacted');

    const pfCard = findFoundationCard('fnd-990pf-payout-schedule');
    const pfRes = await resolveActionsForCard('foundation', pfCard)[0]!.execute(
      makeContext(pfCard, { formValues: { yr: '2026', paid: '1500000' } }),
    );
    expect(pfRes.summary).toContain('$1,500,000');
  });

  it('dispatches real @api mutations with real record IDs on live scopes and wires reversible undo', async () => {
    const rfpSpy = vi
      .spyOn(clearinghouseApi, 'createFoundationGrantRfp')
      .mockResolvedValue({ data: null, error: null });
    const mockSub = {
      id: 'sub-live-77',
      nonprofit_id: 'mind-light-test-nonprofit',
    } as FoundationRfpSubmission;
    vi.spyOn(foundationGmsApi, 'listFoundationRfpSubmissions').mockResolvedValue({
      data: [mockSub],
      error: null,
    });
    const reviewSpy = vi
      .spyOn(foundationGmsApi, 'upsertFoundationApplicationReview')
      .mockResolvedValue({ data: null, error: null });
    const fundSpy = vi
      .spyOn(foundationGmsApi, 'createFoundationAdvisedFund')
      .mockResolvedValue({ data: null, error: null });
    const roomSpy = vi
      .spyOn(clearinghouseApi, 'projectGranteeRoom')
      .mockResolvedValue({ data: null, error: null });
    const mockTranche = {
      id: 'tranche-live-88',
      nonprofit_id: 'mind-light-test-nonprofit',
      status: 'ready_for_release',
    } as FoundationGrantTranche;
    vi.spyOn(foundationGmsApi, 'listFoundationGrantTranches').mockResolvedValue({
      data: [mockTranche],
      error: null,
    });
    const releaseSpy = vi
      .spyOn(foundationGmsApi, 'releaseFoundationGrantTranche')
      .mockResolvedValue({ data: null, error: null });
    const visitSpy = vi
      .spyOn(foundationGmsApi, 'createFoundationSiteVisit')
      .mockResolvedValue({ data: null, error: null });
    vi.spyOn(foundationGmsApi, 'listBilateralClarificationThreads').mockResolvedValue({
      data: [],
      error: null,
    });
    const threadSpy = vi
      .spyOn(foundationGmsApi, 'createBilateralClarificationThread')
      .mockResolvedValue({ data: null, error: null });
    const wsSpy = vi.spyOn(stakeholderWorkspacesApi, 'createCustomWorkspace').mockResolvedValue({
      id: 'ws-fnd-1',
      workspaceScopeId: 'prin-foundation-1',
      scopeKind: 'principal',
      slug: 'docket',
      label: 'FY26 Stability Docket',
      iconName: 'Layers',
      colorId: 'iris',
      sourceMode: 'store',
      schemaColumns: [],
      provenanceSummary: 'Foundation custom store',
      sortOrder: 0,
      createdBy: 'u-1',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });
    const archiveWsSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'archiveCustomWorkspace')
      .mockResolvedValue(undefined);

    const liveKeys = [
      'rfp-list',
      'fnd-applicant-fit-queue',
      'fnd-award-pool-allocation',
      'grantee-room',
      'approve-tranche',
      'site-visit-notes',
      'fnd-grantee-clarifications',
      'custom-workspaces',
    ];
    for (const key of liveKeys) {
      const card = findFoundationCard(key);
      const [spec] = resolveActionsForCard('foundation', card);
      const res = await spec!.execute(makeContext(card, { workspaceScopeId: 'prin-foundation-1' }));
      expect(res.ok).toBe(true);
      if (key === 'custom-workspaces') {
        expect(res.undo).toBeDefined();
        await res.undo!();
        expect(archiveWsSpy).toHaveBeenCalledWith('ws-fnd-1', 'prin-foundation-1');
      }
    }

    expect(rfpSpy).toHaveBeenCalledTimes(1);
    expect(reviewSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        submissionId: 'sub-live-77',
        nonprofitId: 'mind-light-test-nonprofit',
      }),
    );
    expect(fundSpy).toHaveBeenCalledTimes(1);
    expect(roomSpy).toHaveBeenCalledTimes(1);
    expect(releaseSpy).toHaveBeenCalledWith(
      expect.objectContaining({ trancheId: 'tranche-live-88', status: 'disbursed' }),
    );
    expect(visitSpy).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofitId: 'mind-light-test-nonprofit' }),
    );
    expect(threadSpy).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofitId: 'mind-light-test-nonprofit' }),
    );
    expect(wsSpy).toHaveBeenCalledTimes(1);
  });

  it('fails closed on live scopes when target records are missing or @api returns errors (zero fake IDs or swallowed errors)', async () => {
    vi.spyOn(foundationGmsApi, 'listFoundationRfpSubmissions').mockResolvedValue({
      data: [],
      error: null,
    });
    const reviewSpy = vi.spyOn(foundationGmsApi, 'upsertFoundationApplicationReview');
    const fitCard = findFoundationCard('fnd-applicant-fit-queue');
    const fitRes = await resolveActionsForCard('foundation', fitCard)[0]!.execute(
      makeContext(fitCard, { workspaceScopeId: 'prin-foundation-1', targetNonprofitId: null }),
    );
    expect(fitRes.ok).toBe(false);
    expect(fitRes.appendedRow).toBeUndefined();
    expect(fitRes.errorMessage).toContain('Select a live RFP submission');
    expect(reviewSpy).not.toHaveBeenCalled();

    const visitSpy = vi.spyOn(foundationGmsApi, 'createFoundationSiteVisit');
    const visitCard = findFoundationCard('site-visit-notes');
    const visitRes = await resolveActionsForCard('foundation', visitCard)[0]!.execute(
      makeContext(visitCard, { workspaceScopeId: 'prin-foundation-1', targetNonprofitId: null }),
    );
    expect(visitRes.ok).toBe(false);
    expect(visitRes.errorMessage).toContain('Select a target nonprofit');
    expect(visitSpy).not.toHaveBeenCalled();

    vi.spyOn(foundationGmsApi, 'listFoundationGrantTranches').mockResolvedValue({
      data: [],
      error: null,
    });
    const releaseSpy = vi.spyOn(foundationGmsApi, 'releaseFoundationGrantTranche');
    const trancheCard = findFoundationCard('approve-tranche');
    const trancheRes = await resolveActionsForCard('foundation', trancheCard)[0]!.execute(
      makeContext(trancheCard, { workspaceScopeId: 'prin-foundation-1' }),
    );
    expect(trancheRes.ok).toBe(false);
    expect(trancheRes.errorMessage).toContain('No pending grant tranche');
    expect(releaseSpy).not.toHaveBeenCalled();

    vi.spyOn(clearinghouseApi, 'createFoundationGrantRfp').mockResolvedValue({
      data: null,
      error: new Error('Foundation RFP write rejected'),
    });
    const rfpCard = findFoundationCard('rfp-list');
    const rfpRes = await resolveActionsForCard('foundation', rfpCard)[0]!.execute(
      makeContext(rfpCard, { workspaceScopeId: 'prin-foundation-1' }),
    );
    expect(rfpRes.ok).toBe(false);
    expect(rfpRes.appendedRow).toBeUndefined();
    expect(rfpRes.errorMessage).toBe('Foundation RFP write rejected');

    vi.spyOn(stakeholderWorkspacesApi, 'createCustomWorkspace').mockRejectedValue(
      new Error('Custom workspace offline'),
    );
    const wsCard = findFoundationCard('custom-workspaces');
    const wsRes = await resolveActionsForCard('foundation', wsCard)[0]!.execute(
      makeContext(wsCard, { workspaceScopeId: 'prin-foundation-1' }),
    );
    expect(wsRes.ok).toBe(false);
    expect(wsRes.errorMessage).toBe('Custom workspace offline');
  });
});
