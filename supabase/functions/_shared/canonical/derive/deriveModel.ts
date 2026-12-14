import type { CanonicalObjectName, FieldType } from '../schema/types.ts';
import { fieldsOf } from '../objects.ts';
import { normalizeHeader } from '../profile.ts';
import {
  ARCHETYPE_PERSON_LABEL,
  ENCOUNTER_ONLY_FIELDS,
  PERSON_LABEL_LEXICON,
  SERVED_ROLE_VALUES,
  SPINE_COLUMN_FIELDS,
  confidentialityFor,
  familyArchetype,
} from './archetypes.ts';
import {
  claimedHeaders,
  fieldsFilledOn,
  gapsOf,
  objectsEmitted,
  valueVocabulary,
  type ObjectEvidence,
} from './corpus.ts';
import { buildEvidenceSet, unclaimedFrom, type EvidenceSet } from './evidenceSet.ts';
import type {
  Archetype,
  Confidentiality,
  Derived,
  DerivedField,
  DeriveInput,
  ProgramModelDraft,
} from './types.ts';

/**
 * Derive a program model draft from the connector corpus plus whatever this
 * organisation has actually handed over.
 *
 * The output is a proposal for a human to confirm. Every element says where it
 * came from, so a reviewer can spend their attention on the guesses and skim
 * the parts a matched profile already settled.
 */
export function deriveProgramModel(input: DeriveInput): ProgramModelDraft {
  const evidence = buildEvidenceSet(input);
  const headers = input.headers ?? [];
  const claimed = claimedHeaders(evidence.profiles);
  const unclaimed = unclaimedFrom(headers, claimed);

  const emitted = objectsEmitted(evidence.profiles);
  // The one property that decides both the privacy default and whether their
  // own columns may be promoted: does anything here record what an identified
  // person received?
  const describesDelivery = emitted.some((e) => e.object === 'service_delivery');

  // Suppressing their columns needs POSITIVE evidence that this file is not
  // about delivery, which is not the same as having no evidence. A recognised
  // CRM export says "these are donor attributes". An unrecognised file says
  // nothing, and answering it with an empty descriptor would be a worse lie
  // than proposing candidates the reviewer can strike out.
  const promoteCustom = describesDelivery || evidence.profiles.length === 0;

  const archetype = deriveArchetype(evidence);
  const enrollmentFields = deriveEnrollmentFields(evidence, unclaimed, promoteCustom);
  const serviceTypes = deriveServiceTypes(evidence, input);

  const gaps = [...evidence.notes, ...gapsOf(evidence.profiles)];
  if (serviceTypes.value.length === 0) {
    gaps.push(
      'No service vocabulary could be read. A profile records which column holds the ' +
        'service name, never the names inside it, so this list has to come from ' +
        'sampled rows or from the organisation.',
    );
  }
  if (unclaimed.length > 0 && promoteCustom) {
    gaps.push(
      `${unclaimed.length} of their columns matched nothing we have mapped. They are ` +
        'proposed as custom fields, typed as text, and none of them is understood.',
    );
  } else if (unclaimed.length > 0) {
    gaps.push(
      `${unclaimed.length} of their columns matched nothing we have mapped. They are ` +
        'listed but NOT proposed as program fields, because nothing in this export ' +
        'describes service delivery and they are more likely donor attributes.',
    );
  }

  return {
    version: 1,
    archetype,
    personLabel: derivePersonLabel(evidence, headers, archetype.value),
    nouns: deriveNouns(evidence, emitted),
    enrollmentFields,
    serviceTypes,
    confidentiality: deriveConfidentiality(evidence, describesDelivery),
    gaps,
    matchedConnectors: [...new Set(evidence.profiles.map((p) => p.connector))].sort(),
    unclaimedHeaders: unclaimed,
  };
}

function deriveArchetype(evidence: EvidenceSet): Derived<Archetype> {
  if (!evidence.family) {
    return { value: 'direct_service', provenance: 'archetype', evidence: ['no family evidence'] };
  }
  return {
    value: familyArchetype(evidence.family),
    provenance: 'archetype',
    evidence: [`${evidence.family} family default`],
  };
}

function deriveConfidentiality(
  evidence: EvidenceSet,
  describesDelivery: boolean,
): Derived<Confidentiality> {
  // `sealed` is unreachable here on purpose. See SEALED_IS_NEVER_DERIVED.
  return {
    value: confidentialityFor(describesDelivery),
    provenance: describesDelivery ? evidence.provenance : 'archetype',
    evidence: describesDelivery
      ? ['their export records services delivered to identified people']
      : ['nothing here records a service delivered to a person'],
  };
}

function deriveNouns(
  evidence: EvidenceSet,
  emitted: readonly ObjectEvidence[],
): Derived<readonly CanonicalObjectName[]> {
  return {
    value: emitted.map((e) => e.object).sort(),
    provenance: evidence.profiles.length > 0 ? evidence.provenance : 'archetype',
    evidence: [...new Set(emitted.flatMap((e) => e.connectors))].sort(),
  };
}

/**
 * What this organisation calls a person it serves.
 *
 * Their own header beats everything, because a descriptor exists so the product
 * can speak their language back to them. A profile's header list is the next
 * best thing: it is what the tool they run calls the person. The canonical
 * `roles` default is third, and the archetype default is the floor.
 */
function derivePersonLabel(
  evidence: EvidenceSet,
  headers: readonly string[],
  archetype: Archetype,
): Derived<string> {
  const fromOwn = matchLexicon(headers);
  if (fromOwn) {
    return { value: fromOwn.label, provenance: 'observed', evidence: [fromOwn.source] };
  }

  const profileHeaders = fieldsFilledOn(evidence.profiles, 'person').flatMap((f) => f.headers);
  const fromProfiles = matchLexicon(profileHeaders);
  if (fromProfiles && evidence.profiles.length > 0) {
    return {
      value: fromProfiles.label,
      provenance: evidence.provenance,
      evidence: [...new Set(evidence.profiles.map((p) => p.connector))].sort(),
    };
  }

  const roles = valueVocabulary(evidence.profiles, 'roles').filter((entry) =>
    SERVED_ROLE_VALUES.includes(entry.value),
  );
  if (roles.length > 0) {
    return {
      value: roles[0].value,
      provenance: evidence.provenance,
      evidence: roles[0].connectors,
    };
  }

  return {
    value: ARCHETYPE_PERSON_LABEL[archetype],
    provenance: 'archetype',
    evidence: [`${archetype} default`],
  };
}

function matchLexicon(headers: readonly string[]): { label: string; source: string } | null {
  for (const [needle, label] of PERSON_LABEL_LEXICON) {
    for (const header of headers) {
      if (normalizeHeader(header).includes(needle)) return { label, source: header };
    }
  }
  return null;
}

/**
 * The fields to keep on an enrollment.
 *
 * Two sources, in order. First the canonical fields the matched tools fill on
 * `service_delivery`, minus the ones the spine holds as real columns and minus
 * the per-contact ones that belong on an encounter. Then their own unclaimed
 * columns, which is where anything genuinely local to this organisation lives.
 */
function deriveEnrollmentFields(
  evidence: EvidenceSet,
  unclaimed: readonly string[],
  promoteCustom: boolean,
): readonly DerivedField[] {
  const types = new Map<string, FieldType>(
    fieldsOf('service_delivery').map((f) => [f.name, f.type]),
  );
  const skip = new Set([...SPINE_COLUMN_FIELDS, ...ENCOUNTER_ONLY_FIELDS]);

  const canonical = fieldsFilledOn(evidence.profiles, 'service_delivery')
    .filter((entry) => !skip.has(entry.field))
    .map((entry): DerivedField => ({
      key: entry.field,
      label: entry.headers[0] ?? humanize(entry.field),
      type: types.get(entry.field) ?? 'string',
      provenance: evidence.provenance,
      evidence: entry.connectors,
    }));

  // A donor CRM's leftover columns are constituent attributes; filing them on
  // an enrollment would invent a case model out of a mailing list. They stay in
  // `unclaimedHeaders` either way, so nothing is hidden.
  const custom = (promoteCustom ? unclaimed : []).map((header): DerivedField => ({
    key: snakeCase(header),
    label: header,
    // Their own columns are typed as text deliberately. Guessing a date or a
    // number from a header name is how an import quietly corrupts a value, and
    // the reviewer is about to look at every one of these anyway.
    type: 'string',
    provenance: 'observed',
    evidence: [header],
  }));

  const seen = new Set<string>();
  return [...canonical, ...custom].filter((field) => {
    if (seen.has(field.key)) return false;
    seen.add(field.key);
    return true;
  });
}

/**
 * The vocabulary of things this organisation delivers.
 *
 * Sampled rows are the only real source, so they win when present. The corpus
 * fallback is the set of canonical service values profiles assert by default,
 * which is coarse (`referral`, `food_assistance`) but true.
 */
function deriveServiceTypes(evidence: EvidenceSet, input: DeriveInput): Derived<readonly string[]> {
  const serviceHeaders = new Set(
    fieldsFilledOn(evidence.profiles, 'service_delivery')
      .filter((entry) => entry.field === 'service_type')
      .flatMap((entry) => entry.headers)
      .map(normalizeHeader),
  );

  const sampled: string[] = [];
  for (const [header, values] of Object.entries(input.sampleValues ?? {})) {
    if (!serviceHeaders.has(normalizeHeader(header))) continue;
    for (const value of values) {
      const trimmed = value.trim();
      if (trimmed && !sampled.includes(trimmed)) sampled.push(trimmed);
    }
  }
  if (sampled.length > 0) {
    return { value: sampled, provenance: 'observed', evidence: ['sampled rows'] };
  }

  const corpus = valueVocabulary(evidence.profiles, 'service_type');
  return {
    value: corpus.map((entry) => entry.value),
    provenance: corpus.length > 0 ? evidence.provenance : 'archetype',
    evidence: [...new Set(corpus.flatMap((entry) => entry.connectors))].sort(),
  };
}

function snakeCase(header: string): string {
  return header
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

function humanize(key: string): string {
  const spaced = key.replace(/_/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
