/**
 * Direct private-foundation grant tranche settlement helpers.
 *
 * Every.org grants are legally unrestricted 501(c)(3) cash grants. Legally
 * restricted private-foundation grant tranches must settle directly into the
 * grantee's Plaid-Auth-verified receiving bank account via NACHA ACH, BILL,
 * or Fedwire, then auto-match on Plaid deposit arrival.
 * No `any`. No em dashes.
 */

export {
  matchPlaidDepositToGrantTranche,
  type DepositMatchOptions,
  type DepositTrancheMatchResult,
  type ExpectedGrantTranche,
  type PlaidDepositEvent,
  type TrancheMatchCandidate,
} from './directGrantTrancheMatcher.ts';

export type GrantRestrictionType =
  'restricted' | 'temporarily_restricted' | 'permanently_restricted' | 'unrestricted';

export type DirectSettlementRail = 'nacha_ach' | 'bill_ach' | 'fedwire';

export type PlaidAuthVerificationStatus =
  | 'automatically_verified'
  | 'manually_verified'
  | 'database_matched'
  | 'pending_automatic_verification'
  | 'pending_manual_verification'
  | 'verification_failed'
  | 'verification_expired'
  | string;

const VERIFIED_PLAID_STATUSES: ReadonlySet<string> = new Set([
  'automatically_verified',
  'manually_verified',
  'database_matched',
]);

const ALLOWED_ACCOUNT_SUBTYPES: ReadonlySet<string> = new Set(['checking', 'savings']);

export interface PlaidAuthBankInput {
  readonly plaidAccountId: string;
  readonly institutionName: string;
  readonly accountName: string;
  readonly accountSubtype: string;
  readonly routingNumber: string;
  readonly wireRoutingNumber?: string | null;
  readonly accountNumber: string;
  readonly verificationStatus: PlaidAuthVerificationStatus;
  readonly beneficiaryLegalName: string;
  readonly verifiedAt?: string | null;
}

export interface VerifiedReceivingBankInstructions {
  readonly plaidAccountId: string;
  readonly institutionName: string;
  readonly accountName: string;
  readonly accountType: 'checking' | 'savings';
  readonly achRoutingNumber: string;
  readonly wireRoutingNumber: string;
  readonly hasDistinctWireRouting: boolean;
  readonly accountNumberLast4: string;
  readonly maskedAccountNumber: string;
  readonly beneficiaryLegalName: string;
  readonly verificationStatus: string;
  readonly verifiedAt: string;
}

export type BankVerificationResult =
  | { readonly ok: true; readonly instructions: VerifiedReceivingBankInstructions }
  | { readonly ok: false; readonly errors: readonly string[] };

const cleanDigits = (value: string | null | undefined): string => (value ?? '').replace(/\D/g, '');

const roundCents = (n: number): number => Math.round(n * 100) / 100;

/**
 * Standard ABA 9-digit routing number modulus-10 checksum validation.
 */
export function validateAbaRoutingNumber(raw: string): boolean {
  const digits = cleanDigits(raw);
  if (digits.length !== 9) return false;
  const nums = digits.split('').map((c) => Number(c));
  const sum =
    3 * (nums[0] + nums[3] + nums[6]) +
    7 * (nums[1] + nums[4] + nums[7]) +
    (nums[2] + nums[5] + nums[8]);
  return sum > 0 && sum % 10 === 0;
}

/**
 * Validates Plaid Auth account + routing numbers and returns safe, verified
 * receiving bank instructions for direct foundation grant settlement.
 */
export function extractVerifiedReceivingBank(input: PlaidAuthBankInput): BankVerificationResult {
  const errors: string[] = [];
  const plaidAccountId = input.plaidAccountId.trim();
  const institutionName = input.institutionName.trim();
  const accountName = input.accountName.trim();
  const beneficiaryLegalName = input.beneficiaryLegalName.trim();
  const subtype = input.accountSubtype.trim().toLowerCase();
  const achRouting = cleanDigits(input.routingNumber);
  const wireRoutingRaw = cleanDigits(input.wireRoutingNumber);
  const accountDigits = cleanDigits(input.accountNumber);
  const status = input.verificationStatus.trim().toLowerCase();

  if (!plaidAccountId) errors.push('plaidAccountId is required');
  if (!institutionName) errors.push('institutionName is required');
  if (!beneficiaryLegalName) errors.push('beneficiaryLegalName is required');
  if (!ALLOWED_ACCOUNT_SUBTYPES.has(subtype)) {
    errors.push('accountSubtype must be checking or savings');
  }
  if (!VERIFIED_PLAID_STATUSES.has(status)) {
    errors.push(`Plaid Auth status "${input.verificationStatus}" is not verified`);
  }
  if (!validateAbaRoutingNumber(achRouting)) {
    errors.push('routingNumber failed 9-digit ABA checksum validation');
  }
  if (wireRoutingRaw.length > 0 && !validateAbaRoutingNumber(wireRoutingRaw)) {
    errors.push('wireRoutingNumber failed 9-digit ABA checksum validation');
  }
  if (accountDigits.length < 4 || accountDigits.length > 17) {
    errors.push('accountNumber must contain 4 to 17 digits');
  }

  if (errors.length > 0) return { ok: false, errors };

  const last4 = accountDigits.slice(-4);
  const wireRouting = wireRoutingRaw.length === 9 ? wireRoutingRaw : achRouting;

  return {
    ok: true,
    instructions: {
      plaidAccountId,
      institutionName,
      accountName: accountName || `${institutionName} ${subtype}`,
      accountType: subtype as 'checking' | 'savings',
      achRoutingNumber: achRouting,
      wireRoutingNumber: wireRouting,
      hasDistinctWireRouting: wireRouting !== achRouting,
      accountNumberLast4: last4,
      maskedAccountNumber: `****${last4}`,
      beneficiaryLegalName,
      verificationStatus: status,
      verifiedAt: input.verifiedAt?.trim() || new Date().toISOString(),
    },
  };
}

export interface GrantTrancheDetails {
  readonly grantId: string;
  readonly awardNumber: string;
  readonly trancheId: string;
  readonly trancheNumber: number;
  readonly totalTranches: number;
  readonly foundationName: string;
  readonly foundationEin?: string | null;
  readonly nonprofitId: string;
  readonly nonprofitEin: string;
  readonly amountDollars: number;
  readonly currency?: string;
  readonly expectedDisbursementDate: string;
  readonly restrictionType: GrantRestrictionType;
  readonly restrictionPurpose: string;
  readonly fundId?: string | null;
  readonly programId?: string | null;
}

export interface BuildDirectGrantPacketInput {
  readonly grant: GrantTrancheDetails;
  readonly bank: VerifiedReceivingBankInstructions;
  readonly rail: DirectSettlementRail;
  readonly referencePrefix?: string;
}

export interface DirectGrantSettlementPacket {
  readonly settlementChannel: 'direct_foundation_bank';
  readonly everyOrgEligible: boolean;
  readonly policyReason: string;
  readonly rail: DirectSettlementRail;
  readonly settlementReference: string;
  readonly amountDollars: number;
  readonly amountCents: number;
  readonly currency: string;
  readonly expectedDisbursementDate: string;
  readonly restrictionType: GrantRestrictionType;
  readonly restrictionPurpose: string;
  readonly nachaInstruction: {
    readonly secCode: 'CCD';
    readonly routingNumber: string;
    readonly accountNumberLast4: string;
    readonly accountType: 'checking' | 'savings';
    readonly companyEntryDescription: string;
    readonly addendumReference: string;
    readonly amountCents: number;
  };
  readonly billInstruction: {
    readonly vendorLegalName: string;
    readonly vendorEin: string;
    readonly paymentRail: 'ach' | 'wire';
    readonly routingNumber: string;
    readonly accountNumberLast4: string;
    readonly accountType: 'checking' | 'savings';
    readonly invoiceReference: string;
    readonly memo: string;
    readonly amountDollars: number;
  };
  readonly wireInstruction: {
    readonly fedwireRoutingNumber: string;
    readonly beneficiaryName: string;
    readonly beneficiaryBankName: string;
    readonly beneficiaryAccountLast4: string;
    readonly referenceForBeneficiary: string;
    readonly originatorToBeneficiaryInfo: string;
    readonly amountDollars: number;
    readonly currency: string;
  };
  readonly expectedLedgerEntry: {
    readonly nonprofit_id: string;
    readonly grant_id: string;
    readonly amount: number;
    readonly currency: string;
    readonly transaction_type: 'income';
    readonly category: 'grant';
    readonly fund_type: GrantRestrictionType;
    readonly source: 'direct_foundation_settlement';
    readonly reconciliation_meta: Record<string, unknown>;
  };
}

export function buildGrantSettlementReference(
  awardNumber: string,
  trancheNumber: number,
  trancheId: string,
  prefix = 'MLG',
): string {
  const cleanPrefix =
    prefix
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 6) || 'MLG';
  const cleanAward =
    awardNumber
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 12) || 'GRANT';
  const cleanTranche =
    trancheId
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 8) || '0001';
  return `${cleanPrefix}-${cleanAward}-T${Math.max(1, Math.trunc(trancheNumber))}-${cleanTranche}`.slice(
    0,
    35,
  );
}

/**
 * Builds NACHA ACH, BILL, and Fedwire settlement instructions for a direct
 * private-foundation grant tranche. Never routes restricted grants through Every.org.
 */
export function buildDirectGrantSettlementPacket(
  input: BuildDirectGrantPacketInput,
): DirectGrantSettlementPacket {
  const { grant, bank, rail } = input;
  const amountDollars = roundCents(grant.amountDollars);
  if (!(amountDollars > 0)) {
    throw new Error('Grant tranche amountDollars must be positive');
  }
  const amountCents = Math.round(amountDollars * 100);
  const currency = (grant.currency ?? 'USD').trim().toUpperCase() || 'USD';
  const isRestricted = grant.restrictionType !== 'unrestricted';
  const settlementReference = buildGrantSettlementReference(
    grant.awardNumber,
    grant.trancheNumber,
    grant.trancheId,
    input.referencePrefix,
  );
  const restrictionMemo = isRestricted
    ? `${grant.restrictionType.toUpperCase()}: ${grant.restrictionPurpose.trim()}`
    : `UNRESTRICTED: ${grant.restrictionPurpose.trim()}`;

  return {
    settlementChannel: 'direct_foundation_bank',
    everyOrgEligible: !isRestricted,
    policyReason: isRestricted
      ? 'Legally restricted private foundation grant must settle directly to grantee bank account'
      : 'Direct foundation settlement selected for grantee bank account',
    rail,
    settlementReference,
    amountDollars,
    amountCents,
    currency,
    expectedDisbursementDate: grant.expectedDisbursementDate.slice(0, 10),
    restrictionType: grant.restrictionType,
    restrictionPurpose: grant.restrictionPurpose.trim(),
    nachaInstruction: {
      secCode: 'CCD',
      routingNumber: bank.achRoutingNumber,
      accountNumberLast4: bank.accountNumberLast4,
      accountType: bank.accountType,
      companyEntryDescription: 'GRANTPAYMT',
      addendumReference: `${settlementReference} ${grant.awardNumber}`.slice(0, 80),
      amountCents,
    },
    billInstruction: {
      vendorLegalName: bank.beneficiaryLegalName,
      vendorEin: grant.nonprofitEin.trim(),
      paymentRail: rail === 'fedwire' ? 'wire' : 'ach',
      routingNumber: rail === 'fedwire' ? bank.wireRoutingNumber : bank.achRoutingNumber,
      accountNumberLast4: bank.accountNumberLast4,
      accountType: bank.accountType,
      invoiceReference: settlementReference,
      memo: `Grant ${grant.awardNumber} Tranche ${grant.trancheNumber}/${grant.totalTranches} (${restrictionMemo})`.slice(
        0,
        140,
      ),
      amountDollars,
    },
    wireInstruction: {
      fedwireRoutingNumber: bank.wireRoutingNumber,
      beneficiaryName: bank.beneficiaryLegalName,
      beneficiaryBankName: bank.institutionName,
      beneficiaryAccountLast4: bank.accountNumberLast4,
      referenceForBeneficiary: settlementReference,
      originatorToBeneficiaryInfo: `${settlementReference} | ${restrictionMemo}`.slice(0, 140),
      amountDollars,
      currency,
    },
    expectedLedgerEntry: {
      nonprofit_id: grant.nonprofitId,
      grant_id: grant.grantId,
      amount: amountDollars,
      currency,
      transaction_type: 'income',
      category: 'grant',
      fund_type: grant.restrictionType,
      source: 'direct_foundation_settlement',
      reconciliation_meta: {
        reconciliation_kind: 'direct_foundation_grant_tranche',
        settlement_rail: rail,
        settlement_reference: settlementReference,
        grant_id: grant.grantId,
        tranche_id: grant.trancheId,
        tranche_number: grant.trancheNumber,
        total_tranches: grant.totalTranches,
        award_number: grant.awardNumber,
        foundation_name: grant.foundationName,
        foundation_ein: grant.foundationEin ?? null,
        receiving_plaid_account_id: bank.plaidAccountId,
        receiving_account_last4: bank.accountNumberLast4,
        restriction_type: grant.restrictionType,
        fund_id: grant.fundId ?? null,
        program_id: grant.programId ?? null,
      },
    },
  };
}
