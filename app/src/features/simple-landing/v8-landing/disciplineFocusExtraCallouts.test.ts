import { describe, expect, it } from 'vitest';
import { EXTRA_FOCUS_BUNDLES } from './disciplineFocusExtraCallouts';

describe('disciplineFocusExtraCallouts', () => {
  it('provides 6 color-coded phone callouts for foundations and beneficiaries', () => {
    expect(EXTRA_FOCUS_BUNDLES.foundations.phoneCallouts).toHaveLength(6);
    expect(EXTRA_FOCUS_BUNDLES.beneficiaries.phoneCallouts).toHaveLength(6);
  });
});
