/**
 * Aggregated governance sample stencils (Shared + Board + Foundation).
 * Zero `any`, zero em dashes.
 */
import type { StakeholderStencilPayload } from './stakeholderStencilModels';
import { BOARD_SAMPLE_STENCILS } from './testOrgSampleStencilsBoard';
import { FOUNDATION_SAMPLE_STENCILS } from './testOrgSampleStencilsFoundation';
import { SHARED_SAMPLE_STENCILS } from './testOrgSampleStencilBuilders';

export { BOARD_SAMPLE_STENCILS, FOUNDATION_SAMPLE_STENCILS, SHARED_SAMPLE_STENCILS };

export const GOVERNANCE_SAMPLE_STENCILS: Readonly<Record<string, StakeholderStencilPayload>> = {
  ...SHARED_SAMPLE_STENCILS,
  ...BOARD_SAMPLE_STENCILS,
  ...FOUNDATION_SAMPLE_STENCILS,
};
