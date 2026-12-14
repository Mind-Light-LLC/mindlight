/**
 * Phil stewardship_draft DB port interface (Edge / Deno runtime).
 *
 * The injectable seam that owns ALL of the skill's I/O so the skill body is pure
 * mapping (mirrors donorBrief.port.ts). The skill only ever sees the
 * `StewardshipDraftPort` interface; tests inject a fake (no live DB), and the
 * deployable entrypoint injects `createStewardshipDraftPort(serviceRoleClient)`
 * from `phil/lib/stewardshipDraftPort.ts`.
 *
 * Two reads, both READ ONLY (this skill NEVER writes; the actual stewardship SEND
 * is a separate, human-approved governed work item, not part of this port):
 *   1. `resolveDonors` name/email substring matches across the supporter contact
 *      table and the distinct donation donor_name / donor_email, scoped by
 *      nonprofit, and returns up to a bounded set of candidates.
 *   2. `loadDonorLedger` reads the resolved donor's giving summary + recent gifts
 *      (the row the drafted message cites).
 *
 * These are byte-for-shape the SAME two reads donor_brief performs, so the real
 * port delegates to donor_brief's vetted reads rather than duplicating the query
 * logic. The port never leaks a raw DB error: it throws a typed
 * `StewardshipDraftPortError` with a fixed message; the skill catches it and
 * abstains. DB row types are the reused hand-mirrored Edge types, not imported
 * from `src/`. No cross-runtime import. No `any`. No em dashes.
 */

import type { DonorLedger, DonorMatch } from './stewardshipDraft.io.ts';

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
export interface StewardshipDraftPort {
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
export class StewardshipDraftPortError extends Error {
  constructor(stage: 'resolve' | 'ledger') {
    super(`stewardship_draft ${stage} read failed`);
    this.name = 'StewardshipDraftPortError';
  }
}
