/**
 * Phil appeal_draft DB port interface (Edge / Deno runtime).
 *
 * The injectable seam that owns the skill's grounding READ so the skill body stays
 * pure prompt assembly + the provider call (mirrors loiDraft.port.ts). The skill only
 * ever sees the `AppealDraftPort` interface; tests inject a fake (no live DB, no live
 * provider), and the deployable entrypoint injects
 * `createAppealDraftPort(serviceRoleClient)` from `phil/lib/appealDraftPort.ts`.
 *
 * One read, READ ONLY: the org's grounding (mission + pillars + recent program
 * outcomes), org-scoped by an explicit `nonprofit_id` filter. It reads NO donor PII
 * and NO giving totals in this wave. A read failure throws a typed
 * `AppealDraftPortError`; the skill abstains. DB row types are hand-mirrored Edge
 * types. No cross-runtime import. No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { OrgVoice } from './orgVoice.io.ts';

/**
 * One grounding source the appeal may cite. `key` is the stable handle the model
 * references (e.g. `mission`, `pillar:<id>`, `outcome:<id>`); `citation` is the
 * row-addressable evidence (a `ledger` or `outcome` citation) the skill keeps only
 * when the model actually used the key.
 */
export interface AppealSource {
  key: string;
  snippet: string;
  citation: PhilV3Citation;
}

/** The org grounding for a general appeal: mission / pillars / recent outcomes. */
export interface AppealGrounding {
  /**
   * The org's established writing voice, when it has one on file.
   *
   * OPTIONAL on purpose. A port is free not to supply it (the fakes in the skill
   * tests do not), and an org with no `nonprofit_voice_profile` row composes
   * exactly as it did before this field existed. It is grounding for HOW to
   * write, never for WHAT is true: it contributes no `AppealSource` and no
   * citation, so it can never satisfy the cite-or-strip discipline downstream.
   */
  voice?: OrgVoice | null;
  /** Bounded grounding sources; empty when the org has no citable mission / outcomes. */
  sources: AppealSource[];
  /** The org display name, or null. Used only for salutation, never as a factual claim. */
  orgName: string | null;
}

/** Arguments to the grounding read. */
export interface LoadAppealGroundingArgs {
  nonprofitId: string;
}

/** The injectable port. The skill depends only on this interface. */
export interface AppealDraftPort {
  /**
   * Load the org's mission / pillars / recent outcomes for grounding, org-scoped by
   * `nonprofit_id`. Empty-safe: an org with nothing citable yields empty `sources`
   * (the skill abstains rather than compose an ungrounded appeal).
   */
  loadAppealGrounding(args: LoadAppealGroundingArgs): Promise<AppealGrounding>;
}

/**
 * Typed port failure. Carries a FIXED, non-sensitive message only; never the raw DB
 * error string, SQL, or any secret. The skill turns this into an abstain.
 */
export class AppealDraftPortError extends Error {
  constructor() {
    super('appeal_draft grounding read failed');
    this.name = 'AppealDraftPortError';
  }
}
