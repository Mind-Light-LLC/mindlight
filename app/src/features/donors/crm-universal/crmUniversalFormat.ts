import type {
  CrmAffiliationKind,
  CrmOrganizationKind,
  CrmPledgeInstallmentStatus,
  CrmPledgeRestrictionType,
  CrmPledgeStatus,
  DonationCreditReason,
} from '@api/domains/donors/crmUniversalApi';

export const NOT_RECORDED = 'Not recorded';

export function formatCurrencyOrNotRecorded(
  amount: number | null | undefined,
  currency = 'USD',
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return NOT_RECORDED;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateOrNotRecorded(value: string | null | undefined): string {
  if (!value || !value.trim()) return NOT_RECORDED;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return NOT_RECORDED;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

export function formatTextOrNotRecorded(value: string | null | undefined): string {
  if (!value || !value.trim()) return NOT_RECORDED;
  return value.trim();
}

export function formatLocationOrNotRecorded(
  city: string | null | undefined,
  state: string | null | undefined,
): string {
  const parts = [city?.trim(), state?.trim()].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(', ') : NOT_RECORDED;
}

export const ORGANIZATION_KIND_LABELS: Record<CrmOrganizationKind, string> = {
  foundation: 'Foundation',
  corporation: 'Corporation',
  daf_sponsor: 'Donor-advised fund sponsor',
  government: 'Government agency',
  nonprofit: 'Partner nonprofit',
  faith_group: 'Faith community',
  civic_group: 'Civic group',
  other: 'Other organization',
};

export const AFFILIATION_KIND_LABELS: Record<CrmAffiliationKind, string> = {
  employee: 'Employee',
  board_member: 'Board member',
  program_officer: 'Program officer',
  daf_advisor: 'Fund advisor',
  executive: 'Executive',
  volunteer: 'Volunteer',
  trustee: 'Trustee',
  other: 'Affiliate',
};

export const CREDIT_REASON_LABELS: Record<DonationCreditReason, string> = {
  direct: 'Direct gift',
  daf_advisor: 'Donor-advised fund',
  employer_match: 'Employer match',
  household: 'Household',
  solicitor: 'Solicitor',
  tribute: 'Tribute',
  board_influence: 'Board influence',
  other: 'Other attribution',
};

export const PLEDGE_STATUS_LABELS: Record<CrmPledgeStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  partially_fulfilled: 'Partially fulfilled',
  fulfilled: 'Fulfilled',
  written_off: 'Written off',
  cancelled: 'Cancelled',
};

export const INSTALLMENT_STATUS_LABELS: Record<CrmPledgeInstallmentStatus, string> = {
  scheduled: 'Scheduled',
  due: 'Due',
  partially_paid: 'Partially paid',
  paid: 'Paid',
  overdue: 'Overdue',
  written_off: 'Written off',
  cancelled: 'Cancelled',
};

export const RESTRICTION_TYPE_LABELS: Record<CrmPledgeRestrictionType, string> = {
  unrestricted: 'Unrestricted',
  temporarily_restricted: 'Temporarily restricted',
  permanently_restricted: 'Permanently restricted',
};
