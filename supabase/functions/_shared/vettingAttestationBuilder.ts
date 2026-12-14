/**
 * vettingAttestationBuilder.ts - canonicalizes California AB 488 and OFAC SDN
 * raw rows into AttestationDrafts and ChangeEvents for the Verified Nonprofit
 * Graph.
 *
 * Zero `any`, zero em dashes.
 */

import type { AttestationDraft } from './attestationSigning.ts';
import type { ChangeEvent } from './irsAttestationBuilder.ts';
import type { CaAb488Row, OfacSdnRow } from './vettingFeedParsing.ts';

const CA_AB488_SOURCE_URL = 'https://rct.doj.ca.gov/Verification/Web/Search.aspx';
const OFAC_SDN_SOURCE_URL = 'https://www.treasury.gov/ofac/downloads/sdn.csv';
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

function expiresIn(ms: number): string {
  return new Date(Date.now() + ms).toISOString();
}

// ---------------------------------------------------------------------------
// California AG Registry AB 488 attestations + change detection
// ---------------------------------------------------------------------------

export function buildCaAb488Attestations(
  rows: CaAb488Row[],
  snapshotDate: string,
  nonprofitIdByEin: Map<string, string>,
): AttestationDraft[] {
  const out: AttestationDraft[] = [];
  const expires = expiresIn(ONE_YEAR_MS);

  for (const row of rows) {
    const nonprofitId = nonprofitIdByEin.get(row.ein_norm) ?? null;
    out.push({
      nonprofit_id: nonprofitId,
      ein_norm: row.ein_norm,
      claim_type: 'state.registered',
      claim_value: {
        ein: row.ein_norm,
        state: 'CA',
        rct_number: row.rct_number,
        legal_name: row.legal_name,
        registry_status: row.registry_status_raw,
        standing_status: row.standing_status,
        in_good_standing: row.in_good_standing,
        status_date: row.status_date,
      },
      source: 'ca.ag_ab488',
      source_version: snapshotDate,
      source_url: CA_AB488_SOURCE_URL,
      expires_at: expires,
    });
  }

  return out;
}

export function detectCaAb488Changes(
  before: CaAb488Row | null,
  after: CaAb488Row | null,
): ChangeEvent[] {
  if (!before && after) {
    return [
      {
        ein_norm: after.ein_norm,
        source: 'ca_ab488',
        change_type: after.in_good_standing ? 'added' : 'status_changed',
        before_value: null,
        after_value: {
          standing_status: after.standing_status,
          in_good_standing: after.in_good_standing,
          rct_number: after.rct_number,
        },
      },
    ];
  }
  if (before && !after) {
    return [
      {
        ein_norm: before.ein_norm,
        source: 'ca_ab488',
        change_type: 'removed',
        before_value: {
          standing_status: before.standing_status,
          in_good_standing: before.in_good_standing,
          rct_number: before.rct_number,
        },
        after_value: null,
      },
    ];
  }
  if (!before || !after) return [];

  if (
    before.standing_status !== after.standing_status ||
    before.in_good_standing !== after.in_good_standing
  ) {
    return [
      {
        ein_norm: after.ein_norm,
        source: 'ca_ab488',
        change_type: after.standing_status === 'revoked' ? 'revoked' : 'status_changed',
        before_value: {
          standing_status: before.standing_status,
          in_good_standing: before.in_good_standing,
        },
        after_value: {
          standing_status: after.standing_status,
          in_good_standing: after.in_good_standing,
        },
      },
    ];
  }
  return [];
}

// ---------------------------------------------------------------------------
// US Treasury OFAC SDN attestations + change detection
// ---------------------------------------------------------------------------

export function buildOfacSdnAttestations(
  rows: OfacSdnRow[],
  snapshotDate: string,
  nonprofitIdByEin: Map<string, string>,
): AttestationDraft[] {
  const out: AttestationDraft[] = [];
  const expires = expiresIn(ONE_YEAR_MS);

  for (const row of rows) {
    if (!row.ein_norm) continue;
    const nonprofitId = nonprofitIdByEin.get(row.ein_norm) ?? null;
    out.push({
      nonprofit_id: nonprofitId,
      ein_norm: row.ein_norm,
      claim_type: 'irs.in_good_standing',
      claim_value: {
        ein: row.ein_norm,
        status: 'ofac_sdn_listed',
        ofac_ent_num: row.ent_num,
        sdn_name: row.sdn_name,
        program: row.program,
      },
      source: 'us.ofac_sdn',
      source_version: snapshotDate,
      source_url: OFAC_SDN_SOURCE_URL,
      expires_at: expires,
    });
  }

  return out;
}

export function detectOfacSdnChanges(
  before: OfacSdnRow | null,
  after: OfacSdnRow | null,
): ChangeEvent[] {
  const einNorm = after?.ein_norm ?? before?.ein_norm ?? null;
  if (!einNorm) return [];

  if (!before && after) {
    return [
      {
        ein_norm: einNorm,
        source: 'ofac_sdn',
        change_type: 'added',
        before_value: null,
        after_value: {
          ent_num: after.ent_num,
          sdn_name: after.sdn_name,
          program: after.program,
        },
      },
    ];
  }
  if (before && !after) {
    return [
      {
        ein_norm: einNorm,
        source: 'ofac_sdn',
        change_type: 'removed',
        before_value: {
          ent_num: before.ent_num,
          sdn_name: before.sdn_name,
          program: before.program,
        },
        after_value: null,
      },
    ];
  }
  return [];
}
