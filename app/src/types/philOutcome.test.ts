/**
 * Colocated guard test for the src outcome-contract mirror.
 *
 * A types-only module: this test is the component-test floor per
 * .agent/standards/testing.md. It asserts the request validator accepts a valid
 * input and rejects bad ones, that fully-formed event / feedback shapes satisfy
 * the contract, and that the verification-level union matches the provenance
 * mirror (so a drift between the two src modules fails here).
 */

import { describe, expect, it } from 'vitest';
import {
  type Divergence,
  type PhilActionOutcomeEvent,
  type PhilPredictionFeedback,
  type RecordOutcomeInput,
  validateRecordOutcomeInput,
} from './philOutcome';
import { buildAttribution, type VerificationLevel } from './provenance';

const validAttribution = buildAttribution({
  source: 'cross_source',
  source_ref: 'phil:action:run-1',
});

function validInput(): RecordOutcomeInput {
  return {
    nonprofit_id: 'np-1',
    work_item_id: 'wi-1',
    run_id: 'run-1',
    action_kind: 'grant_outcome',
    actual: 90,
    predicted: 100,
    verification_level: 'L2',
    source_attribution: validAttribution,
    measurement_period: '2026-Q1',
  };
}

describe('validateRecordOutcomeInput', () => {
  it('accepts a fully formed valid input', () => {
    const result = validateRecordOutcomeInput(validInput());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.nonprofit_id).toBe('np-1');
      expect(result.value.work_item_id).toBe('wi-1');
    }
  });

  it('rejects a non-object body', () => {
    expect(validateRecordOutcomeInput(null).ok).toBe(false);
    expect(validateRecordOutcomeInput('nope').ok).toBe(false);
    expect(validateRecordOutcomeInput(42).ok).toBe(false);
  });

  it('rejects a missing work_item_id (governance gate)', () => {
    const { work_item_id: _omit, ...rest } = validInput();
    const result = validateRecordOutcomeInput(rest);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('work_item_id'))).toBe(true);
    }
  });

  it('accepts the grant-native gate (grant_application_id for grant_outcome)', () => {
    const { work_item_id: _omit, ...rest } = validInput();
    expect(validateRecordOutcomeInput({ ...rest, grant_application_id: 'app-1' }).ok).toBe(true);
  });

  it('rejects both governance gates present', () => {
    expect(validateRecordOutcomeInput({ ...validInput(), grant_application_id: 'app-1' }).ok).toBe(
      false,
    );
  });

  it('rejects the grant_application_id gate for a non-grant action', () => {
    const { work_item_id: _omit, ...rest } = validInput();
    const input = { ...rest, action_kind: 'program_update', grant_application_id: 'app-1' };
    expect(validateRecordOutcomeInput(input).ok).toBe(false);
  });

  it('rejects a missing nonprofit_id', () => {
    const { nonprofit_id: _omit, ...rest } = validInput();
    expect(validateRecordOutcomeInput(rest).ok).toBe(false);
  });

  it('rejects a bad verification_level', () => {
    const result = validateRecordOutcomeInput({ ...validInput(), verification_level: 'L9' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('verification_level'))).toBe(true);
    }
  });

  it('rejects a missing source_attribution', () => {
    const { source_attribution: _omit, ...rest } = validInput();
    expect(validateRecordOutcomeInput(rest).ok).toBe(false);
  });

  it('accepts an absent optional run_id / measurement_period', () => {
    const input = validInput();
    delete (input as Partial<RecordOutcomeInput>).run_id;
    delete (input as Partial<RecordOutcomeInput>).measurement_period;
    expect(validateRecordOutcomeInput(input).ok).toBe(true);
  });

  it('rejects a non-string run_id when present', () => {
    expect(validateRecordOutcomeInput({ ...validInput(), run_id: 123 }).ok).toBe(false);
  });

  it('accepts the grant-native gate for a grant_outcome (grant_application_id, no work_item_id)', () => {
    const { work_item_id: _omit, ...rest } = validInput();
    const result = validateRecordOutcomeInput({
      ...rest,
      action_kind: 'grant_outcome',
      grant_application_id: 'app-1',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.grant_application_id).toBe('app-1');
      expect(result.value.work_item_id).toBeUndefined();
    }
  });

  it('rejects both gates present (work_item_id AND grant_application_id)', () => {
    const result = validateRecordOutcomeInput({
      ...validInput(),
      action_kind: 'grant_outcome',
      grant_application_id: 'app-1',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('never both'))).toBe(true);
    }
  });

  it('rejects grant_application_id for a non-grant action_kind', () => {
    const { work_item_id: _omit, ...rest } = validInput();
    const result = validateRecordOutcomeInput({
      ...rest,
      action_kind: 'budget_actual',
      grant_application_id: 'app-1',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('grant_application_id'))).toBe(true);
    }
  });

  it('rejects neither gate (no work_item_id and no grant_application_id)', () => {
    const { work_item_id: _omit, ...rest } = validInput();
    const result = validateRecordOutcomeInput(rest);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('governance gate is required'))).toBe(true);
    }
  });
});

describe('contract shapes', () => {
  it('a fully formed outcome event satisfies the type', () => {
    const event: PhilActionOutcomeEvent = {
      id: 'o-1',
      nonprofit_id: 'np-1',
      run_id: 'run-1',
      work_item_id: 'wi-1',
      action_kind: 'grant_outcome',
      predicted: 100,
      actual: 90,
      verification_level: 'L2',
      source_attribution: validAttribution,
      measurement_period: '2026-Q1',
      recorded_at: '2026-05-31T00:00:00Z',
      recorded_by: 'system',
    };
    expect(event.verification_level).toBe('L2');
    expect(event.recorded_by).toBe('system');
  });

  it('a fully formed feedback row satisfies the type', () => {
    const divergence: Divergence = {
      kind: 'count',
      magnitude: 10,
      signed_error: -10,
      normalized_error: -0.1,
    };
    const feedback: PhilPredictionFeedback = {
      id: 'f-1',
      outcome_id: 'o-1',
      nonprofit_id: 'np-1',
      run_id: 'run-1',
      predicted_value: 100,
      actual_value: 90,
      divergence,
      verification_level: 'L2',
      learning_weight: 0.6,
      created_at: '2026-05-31T00:00:00Z',
    };
    expect(feedback.divergence.kind).toBe('count');
    expect(feedback.learning_weight).toBe(0.6);
  });
});

describe('verification level union matches the provenance mirror', () => {
  it('every provenance level is a valid outcome verification_level', () => {
    const levels: VerificationLevel[] = ['L0', 'L1', 'L2', 'L3', 'L4'];
    for (const level of levels) {
      const result = validateRecordOutcomeInput({ ...validInput(), verification_level: level });
      expect(result.ok).toBe(true);
    }
  });
});
