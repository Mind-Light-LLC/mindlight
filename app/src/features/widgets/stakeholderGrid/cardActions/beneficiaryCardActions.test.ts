import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearinghouseApi,
  roomsForStakeholder,
  stakeholderWorkspacesApi,
  type BeneficiaryPassAllowance,
  type StakeholderCardDefinition,
} from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from '../stakeholderCardProjections';
import { BENEFICIARY_CARD_ACTIONS } from './beneficiaryCardActions';
import { resolveActionsForCard } from './cardActionRegistry';
import type { CardActionExecutionContext } from './cardActionTypes';

const EM_DASH = '\u2014';

function buildTestContext(
  card: StakeholderCardDefinition,
  overrides: Partial<CardActionExecutionContext> = {},
): CardActionExecutionContext {
  const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
  return {
    principalKind: 'beneficiary',
    principalId: 'prin-beneficiary-household-1',
    workspaceScopeId: 'mind-light-test-nonprofit:preview:beneficiary',
    targetNonprofitId: 'mind-light-test-nonprofit',
    orgName: 'San Lorenzo Family Help Center',
    card,
    data,
    formValues: {},
    ...overrides,
  };
}

function findBeneficiaryCard(cardKey: string): StakeholderCardDefinition {
  for (const room of roomsForStakeholder('beneficiary')) {
    const found = room.cards.find((c) => c.key === cardKey);
    if (found) return found;
  }
  throw new Error(`Beneficiary card not found: ${cardKey}`);
}

describe('BENEFICIARY_CARD_ACTIONS (Cell 5 Zero-PII E2E)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves explicit BENEFICIARY_CARD_ACTIONS specs for all 18 cards across all 5 rooms without fallback', async () => {
    const rooms = roomsForStakeholder('beneficiary').filter((r) => r.key !== 'settings');
    expect(rooms.map((r) => r.key)).toEqual([
      'home',
      'pantry',
      'programs',
      'appointments',
      'documents',
    ]);

    const explicitIds = new Set(BENEFICIARY_CARD_ACTIONS.map((a) => a.id));
    expect(BENEFICIARY_CARD_ACTIONS.length).toBe(18);

    let cardCount = 0;
    for (const room of rooms) {
      for (const card of room.cards) {
        cardCount += 1;
        const resolved = resolveActionsForCard('beneficiary', card);
        expect(resolved.length).toBeGreaterThan(0);

        const spec = resolved[0];
        expect(spec.id.startsWith('record-entry-')).toBe(false);
        expect(explicitIds.has(spec.id)).toBe(true);
        expect(spec.disciplines).toEqual(['beneficiary']);

        const ctx = buildTestContext(card);
        const label = spec.buttonLabel(ctx);
        expect(label.length).toBeGreaterThan(3);
        expect(label).not.toContain(EM_DASH);

        const envelope = spec.buildEnvelope(ctx);
        expect(envelope.title.length).toBeGreaterThan(3);
        expect(envelope.title).not.toContain(EM_DASH);
        expect(envelope.subtitle).not.toContain(EM_DASH);
        expect(envelope.citations.length).toBeGreaterThan(0);
        for (const row of [...envelope.beforeDiff, ...envelope.afterDiff]) {
          expect(row.label).not.toContain(EM_DASH);
          expect(row.value).not.toContain(EM_DASH);
        }

        const result = await spec.execute(ctx);
        expect(result.ok).toBe(true);
        expect(result.summary.length).toBeGreaterThan(5);
        expect(result.summary).not.toContain(EM_DASH);
        expect(result.appendedRow).toBeDefined();
        expect(result.appendedRow?.title.length).toBeGreaterThan(2);
        expect(result.appendedRow?.category).toBe(card.title);
      }
    }

    expect(cardCount).toBe(18);
  });

  it('rejects raw SSN, DOB, email, and disallowed PII keys fail-closed on track-assistance-claim', async () => {
    const claimCard = findBeneficiaryCard('track-assistance-claim');
    const [claimAction] = resolveActionsForCard('beneficiary', claimCard);
    const stageSpy = vi.spyOn(clearinghouseApi, 'stageBeneficiaryPassAllowance');

    const dashedSsn = await claimAction.execute(
      buildTestContext(claimCard, {
        workspaceScopeId: 'live-household-scope-1',
        formValues: { programLabel: 'Utility aid for 123-45-6789', requestedDollars: '250' },
      }),
    );
    expect(dashedSsn.ok).toBe(false);
    expect(dashedSsn.errorMessage).toContain('Zero-PII violation');
    expect(dashedSsn.appendedRow).toBeUndefined();

    const rawNineDigitSsn = await claimAction.execute(
      buildTestContext(claimCard, {
        formValues: { programLabel: 'Relief 123456789', requestedDollars: '200' },
      }),
    );
    expect(rawNineDigitSsn.ok).toBe(false);
    expect(rawNineDigitSsn.errorMessage).toContain('Zero-PII violation');

    const rawEmail = await claimAction.execute(
      buildTestContext(claimCard, {
        formValues: { programLabel: 'Aid for resident@example.org' },
      }),
    );
    expect(rawEmail.ok).toBe(false);
    expect(rawEmail.errorMessage).toContain('Zero-PII violation');

    const rawDob = await claimAction.execute(
      buildTestContext(claimCard, {
        formValues: { programLabel: 'Household DOB 04/15/1988' },
      }),
    );
    expect(rawDob.ok).toBe(false);
    expect(rawDob.errorMessage).toContain('Zero-PII violation');

    const forbiddenKey = await claimAction.execute(
      buildTestContext(claimCard, {
        formValues: { ssn: 'redacted', programLabel: 'Emergency Utility Relief' },
      }),
    );
    expect(forbiddenKey.ok).toBe(false);
    expect(forbiddenKey.errorMessage).toContain('Zero-PII violation');
    expect(stageSpy).not.toHaveBeenCalled();
  });

  it('invokes clearinghouseApi and stakeholderWorkspacesApi on live non-preview scopes', async () => {
    const mockAllowance: BeneficiaryPassAllowance = {
      id: 'pass-live-99',
      beneficiary_principal_id: 'prin-beneficiary-household-1',
      sponsoring_nonprofit_id: 'np-san-lorenzo',
      tenant_id: 'tenant-1',
      program_label: 'Emergency Utility & Pantry Support',
      allowed_mcc_categories: ['grocery', 'transit', 'utility'],
      allowance_cents: 30000,
      remaining_cents: 24000,
      pass_status: 'active',
      expires_at: null,
      zero_pii_attestation: true,
      created_at: '2026-12-10T00:00:00.000Z',
      updated_at: '2026-12-10T00:00:00.000Z',
      deleted_at: null,
    };

    const activateSpy = vi
      .spyOn(clearinghouseApi, 'activateBeneficiaryPassAllowance')
      .mockResolvedValue({ data: mockAllowance, error: null });
    const stageSpy = vi
      .spyOn(clearinghouseApi, 'stageBeneficiaryPassAllowance')
      .mockResolvedValue({ data: mockAllowance, error: null });
    const mccSpy = vi.spyOn(clearinghouseApi, 'checkBeneficiaryPassMcc').mockResolvedValue({
      data: {
        allowed: true,
        reason_code: 'AUTHORIZED',
        reason: 'Authorized 4500 cents for grocery.',
        normalized_mcc_category: 'grocery',
        requested_cents: 4500,
        remaining_cents_before: 24000,
        remaining_cents_after: 19500,
        zero_pii_verified: true,
      },
      error: null,
    });
    vi.spyOn(stakeholderWorkspacesApi, 'listCustomWorkspaces').mockResolvedValue([
      {
        id: 'ws-household-vault',
        workspaceScopeId: 'scope-live-ben-1',
        scopeKind: 'principal',
        slug: 'household-vault',
        label: 'Household Vault',
        iconName: 'Layers',
        colorId: 'iris',
        sourceMode: 'store',
        schemaColumns: [],
        provenanceSummary: 'Household private',
        sortOrder: 0,
        createdBy: 'user-1',
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    ]);
    const insertRowSpy = vi.spyOn(stakeholderWorkspacesApi, 'insertStoreRow').mockResolvedValue({
      id: 'row-1',
      workspaceId: 'ws-household-vault',
      workspaceScopeId: 'scope-live-ben-1',
      rowData: {},
      sourceOrigin: 'manual',
      provenanceRef: 'beneficiary-zero-pii:ben-sharing-consent-log',
      createdBy: 'user-1',
      createdAt: '2026-12-10T00:00:00.000Z',
    });

    const passCard = findBeneficiaryCard('pass-balance');
    const baseData = deriveStakeholderCardData(passCard, EMPTY_STAKEHOLDER_BUNDLE);
    const passRes = await resolveActionsForCard('beneficiary', passCard)[0].execute(
      buildTestContext(passCard, {
        workspaceScopeId: 'scope-live-ben-1',
        targetNonprofitId: 'np-san-lorenzo',
        data: { ...baseData, activePassAllowance: mockAllowance },
      }),
    );
    expect(passRes.ok).toBe(true);
    expect(activateSpy).toHaveBeenCalledWith('pass-live-99');

    const claimCard = findBeneficiaryCard('track-assistance-claim');
    const claimRes = await resolveActionsForCard('beneficiary', claimCard)[0].execute(
      buildTestContext(claimCard, {
        workspaceScopeId: 'scope-live-ben-1',
        targetNonprofitId: 'np-san-lorenzo',
        formValues: {
          programLabel: 'Winter Utility Relief',
          mccCategory: 'utility',
          requestedDollars: '300',
        },
      }),
    );
    expect(claimRes.ok).toBe(true);
    expect(stageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        programLabel: 'Winter Utility Relief',
        allowedMccCategories: ['utility'],
        allowanceCents: 30000,
      }),
    );

    const mccCard = findBeneficiaryCard('ben-allowed-merchants');
    const mccRes = await resolveActionsForCard('beneficiary', mccCard)[0].execute(
      buildTestContext(mccCard, {
        workspaceScopeId: 'scope-live-ben-1',
        data: { ...baseData, activePassAllowance: mockAllowance },
        formValues: { mccCategory: '5411', checkDollars: '45' },
      }),
    );
    expect(mccRes.ok).toBe(true);
    expect(mccSpy).toHaveBeenCalledWith('pass-live-99', {
      mccCategory: '5411',
      requestedCents: 4500,
    });

    const consentCard = findBeneficiaryCard('ben-sharing-consent-log');
    const consentSpec = resolveActionsForCard('beneficiary', consentCard)[0];
    expect(consentSpec.importantTask).toBe('role_or_access_change');
    const archiveSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'archiveStoreRow')
      .mockResolvedValue(undefined);
    const consentRes = await consentSpec.execute(
      buildTestContext(consentCard, { workspaceScopeId: 'scope-live-ben-1' }),
    );
    expect(consentRes.ok).toBe(true);
    expect(consentRes.createdStoreRowId).toBe('row-1');
    expect(await consentRes.undo?.()).toEqual({ ok: true });
    expect(archiveSpy).toHaveBeenCalledWith('row-1', 'scope-live-ben-1');
    expect(insertRowSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: 'ws-household-vault',
        rowData: expect.objectContaining({
          visibility_tier: 'restricted_never_share',
          consent_status: 'revoked',
        }),
      }),
    );
  });

  it('fails closed on live scopes instead of inventing synthetic $180 pass rows or swallowing errors', async () => {
    vi.spyOn(clearinghouseApi, 'listBeneficiaryPassAllowances').mockResolvedValue({
      data: [],
      error: null,
    });
    const passCard = findBeneficiaryCard('pass-balance');
    const noPassRes = await resolveActionsForCard('beneficiary', passCard)[0].execute(
      buildTestContext(passCard, { workspaceScopeId: 'scope-live-ben-1' }),
    );
    expect(noPassRes.ok).toBe(false);
    expect(noPassRes.errorMessage).toContain('No live Mind Light Pass allowance');
    expect(noPassRes.appendedRow).toBeUndefined();

    const mccCard = findBeneficiaryCard('ben-allowed-merchants');
    const noMccPass = await resolveActionsForCard('beneficiary', mccCard)[0].execute(
      buildTestContext(mccCard, { workspaceScopeId: 'scope-live-ben-1' }),
    );
    expect(noMccPass.ok).toBe(false);
    expect(noMccPass.errorMessage).toContain('No live Mind Light Pass allowance');

    vi.spyOn(clearinghouseApi, 'stageBeneficiaryPassAllowance').mockResolvedValue({
      data: null,
      error: new Error('Sponsoring fund exhausted'),
    });
    const claimCard = findBeneficiaryCard('track-assistance-claim');
    const stageErr = await resolveActionsForCard('beneficiary', claimCard)[0].execute(
      buildTestContext(claimCard, {
        workspaceScopeId: 'scope-live-ben-1',
        targetNonprofitId: 'np-san-lorenzo',
        formValues: { programLabel: 'Winter Utility Relief', mccCategory: 'utility' },
      }),
    );
    expect(stageErr.ok).toBe(false);
    expect(stageErr.errorMessage).toContain('Sponsoring fund exhausted');

    vi.spyOn(clearinghouseApi, 'revokeBilateralSnapshot').mockResolvedValue({
      data: null,
      error: new Error('Snapshot already revoked'),
    });
    const consentCard = findBeneficiaryCard('ben-sharing-consent-log');
    const revokeErr = await resolveActionsForCard('beneficiary', consentCard)[0].execute(
      buildTestContext(consentCard, {
        workspaceScopeId: 'scope-live-ben-1',
        formValues: { snapshotId: 'snap-live-1' },
      }),
    );
    expect(revokeErr.ok).toBe(false);
    expect(revokeErr.errorMessage).toContain('Snapshot already revoked');
  });
});
