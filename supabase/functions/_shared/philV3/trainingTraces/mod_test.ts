/**
 * Tests for Phil v1 Slice 6 training-consent trace capture.
 * Verifies default-off refusal, approved_as_is, approved_with_edit, declined
 * outcomes, and that `trainingEligible` is always `false`.
 */

import { assertEquals, assertNotEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  captureTrainingTrace,
  trainingConsentFromFlagEnabled,
  type TrainingTraceDraftInput,
} from './mod.ts';

function makeInput(overrides: Partial<TrainingTraceDraftInput> = {}): TrainingTraceDraftInput {
  return {
    nonprofitId: 'org-ca-001',
    workItemId: 'wi-101',
    capabilityKey: 'issue_donation_acknowledgment',
    originalDraft: 'Thank you for your generous gift of $500 to our food pantry.',
    finalText: 'Thank you for your generous gift of $500 to our food pantry.',
    outcome: 'approved',
    actorUserId: 'user-ed-001',
    recordedAt: '2026-10-13T20:00:00.000Z',
    consentEnabled: true,
    ...overrides,
  };
}

Deno.test('trainingTraces | consent is only the literal boolean true', () => {
  assertEquals(trainingConsentFromFlagEnabled(true), true);
  assertEquals(trainingConsentFromFlagEnabled(false), false);
  assertEquals(trainingConsentFromFlagEnabled('true'), false);
  assertEquals(trainingConsentFromFlagEnabled(undefined), false);
});

Deno.test('trainingTraces | refuses when consentEnabled is false', () => {
  const result = captureTrainingTrace(makeInput({ consentEnabled: false }));
  assertEquals(result, null);
});

Deno.test('trainingTraces | refuses when required identifiers are blank', () => {
  assertEquals(captureTrainingTrace(makeInput({ nonprofitId: '   ' })), null);
  assertEquals(captureTrainingTrace(makeInput({ workItemId: '' })), null);
  assertEquals(captureTrainingTrace(makeInput({ capabilityKey: '' })), null);
  assertEquals(captureTrainingTrace(makeInput({ actorUserId: ' ' })), null);
});

Deno.test('trainingTraces | captures approved_as_is when draft is unchanged', () => {
  const trace = captureTrainingTrace(makeInput());
  assertNotEquals(trace, null);
  if (!trace) return;
  assertEquals(trace.outcome, 'approved_as_is');
  assertEquals(trace.edited, false);
  assertEquals(trace.editDistanceChars, 0);
  assertEquals(trace.originalHash, trace.finalHash);
  assertEquals(trace.trainingEligible, false);
});

Deno.test('trainingTraces | captures approved_with_edit when draft is modified', () => {
  const trace = captureTrainingTrace(
    makeInput({
      originalDraft: 'Thank you for your gift of $500.',
      finalText: 'Thank you so much for your gift of $500 to our youth program.',
    }),
  );
  assertNotEquals(trace, null);
  if (!trace) return;
  assertEquals(trace.outcome, 'approved_with_edit');
  assertEquals(trace.edited, true);
  assertEquals(trace.editDistanceChars > 0, true);
  assertNotEquals(trace.originalHash, trace.finalHash);
  assertEquals(trace.trainingEligible, false);
});

Deno.test('trainingTraces | captures declined outcome and keeps trainingEligible false', () => {
  const trace = captureTrainingTrace(
    makeInput({
      outcome: 'declined',
      finalText: 'Thank you for your generous gift of $500 to our food pantry.',
    }),
  );
  assertNotEquals(trace, null);
  if (!trace) return;
  assertEquals(trace.outcome, 'declined');
  assertEquals(trace.edited, false);
  assertEquals(trace.trainingEligible, false);
});
