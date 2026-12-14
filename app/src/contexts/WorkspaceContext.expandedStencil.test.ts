import { describe, expect, it } from 'vitest';
import {
  EXPANDED_STENCIL_V8_CAPABILITY,
  EXPANDED_STENCIL_V8_TEST_ORG_ID,
  isExpandedStencilV8Enabled,
} from './WorkspaceContext';

describe('isExpandedStencilV8Enabled (D-2026-10-06a)', () => {
  it('enables test nonprofit and previews, stays dark for customers, and honors kill switch', () => {
    expect(isExpandedStencilV8Enabled({ nonprofitId: EXPANDED_STENCIL_V8_TEST_ORG_ID })).toBe(true);
    expect(
      isExpandedStencilV8Enabled({ nonprofitId: `${EXPANDED_STENCIL_V8_TEST_ORG_ID}:board` }),
    ).toBe(true);
    expect(isExpandedStencilV8Enabled({ nonprofitId: 'mind-light-test-nonprofit' })).toBe(true);
    expect(isExpandedStencilV8Enabled({ nonprofitSlug: 'mind-light-test-nonprofit' })).toBe(true);
    expect(isExpandedStencilV8Enabled({ nonprofitId: 'preview-pack' })).toBe(true);
    expect(isExpandedStencilV8Enabled({ nonprofitId: 'customer-org' })).toBe(false);
    expect(isExpandedStencilV8Enabled({ nonprofitId: null })).toBe(false);
    expect(isExpandedStencilV8Enabled({ nonprofitId: 'customer-org', isDevPreview: true })).toBe(
      true,
    );
    const on = { [EXPANDED_STENCIL_V8_CAPABILITY]: true };
    const off = { [EXPANDED_STENCIL_V8_CAPABILITY]: false };
    expect(isExpandedStencilV8Enabled({ nonprofitId: 'customer-org', orgFlags: on })).toBe(true);
    expect(isExpandedStencilV8Enabled({ nonprofitId: 'customer-org', orgFlagOverrides: on })).toBe(
      true,
    );
    expect(
      isExpandedStencilV8Enabled({
        nonprofitId: EXPANDED_STENCIL_V8_TEST_ORG_ID,
        isDevPreview: true,
        orgFlags: on,
        orgFlagOverrides: off,
      }),
    ).toBe(false);
  });
});
