/**
 * Deterministic Entity Standing Verifier (`evaluatePrincipalStanding`).
 *
 * Evaluates timestamped evidence across three public registries:
 *   1. IRS Exempt Organizations BMF / Pub 78
 *   2. California Attorney General AB 488 / Registry of Charitable Trusts
 *   3. US Treasury OFAC SDN screening
 *
 * Pure deterministic function: zero I/O, zero implicit clock, zero `any`, zero em dashes.
 * Always fails closed when evidence is missing, malformed, mismatched, or stale.
 */

import { citationFreshness, clauseRef } from '../jurisdiction/packs/packCitation.ts';
import type { IsoDate, JurisdictionPack } from '../jurisdiction/packs/packTypes.ts';
import { US } from '../jurisdiction/packs/us.ts';
import { US_CA } from '../jurisdiction/packs/us-ca.ts';
import {
  type CaAb488CheckVerdict,
  type CaAb488EvidenceInput,
  type ClearinghouseJurisdictionCitation,
  deepFreeze,
  type EvaluatePrincipalStandingInput,
  type IrsBmfEvidenceInput,
  type IrsCheckVerdict,
  type OfacCheckVerdict,
  type OfacScreenEvidenceInput,
  type StandingBlockingReason,
  type VettingReceipt,
} from './types.ts';

export const DEFAULT_IRS_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export const DEFAULT_CA_AB488_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
export const DEFAULT_OFAC_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const DEFAULT_MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

const SHA256_K: readonly number[] = Object.freeze([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr32(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

/**
 * Pure synchronous FIPS 180-4 SHA-256 digest returning 64-character lowercase hex.
 */
export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const totalLen = ((bytes.length + 9 + 63) >>> 6) << 6;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(totalLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Int32Array(64);
  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getInt32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) | 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + h) | 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => (word >>> 0).toString(16).padStart(8, '0'))
    .join('');
}

/** Deterministic key-sorted JSON serialization for evidence digests. */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isFinite(value as number) || typeof value === 'boolean'
      ? JSON.stringify(value)
      : 'null';
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((key) => obj[key] !== undefined)
      .sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(obj[key])}`).join(',')}}`;
  }
  return 'null';
}

/** Normalizes an EIN string to 9 digits (`^\d{9}$`), or `null` if invalid. */
export function normalizeEin9(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^(\d{9}|\d{2}-\d{7}|\d{2}\s\d{7})$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length === 9 ? digits : null;
}

function normalizeStateCode(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(upper) ? upper : null;
}

interface FreshnessCheck {
  readonly fresh: boolean;
  readonly ageMs: number | null;
}

function checkTimestampFreshness(
  observedAt: string | null | undefined,
  expiresAt: string | null | undefined,
  evaluatedMs: number | null,
  maxAgeMs: number,
  maxFutureSkewMs: number,
): FreshnessCheck {
  if (evaluatedMs === null || typeof observedAt !== 'string' || observedAt.trim().length === 0) {
    return { fresh: false, ageMs: null };
  }
  const observedMs = Date.parse(observedAt);
  if (Number.isNaN(observedMs)) {
    return { fresh: false, ageMs: null };
  }
  const rawDelta = evaluatedMs - observedMs;
  if (rawDelta < -maxFutureSkewMs) {
    return { fresh: false, ageMs: rawDelta };
  }
  const ageMs = Math.max(0, rawDelta);
  if (ageMs > maxAgeMs) {
    return { fresh: false, ageMs };
  }
  if (typeof expiresAt === 'string' && expiresAt.trim().length > 0) {
    const expiresMs = Date.parse(expiresAt);
    if (Number.isNaN(expiresMs) || expiresMs <= evaluatedMs) {
      return { fresh: false, ageMs };
    }
  }
  return { fresh: true, ageMs };
}

function evaluateIrsCheck(
  expectedEinNorm: string | null,
  evidence: IrsBmfEvidenceInput | null,
  evaluatedMs: number | null,
  maxAgeMs: number,
  maxFutureSkewMs: number,
): IrsCheckVerdict {
  if (!evidence) {
    return {
      status: null,
      effectiveStatus: 'missing',
      eligible: false,
      fresh: false,
      ageMs: null,
      maxAgeMs,
      normalizedReportedEin: null,
      observedAt: null,
      sourceRef: null,
      blockingReason: 'IRS_EVIDENCE_MISSING',
    };
  }
  const reportedEinNorm =
    evidence.reportedEin !== undefined && evidence.reportedEin !== null
      ? normalizeEin9(evidence.reportedEin)
      : expectedEinNorm;
  const freshness = checkTimestampFreshness(
    evidence.observedAt,
    evidence.expiresAt,
    evaluatedMs,
    maxAgeMs,
    maxFutureSkewMs,
  );
  const sourceRef =
    typeof evidence.sourceRef === 'string' ? evidence.sourceRef.trim() || null : null;

  if (
    evidence.status === 'ein_mismatch' ||
    !expectedEinNorm ||
    !reportedEinNorm ||
    reportedEinNorm !== expectedEinNorm
  ) {
    return {
      status: evidence.status,
      effectiveStatus: 'ein_mismatch',
      eligible: false,
      fresh: freshness.fresh,
      ageMs: freshness.ageMs,
      maxAgeMs,
      normalizedReportedEin: reportedEinNorm,
      observedAt: evidence.observedAt,
      sourceRef,
      blockingReason: expectedEinNorm ? 'IRS_EIN_MISMATCH' : 'PRINCIPAL_EIN_INVALID',
    };
  }
  if (evidence.status === 'revoked') {
    return {
      status: 'revoked',
      effectiveStatus: 'revoked',
      eligible: false,
      fresh: freshness.fresh,
      ageMs: freshness.ageMs,
      maxAgeMs,
      normalizedReportedEin: reportedEinNorm,
      observedAt: evidence.observedAt,
      sourceRef,
      blockingReason: 'IRS_STATUS_REVOKED',
    };
  }
  if (evidence.status === 'unlisted') {
    return {
      status: 'unlisted',
      effectiveStatus: 'unlisted',
      eligible: false,
      fresh: freshness.fresh,
      ageMs: freshness.ageMs,
      maxAgeMs,
      normalizedReportedEin: reportedEinNorm,
      observedAt: evidence.observedAt,
      sourceRef,
      blockingReason: 'IRS_STATUS_UNLISTED',
    };
  }
  if (!freshness.fresh) {
    return {
      status: 'active_501c3',
      effectiveStatus: 'stale',
      eligible: false,
      fresh: false,
      ageMs: freshness.ageMs,
      maxAgeMs,
      normalizedReportedEin: reportedEinNorm,
      observedAt: evidence.observedAt,
      sourceRef,
      blockingReason: 'IRS_EVIDENCE_STALE',
    };
  }
  return {
    status: 'active_501c3',
    effectiveStatus: 'active_501c3',
    eligible: true,
    fresh: true,
    ageMs: freshness.ageMs,
    maxAgeMs,
    normalizedReportedEin: reportedEinNorm,
    observedAt: evidence.observedAt,
    sourceRef,
    blockingReason: null,
  };
}

function evaluateCaAb488Check(
  entityState: string | null,
  evidence: CaAb488EvidenceInput | null,
  requireCaAb488Verified: boolean,
  disbursementGatingActive: boolean,
  evaluatedMs: number | null,
  maxAgeMs: number,
  maxFutureSkewMs: number,
): CaAb488CheckVerdict {
  const mustFailClosedOnUnknown =
    requireCaAb488Verified || disbursementGatingActive || entityState === 'CA';

  if (!evidence) {
    return {
      status: null,
      effectiveStatus: 'missing',
      eligible: !mustFailClosedOnUnknown,
      fresh: false,
      ageMs: null,
      maxAgeMs,
      rctNumber: null,
      observedAt: null,
      sourceRef: null,
      blockingReason: mustFailClosedOnUnknown ? 'CA_AB488_EVIDENCE_MISSING' : null,
    };
  }

  const freshness = checkTimestampFreshness(
    evidence.observedAt,
    evidence.expiresAt,
    evaluatedMs,
    maxAgeMs,
    maxFutureSkewMs,
  );
  const rctNumber =
    typeof evidence.rctNumber === 'string' ? evidence.rctNumber.trim() || null : null;
  const sourceRef =
    typeof evidence.sourceRef === 'string' ? evidence.sourceRef.trim() || null : null;
  const reportedState = normalizeStateCode(evidence.reportedState);

  if (evidence.status === 'delinquent') {
    return {
      status: 'delinquent',
      effectiveStatus: 'delinquent',
      eligible: false,
      fresh: freshness.fresh,
      ageMs: freshness.ageMs,
      maxAgeMs,
      rctNumber,
      observedAt: evidence.observedAt,
      sourceRef,
      blockingReason: 'CA_AB488_DELINQUENT',
    };
  }
  if (evidence.status === 'suspended') {
    return {
      status: 'suspended',
      effectiveStatus: 'suspended',
      eligible: false,
      fresh: freshness.fresh,
      ageMs: freshness.ageMs,
      maxAgeMs,
      rctNumber,
      observedAt: evidence.observedAt,
      sourceRef,
      blockingReason: 'CA_AB488_SUSPENDED',
    };
  }
  if (evidence.status === 'unknown') {
    return {
      status: 'unknown',
      effectiveStatus: 'unknown',
      eligible: !mustFailClosedOnUnknown,
      fresh: freshness.fresh,
      ageMs: freshness.ageMs,
      maxAgeMs,
      rctNumber,
      observedAt: evidence.observedAt,
      sourceRef,
      blockingReason: mustFailClosedOnUnknown ? 'CA_AB488_UNKNOWN_FAIL_CLOSED' : null,
    };
  }
  if (evidence.status === 'not_applicable_non_ca') {
    const verifiedNonCa =
      entityState !== null &&
      entityState !== 'CA' &&
      (reportedState === null || reportedState !== 'CA');
    if (!verifiedNonCa) {
      return {
        status: 'not_applicable_non_ca',
        effectiveStatus: 'not_applicable_non_ca',
        eligible: false,
        fresh: freshness.fresh,
        ageMs: freshness.ageMs,
        maxAgeMs,
        rctNumber,
        observedAt: evidence.observedAt,
        sourceRef,
        blockingReason: 'CA_AB488_NON_CA_EXEMPTION_INVALID',
      };
    }
    if (!freshness.fresh) {
      return {
        status: 'not_applicable_non_ca',
        effectiveStatus: 'stale',
        eligible: false,
        fresh: false,
        ageMs: freshness.ageMs,
        maxAgeMs,
        rctNumber,
        observedAt: evidence.observedAt,
        sourceRef,
        blockingReason: 'CA_AB488_EVIDENCE_STALE',
      };
    }
    return {
      status: 'not_applicable_non_ca',
      effectiveStatus: 'not_applicable_non_ca',
      eligible: true,
      fresh: true,
      ageMs: freshness.ageMs,
      maxAgeMs,
      rctNumber,
      observedAt: evidence.observedAt,
      sourceRef,
      blockingReason: null,
    };
  }

  // `current`
  if (!freshness.fresh) {
    return {
      status: 'current',
      effectiveStatus: 'stale',
      eligible: false,
      fresh: false,
      ageMs: freshness.ageMs,
      maxAgeMs,
      rctNumber,
      observedAt: evidence.observedAt,
      sourceRef,
      blockingReason: 'CA_AB488_EVIDENCE_STALE',
    };
  }
  return {
    status: 'current',
    effectiveStatus: 'current',
    eligible: true,
    fresh: true,
    ageMs: freshness.ageMs,
    maxAgeMs,
    rctNumber,
    observedAt: evidence.observedAt,
    sourceRef,
    blockingReason: null,
  };
}

function evaluateOfacCheck(
  evidence: OfacScreenEvidenceInput | null,
  evaluatedMs: number | null,
  maxAgeMs: number,
  maxFutureSkewMs: number,
): OfacCheckVerdict {
  if (!evidence) {
    return {
      status: null,
      effectiveStatus: 'missing',
      eligible: false,
      fresh: false,
      ageMs: null,
      maxAgeMs,
      matchedEntNum: null,
      observedAt: null,
      sourceRef: null,
      blockingReason: 'OFAC_EVIDENCE_MISSING',
    };
  }
  const freshness = checkTimestampFreshness(
    evidence.observedAt,
    evidence.expiresAt,
    evaluatedMs,
    maxAgeMs,
    maxFutureSkewMs,
  );
  const matchedEntNum =
    typeof evidence.matchedEntNum === 'string' ? evidence.matchedEntNum.trim() || null : null;
  const sourceRef =
    typeof evidence.sourceRef === 'string' ? evidence.sourceRef.trim() || null : null;

  if (evidence.status === 'potential_match') {
    return {
      status: 'potential_match',
      effectiveStatus: 'potential_match',
      eligible: false,
      fresh: freshness.fresh,
      ageMs: freshness.ageMs,
      maxAgeMs,
      matchedEntNum,
      observedAt: evidence.observedAt,
      sourceRef,
      blockingReason: 'OFAC_POTENTIAL_MATCH',
    };
  }
  if (evidence.status === 'expired_screen' || !freshness.fresh) {
    return {
      status: evidence.status,
      effectiveStatus: 'expired_screen',
      eligible: false,
      fresh: false,
      ageMs: freshness.ageMs,
      maxAgeMs,
      matchedEntNum,
      observedAt: evidence.observedAt,
      sourceRef,
      blockingReason: 'OFAC_SCREEN_EXPIRED',
    };
  }
  return {
    status: 'clear',
    effectiveStatus: 'clear',
    eligible: true,
    fresh: true,
    ageMs: freshness.ageMs,
    maxAgeMs,
    matchedEntNum: null,
    observedAt: evidence.observedAt,
    sourceRef,
    blockingReason: null,
  };
}

/** Resolves published clause citations from the live `US` (`US-FED`) and `US-CA` packs. */
export function collectJurisdictionClauseCitations(params: {
  readonly asOfDate: IsoDate;
  readonly includeCalifornia: boolean;
  readonly includeWrittenAcknowledgmentClause?: boolean;
}): ClearinghouseJurisdictionCitation[] {
  const citations: ClearinghouseJurisdictionCitation[] = [];
  const pushFromPack = (
    pack: JurisdictionPack,
    jurisdictionCode: 'US-FED' | 'US-CA',
    clauseId: string,
  ): void => {
    const clause = pack.clauses.find(
      (entry) => entry.clauseId === clauseId && entry.status === 'published',
    );
    if (!clause) return;
    citations.push({
      jurisdictionCode,
      packCode: pack.code === 'US-CA' ? 'US-CA' : 'US',
      clauseRef: clauseRef(pack.code, clause),
      citation: clause.authority.citation,
      requirement: clause.authority.requirement,
      url: clause.authority.url ?? clause.source.url,
      freshness: citationFreshness(clause, params.asOfDate),
    });
  };

  pushFromPack(US, 'US-FED', 'filing.annual_return');
  if (params.includeWrittenAcknowledgmentClause) {
    pushFromPack(US, 'US-FED', 'receipting.written_acknowledgment');
  }
  if (params.includeCalifornia) {
    pushFromPack(US_CA, 'US-CA', 'solicitation.platform_good_standing');
    pushFromPack(US_CA, 'US-CA', 'solicitation.ag_registration');
    pushFromPack(US_CA, 'US-CA', 'filing.annual_report_rrf1');
  }
  return citations;
}

/**
 * Pure deterministic entity standing evaluator.
 * Produces an immutable `VettingReceipt` with per-check verdicts and a SHA-256 evidence digest.
 */
export function evaluatePrincipalStanding(input: EvaluatePrincipalStandingInput): VettingReceipt {
  const principalId = input.principalId.trim();
  const normalizedEin = normalizeEin9(input.expectedEin);
  const entityState = normalizeStateCode(input.entityState);
  const requireCaAb488Verified = input.requireCaAb488Verified ?? true;
  const disbursementGatingActive = input.disbursementGatingActive ?? true;

  const irsMaxAgeMs = input.ttl?.irsMaxAgeMs ?? DEFAULT_IRS_MAX_AGE_MS;
  const caAb488MaxAgeMs = input.ttl?.caAb488MaxAgeMs ?? DEFAULT_CA_AB488_MAX_AGE_MS;
  const ofacMaxAgeMs = input.ttl?.ofacMaxAgeMs ?? DEFAULT_OFAC_MAX_AGE_MS;
  const maxFutureSkewMs = input.ttl?.maxFutureSkewMs ?? DEFAULT_MAX_FUTURE_SKEW_MS;

  const parsedEvaluatedMs = Date.parse(input.evaluatedAt);
  const evaluatedMs = Number.isNaN(parsedEvaluatedMs) ? null : parsedEvaluatedMs;
  const checkedAt =
    evaluatedMs !== null ? new Date(evaluatedMs).toISOString() : input.evaluatedAt.trim();
  const asOfDate: IsoDate = evaluatedMs !== null ? checkedAt.slice(0, 10) : '1970-01-01';

  const blockingReasons: StandingBlockingReason[] = [];
  if (evaluatedMs === null) {
    blockingReasons.push('EVALUATED_AT_INVALID');
  }
  if (!normalizedEin) {
    blockingReasons.push('PRINCIPAL_EIN_INVALID');
  }

  const irsVerdict = evaluateIrsCheck(
    normalizedEin,
    input.irsBmf,
    evaluatedMs,
    irsMaxAgeMs,
    maxFutureSkewMs,
  );
  const caVerdict = evaluateCaAb488Check(
    entityState,
    input.caAb488,
    requireCaAb488Verified,
    disbursementGatingActive,
    evaluatedMs,
    caAb488MaxAgeMs,
    maxFutureSkewMs,
  );
  const ofacVerdict = evaluateOfacCheck(input.ofacSdn, evaluatedMs, ofacMaxAgeMs, maxFutureSkewMs);

  for (const reason of [
    irsVerdict.blockingReason,
    caVerdict.blockingReason,
    ofacVerdict.blockingReason,
  ]) {
    if (reason && !blockingReasons.includes(reason)) {
      blockingReasons.push(reason);
    }
  }

  const includeCalifornia =
    requireCaAb488Verified ||
    entityState === 'CA' ||
    (input.caAb488 !== null && input.caAb488.status !== 'not_applicable_non_ca');
  const jurisdictionCitations = collectJurisdictionClauseCitations({
    asOfDate,
    includeCalifornia,
  });

  const overallEligible =
    blockingReasons.length === 0 &&
    irsVerdict.eligible &&
    caVerdict.eligible &&
    ofacVerdict.eligible;

  const evidenceDigestSha256 = sha256Hex(
    canonicalJson({
      checkedAt,
      disbursementGatingActive,
      entityState,
      normalizedEin,
      overallEligible,
      principalId,
      requireCaAb488Verified,
      blockingReasons,
      checks: {
        caAb488: caVerdict,
        irsBmfPub78: irsVerdict,
        ofacSdn: ofacVerdict,
      },
    }),
  );

  return deepFreeze({
    principalId,
    normalizedEin,
    entityState,
    overallEligible,
    blockingReasons,
    checkedAt,
    evidenceDigestSha256,
    requireCaAb488Verified,
    disbursementGatingActive,
    checks: {
      irsBmfPub78: irsVerdict,
      caAb488: caVerdict,
      ofacSdn: ofacVerdict,
    },
    jurisdictionCitations,
  });
}
