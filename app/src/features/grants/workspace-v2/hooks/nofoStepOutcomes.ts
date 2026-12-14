/**
 * Per-step truth for the post-parse half of NOFO intake.
 *
 * The intake deliberately continues on failure once the application row exists:
 * a grant on the board with a partial workspace beats no grant at all. But until
 * 2026-08-31 every post-parse failure was console.warn only, so the verdict
 * window said done while, in the worst case, zero sections had been written, and
 * DraftStagePanel then disabled "Open workspace" with copy telling the person to
 * upload the NOFO they had just uploaded. These outcomes keep the
 * continue-on-failure semantics and make the partial scaffold a stated fact the
 * nonprofit can act on.
 */

export type NofoIntakeStep =
  'scaffold' | 'timeline' | 'eligibility' | 'requirements' | 'decisions' | 'audit';

export interface NofoStepOutcome {
  step: NofoIntakeStep;
  ok: boolean;
  /** The underlying error, for logs and support. Null when the step finished. */
  message: string | null;
}

/** Reader-terms sentence for each step that did not finish. */
export const NOFO_STEP_FAILURE_COPY: Record<NofoIntakeStep, string> = {
  scaffold:
    'The workspace sections were not created, so the writing surface has no deliverables yet. Re-upload this NOFO from the workspace to build them.',
  timeline: 'Deadlines were not copied onto your timeline.',
  eligibility: 'The eligibility check did not finish.',
  requirements: 'The requirements checklist was not saved, so Requirements will start empty.',
  decisions:
    'The eligibility decisions were not saved, so the verdict shows the raw analysis only.',
  audit: 'This upload was not written to the grant audit trail.',
};

function describeCause(cause: unknown): string {
  if (typeof cause === 'string') return cause;
  if (cause instanceof Error) return cause.message;
  if (cause && typeof cause === 'object' && 'message' in cause) {
    const message = (cause as { message?: unknown }).message;
    if (typeof message === 'string') return message;
  }
  return String(cause);
}

export interface NofoStepRecorder {
  ok: (step: NofoIntakeStep) => void;
  fail: (step: NofoIntakeStep, cause: unknown) => void;
  list: () => NofoStepOutcome[];
}

/** One recorder per intake run; every post-parse step reports exactly once. */
export function createNofoStepRecorder(): NofoStepRecorder {
  const outcomes: NofoStepOutcome[] = [];
  return {
    ok(step) {
      outcomes.push({ step, ok: true, message: null });
    },
    fail(step, cause) {
      outcomes.push({ step, ok: false, message: describeCause(cause) });
    },
    list() {
      return [...outcomes];
    },
  };
}

/**
 * The failed steps the verdict window should name. Eligibility is excluded
 * because the verdict panel already narrates a failed eligibility run in its own
 * headline; repeating it in the unfinished list would say the same thing twice.
 */
export function unfinishedNofoSteps(
  outcomes: NofoStepOutcome[] | null | undefined,
): NofoStepOutcome[] {
  return (outcomes ?? []).filter((outcome) => !outcome.ok && outcome.step !== 'eligibility');
}

/** True when the scaffold step failed: the workspace has no deliverables yet. */
export function nofoScaffoldFailed(outcomes: NofoStepOutcome[] | null | undefined): boolean {
  return (outcomes ?? []).some((outcome) => outcome.step === 'scaffold' && !outcome.ok);
}
