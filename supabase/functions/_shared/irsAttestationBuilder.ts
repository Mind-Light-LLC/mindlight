/**
 * irsAttestationBuilder.ts - canonicalizes IRS raw rows into the
 * AttestationDraft shape that attestationSigning.signAttestationBatch()
 * accepts.
 *
 * Design rules:
 *   - One BMF row → up to 3 attestations: irs.exists, irs.in_good_standing,
 *     irs.tax_deductible
 *   - One Pub 78 row → 1 attestation: irs.tax_deductible (authoritative)
 *   - One Auto-Rev row → 1 attestation: irs.in_good_standing (with
 *     status=revoked in claim_value), which supersedes any earlier
 *     in_good_standing claim for the same EIN
 *   - Every claim_value is a small JSON object whose keys are stable so
 *     re-running the builder on the same input produces byte-for-byte
 *     identical claim_value JSON (important for signature reproducibility).
 *
 * source URL strings point back to the canonical IRS download for that
 * snapshot, so any auditor can pull the same raw file we used.
 */

import type { AttestationDraft } from './attestationSigning.ts';
import {
  type BmfRow,
  type Pub78Row,
  type AutoRevRow,
  bmfIsActive,
  bmfIsDeductible,
  bmfIs501c3,
} from './irsFeedParsing.ts';

const BMF_BASE_URL = 'https://www.irs.gov/pub/irs-soi/';
const PUB78_BASE_URL = 'https://apps.irs.gov/pub/epostcard/data-download-pub78.zip';
const AUTO_REV_BASE_URL = 'https://apps.irs.gov/pub/epostcard/data-download-revocation.zip';

/**
 * One year for IRS claims; the IRS publishes monthly, so this is generous
 * but ensures that if we miss several snapshots the attestations don't go
 * silently stale.
 */
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
function expiresIn(ms: number): string {
  return new Date(Date.now() + ms).toISOString();
}

// ─── BMF ─────────────────────────────────────────────────────────────────

export function buildBmfAttestations(
  rows: BmfRow[],
  snapshotDate: string,
  nonprofitIdByEin: Map<string, string>,
): AttestationDraft[] {
  const out: AttestationDraft[] = [];
  const sourceUrl = `${BMF_BASE_URL}eo_xx.csv?snapshot=${snapshotDate}`;
  const sourceVersion = snapshotDate;
  const expires = expiresIn(ONE_YEAR_MS);

  for (const row of rows) {
    // Only 501(c)(3)s get the "exists" attestation in v1; other subsections
    // are still in the raw mirror but we treat (c)(3) as the verification scope.
    const subsection = (row.payload['SUBSECTION'] ?? '').trim();
    if (!bmfIs501c3(subsection)) continue;

    const nonprofitId = nonprofitIdByEin.get(row.ein_norm) ?? null;

    // Claim 1: irs.exists
    out.push({
      nonprofit_id: nonprofitId,
      ein_norm: row.ein_norm,
      claim_type: 'irs.exists',
      claim_value: {
        ein: row.ein_norm,
        legal_name: row.legal_name,
        subsection: '501c3',
        ruling_date: row.ruling_date,
        ntee_code: row.ntee_code,
      },
      source: 'irs.bmf',
      source_version: sourceVersion,
      source_url: sourceUrl,
      expires_at: expires,
    });

    // Claim 2: irs.in_good_standing (only if status indicates active)
    out.push({
      nonprofit_id: nonprofitId,
      ein_norm: row.ein_norm,
      claim_type: 'irs.in_good_standing',
      claim_value: {
        ein: row.ein_norm,
        status: bmfIsActive(row.status) ? 'in_good_standing' : 'not_in_good_standing',
        irs_status_code: row.status,
      },
      source: 'irs.bmf',
      source_version: sourceVersion,
      source_url: sourceUrl,
      expires_at: expires,
    });

    // Claim 3: irs.tax_deductible (BMF-derived; Pub 78 is authoritative if available)
    if (bmfIsDeductible(row.deductibility)) {
      out.push({
        nonprofit_id: nonprofitId,
        ein_norm: row.ein_norm,
        claim_type: 'irs.tax_deductible',
        claim_value: {
          ein: row.ein_norm,
          deductibility_code: row.deductibility,
        },
        source: 'irs.bmf',
        source_version: sourceVersion,
        source_url: sourceUrl,
        expires_at: expires,
      });
    }
  }
  return out;
}

// ─── Pub 78 ──────────────────────────────────────────────────────────────

export function buildPub78Attestations(
  rows: Pub78Row[],
  snapshotDate: string,
  nonprofitIdByEin: Map<string, string>,
): AttestationDraft[] {
  const out: AttestationDraft[] = [];
  const sourceVersion = snapshotDate;
  const expires = expiresIn(ONE_YEAR_MS);

  for (const row of rows) {
    const nonprofitId = nonprofitIdByEin.get(row.ein_norm) ?? null;
    // Presence in Pub 78 = currently eligible to receive tax-deductible
    // contributions (with type detail in deductibility code).
    out.push({
      nonprofit_id: nonprofitId,
      ein_norm: row.ein_norm,
      claim_type: 'irs.tax_deductible',
      claim_value: {
        ein: row.ein_norm,
        deductibility_code: row.deductibility,
        legal_name: row.legal_name,
        location: { city: row.city, state: row.state, country: row.country },
      },
      source: 'irs.pub78',
      source_version: sourceVersion,
      source_url: PUB78_BASE_URL,
      expires_at: expires,
    });
  }
  return out;
}

// ─── Auto-Revocation ─────────────────────────────────────────────────────

export function buildAutoRevAttestations(
  rows: AutoRevRow[],
  snapshotDate: string,
  nonprofitIdByEin: Map<string, string>,
): AttestationDraft[] {
  const out: AttestationDraft[] = [];
  const sourceVersion = snapshotDate;
  const expires = expiresIn(ONE_YEAR_MS);

  for (const row of rows) {
    const nonprofitId = nonprofitIdByEin.get(row.ein_norm) ?? null;
    // If reinstated, surface the reinstatement; otherwise mark as revoked.
    // Either way this is an irs.in_good_standing claim that will supersede
    // any earlier "in_good_standing" claim from BMF for this EIN.
    const isReinstated = row.exemption_reinstated && !!row.reinstatement_date;
    out.push({
      nonprofit_id: nonprofitId,
      ein_norm: row.ein_norm,
      claim_type: 'irs.in_good_standing',
      claim_value: {
        ein: row.ein_norm,
        status: isReinstated ? 'in_good_standing' : 'auto_revoked',
        revocation_date: row.revocation_date,
        revocation_posting_date: row.revocation_posting_date,
        reinstatement_date: row.reinstatement_date,
        reinstated: isReinstated,
      },
      source: 'irs.auto_rev',
      source_version: sourceVersion,
      source_url: AUTO_REV_BASE_URL,
      expires_at: expires,
    });
  }
  return out;
}

// ─── Change-event detection ──────────────────────────────────────────────

export interface ChangeEvent {
  ein_norm: string;
  source: 'bmf' | 'pub78' | 'auto_rev' | 'ca_ab488' | 'ofac_sdn';
  change_type:
    | 'added'
    | 'removed'
    | 'status_changed'
    | 'address_changed'
    | 'name_changed'
    | 'deductibility_changed'
    | 'revoked'
    | 'reinstated'
    | 'other';
  before_value: Record<string, unknown> | null;
  after_value: Record<string, unknown> | null;
}

/**
 * Detect meaningful changes between two BMF rows for the same EIN.
 * Returns an array because a single snapshot can contain several
 * orthogonal changes (e.g. address + name).
 */
export function detectBmfChanges(before: BmfRow | null, after: BmfRow | null): ChangeEvent[] {
  if (!before && after) {
    return [
      {
        ein_norm: after.ein_norm,
        source: 'bmf',
        change_type: 'added',
        before_value: null,
        after_value: bmfChangeSnapshot(after),
      },
    ];
  }
  if (before && !after) {
    return [
      {
        ein_norm: before.ein_norm,
        source: 'bmf',
        change_type: 'removed',
        before_value: bmfChangeSnapshot(before),
        after_value: null,
      },
    ];
  }
  if (!before || !after) return [];

  const events: ChangeEvent[] = [];
  if (before.status !== after.status) {
    events.push({
      ein_norm: after.ein_norm,
      source: 'bmf',
      change_type: 'status_changed',
      before_value: { status: before.status },
      after_value: { status: after.status },
    });
  }
  if (
    before.street !== after.street ||
    before.city !== after.city ||
    before.state !== after.state ||
    before.zip !== after.zip
  ) {
    events.push({
      ein_norm: after.ein_norm,
      source: 'bmf',
      change_type: 'address_changed',
      before_value: {
        street: before.street,
        city: before.city,
        state: before.state,
        zip: before.zip,
      },
      after_value: {
        street: after.street,
        city: after.city,
        state: after.state,
        zip: after.zip,
      },
    });
  }
  if (before.legal_name !== after.legal_name) {
    events.push({
      ein_norm: after.ein_norm,
      source: 'bmf',
      change_type: 'name_changed',
      before_value: { legal_name: before.legal_name },
      after_value: { legal_name: after.legal_name },
    });
  }
  if (before.deductibility !== after.deductibility) {
    events.push({
      ein_norm: after.ein_norm,
      source: 'bmf',
      change_type: 'deductibility_changed',
      before_value: { deductibility: before.deductibility },
      after_value: { deductibility: after.deductibility },
    });
  }
  return events;
}

function bmfChangeSnapshot(row: BmfRow): Record<string, unknown> {
  return {
    legal_name: row.legal_name,
    status: row.status,
    deductibility: row.deductibility,
    city: row.city,
    state: row.state,
  };
}

/**
 * Detect meaningful changes between two Auto-Rev rows for the same EIN.
 * Reinstatement transitions are the most consequential and get their own
 * change_type for downstream alerting.
 */
export function detectAutoRevChanges(
  before: AutoRevRow | null,
  after: AutoRevRow | null,
): ChangeEvent[] {
  if (!before && after) {
    return [
      {
        ein_norm: after.ein_norm,
        source: 'auto_rev',
        change_type: after.exemption_reinstated ? 'reinstated' : 'revoked',
        before_value: null,
        after_value: {
          reinstated: after.exemption_reinstated,
          revocation_date: after.revocation_date,
        },
      },
    ];
  }
  if (before && !after) {
    return [
      {
        ein_norm: before.ein_norm,
        source: 'auto_rev',
        change_type: 'removed',
        before_value: {
          reinstated: before.exemption_reinstated,
          revocation_date: before.revocation_date,
        },
        after_value: null,
      },
    ];
  }
  if (!before || !after) return [];
  if (before.exemption_reinstated !== after.exemption_reinstated) {
    return [
      {
        ein_norm: after.ein_norm,
        source: 'auto_rev',
        change_type: after.exemption_reinstated ? 'reinstated' : 'revoked',
        before_value: { reinstated: before.exemption_reinstated },
        after_value: { reinstated: after.exemption_reinstated },
      },
    ];
  }
  return [];
}
