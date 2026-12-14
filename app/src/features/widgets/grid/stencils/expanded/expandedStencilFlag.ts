/**
 * The grid's own read of the `expandedStencilV8` dark flag (D-2026-10-06a), for card pages
 * drawn without the flag passed in. It mirrors `isExpandedStencilV8Enabled` in
 * `src/contexts/WorkspaceContext.tsx` for the cases a page can know from its organization
 * key alone: the Mind Light test nonprofit, design previews, and dev or test builds. A
 * feature page passes `expandedStencil={workspace.expandedStencilV8Enabled}` so per-org
 * flags, capabilities and the kill switch apply. The grid never imports the workspace
 * context itself, so pages and tests that mock it keep working.
 */
import { PUBLIC_TEST_NONPROFIT_ID } from '@data/dev_test_nonprofit';

/** The Mind Light test nonprofit's organization id (mirrors WorkspaceContext). */
export const EXPANDED_STENCIL_TEST_ORG_ID = 'aa8145c3-81e8-4457-b148-d1b5ca55a65e';

const PREVIEW_ORGS: readonly string[] = [
  EXPANDED_STENCIL_TEST_ORG_ID,
  PUBLIC_TEST_NONPROFIT_ID,
  'preview',
  'preview-pack',
];

/** Whether cards open in place for this organization key without an explicit flag. */
export function isExpandedStencilPreviewOrg(
  orgKey: string | null | undefined,
  isDevPreview: boolean,
): boolean {
  if (isDevPreview) return true;
  const baseId = typeof orgKey === 'string' ? (orgKey.split(':')[0]?.trim() ?? '') : '';
  return baseId !== '' && PREVIEW_ORGS.includes(baseId);
}
