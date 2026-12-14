/**
 * PhilStagedCommitCard: the human approve -> execute affordance for a staged
 * `commits_on_approve` action (grant_submit, grant_outcome, mission_seed, mission_edit,
 * skill_builder, expense_categorize), drawn as Phil's editable draft card
 * (`PhilActionCard`, Main artboard beat 3).
 *
 * Governance contract (load-bearing):
 *   - Rendering this card executes NOTHING. Only an explicit human click on "Approve"
 *     calls `onApprove`, which routes to the matching `phil` commit endpoint. The
 *     server re-runs the skill gate and stamps `approved_by` from the JWT actor, so
 *     approval is SERVER-enforced; this card is only the affordance.
 *   - MONEY / PII stay gated: a grant decision's verdict + awarded amount are entered
 *     here as HUMAN input (never prefilled from model output), and "Approve" is disabled
 *     until they are valid. Phil never books income; a funded amount is logged, not
 *     awarded.
 *   - REJECT leaves no partial write: it calls no endpoint and simply dismisses the card.
 *   - EDIT DRAFT writes nothing either. It puts "Change this draft: " in the composer, so
 *     the person says what to change and Phil stages a new draft with its own citations.
 *     The card never edits a staged value in place: the citations on a staged edit back
 *     Phil's proposed value, not a value a person typed over it.
 *
 * The card takes its data as props and the executor by injection (`onApprove`), so it is
 * testable with a fake and never imports `@api` or `@lib/supabaseClient` itself.
 *
 * No `any`. Mind Light tokens through the draft card.
 */

import React from 'react';
import type { PhilCommitOutcome, PhilFunctionType } from '@api';
import {
  describeStagedCommit,
  type StagedCommitAction,
  type StagedCommitApprovalInput,
} from '../runtime/stagedCommitAction';
import { usePhilAwaitingDraft } from '../runtime/philAwaitingDrafts';
import { PhilActionCard, type PhilDraftField } from './blocks/PhilActionCard';
import { seedPhilComposer } from './composer/philComposerSeed';
import { PhilExpenseClassPicker } from './PhilExpenseClassPicker';
import { PhilGrantOutcomeInputs } from './PhilGrantOutcomeInputs';
import { PhilStagedMissionEditDiff, type ReadCurrentValue } from './PhilStagedMissionEditDiff';

export interface PhilStagedCommitCardProps {
  /**
   * program_intake renders through PhilProgramIntakeCard and surface_edit
   * through PhilSurfaceEditCard, never this card.
   */
  action: Exclude<StagedCommitAction, { kind: 'program_intake' } | { kind: 'surface_edit' }>;
  /** False in read-only shared threads: the approve affordance is disabled. */
  allowApprove: boolean;
  /** Injected executor. Resolves to the normalized commit outcome; rejection is surfaced honestly. */
  onApprove: (input: StagedCommitApprovalInput) => Promise<PhilCommitOutcome>;
  /**
   * Injected read of what a `mission_edit` would replace, so the card shows the
   * diff before the approval affordance. Optional and honest: absent, failing
   * or still loading, the card shows only the proposed value; `value: null`
   * reads as "empty". Injected for the same reason `onApprove` is: this card
   * never imports `@api` itself.
   */
  readCurrentValue?: ReadCurrentValue;
  'data-testid'?: string;
}

type CardAction = PhilStagedCommitCardProps['action'];

type Phase = 'idle' | 'working' | 'done';

/** The eyebrow's noun: what kind of draft the card holds. */
const DRAFT_KIND: Record<CardAction['kind'], string> = {
  grant_submit: 'Grant submission',
  grant_outcome: 'Grant decision',
  mission_seed: 'Organization mission',
  mission_edit: 'Mission update',
  skill_builder: 'New skill',
  expense_categorize: 'Expense class',
};

/**
 * Kinds whose content Phil wrote, so a person can ask for a change. The others
 * carry only identifiers, or inputs the person fills in on the card itself.
 */
const PHIL_DRAFTED: ReadonlySet<CardAction['kind']> = new Set([
  'mission_seed',
  'mission_edit',
  'skill_builder',
]);

const EDIT_DRAFT_PROMPT = 'Change this draft: ';

/** Parse a money input to a finite, non-negative number, or null when blank / invalid. */
function parseAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** "2026-08-12" read as a calendar day, never shifted by the viewer's time zone. */
function formatDay(isoDate: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return null;
  const day = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return day.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** The facts the staged row already carries, read out as the draft's fields. */
function draftFields(action: CardAction): PhilDraftField[] {
  if (action.kind === 'skill_builder') return [{ label: 'Command', value: `/${action.slug}` }];
  if (action.kind !== 'expense_categorize') return [];
  const fields: PhilDraftField[] = [];
  if (action.vendorName) fields.push({ label: 'Vendor', value: action.vendorName });
  if (action.amount !== null && Number.isFinite(action.amount)) {
    fields.push({ label: 'Amount', value: USD.format(action.amount) });
  }
  const day = action.transactionDate ? formatDay(action.transactionDate) : null;
  if (day) fields.push({ label: 'Date', value: day });
  return fields;
}

export function PhilStagedCommitCard({
  action,
  allowApprove,
  onApprove,
  readCurrentValue,
  'data-testid': testId = 'phil-staged-commit',
}: PhilStagedCommitCardProps) {
  const desc = describeStagedCommit(action);
  const [phase, setPhase] = React.useState<Phase>('idle');
  const [verdict, setVerdict] = React.useState<'' | 'funded' | 'declined'>('');
  const [amount, setAmount] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [functionType, setFunctionType] = React.useState<PhilFunctionType | ''>('');
  const [receipt, setReceipt] = React.useState<PhilCommitOutcome | null>(null);

  const isOutcome = action.kind === 'grant_outcome';
  const isCategorize = action.kind === 'expense_categorize';
  const amountValid = parseAmount(amount) !== null;
  // Money gate: a funded decision cannot be approved without a valid amount.
  // Class gate: a categorize cannot be approved until a person picks one of three.
  // Neither is prefilled, so neither can be approved on a value Phil supplied.
  const inputsReady =
    (!isOutcome || (verdict !== '' && (verdict === 'declined' || amountValid))) &&
    (!isCategorize || functionType !== '');
  const canApprove = allowApprove && phase === 'idle' && inputsReady;

  const buildInput = React.useCallback((): StagedCommitApprovalInput => {
    if (action.kind === 'grant_submit') {
      return { kind: 'grant_submit', applicationId: action.applicationId };
    }
    if (action.kind === 'grant_outcome') {
      const chosen: 'funded' | 'declined' = verdict === 'declined' ? 'declined' : 'funded';
      return {
        kind: 'grant_outcome',
        applicationId: action.applicationId,
        outcome: chosen,
        awardedAmount: chosen === 'funded' ? parseAmount(amount) : null,
        decisionNotes: notes.trim().length > 0 ? notes.trim() : null,
      };
    }
    if (action.kind === 'mission_seed') {
      return { kind: 'mission_seed', draft: action.draft };
    }
    if (action.kind === 'expense_categorize') {
      // Unreachable with an empty class: `inputsReady` gates the button on it. The
      // fallback is 'program' only so the type is total; it can never be sent.
      return {
        kind: 'expense_categorize',
        transactionId: action.transactionId,
        functionType: functionType === '' ? 'program' : functionType,
      };
    }
    if (action.kind === 'skill_builder') {
      return {
        kind: 'skill_builder',
        slug: action.slug,
        title: action.title,
        recipe: action.recipe,
      };
    }
    return {
      kind: 'mission_edit',
      section: action.section,
      entityId: action.entityId,
      field: action.field,
      newValue: action.newValue,
      rationale: action.rationale,
      citations: action.citations,
    };
  }, [action, verdict, amount, notes, functionType]);

  const onApproveClick = React.useCallback(async () => {
    if (!canApprove) return;
    setPhase('working');
    try {
      const result = await onApprove(buildInput());
      setReceipt(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The action could not be completed.';
      setReceipt({ ok: false, disabled: false, text: message });
    } finally {
      setPhase('done');
    }
  }, [canApprove, onApprove, buildInput]);

  const kind = DRAFT_KIND[action.kind];
  const done = phase === 'done' && receipt !== null;
  const succeeded = done && receipt.ok;
  const locked = phase !== 'idle';
  // The composer orb reads "waiting on you" while this draft can still be approved.
  const draftId = React.useId();
  usePhilAwaitingDraft(draftId, Boolean(allowApprove) && !succeeded);

  const body =
    action.kind === 'mission_edit' ? (
      <PhilStagedMissionEditDiff action={action} readCurrentValue={readCurrentValue} />
    ) : action.kind === 'expense_categorize' ? (
      <PhilExpenseClassPicker
        currentFunctionType={action.currentFunctionType}
        value={functionType}
        onChange={setFunctionType}
        disabled={locked}
      />
    ) : action.kind === 'grant_outcome' ? (
      <PhilGrantOutcomeInputs
        verdict={verdict}
        onVerdictChange={setVerdict}
        amount={amount}
        onAmountChange={setAmount}
        notes={notes}
        onNotesChange={setNotes}
        locked={locked}
      />
    ) : null;

  return (
    <PhilActionCard
      state={succeeded ? 'approved' : 'staged'}
      eyebrow={`${succeeded ? 'Approved' : 'Draft'} · ${kind}`}
      title={desc.title}
      detail={desc.summary}
      fields={draftFields(action)}
      preview={
        action.kind === 'mission_edit'
          ? { label: 'Proposed', messages: [{ recipient: null, text: action.newValue }] }
          : undefined
      }
      approveLabel={phase === 'working' ? 'Working…' : desc.approveLabel}
      onApprove={canApprove ? () => void onApproveClick() : undefined}
      busy={phase === 'working'}
      editLabel="Edit draft"
      editable={PHIL_DRAFTED.has(action.kind)}
      onEdit={
        allowApprove
          ? () => {
              seedPhilComposer(EDIT_DRAFT_PROMPT);
            }
          : undefined
      }
      aside={allowApprove ? undefined : 'Approval is disabled in read-only shared threads.'}
      outcome={
        done && !receipt.ok
          ? receipt.text || 'Nothing was written. Please review and try again.'
          : undefined
      }
      receipt={succeeded ? receipt.text || 'Done.' : undefined}
      data-testid={testId}
    >
      {body}
    </PhilActionCard>
  );
}
