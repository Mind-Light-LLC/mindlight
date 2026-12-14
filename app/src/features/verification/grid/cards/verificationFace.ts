/**
 * Verification (`verification`): the steps and where each stands. Identity and organization
 * status are required; the public map listing is optional and never counted, so "1 of 2
 * steps done" counts required steps only. A listing that could not be checked says so
 * instead of reading as not started. Pure.
 */
import type { ChecklistModel, ChecklistState, StencilStatus, StencilView } from '@features/widgets';
import type { CompliancePageData } from '../data/compliancePageData';
import { figureLine, type FaceFigure, type FaceModel } from './faceModel';

/** `unknown` is a step the page could not check. It is not `todo`. */
export type VerificationStepState = 'done' | 'todo' | 'optional' | 'unknown';

export interface VerificationStepRow {
  key: 'identity' | 'organization' | 'listing';
  title: string;
  state: VerificationStepState;
  detail: string;
  required: boolean;
  /** Today's tab that holds the step. */
  tabId: string;
}

export interface VerificationReady {
  /** Required steps done, of the required steps. */
  figure: FaceFigure;
  /** "1 of 2 steps done". */
  line: string;
  steps: VerificationStepRow[];
}

export type VerificationFace = FaceModel<VerificationReady>;

export type VerificationFaceInput = Pick<
  CompliancePageData,
  'nonprofitId' | 'identity' | 'orgVerified' | 'mapPresence' | 'reads'
>;

function identityStep({ emailVerified, phoneVerified }: VerificationFaceInput['identity']) {
  const done = emailVerified && phoneVerified;
  const detail = done
    ? 'Email and phone confirmed.'
    : emailVerified
      ? 'Email confirmed. Phone not confirmed yet.'
      : phoneVerified
        ? 'Phone confirmed. Email not confirmed yet.'
        : 'Confirm your email and phone with a one-time code.';
  return { state: done ? ('done' as const) : ('todo' as const), detail };
}

function listingStep(input: VerificationFaceInput) {
  if (input.reads.listing.state === 'loading') {
    return { state: 'unknown' as const, detail: 'Checking the public listing.' };
  }
  if (input.reads.listing.state === 'failed') {
    return { state: 'unknown' as const, detail: 'Could not check the public listing.' };
  }
  return input.mapPresence?.is_published === true
    ? { state: 'done' as const, detail: 'Listed on the public map.' }
    : { state: 'optional' as const, detail: 'Optional. Puts the organization on the public map.' };
}

export function verificationFace(input: VerificationFaceInput): VerificationFace {
  if (!input.nonprofitId) return { state: 'empty', sentence: 'No organization is open.' };
  const steps: VerificationStepRow[] = [
    {
      key: 'identity',
      title: 'Your identity',
      required: true,
      tabId: 'identity',
      ...identityStep(input.identity),
    },
    {
      key: 'organization',
      title: '501(c)(3) status',
      required: true,
      tabId: 'organization',
      state: input.orgVerified ? 'done' : 'todo',
      detail: input.orgVerified
        ? '501(c)(3) status confirmed from IRS records.'
        : 'Confirm 501(c)(3) status from IRS records for this EIN.',
    },
    {
      key: 'listing',
      title: 'Public map listing',
      required: false,
      tabId: 'go-live',
      ...listingStep(input),
    },
  ];
  const required = steps.filter((step) => step.required);
  const figure: FaceFigure = {
    value: required.filter((step) => step.state === 'done').length,
    of: required.length,
    unit: 'steps done',
  };
  return { state: 'ready', figure, line: figureLine(figure), steps };
}

function stepChecklistMeta(
  step: VerificationStepRow,
  listingState: VerificationFaceInput['reads']['listing']['state'],
): { state: ChecklistState; status?: StencilStatus } {
  if (step.state === 'done') return { state: 'done' };
  if (step.state === 'todo') return { state: 'todo' };
  if (step.state === 'optional') {
    return { state: 'todo', status: { label: 'Optional', tone: 'quiet' } };
  }
  if (listingState === 'failed') {
    return { state: 'blocked', status: { label: 'Unchecked', tone: 'warn' } };
  }
  return { state: 'todo', status: { label: 'Checking', tone: 'quiet' } };
}

export function verificationChecklistModel(
  input: VerificationFaceInput,
  view: Pick<StencilView, 'visibility'>,
): ChecklistModel {
  const face = verificationFace(input);
  if (face.state !== 'ready') {
    return { done: 0, total: 0, items: [], zeroLine: 'No organization is open.' };
  }
  if (view.visibility === 'summary') {
    return {
      done: face.figure.value,
      total: face.figure.of,
      items: [],
      zeroLine: 'No verification steps on record.',
    };
  }
  return {
    done: face.figure.value,
    total: face.figure.of,
    items: face.steps.map((step) => {
      const meta = stepChecklistMeta(step, input.reads.listing.state);
      return {
        id: step.key,
        title: step.title,
        detail: step.detail,
        state: meta.state,
        ...(meta.status ? { status: meta.status } : {}),
      };
    }),
    zeroLine: 'No verification steps on record.',
    action: { label: 'Review verification' },
  };
}
