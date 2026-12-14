/**
 * Phil loi_draft port contract (Edge / Deno runtime).
 *
 * The injectable seam the `loi_draft` skill depends on. Following the house split
 * (grant_search / donor_brief keep the port interface in a dedicated `.port.ts`),
 * this module declares ONLY the port interface, the funder-reference union it
 * loads a pack for, and the typed port error. Tests inject a fake; the deployable
 * entrypoint injects the real service-role port from
 * `phil/lib/loiDraftPort.ts`.
 *
 * The port is READ-ONLY by contract: `loadSourcePack` + `resolveCitation`
 * (membership) + the optional voice read. There is deliberately NO `writeDraft`.
 * An LOI is a DRAFT the human reviews and sends to the funder themselves, so the
 * skill never writes a nonprofit row and never sends, by construction.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { LoiDraftSourcePack } from './loiDraft.io.ts';
import type { VoiceFacet } from './grantDraft.io.ts';

/**
 * The funder anchor a pack is loaded for: EITHER a discovered grant opportunity OR
 * a matched foundation. Exactly one is set; the port resolves the corresponding
 * funder row into the pack's `funder` facet (or leaves it null when it cannot).
 */
export type LoiFunderRef = { opportunityId: string } | { foundationId: string };

/**
 * The injectable DB seam. The skill sees only this interface; the real impl reads
 * the bounded, id-tagged pack over a service-role client and confirms a citation
 * by membership in the most-recently-loaded pack.
 */
export interface LoiDraftPort {
  /** Read the bounded, id-tagged source pack for this org + funder anchor. */
  loadSourcePack(nonprofitId: string, funder: LoiFunderRef): Promise<LoiDraftSourcePack>;
  /** Confirm a citation resolves to a live row in the loaded pack. False on doubt; never throws. */
  resolveCitation(citation: PhilV3Citation): Promise<boolean>;
  /**
   * Read the OWN org's voice facet (Layer 2, NON-citable wording hint). Returns
   * null when no profile exists. Optional so a lean port / read-only fake need not
   * implement it; the skill falls back to methodology-only when it is absent.
   */
  loadVoiceProfile?(nonprofitId: string): Promise<VoiceFacet | null>;
}

/**
 * Typed port failure. Carries a FIXED, non-sensitive message only; never the raw
 * DB error string, SQL, or any secret.
 */
export class LoiDraftPortError extends Error {
  constructor(stage: 'load') {
    super(`loi_draft ${stage} failed`);
    this.name = 'LoiDraftPortError';
  }
}
