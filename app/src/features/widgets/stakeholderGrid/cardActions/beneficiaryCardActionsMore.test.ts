import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearinghouseApi, roomsForStakeholder, stakeholderWorkspacesApi } from '@api';
import {
  BENEFICIARY_CARD_ACTIONS_MORE,
  dollarsToCents,
  enforceZeroPiiGuard,
  formatBeneficiaryUsd,
  isLiveBeneficiaryScope,
  selectField,
  textField,
} from './beneficiaryCardActionsMore';
import type { CardActionExecutionContext } from './cardActionTypes';

function buildBeneficiaryContext(
  cardKey: string,
  formValues: Record<string, string> = {},
  overrides: Partial<CardActionExecutionContext> = {},
): CardActionExecutionContext {
  const card =
    roomsForStakeholder('beneficiary')
      .flatMap((room) => room.cards)
      .find((entry) => entry.key === cardKey) ?? roomsForStakeholder('beneficiary')[0].cards[0];
  return {
    principalKind: 'beneficiary',
    principalId: 'ben-1',
    workspaceScopeId: 'mind-light-test-nonprofit:preview:beneficiary',
    targetNonprofitId: 'mind-light-test-nonprofit',
    orgName: 'Pass Wallet',
    card,
    data: null,
    formValues,
    ...overrides,
  };
}

describe('beneficiaryCardActionsMore', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces fail-closed Zero-PII validation and money helpers', () => {
    expect(isLiveBeneficiaryScope(null)).toBe(false);
    expect(isLiveBeneficiaryScope('mind-light-test-nonprofit:preview:beneficiary')).toBe(false);
    expect(isLiveBeneficiaryScope('ben-live-scope-1')).toBe(true);
    expect(formatBeneficiaryUsd(18500)).toBe('$185');
    expect(dollarsToCents('120', 50, 10)).toBe(12000);
    expect(selectField('cat', 'Category', ['grocery', 'transit']).kind).toBe('select');
    expect(textField('code', 'Pass code', 'PASS-104').kind).toBe('text');

    expect(enforceZeroPiiGuard({ note: 'SSN 123-45-6789' })).not.toBeNull();
    expect(enforceZeroPiiGuard({ note: 'user@example.com' })).not.toBeNull();
    expect(enforceZeroPiiGuard({ note: 'Pass token ML-PASS-8810' })).toBeNull();
  });

  it('executes every household and document Zero-PII card spec and rejects injected PII', async () => {
    expect(BENEFICIARY_CARD_ACTIONS_MORE.length).toBeGreaterThan(0);
    for (const spec of BENEFICIARY_CARD_ACTIONS_MORE) {
      const defaults: Record<string, string> = {};
      for (const field of spec.fields ?? []) {
        defaults[field.key] = field.defaultValue;
      }
      const ctx = buildBeneficiaryContext(spec.cardKeys[0], defaults);
      expect(spec.buildEnvelope(ctx).title.length).toBeGreaterThan(0);
      const okRes = await spec.execute(ctx);
      expect(okRes.ok).toBe(true);

      const piiRes = await spec.execute(
        buildBeneficiaryContext(spec.cardKeys[0], { ...defaults, pii: '123-45-6789' }),
      );
      expect(piiRes.ok).toBe(false);
    }
  });

  it('fails closed when live household store is missing or pass staging fails', async () => {
    vi.spyOn(stakeholderWorkspacesApi, 'listCustomWorkspaces').mockResolvedValue([]);
    const vaultSpec = BENEFICIARY_CARD_ACTIONS_MORE.find(
      (s) => s.id === 'beneficiary-action-household-document-vault',
    )!;
    const noStore = await vaultSpec.execute(
      buildBeneficiaryContext(
        'household-document-vault',
        { docRef: 'Utility Relief Approval' },
        { workspaceScopeId: 'ben-live-scope-1' },
      ),
    );
    expect(noStore.ok).toBe(false);
    expect(noStore.errorMessage).toContain('No household workspace store');

    vi.spyOn(clearinghouseApi, 'stageBeneficiaryPassAllowance').mockResolvedValue({
      data: null,
      error: new Error('Transit voucher budget depleted'),
    });
    const transitSpec = BENEFICIARY_CARD_ACTIONS_MORE.find(
      (s) => s.id === 'beneficiary-action-ben-transit-voucher-ride',
    )!;
    const transitFail = await transitSpec.execute(
      buildBeneficiaryContext(
        'ben-transit-voucher-ride',
        { route: 'Local Bus Day Pass', fareDollars: '12' },
        { workspaceScopeId: 'ben-live-scope-1', targetNonprofitId: 'np-san-lorenzo' },
      ),
    );
    expect(transitFail.ok).toBe(false);
    expect(transitFail.errorMessage).toContain('Transit voucher budget depleted');
  });
});
