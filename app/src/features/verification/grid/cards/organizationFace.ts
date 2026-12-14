/**
 * Organization on record (`organization`): the facts the organization's record holds, each
 * with where it came from. A missing fact reads "Not recorded". A fact that was inferred
 * rather than provided is marked as needing confirmation and never shown as settled. The
 * record model is dark-gated, so with the gate off the face is hidden and reads nothing. Pure.
 */
import type { ChecklistModel, ChecklistState, StencilStatus, StencilView } from '@features/widgets';
import type { OrgAssertionRow } from '@api';
import {
  ICNPO_OPTIONS,
  ICNPO_SECTORS,
  LEGAL_FORM_OPTIONS,
  TAX_STATUS_OPTIONS,
  formatInceptionDisplay,
  resolveIcnpoFromNtee,
  type IcnpoCode,
  type InceptionPrecision,
} from '@lib/orgRecord/wikidataOrgModel';
import { currentFacts, type CompliancePageData } from '../data/compliancePageData';
import {
  figureLine,
  provenanceOf,
  readNotReady,
  type FaceFigure,
  type FaceModel,
} from './faceModel';

export const NOT_RECORDED = 'Not recorded';
const RECORDED_ON_FILE = 'Recorded on file';
const UNRECOGNIZED_SECTOR = 'Unrecognized sector';

export type OrganizationFactKey =
  'legal-form' | 'tax-status' | 'state-exemption' | 'sector' | 'founded';

export interface OrganizationFact {
  key: OrganizationFactKey;
  label: string;
  /** The fact in words, or "Not recorded". */
  value: string;
  /** False for a missing fact and for a suggestion nobody has saved to the record. */
  recorded: boolean;
  /** Where it came from. Null when there is nothing on record and nothing to suggest. */
  source: string | null;
  needsConfirmation: boolean;
}

export interface OrganizationReady {
  /** Facts on the record, of the five the card lists. */
  figure: FaceFigure;
  /** "4 of 5 facts recorded". */
  line: string;
  facts: OrganizationFact[];
  /** How many of the listed facts a person still has to confirm. */
  needsConfirmationCount: number;
}

export type OrganizationFace = FaceModel<OrganizationReady>;

export type OrganizationFaceInput = Pick<
  CompliancePageData,
  'orgRecordVisible' | 'orgFacts' | 'nonprofit' | 'reads'
>;

const LEGAL_FORM_BY_CODE = new Map<string, string>(
  LEGAL_FORM_OPTIONS.map((option) => [option.value, option.label]),
);
const LEGAL_FORM_LABELS = new Map<string, string>(
  LEGAL_FORM_OPTIONS.map((option) => [option.label.toLowerCase(), option.label]),
);
const TAX_STATUS_BY_CODE = new Map<string, string>(
  TAX_STATUS_OPTIONS.map((option) => [option.value, option.label]),
);
const TAX_STATUS_LABELS = new Map<string, string>(
  TAX_STATUS_OPTIONS.map((option) => [option.label.toLowerCase(), option.label]),
);
const ICNPO_LABELS = new Map<string, string>(
  ICNPO_OPTIONS.map((option) => [option.label.toLowerCase(), option.label]),
);
const ALL_CANONICAL_LABELS = new Map<string, string>([
  ...LEGAL_FORM_LABELS,
  ...TAX_STATUS_LABELS,
  ...ICNPO_LABELS,
]);

const NON_VALUE_PLACEHOLDERS = new Set([
  'none',
  'null',
  'undefined',
  'n/a',
  'na',
  'unknown',
  'nil',
  'tbd',
]);

const FORMATTED_INCEPTION_RE =
  /^(?:January|February|March|April|May|June|July|August|September|October|November|December) (?:\d{1,2}, )?\d{4}$/;

function canonicalLabelFor(trimmed: string, key?: OrganizationFactKey): string | null {
  const lower = trimmed.toLowerCase();
  if (key === 'legal-form') {
    return LEGAL_FORM_BY_CODE.get(trimmed) ?? LEGAL_FORM_LABELS.get(lower) ?? null;
  }
  if (key === 'tax-status' || key === 'state-exemption') {
    return TAX_STATUS_BY_CODE.get(trimmed) ?? TAX_STATUS_LABELS.get(lower) ?? null;
  }
  if (key === 'sector') {
    return ICNPO_SECTORS[trimmed as IcnpoCode]?.label ?? ICNPO_LABELS.get(lower) ?? null;
  }
  if (key === undefined) {
    return (
      LEGAL_FORM_BY_CODE.get(trimmed) ??
      TAX_STATUS_BY_CODE.get(trimmed) ??
      ALL_CANONICAL_LABELS.get(lower) ??
      null
    );
  }
  return null;
}

function isOpaqueCode(trimmed: string): boolean {
  if (/^\S+:\S+$/.test(trimmed) || /^[a-z]{2,3}(?:-[a-z0-9]+)?:/i.test(trimmed)) return true;
  if (trimmed.includes('_')) return true;
  if (/^[PQ]\d+$/i.test(trimmed)) return true;
  if (!/\s/.test(trimmed) && /\d/.test(trimmed) && !/^\d{3}\([a-z]\)(?:\(\d+\))?$/i.test(trimmed)) {
    return true;
  }
  if (!/\s/.test(trimmed) && /[a-z][A-Z]/.test(trimmed)) return true;
  if (/^[a-z]+(?:-[a-z]+)+$/.test(trimmed)) return true;
  if (/^[A-Z]{1,8}(?:-[A-Z0-9]{1,8})*$/.test(trimmed)) return true;
  if (trimmed.length <= 3 && !/\s/.test(trimmed)) return true;
  return false;
}

/**
 * Resolves and sanitizes a fact value using canonical option sets first, then field-aware
 * formatting and opaque-code guards. Guaranteed to match across card faces, popup tables,
 * and Board Governance Standing Packet outputs.
 */
export function plainFactValue(
  value: string,
  key?: OrganizationFactKey,
  precision?: InceptionPrecision | null,
): string {
  const trimmed = value.trim();
  if (!trimmed || NON_VALUE_PLACEHOLDERS.has(trimmed.toLowerCase()) || trimmed === NOT_RECORDED) {
    return NOT_RECORDED;
  }
  if (trimmed === RECORDED_ON_FILE || trimmed === UNRECOGNIZED_SECTOR) {
    return trimmed;
  }
  if (key === 'founded') {
    const formatted = formatInceptionDisplay(trimmed, precision);
    if (formatted) return formatted;
    return FORMATTED_INCEPTION_RE.test(trimmed) ? trimmed : NOT_RECORDED;
  }
  const canonical = canonicalLabelFor(trimmed, key);
  if (canonical) return canonical;
  if (key === undefined) {
    const formatted = formatInceptionDisplay(trimmed, precision);
    if (formatted) return formatted;
  }
  if (isOpaqueCode(trimmed)) {
    return key === 'sector' ? UNRECOGNIZED_SECTOR : RECORDED_ON_FILE;
  }
  return trimmed;
}

function inceptionPrecisionOf(row: OrgAssertionRow | undefined): InceptionPrecision | null {
  const hint = row?.value_structured?.precision;
  return hint === 'year' || hint === 'month' || hint === 'day' ? hint : null;
}

function fact(
  key: OrganizationFactKey,
  label: string,
  row: OrgAssertionRow | undefined,
): OrganizationFact {
  const held = row?.value_scalar?.trim();
  const value = held ? plainFactValue(held, key, inceptionPrecisionOf(row)) : NOT_RECORDED;
  if (!row || !held || value === NOT_RECORDED) {
    return {
      key,
      label,
      value: NOT_RECORDED,
      recorded: false,
      source: null,
      needsConfirmation: false,
    };
  }
  const provenance = provenanceOf(row.provided_or_inferred, row.source_system);
  return { key, label, value, recorded: true, ...provenance };
}

/**
 * The sector. With none on the record, the NTEE code suggests one, as Settings offers it:
 * shown as a suggestion that needs confirmation, and not counted as recorded.
 */
function sectorFact(
  facts: ReadonlyMap<string, OrgAssertionRow>,
  nonprofit: OrganizationFaceInput['nonprofit'],
): OrganizationFact {
  const recorded = fact('sector', 'Sector', facts.get('identity.icnpo_sector'));
  if (recorded.recorded) return recorded;
  const rowCode = nonprofit?.ntee_code;
  const ntee =
    facts.get('identity.ntee_code')?.value_scalar ?? (typeof rowCode === 'string' ? rowCode : null);
  const suggested = resolveIcnpoFromNtee(ntee);
  if (!suggested || !ntee) return recorded;
  return {
    ...recorded,
    value: suggested.label,
    source: `Suggested from NTEE ${ntee.trim().toUpperCase()}`,
    needsConfirmation: true,
  };
}

export function organizationFace(input: OrganizationFaceInput): OrganizationFace {
  if (!input.orgRecordVisible) return { state: 'hidden' };
  const notReady = readNotReady(input.reads.orgRecord, 'Could not load the organization record.');
  if (notReady) return notReady;
  const held = currentFacts(input.orgFacts);
  const facts: OrganizationFact[] = [
    fact('legal-form', 'Legal form', held.get('identity.legal_form')),
    fact('tax-status', 'Tax status', held.get('identity.tax_status@US')),
    fact('state-exemption', 'State exemption', held.get('identity.tax_status@US-CA')),
    sectorFact(held, input.nonprofit),
    fact('founded', 'Founded', held.get('identity.inception')),
  ];
  const figure: FaceFigure = {
    value: facts.filter((entry) => entry.recorded).length,
    of: facts.length,
    unit: 'facts recorded',
  };
  return {
    state: 'ready',
    figure,
    line: figureLine(figure),
    facts,
    needsConfirmationCount: facts.filter((entry) => entry.needsConfirmation).length,
  };
}

function factChecklistMeta(entry: OrganizationFact): {
  state: ChecklistState;
  status?: StencilStatus;
} {
  if (!entry.recorded && !entry.needsConfirmation) {
    return { state: 'todo' };
  }
  if (!entry.recorded && entry.needsConfirmation) {
    return { state: 'todo', status: { label: 'Suggested', tone: 'warn' } };
  }
  if (entry.needsConfirmation) {
    return { state: 'due', status: { label: 'Confirm', tone: 'warn' } };
  }
  return { state: 'done' };
}

export function organizationChecklistModel(
  input: OrganizationFaceInput,
  view: Pick<StencilView, 'visibility'>,
): ChecklistModel {
  const face = organizationFace(input);
  if (face.state !== 'ready') {
    return { done: 0, total: 0, items: [], zeroLine: 'No organization record available.' };
  }
  if (view.visibility === 'summary') {
    return {
      done: face.figure.value,
      total: face.figure.of,
      items: [],
      zeroLine: 'No organization facts on record.',
    };
  }
  return {
    done: face.figure.value,
    total: face.figure.of,
    items: face.facts.map((entry) => {
      const meta = factChecklistMeta(entry);
      return {
        id: entry.key,
        title: entry.label,
        detail: plainFactValue(entry.value, entry.key),
        state: meta.state,
        ...(meta.status ? { status: meta.status } : {}),
      };
    }),
    zeroLine: 'No organization facts on record.',
    action: { label: 'Review record' },
  };
}
