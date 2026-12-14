/**
 * Self-contained privacy sanitization, confidential household/program refusal,
 * and HMAC opaque QR check-in token builder for `GET /api/v1/public-pass/:serial`.
 *
 * Exposes ONLY first name + last initial (`Maria G.`), income band, household
 * size, eligible program names, good-through date, and HMAC opaque pass token.
 * Never includes dollar income, full last name, street/city/postal address,
 * case notes, phone, email, DOB, or banking/employer details.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

export const FORBIDDEN_WALLET_PASS_KEYS: ReadonlySet<string> = new Set([
  'income_percent',
  'incomePercent',
  'annualizedCents',
  'ninetyDayDepositsCents',
  'dollarIncome',
  'income_amount',
  'incomeAmount',
  'amount',
  'amount_cents',
  'lastName',
  'last_name',
  'fullName',
  'full_name',
  'address',
  'mailing_address',
  'city',
  'state',
  'postal_code',
  'postalCode',
  'notes',
  'note',
  'decision_reason',
  'bank',
  'bankLogin',
  'account',
  'accountNumber',
  'routingNumber',
  'statements',
  'transactions',
  'employer',
  'phone',
  'email',
  'date_of_birth',
]);

export function formatPassHolderInitial(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  displayName?: string | null,
): string {
  const cleanFirst = (firstName ?? '').trim();
  const cleanLast = (lastName ?? '').trim();
  if (cleanFirst) {
    return cleanLast ? `${cleanFirst} ${cleanLast.charAt(0).toUpperCase()}.` : cleanFirst;
  }
  const parts = (displayName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Pass Holder';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}

export async function deriveOpaquePassToken(
  serial: string,
  signingSecret: string,
): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(signingSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    enc.encode(`mindlight-wallet-pass:v1:${serial}`),
  );
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function assertPassPayloadSanitized(value: unknown, path = '$'): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertPassPayloadSanitized(item, `${path}[${index}]`));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_WALLET_PASS_KEYS.has(key)) {
      throw new Error(`Forbidden Wallet pass field "${key}" at ${path}.${key}`);
    }
    if (
      (key === 'key' || key === 'id') &&
      typeof child === 'string' &&
      FORBIDDEN_WALLET_PASS_KEYS.has(child)
    ) {
      throw new Error(`Forbidden Wallet pass field key "${child}" at ${path}.${key}`);
    }
    assertPassPayloadSanitized(child, `${path}.${key}`);
  }
}

export async function isHouseholdConfidential(
  client: SupabaseClient,
  nonprofitId: string,
  householdId: string,
): Promise<{ confidential: boolean; headPersonId: string | null }> {
  const { data: hh, error: hhErr } = await client
    .from('households')
    .select('id, restricted, head_person_id')
    .eq('id', householdId)
    .eq('nonprofit_id', nonprofitId)
    .is('deleted_at', null)
    .maybeSingle();

  if (hhErr || !hh) {
    return { confidential: true, headPersonId: null };
  }
  const household = hh as { restricted?: boolean; head_person_id?: string | null };
  if (household.restricted === true) {
    return { confidential: true, headPersonId: household.head_person_id ?? null };
  }

  const { data: memberRows } = await client
    .from('household_members')
    .select('person_id')
    .eq('household_id', householdId)
    .eq('nonprofit_id', nonprofitId)
    .is('left_on', null)
    .is('deleted_at', null);

  const personIds = new Set<string>();
  if (household.head_person_id) personIds.add(household.head_person_id);
  for (const row of Array.isArray(memberRows) ? memberRows : []) {
    const pid = (row as { person_id?: string }).person_id;
    if (pid) personIds.add(pid);
  }
  if (personIds.size === 0) return { confidential: false, headPersonId: null };

  const ids = [...personIds];
  const { data: peopleRows } = await client
    .from('people')
    .select('id, restricted')
    .eq('nonprofit_id', nonprofitId)
    .in('id', ids)
    .is('deleted_at', null);

  for (const person of Array.isArray(peopleRows) ? peopleRows : []) {
    if ((person as { restricted?: boolean }).restricted === true) {
      return { confidential: true, headPersonId: household.head_person_id ?? ids[0] };
    }
  }

  const { data: enrollmentRows } = await client
    .from('program_enrollments')
    .select('program_id')
    .eq('nonprofit_id', nonprofitId)
    .in('person_id', ids)
    .is('deleted_at', null);

  const programIds = [
    ...new Set(
      (Array.isArray(enrollmentRows) ? enrollmentRows : [])
        .map((row) => (row as { program_id?: string }).program_id)
        .filter((pid): pid is string => typeof pid === 'string' && pid.length > 0),
    ),
  ];

  if (programIds.length > 0) {
    const { data: programRows } = await client
      .from('nonprofit_programs')
      .select('id, confidential')
      .eq('nonprofit_id', nonprofitId)
      .in('id', programIds);
    for (const prog of Array.isArray(programRows) ? programRows : []) {
      if ((prog as { confidential?: boolean }).confidential === true) {
        return { confidential: true, headPersonId: household.head_person_id ?? ids[0] };
      }
    }
  }

  return { confidential: false, headPersonId: household.head_person_id ?? ids[0] };
}

export interface BuildWalletPassInput {
  serial: string;
  organizationName: string;
  firstName: string | null;
  lastName: string | null;
  displayName?: string | null;
  incomeBand: string;
  householdSize: number;
  programs: readonly string[];
  goodThrough: string;
  signingSecret: string;
}

export interface SignedWalletPassBundle {
  serial: string;
  holderName: string;
  incomeBand: string;
  householdSize: number;
  programs: string[];
  goodThrough: string;
  opaquePassToken: string;
  appleWalletPass: {
    formatVersion: 1;
    serialNumber: string;
    organizationName: string;
    description: string;
    authenticationToken: string;
    generic: {
      primaryFields: Array<{ key: string; label: string; value: string }>;
      secondaryFields: Array<{ key: string; label: string; value: string }>;
      auxiliaryFields: Array<{ key: string; label: string; value: string }>;
    };
    signatureDigest: string;
  };
  googleWalletObject: {
    id: string;
    cardTitle: string;
    header: string;
    textModulesData: Array<{ id: string; header: string; body: string }>;
    validTimeIntervalEnd: string;
    signatureDigest: string;
  };
}

export async function buildSignedWalletPassBundle(
  input: BuildWalletPassInput,
): Promise<SignedWalletPassBundle> {
  const holderName = formatPassHolderInitial(
    input.firstName,
    input.lastName,
    input.displayName ?? null,
  );
  const programs = [...new Set(input.programs.map((p) => p.trim()).filter(Boolean))];
  const normalizedPrograms = programs.length > 0 ? programs : ['General Eligibility'];
  const opaquePassToken = await deriveOpaquePassToken(input.serial, input.signingSecret);
  const signatureDigest = await deriveOpaquePassToken(
    `${input.serial}:${holderName}:${input.incomeBand}:${input.householdSize}:${input.goodThrough}`,
    input.signingSecret,
  );

  const bundle: SignedWalletPassBundle = {
    serial: input.serial,
    holderName,
    incomeBand: input.incomeBand.trim(),
    householdSize: input.householdSize,
    programs: normalizedPrograms,
    goodThrough: input.goodThrough,
    opaquePassToken,
    appleWalletPass: {
      formatVersion: 1,
      serialNumber: input.serial,
      organizationName: input.organizationName.trim() || 'Mind Light',
      description: 'Mind Light Eligibility Pass',
      authenticationToken: opaquePassToken,
      generic: {
        primaryFields: [{ key: 'holder', label: 'RESIDENT', value: holderName }],
        secondaryFields: [
          { key: 'income_band', label: 'INCOME BAND', value: input.incomeBand.trim() },
          { key: 'household_size', label: 'HOUSEHOLD', value: String(input.householdSize) },
        ],
        auxiliaryFields: [
          { key: 'programs', label: 'PROGRAMS', value: normalizedPrograms.join(', ') },
          { key: 'good_through', label: 'GOOD THROUGH', value: input.goodThrough },
        ],
      },
      signatureDigest,
    },
    googleWalletObject: {
      id: `mindlight.pass.${input.serial}`,
      cardTitle: input.organizationName.trim() || 'Mind Light Eligibility Pass',
      header: holderName,
      textModulesData: [
        { id: 'income_band', header: 'Income band', body: input.incomeBand.trim() },
        { id: 'household_size', header: 'Household size', body: String(input.householdSize) },
        { id: 'programs', header: 'Programs', body: normalizedPrograms.join(', ') },
        { id: 'good_through', header: 'Good through', body: input.goodThrough },
      ],
      validTimeIntervalEnd: `${input.goodThrough}T23:59:59Z`,
      signatureDigest,
    },
  };

  assertPassPayloadSanitized(bundle);
  return bundle;
}
