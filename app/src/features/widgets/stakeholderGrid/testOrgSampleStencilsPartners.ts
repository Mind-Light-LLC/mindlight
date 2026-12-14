/**
 * Aggregated partner sample stencils (Corporate + Donor + Beneficiary).
 * Zero `any`, zero em dashes.
 */
import type { StakeholderStencilPayload } from './stakeholderStencilModels';
import { BENEFICIARY_SAMPLE_STENCILS } from './testOrgSampleStencilsBeneficiary';
import { CORPORATE_SAMPLE_STENCILS } from './testOrgSampleStencilsCorporate';
import { DONOR_SAMPLE_STENCILS } from './testOrgSampleStencilsDonor';

export { BENEFICIARY_SAMPLE_STENCILS, CORPORATE_SAMPLE_STENCILS, DONOR_SAMPLE_STENCILS };

export const PARTNERS_SAMPLE_STENCILS: Readonly<Record<string, StakeholderStencilPayload>> = {
  ...CORPORATE_SAMPLE_STENCILS,
  ...DONOR_SAMPLE_STENCILS,
  ...BENEFICIARY_SAMPLE_STENCILS,
};
