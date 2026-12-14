import type { CreateAccountEntryMode } from './createAccountResumeState';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';

export type CreateAccountPhase =
  'form' | 'progress' | 'otp_code' | 'claim_blocked' | 'claim_requested';

export type ClaimantSnapshot = {
  claimantId: string;
  email: string;
  fullName: string;
  positionTitle: string;
  adminIntent: boolean;
};

export type CreateAccountInput = {
  fullName: string;
  nonprofitName: string;
  positionTitle: string;
  email: string;
  registryMatch: FederatedNonprofit | null;
  entryMode: CreateAccountEntryMode;
  einRaw: string;
  /**
   * ISO 3166-1 alpha-2 for the organization's country of registration.
   *
   * Chosen at signup or carried from a global registry pick. Decides which
   * identifier format `einRaw` is validated against and which jurisdiction
   * resolution is stamped on the workspace. Empty means the United States.
   */
  country: string;
  /** Signup does not collect this; workspace verification may set URL. */
  nonprofitWebsiteUrl: string;
};

export type SignUpResponse = {
  data?: { user?: { id?: string } | null; session?: unknown | null };
  error?: Error | null;
  friendlyError?: string;
};
