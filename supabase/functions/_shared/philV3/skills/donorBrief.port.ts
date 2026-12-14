/**
 * Phil donor_brief DB port interface (Edge / Deno runtime).
 *
 * The injectable seam that owns ALL of the skill's I/O so the skill body is pure
 * mapping (mirrors grantSearch.port.ts). The skill only ever sees the
 * `DonorBriefPort` interface; tests inject a fake (no live DB), and the deployable
 * entrypoint injects `createDonorBriefPort(serviceRoleClient)` from
 * `phil/lib/donorBriefPort.ts`.
 *
 * Two reads, both READ ONLY:
 *   1. `resolveDonors` name/email substring matches across the supporter contact
 *      table and the distinct donation donor_name / donor_email, scoped by
 *      nonprofit, and returns up to a bounded set of candidates.
 *   2. `loadDonorLedger` reads the resolved donor's giving summary + recent gifts
 *      (the rows the brief cites).
 *
 * The port never leaks a raw DB error: it throws a typed `DonorBriefPortError`
 * with a fixed message; the skill catches it and abstains. DB row types are
 * hand-mirrored Edge types (the deliberate Edge-mirror duplication), not imported
 * from `src/`. No cross-runtime import. No `any`. No em dashes.
 */

import type { DonorLedger, DonorMatch } from './donorBrief.io.ts';

export type { DonorLedger, DonorMatch };

/** Arguments to the donor resolution read. */
export interface ResolveDonorsArgs {
  nonprofitId: string;
  /** Best-effort name or email query lifted from the message text. */
  query: string;
}

/** Arguments to the ledger read for a single resolved donor. */
export interface LoadDonorLedgerArgs {
  nonprofitId: string;
  donor: DonorMatch;
}

/** The injectable port. The skill depends only on this interface. */
export interface DonorBriefPort {
  /**
   * Name/email substring match across the supporter contacts + distinct donation
   * donor_name/donor_email within the nonprofit. Returns up to ~8 candidates.
   * Empty-safe: no match yields `[]`.
   */
  resolveDonors(args: ResolveDonorsArgs): Promise<DonorMatch[]>;
  /**
   * Load the resolved donor's giving summary + recent gifts for citations.
   * Empty-safe: a donor with no ledger rows yields empty `recentGifts`.
   */
  loadDonorLedger(args: LoadDonorLedgerArgs): Promise<DonorLedger>;
}

/**
 * Typed port failure. Carries a FIXED, non-sensitive message only; never the raw
 * DB error string, SQL, or any secret. The skill turns this into an abstain.
 */
export class DonorBriefPortError extends Error {
  constructor(stage: 'resolve' | 'ledger') {
    super(`donor_brief ${stage} read failed`);
    this.name = 'DonorBriefPortError';
  }
}
