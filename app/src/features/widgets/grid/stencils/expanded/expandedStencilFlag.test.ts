import { describe, expect, it } from 'vitest';
import { EXPANDED_STENCIL_TEST_ORG_ID, isExpandedStencilPreviewOrg } from './expandedStencilFlag';

describe('isExpandedStencilPreviewOrg', () => {
  it('enables test org, preview keys and dev builds, and stays off for customer orgs', () => {
    expect(isExpandedStencilPreviewOrg(EXPANDED_STENCIL_TEST_ORG_ID, false)).toBe(true);
    expect(isExpandedStencilPreviewOrg(`${EXPANDED_STENCIL_TEST_ORG_ID}:board`, false)).toBe(true);
    expect(isExpandedStencilPreviewOrg('mind-light-test-nonprofit', false)).toBe(true);
    expect(isExpandedStencilPreviewOrg('preview', false)).toBe(true);
    expect(isExpandedStencilPreviewOrg('customer-org', false)).toBe(false);
    expect(isExpandedStencilPreviewOrg(null, false)).toBe(false);
    expect(isExpandedStencilPreviewOrg('customer-org', true)).toBe(true);
  });
});
