/**
 * The Nonprofit Canonical Model and its universal intake.
 *
 * Import from this barrel, never from the files behind it, so the public
 * surface stays the thing we would publish as an API.
 *
 * ── What is here ─────────────────────────────────────────────────────────────
 *
 *   objects.ts    the model: 17 vendor-neutral nouns the sector runs on
 *   profile.ts    how one tool's export maps onto them (data, not code)
 *   transform.ts  cell parsing, tuned to what these exports actually contain
 *   intake.ts     plan a file from its headers, then run the confirmed plan
 *   profiles/     the authored mappings, one file per family of tools
 *
 * ── The intended public API ──────────────────────────────────────────────────
 *
 * Everything here is pure and free of Mind Light tables, `nonprofit_id`, and
 * Supabase types, so the same functions can back a public endpoint without
 * being rewritten:
 *
 *   GET  /v1/model                    -> CANONICAL_OBJECTS, the spec as JSON
 *   GET  /v1/profiles                 -> which tools are mapped, and how
 *   POST /v1/plan    { headers }      -> IntakePlan, before anything is stored
 *   POST /v1/intake  { rows, plan }   -> canonical records plus the residue
 *
 * That is the reason for the two-phase split in `intake.ts` and for keeping the
 * profile format declarative: a third party can read the model, see exactly
 * which of their columns we would take, and check our mapping of their tool
 * without an account.
 */

export {
  CANONICAL_OBJECTS,
  IDENTITY_FIELDS,
  NCM_VERSION,
  canonicalObject,
  fieldsOf,
  requiredFields,
  type CanonicalField,
  type CanonicalObject,
  type CanonicalObjectName,
  type FieldTier,
  type FieldType,
} from './objects.ts';

export {
  matchHeader,
  normalizeHeader,
  profileMatches,
  selectProfile,
  type ConnectorProfile,
  type FieldMapping,
  type ObjectMapping,
  type Transform,
} from './profile.ts';

export {
  applyTransforms,
  isBlank,
  namePart,
  parseBoolean,
  parseDate,
  parseMoney,
  parseNumber,
  type CellValue,
} from './transform.ts';

export {
  planIntake,
  runIntake,
  type CanonicalRecord,
  type IntakePlan,
  type IntakeResult,
  type PlannedField,
  type PlannedObject,
  type SourceRow,
} from './intake.ts';

export {
  compileModelProfile,
  deriveTransformsForField,
  previewModelIntake,
  type CompiledModelProfileResult,
  type ModelFieldProposal,
  type ModelIntakePreview,
  type ModelObjectProposal,
  type ModelProfileProposal,
  type ModelProposalIssue,
} from './modelMapper.ts';

import { AUCTION_PROFILES } from './profiles/auction.ts';
import { BOOKS_PROFILES } from './profiles/books.ts';
import { BOOKS_ERP_PROFILES } from './profiles/books-erp.ts';
import { CASEWORK_PROFILES } from './profiles/casework.ts';
import { COMMS_PROFILES } from './profiles/comms.ts';
import { CRM_PROFILES } from './profiles/crm.ts';
import { CRM_SUITE_PROFILES } from './profiles/crm-suites.ts';
import { FORM_PROFILES } from './profiles/forms.ts';
import { MARKETING_MORE_PROFILES } from './profiles/marketing-more.ts';
import { GIVING_PROFILES } from './profiles/giving.ts';
import { FOOD_PROFILES } from './profiles/food.ts';
import { FUNDING_PROFILES } from './profiles/funding.ts';
import { GATHERING_PROFILES } from './profiles/gatherings.ts';
import { SERVICE_PROFILES } from './profiles/services.ts';
import { DOCUSIGN_PROFILES } from './profiles/docusign.ts';
import { SHOPIFY_PROFILES } from './profiles/shopify.ts';

export { AUCTION_PROFILES } from './profiles/auction.ts';
export { BOOKS_PROFILES } from './profiles/books.ts';
export { BOOKS_ERP_PROFILES } from './profiles/books-erp.ts';
export { CASEWORK_PROFILES } from './profiles/casework.ts';
export { COMMS_PROFILES } from './profiles/comms.ts';
export { CRM_PROFILES } from './profiles/crm.ts';
export { FORM_PROFILES } from './profiles/forms.ts';
export { MARKETING_MORE_PROFILES } from './profiles/marketing-more.ts';
// Re-exported for callers that want the sub-family, but deliberately NOT
// spread into ALL_PROFILES: CRM_PROFILES already contains it. Spreading both
// duplicated eleven profiles and broke the duplicate-identity check.
export { CRM_PLATFORM_PROFILES } from './profiles/crm-more.ts';
// Aplos and Planning Center. A separate array rather than an addition to
// CRM_PROFILES, because neither is a donor CRM: one is fund accounting and one
// is a church directory, and the donor-CRM rules in `crm.ts` do not govern them.
export { CRM_SUITE_PROFILES } from './profiles/crm-suites.ts';
export { GIVING_PROFILES } from './profiles/giving.ts';
export { FOOD_PROFILES } from './profiles/food.ts';
export { FUNDING_PROFILES } from './profiles/funding.ts';
// Re-exported for callers that want Submittable directly, but deliberately NOT
// spread into ALL_PROFILES: FUNDING_PROFILES already contains SUBMITTABLE_SUBMISSIONS.
export { SUBMITTABLE_PROFILES, SUBMITTABLE_SUBMISSIONS } from './profiles/submittable.ts';
export { GATHERING_PROFILES } from './profiles/gatherings.ts';
export { SERVICE_PROFILES } from './profiles/services.ts';
// DocuSign and Shopify. Neither is a nonprofit tool, and that is why they are
// separate: an e-signature envelope and a storefront order are records a
// nonprofit accumulates in general-purpose software, so the sector rules in the
// families above do not govern them. Shopify's signature carries two columns
// Squarespace does not print, because the two exports share a header lineage
// and an earlier draft of this pair let the Shopify profile claim a Squarespace
// orders file and book its money as Shopify revenue. See shopify.ts.
export { DOCUSIGN_PROFILES } from './profiles/docusign.ts';
export { SHOPIFY_PROFILES } from './profiles/shopify.ts';

/** Every authored profile. This list is the thing that grows per connector. */
export const ALL_PROFILES = [
  ...AUCTION_PROFILES,
  ...BOOKS_PROFILES,
  ...BOOKS_ERP_PROFILES,
  ...CASEWORK_PROFILES,
  ...COMMS_PROFILES,
  ...CRM_PROFILES,
  ...CRM_SUITE_PROFILES,
  ...FORM_PROFILES,
  ...MARKETING_MORE_PROFILES,
  ...GIVING_PROFILES,
  ...FOOD_PROFILES,
  ...FUNDING_PROFILES,
  ...GATHERING_PROFILES,
  ...SERVICE_PROFILES,
  ...DOCUSIGN_PROFILES,
  ...SHOPIFY_PROFILES,
];
