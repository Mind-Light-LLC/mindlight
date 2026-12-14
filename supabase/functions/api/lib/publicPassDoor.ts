/**
 * Sanitized Public Pass Read Door (`GET /api/v1/public-pass/:serial`).
 *
 * Powers the chromeless beneficiary / volunteer mobile pass view at
 * `https://mindlight.studio/verify/pass/:platform/:serial` without requiring
 * a staff workspace login, while enforcing the exact privacy & DV/confidential
 * hard-blocks as `wallet-pass`:
 *   - Rate-limited (45 req / 60s per client identifier)
 *   - Hard `403 confidential_case_no_wallet_pass` refusal if the household,
 *     any member, or any enrolled program is marked `restricted` / `confidential`
 *   - Exposes ONLY first name + last initial (`Maria G.`), household size,
 *     income band, eligible program names, good-through date, pass status,
 *     and HMAC opaque QR check-in token (validated by `assertPassPayloadSanitized`).
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  buildRateLimitResponse,
  checkRateLimit,
  getCorsHeaders,
  getRateLimitIdentifier,
} from '../../_shared/security.ts';
import {
  assertPassPayloadSanitized,
  buildSignedWalletPassBundle,
  isHouseholdConfidential,
} from './publicPassSanitize.ts';

const SERIAL_PATH_RE = /^\/public-pass\/([A-Za-z0-9._-]{3,96})$/;

export interface PublicPassDoorDeps {
  readonly createServiceClient: () => SupabaseClient;
  readonly signingSecret: () => string;
  readonly isApplePkpassCertConfigured?: () => boolean;
  readonly now?: () => Date;
}

function jsonResp(
  status: number,
  payload: Record<string, unknown>,
  cors: Record<string, string>,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...cors,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function handlePublicPassDoorRequest(
  req: Request,
  v1Path: string | null,
  deps: PublicPassDoorDeps,
): Promise<Response | null> {
  if (!v1Path) return null;
  const match = SERIAL_PATH_RE.exec(v1Path);
  if (!match) return null;

  const cors = getCorsHeaders(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'GET') {
    return jsonResp(405, { ok: false, error: 'method_not_allowed' }, cors);
  }

  const rl = checkRateLimit(getRateLimitIdentifier(req), 45, 60_000);
  if (!rl.allowed) return buildRateLimitResponse(rl, cors);

  const serial = decodeURIComponent(match[1]).trim();
  const client = deps.createServiceClient();
  const now = (deps.now ?? (() => new Date()))();

  const { data: passRow, error: passErr } = await client
    .from('eligibility_passes')
    .select('id, serial, nonprofit_id, household_id, receipt_id, platform, status, good_through')
    .eq('serial', serial)
    .is('deleted_at', null)
    .maybeSingle();

  if (passErr || !passRow) {
    return jsonResp(404, { ok: false, error: 'pass_not_found' }, cors);
  }

  const pass = passRow as {
    serial: string;
    nonprofit_id: string;
    household_id: string;
    receipt_id: string;
    platform: string | null;
    status: string;
    good_through: string;
  };

  const confidentiality = await isHouseholdConfidential(
    client,
    pass.nonprofit_id,
    pass.household_id,
  );
  if (confidentiality.confidential) {
    return jsonResp(403, { ok: false, error: 'confidential_case_no_wallet_pass' }, cors);
  }

  const { data: receiptRow } = await client
    .from('eligibility_receipts')
    .select('applicant_person_id, program_id, income_band, household_size, status')
    .eq('id', pass.receipt_id)
    .eq('nonprofit_id', pass.nonprofit_id)
    .is('deleted_at', null)
    .maybeSingle();

  const receipt =
    (receiptRow as {
      applicant_person_id?: string | null;
      program_id?: string | null;
      income_band?: string;
      household_size?: number;
      status?: string;
    } | null) ?? {};

  const targetPersonId = receipt.applicant_person_id ?? confidentiality.headPersonId;
  const [{ data: orgRow }, personRes, programRes] = await Promise.all([
    client.from('nonprofits').select('name').eq('id', pass.nonprofit_id).maybeSingle(),
    targetPersonId
      ? client
          .from('people')
          .select('first_name, last_name, display_name')
          .eq('id', targetPersonId)
          .eq('nonprofit_id', pass.nonprofit_id)
          .is('deleted_at', null)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    receipt.program_id
      ? client
          .from('nonprofit_programs')
          .select('name')
          .eq('id', receipt.program_id)
          .eq('nonprofit_id', pass.nonprofit_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const person =
    (personRes.data as {
      first_name?: string | null;
      last_name?: string | null;
      display_name?: string | null;
    } | null) ?? null;
  const programName = (programRes.data as { name?: string } | null)?.name;
  const organizationName = (orgRow as { name?: string } | null)?.name ?? 'Mind Light';

  const bundle = await buildSignedWalletPassBundle({
    serial: pass.serial,
    organizationName,
    firstName: person?.first_name ?? null,
    lastName: person?.last_name ?? null,
    displayName: person?.display_name ?? null,
    incomeBand: receipt.income_band ?? 'Verified Household',
    householdSize: typeof receipt.household_size === 'number' ? receipt.household_size : 1,
    programs: programName ? [programName] : ['Food & Community Support'],
    goodThrough: pass.good_through,
    signingSecret: deps.signingSecret(),
  });

  const todayIso = now.toISOString().slice(0, 10);
  const effectiveStatus =
    pass.status === 'revoked' ? 'revoked' : pass.good_through < todayIso ? 'expired' : 'active';

  const applePkpassConfigured = deps.isApplePkpassCertConfigured
    ? deps.isApplePkpassCertConfigured()
    : Boolean(
        Deno.env.get('APPLE_PASS_CERT_BASE64')?.trim() &&
        Deno.env.get('APPLE_PASS_TEAM_ID')?.trim(),
      );

  const payload = {
    ok: true,
    serial: bundle.serial,
    platform: pass.platform === 'google' ? 'google' : 'apple',
    status: effectiveStatus,
    organizationName,
    holderName: bundle.holderName,
    incomeBand: bundle.incomeBand,
    householdSize: bundle.householdSize,
    programs: bundle.programs,
    goodThrough: bundle.goodThrough,
    opaquePassToken: bundle.opaquePassToken,
    applePkpassConfigured,
    appleWalletPass: bundle.appleWalletPass,
    googleWalletObject: bundle.googleWalletObject,
  };
  assertPassPayloadSanitized(payload);
  return jsonResp(200, payload, cors);
}
