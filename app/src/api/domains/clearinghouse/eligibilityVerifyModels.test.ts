import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildPhoneApprovalUrl,
  classifyIncomeFplBandUsd,
  generateLocalToken,
  loadBeneficiaryVerificationWallet,
  makeShortDigest,
  saveBeneficiaryVerificationWallet,
} from './eligibilityVerifyModels';

describe('eligibilityVerifyModels', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('classifies FPL bands, generates deterministic digests, and persists wallet state', () => {
    expect(classifyIncomeFplBandUsd(14_000, 1)).toBe('<= 100% FPL');
    expect(classifyIncomeFplBandUsd(35_000, 3)).toBe('<= 138% FPL');
    expect(buildPhoneApprovalUrl('mlv_1', 'https://mindlight.studio/')).toBe(
      'https://mindlight.studio/verify/eligibility/mlv_1',
    );
    expect(makeShortDigest('seed-a')).toBe(makeShortDigest('seed-a'));
    expect(generateLocalToken()).toMatch(/^mlv_/);

    saveBeneficiaryVerificationWallet('scope-1', { sessions: [], claims: [], grants: [] });
    expect(loadBeneficiaryVerificationWallet('scope-1')).toEqual({
      sessions: [],
      claims: [],
      grants: [],
    });
  });
});
