/**
 * Descriptor derivation: propose one organisation's program model from the
 * connector corpus plus whatever they have handed over.
 *
 * Import from this barrel, never from the files behind it, the same rule the
 * canonical barrel follows and for the same reason: this is a surface we would
 * publish.
 *
 *   types.ts        the draft shape, and what provenance means
 *   archetypes.ts   the few family defaults derivation may assume
 *   corpus.ts       the 73 profiles read as evidence rather than as mappings
 *   evidenceSet.ts  which profiles are allowed to speak about an organisation
 *   deriveModel.ts  the derivation
 *
 * ── Intended use ─────────────────────────────────────────────────────────────
 *
 *   const draft = deriveProgramModel({ headers, sampleValues });
 *   // show draft to a human, who edits and confirms it
 *   // caller persists the confirmed result wherever descriptors live
 *
 * Nothing here writes anything or decides anything, and nothing here names a
 * Mind Light table. Turning a confirmed draft into stored configuration is the
 * caller's job, which is what keeps this publishable.
 */

export {
  PROVENANCE_ORDER,
  strongestProvenance,
  type Archetype,
  type Confidentiality,
  type Derived,
  type DerivedField,
  type DeriveInput,
  type ProgramModelDraft,
  type Provenance,
} from './types.ts';

export {
  ARCHETYPE_PERSON_LABEL,
  DELIVERY_FAMILIES,
  ENCOUNTER_ONLY_FIELDS,
  FAMILY_ARCHETYPE,
  DELIVERY_DEFAULT,
  NON_DELIVERY_DEFAULT,
  PERSON_LABEL_LEXICON,
  SEALED_IS_NEVER_DERIVED,
  SERVED_ROLE_VALUES,
  SPINE_COLUMN_FIELDS,
  familyArchetype,
  confidentialityFor,
  type Family,
} from './archetypes.ts';

export {
  CORPUS,
  claimedHeaders,
  familyOfProfile,
  fieldsFilledOn,
  gapsOf,
  objectsEmitted,
  profilesForConnectors,
  valueVocabulary,
  type FieldEvidence,
  type ObjectEvidence,
  type ValueEvidence,
} from './corpus.ts';

export { buildEvidenceSet, pickFamily, unclaimedFrom, type EvidenceSet } from './evidenceSet.ts';

export { deriveProgramModel } from './deriveModel.ts';
