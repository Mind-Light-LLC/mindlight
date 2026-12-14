import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  corporateCsrLiveApi,
  roomsForStakeholder,
  stakeholderPrincipalsApi,
  stakeholderWorkspacesApi,
} from '@api';
import {
  DONOR_RECEIPT_IMPACT_PASS_ACTIONS,
  donorField,
  formatUsdCents,
  formText,
  isLiveDonorScope,
  parsePositiveNumber,
  usdCentsFromForm,
} from './donorIndividualCardActionsMore';
import type { CardActionExecutionContext } from './cardActionTypes';

function buildDonorContext(
  cardKey: string,
  formValues: Record<string, string> = {},
  overrides: Partial<CardActionExecutionContext> = {},
): CardActionExecutionContext {
  const card =
    roomsForStakeholder('donor')
      .flatMap((room) => room.cards)
      .find((entry) => entry.key === cardKey) ?? roomsForStakeholder('donor')[0].cards[0];
  return {
    principalKind: 'donor',
    principalId: 'donor-1',
    workspaceScopeId: 'mind-light-test-nonprofit:preview:donor',
    targetNonprofitId: 'mind-light-test-nonprofit',
    orgName: 'Maya Chen Household',
    card,
    data: null,
    formValues,
    ...overrides,
  };
}

describe('donorIndividualCardActionsMore', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates live donor scope detection and USD/number form helpers', () => {
    expect(isLiveDonorScope(null)).toBe(false);
    expect(isLiveDonorScope('   ')).toBe(false);
    expect(isLiveDonorScope('mind-light-test-nonprofit:preview:donor')).toBe(false);
    expect(isLiveDonorScope('live-donor-scope-01')).toBe(true);

    expect(parsePositiveNumber('42.5', 10)).toBe(42.5);
    expect(parsePositiveNumber('-4', 10)).toBe(10);
    expect(parsePositiveNumber(undefined, 10)).toBe(10);
    expect(formatUsdCents(250_00)).toBe('$250');
    expect(usdCentsFromForm('75', 25)).toBe(7500);
    expect(donorField('amount', 'Gift amount', '100', 'number').kind).toBe('number');
    expect(formText(buildDonorContext('tax-receipts', { note: '  Q4 gift  ' }), 'note', 'fb')).toBe(
      'Q4 gift',
    );
  });

  it('builds envelopes and executes preview receipts across all receipt, impact, and pass specs', async () => {
    expect(DONOR_RECEIPT_IMPACT_PASS_ACTIONS.length).toBeGreaterThan(0);
    for (const spec of DONOR_RECEIPT_IMPACT_PASS_ACTIONS) {
      const defaults: Record<string, string> = {};
      for (const field of spec.fields ?? []) {
        defaults[field.key] = field.defaultValue;
      }
      const ctx = buildDonorContext(spec.cardKeys[0], defaults);
      const envelope = spec.buildEnvelope(ctx);
      expect(envelope.title.length).toBeGreaterThan(0);
      const outcome = await spec.execute(ctx);
      expect(outcome.ok).toBe(true);
      expect(outcome.appendedRow?.id).toContain(spec.cardKeys[0]);
    }
  });

  it('persists live donor store rows with createdStoreRowId and server-backed undo, failing closed on errors', async () => {
    vi.spyOn(stakeholderWorkspacesApi, 'listCustomWorkspaces').mockResolvedValue([
      {
        id: 'ws-donor-store-1',
        workspaceScopeId: 'live-donor-scope-01',
        scopeKind: 'principal',
        slug: 'donor-vault',
        label: 'Donor Vault',
        iconName: 'Heart',
        colorId: 'iris',
        sourceMode: 'store',
        schemaColumns: [],
        provenanceSummary: 'Personal ledger',
        sortOrder: 0,
        createdBy: 'user-1',
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      },
    ]);
    vi.spyOn(stakeholderWorkspacesApi, 'insertStoreRow').mockResolvedValue({
      id: 'row-donor-42',
      workspaceId: 'ws-donor-store-1',
      workspaceScopeId: 'live-donor-scope-01',
      rowData: {},
      sourceOrigin: 'manual',
      provenanceRef: 'donor:donor-irs-1771-summary',
      createdBy: 'user-1',
      createdAt: '2026-12-10T00:00:00.000Z',
    });
    const archiveRowSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'archiveStoreRow')
      .mockResolvedValue(undefined);

    const irsSpec = DONOR_RECEIPT_IMPACT_PASS_ACTIONS.find(
      (s) => s.id === 'donor-donor-irs-1771-summary',
    )!;
    const res = await irsSpec.execute(
      buildDonorContext(
        'donor-irs-1771-summary',
        { grossGiftsUsd: '2400', benefitFmvUsd: '150' },
        { workspaceScopeId: 'live-donor-scope-01' },
      ),
    );
    expect(res.ok).toBe(true);
    expect(res.createdStoreRowId).toBe('row-donor-42');
    expect(await res.undo?.()).toEqual({ ok: true });
    expect(archiveRowSpy).toHaveBeenCalledWith('row-donor-42', 'live-donor-scope-01');

    vi.spyOn(corporateCsrLiveApi, 'listCorporateMatchRequests').mockResolvedValue({
      data: null,
      error: new Error('Tax ledger unavailable'),
    });
    const taxSpec = DONOR_RECEIPT_IMPACT_PASS_ACTIONS.find(
      (s) => s.id === 'donor-download-tax-receipts',
    )!;
    const taxFail = await taxSpec.execute(
      buildDonorContext(
        'download-tax-receipts',
        { taxYear: '2026' },
        { workspaceScopeId: 'live-donor-scope-01' },
      ),
    );
    expect(taxFail.ok).toBe(false);
    expect(taxFail.errorMessage).toContain('Tax ledger unavailable');

    vi.spyOn(stakeholderPrincipalsApi, 'listBilateralGrantsForPrincipal').mockResolvedValue({
      data: null,
      error: new Error('Bilateral grants unreadable'),
    });
    const outcomeSpec = DONOR_RECEIPT_IMPACT_PASS_ACTIONS.find(
      (s) => s.id === 'donor-donor-funded-outcomes',
    )!;
    const outcomeFail = await outcomeSpec.execute(
      buildDonorContext(
        'donor-funded-outcomes',
        { supportedFund: 'Emergency Family Pantry Fund' },
        { workspaceScopeId: 'live-donor-scope-01' },
      ),
    );
    expect(outcomeFail.ok).toBe(false);
    expect(outcomeFail.errorMessage).toContain('Bilateral grants unreadable');
  });
});
