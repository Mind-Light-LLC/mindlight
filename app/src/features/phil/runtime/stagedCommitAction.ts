/**
 * Parse a chat envelope's staged `commits_on_approve` `draftAction` into a typed,
 * fail-closed descriptor the approval UI can act on.
 *
 * The four governed skills (grant_submit, grant_outcome, mission_seed, mission_edit)
 * STAGE their intent on `envelope.artifacts.draftAction` (a bounded `{ kind, ... }`
 * mirror) and never write in the loop. That draftAction rides onto the assistant
 * `PhilMessage` as `msg.draftAction`. This module discriminates it by `kind` and pulls
 * out only the identifiers the matching `phil` commit endpoint needs.
 *
 * FAIL-CLOSED: any unrecognized kind, missing/blank identifier, or malformed payload
 * returns `null`, so the message renders as a plain proposal with no execute affordance.
 * The money / PII inputs a decision needs (the grant verdict + awarded amount) are NEVER
 * read out of a staged payload here; the approval card collects them fresh as human
 * input, so a fabricated figure can never be promoted into an execute call.
 *
 * This is NOT a LAM `TaskActionV1` (those live in `../lam/`); the envelope `draftAction`
 * is a separate governance channel, so this parser is deliberately outside the LAM
 * catalogs. No `any`.
 */

import type { PhilCitation } from '@/types/philEnvelope';
import { plainWords } from './stagedCommitWords';
import type { PhilFunctionType, PhilGrantOutcomeVerdict, PhilMissionEditSection } from '@api';
import {
  PROGRAM_SURFACE_MODULE_TYPES,
  type ProgramSurfaceModuleType,
} from '@/lib/programSurfaceV1';

/** Single program draft entry staged under a `program_intake` action. */
export interface StagedProgramIntakeDraft {
  /** Program name, read out for the card title. Required to parse. */
  name: string;
  /** The row-shaped create data the mirrored contract staged (toCreateData output). */
  payload: Record<string, unknown>;
  /** Still-open recommended fields the skill listed, shown honestly on the card. */
  missing: string[];
  /** Conversational prose the skill staged for the card body. */
  prose: string | null;
}

/** A staged commit ready for a human approve -> execute affordance. Discriminated on `kind`. */
export type StagedCommitAction =
  | { kind: 'grant_submit'; applicationId: string }
  | { kind: 'grant_outcome'; applicationId: string }
  | { kind: 'mission_seed'; draft: Record<string, unknown> }
  | {
      kind: 'mission_edit';
      section: PhilMissionEditSection;
      entityId: string | null;
      field: string;
      newValue: string;
      rationale: string;
      citations: PhilCitation[];
    }
  | { kind: 'skill_builder'; slug: string; title: string; recipe: Record<string, unknown> }
  | {
      kind: 'program_intake';
      /** Program name, read out for the card title. Required to parse. */
      name: string;
      /** The row-shaped create data the mirrored contract staged (toCreateData output). */
      payload: Record<string, unknown>;
      /** Still-open recommended fields the skill listed, shown honestly on the card. */
      missing: string[];
      /** Conversational prose the skill staged for the card body. */
      prose: string | null;
      /** Additional staged program drafts when multiple programs were proposed together. */
      additionalDrafts?: StagedProgramIntakeDraft[];
    }
  | {
      kind: 'expense_categorize';
      /** The transaction the ingress resolved; never model-chosen. */
      transactionId: string;
      /** The class the row already carries, so the card can say what changes. */
      currentFunctionType: string | null;
      description: string | null;
      /** Dollars, as the row stores them. Never re-derived on the client. */
      amount: number | null;
      transactionDate: string | null;
      vendorName: string | null;
    }
  | {
      kind: 'surface_edit';
      /** The OPEN program the ingress resolved; never model-chosen. */
      programId: string;
      /** One closed-set module (type validated against the client registry). */
      moduleType: ProgramSurfaceModuleType;
      moduleTitle: string;
      /** Conversational prose the skill staged for the card body. */
      prose: string | null;
    };

/**
 * The payload a human approval produces for the commit endpoint. It is a
 * `StagedCommitAction` plus the fields the human enters at approval time: the grant
 * verdict + awarded amount + notes for `grant_outcome` (never sourced from the model).
 * The other kinds carry only the identifiers already present on the staged action.
 */
export type StagedCommitApprovalInput =
  | { kind: 'grant_submit'; applicationId: string }
  | {
      kind: 'grant_outcome';
      applicationId: string;
      outcome: PhilGrantOutcomeVerdict;
      awardedAmount: number | null;
      decisionNotes: string | null;
    }
  | { kind: 'mission_seed'; draft: Record<string, unknown> }
  | {
      kind: 'mission_edit';
      section: PhilMissionEditSection;
      entityId: string | null;
      field: string;
      newValue: string;
      rationale: string;
      citations: PhilCitation[];
    }
  | { kind: 'skill_builder'; slug: string; title: string; recipe: Record<string, unknown> }
  | { kind: 'program_intake'; payload: Record<string, unknown> }
  | {
      kind: 'expense_categorize';
      transactionId: string;
      /** HUMAN input, chosen on the card. Never read out of the staged proposal. */
      functionType: PhilFunctionType;
    }
  | {
      kind: 'surface_edit';
      programId: string;
      moduleType: ProgramSurfaceModuleType;
      moduleTitle: string;
    };

const MISSION_EDIT_SECTIONS: ReadonlySet<string> = new Set(
  'mission,pillar,aspiration,voice_profile'.split(','),
);

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

/** grant_submit / grant_outcome both stage `{ kind, applicationId, payload }`. */
function parseGrantIdentity(draft: Record<string, unknown>): string | null {
  const direct = nonEmptyString(draft.applicationId);
  if (direct) return direct;
  const payload = asRecord(draft.payload);
  return payload ? nonEmptyString(payload.applicationId) : null;
}

/** mission_edit stages `{ kind, nonprofitId, payload: {...}, citations: [] }`. */
function parseMissionEdit(draft: Record<string, unknown>): StagedCommitAction | null {
  const payload = asRecord(draft.payload);
  if (!payload) return null;
  const section = payload.section;
  if (typeof section !== 'string' || !MISSION_EDIT_SECTIONS.has(section)) return null;
  const field = nonEmptyString(payload.field);
  const rationale = nonEmptyString(payload.rationale);
  if (!field || !rationale) return null;
  if (typeof payload.newValue !== 'string') return null;

  const rowId = nonEmptyString(payload.rowId);
  const explicitEntity = nonEmptyString(payload.entityId);
  const entityId =
    section === 'pillar' || section === 'aspiration' ? (explicitEntity ?? rowId) : null;
  // A pillar / aspiration edit cannot execute without the addressed row id.
  if ((section === 'pillar' || section === 'aspiration') && !entityId) return null;

  const rawCitations = Array.isArray(draft.citations) ? draft.citations : [];
  const citations = rawCitations.filter((c): c is PhilCitation => asRecord(c) !== null);

  return {
    kind: 'mission_edit',
    section: section as PhilMissionEditSection,
    entityId,
    field,
    newValue: payload.newValue,
    rationale,
    citations,
  };
}

function parseProgramIntakeEntry(raw: unknown): StagedProgramIntakeDraft | null {
  const entry = asRecord(raw);
  if (!entry) return null;
  const payload = asRecord(entry.payload);
  const name = payload ? nonEmptyString(payload.name) : null;
  if (!payload || !name) return null;
  const missing = Array.isArray(entry.missing)
    ? entry.missing.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
    : [];
  return { name, payload, missing, prose: nonEmptyString(entry.prose) };
}

/**
 * Parse a raw `draftAction` (from `msg.draftAction` / `envelope.artifacts.draftAction`)
 * into a `StagedCommitAction`, or `null` when it is not an executable staged commit.
 */
export function parseStagedCommitAction(draftAction: unknown): StagedCommitAction | null {
  const draft = asRecord(draftAction);
  if (!draft) return null;
  const kind = draft.kind;

  if (kind === 'grant_submit' || kind === 'grant_outcome') {
    const applicationId = parseGrantIdentity(draft);
    return applicationId ? { kind, applicationId } : null;
  }
  if (kind === 'mission_seed') return { kind: 'mission_seed', draft };
  if (kind === 'mission_edit') return parseMissionEdit(draft);
  if (kind === 'skill_builder') {
    const [slug, title, recipe] = [
      nonEmptyString(draft.slug),
      nonEmptyString(draft.title),
      asRecord(draft.recipe),
    ];
    return slug && title && recipe ? { kind: 'skill_builder', slug, title, recipe } : null;
  }
  if (kind === 'program_intake') {
    const primary = parseProgramIntakeEntry(draft);
    if (!primary) return null;
    const extra = Array.isArray(draft.additionalDrafts)
      ? draft.additionalDrafts
          .map(parseProgramIntakeEntry)
          .filter((x): x is StagedProgramIntakeDraft => x !== null)
      : [];
    return extra.length > 0
      ? { kind: 'program_intake', ...primary, additionalDrafts: extra }
      : { kind: 'program_intake', ...primary };
  }
  if (kind === 'expense_categorize') {
    // The chat turn stages a PROPOSAL on `draft.proposal` and no class: the class is
    // the human's, collected on the card. A draftAction carrying `payload` instead is
    // the commit mirror the governed action builds after that choice, and it is NOT
    // an approvable proposal, so it is deliberately not parsed here. Fail-closed on
    // a missing id, exactly like every other kind.
    const proposal = asRecord(draft.proposal);
    if (!proposal) return null;
    const transactionId =
      nonEmptyString(draft.transactionId) ?? nonEmptyString(proposal.transactionId);
    if (!transactionId) return null;
    return {
      kind: 'expense_categorize',
      transactionId,
      currentFunctionType: nonEmptyString(proposal.currentFunctionType),
      description: nonEmptyString(proposal.description),
      amount:
        typeof proposal.amount === 'number' && Number.isFinite(proposal.amount)
          ? proposal.amount
          : null,
      transactionDate: nonEmptyString(proposal.transactionDate),
      vendorName: nonEmptyString(proposal.vendorName),
    };
  }
  if (kind === 'surface_edit') {
    // The edge skill stages ONE closed-set module against the OPEN program the
    // ingress resolved. The type is re-checked against the client registry
    // here, and the apply handler re-checks it again server-side of the write,
    // so an unknown kind can never gain an approve affordance.
    const programId = nonEmptyString(draft.programId);
    const moduleSpec = asRecord(draft.module);
    const moduleType = moduleSpec ? nonEmptyString(moduleSpec.type) : null;
    const moduleTitle = moduleSpec ? nonEmptyString(moduleSpec.title) : null;
    if (!programId || !moduleType || !moduleTitle) return null;
    if (!(PROGRAM_SURFACE_MODULE_TYPES as readonly string[]).includes(moduleType)) return null;
    return {
      kind: 'surface_edit',
      programId,
      moduleType: moduleType as ProgramSurfaceModuleType,
      moduleTitle,
      prose: nonEmptyString(draft.prose),
    };
  }
  return null;
}

/** Human-facing copy for the approval card, per staged kind. No fabricated facts. */
export interface StagedCommitDescription {
  /** Card title. */
  title: string;
  /** The primary approve-button verb. */
  approveLabel: string;
  /** A one-line summary of exactly what approving will write. */
  summary: string;
}

const d3 = (title: string, approveLabel: string, summary: string): StagedCommitDescription => ({
  title,
  approveLabel,
  summary,
});

export function describeStagedCommit(a: StagedCommitAction): StagedCommitDescription {
  if (a.kind === 'grant_submit')
    return d3(
      'Submit grant application',
      'Approve and submit',
      'Marks this grant application as submitted and records the submission date.',
    );
  if (a.kind === 'grant_outcome')
    return d3(
      'Record grant decision',
      'Approve and record',
      'Records the funder decision you enter below. Phil never books income; a funded amount is logged, not awarded.',
    );
  if (a.kind === 'mission_seed')
    return d3(
      'Save your mission',
      'Approve and save',
      'Writes the staged mission, pillars, and aspirations as the first version of your mission.',
    );
  if (a.kind === 'mission_edit')
    return d3(
      'Update your mission',
      'Approve and save',
      `Updates the ${plainWords(a.section)} ${plainWords(a.field)} and keeps a cited revision of your mission.`,
    );
  if (a.kind === 'skill_builder')
    return d3(
      `Create skill: ${a.title}`,
      'Approve and create',
      `Adds /${a.slug} to your workspace. It follows the same checks as every other Phil skill and writes nothing itself.`,
    );
  if (a.kind === 'program_intake')
    return d3(
      `New program: ${a.name}`,
      'Create program',
      a.prose ??
        'Creates this program in your workspace with its starting tools. Nothing is written until you approve.',
    );
  if (a.kind === 'expense_categorize')
    return d3(
      `Classify: ${a.description ?? a.vendorName ?? 'this expense'}`,
      'Approve and tag',
      'Sets the 990 functional class you choose below. It changes nothing else: no amount, no fund, no program, and no money moves.',
    );
  if (a.kind === 'surface_edit')
    return d3(
      `Add a tool: ${a.moduleTitle}`,
      'Add this tool',
      a.prose ?? "Adds this tool to the program's home. Nothing is added until you approve.",
    );
  throw new Error('Unsupported staged commit action');
}

/**
 * The staged Report Studio board package (decision, Dishant, 2026-09-23). Kept
 * OUTSIDE the `StagedCommitAction` union on purpose: it never reaches a commit
 * endpoint.
 */
export interface StagedBoardPackageAction {
  kind: 'board_package_prepare';
  /** YYYY-MM. */
  monthKey: string;
  monthLabel: string;
  prose: string | null;
}

export {
  PHIL_LAUNCH_VAULT_LOGIN_EVENT,
  parseStagedConnectorStack,
  parseStagedVaultLogin,
  resolveVaultConnectorSlug,
  type PhilLaunchVaultLoginDetail,
  type StagedConnectorCustody,
  type StagedConnectorStackAction,
  type StagedConnectorStackItem,
  type StagedVaultLoginAction,
} from './stagedVaultLogin';

const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Parse a raw `draftAction` into a staged board package card, or null. Fail-closed. */
export function parseStagedBoardPackage(draftAction: unknown): StagedBoardPackageAction | null {
  const draft = asRecord(draftAction);
  if (!draft || draft.kind !== 'board_package_prepare') return null;
  const month = asRecord(draft.month);
  const monthKey = month ? nonEmptyString(month.key) : null;
  const monthLabel = month ? nonEmptyString(month.label) : null;
  if (!monthKey || !monthLabel || !MONTH_KEY.test(monthKey)) return null;
  return {
    kind: 'board_package_prepare',
    monthKey,
    monthLabel,
    prose: nonEmptyString(draft.prose),
  };
}
