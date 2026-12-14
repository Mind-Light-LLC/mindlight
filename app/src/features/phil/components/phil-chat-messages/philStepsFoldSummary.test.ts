import { describe, expect, it } from 'vitest';
import {
  formatStepSeconds,
  philStepDetailText,
  philStepsFoldFooter,
  philStepsFoldFooterFromFacts,
  philStepsFoldLabel,
  philStepsRecordsFact,
} from './philStepsFoldSummary';

const quiet = { hasStagedCommit: false, hasOtherWriteChannel: false, ranActionStep: false };

describe('formatStepSeconds', () => {
  it('reads as seconds, one decimal under ten', () => {
    expect(formatStepSeconds(600)).toBe('0.6s');
    expect(formatStepSeconds(3140)).toBe('3.1s');
    expect(formatStepSeconds(12_400)).toBe('12s');
    expect(formatStepSeconds(20)).toBe('0.1s');
  });

  it('is null for a missing or non-positive duration, never "0.0s"', () => {
    expect(formatStepSeconds(undefined)).toBeNull();
    expect(formatStepSeconds(0)).toBeNull();
    expect(formatStepSeconds(Number.NaN)).toBeNull();
  });
});

describe('philStepDetailText', () => {
  it('joins the surface and the time with a middle dot once done', () => {
    expect(philStepDetailText({ surface: 'Donors', durationMs: 600, status: 'done' })).toBe(
      'Donors · 0.6s',
    );
    expect(philStepDetailText({ surface: 'Donors', durationMs: 600, status: 'running' })).toBe(
      'Donors',
    );
    expect(philStepDetailText({ durationMs: 1800, status: 'done' })).toBe('1.8s');
    expect(philStepDetailText({ status: 'done' })).toBeNull();
  });
});

describe('philStepsFoldLabel', () => {
  it('counts the steps and sums the measured time', () => {
    expect(
      philStepsFoldLabel([{ durationMs: 400 }, {}, { durationMs: 3100 }, { durationMs: 1800 }]),
    ).toBe('Phil worked through 4 steps · 5.3s');
  });

  it('leaves the time off when no step was measured, and says "step" for one', () => {
    expect(philStepsFoldLabel([{}])).toBe('Phil worked through 1 step');
  });
});

describe('the fold footer', () => {
  it('states sources and an untouched record only when the envelope proves both', () => {
    expect(philStepsFoldFooter(4, 'none')).toBe('4 sources · Nothing changed in your records');
    expect(philStepsFoldFooter(1, 'staged')).toBe(
      '1 source · A change is waiting for your approval',
    );
  });

  it('leaves out a part whose fact is unknown, and is null when nothing is known', () => {
    expect(philStepsFoldFooter(3, 'unknown')).toBe('3 sources');
    expect(philStepsFoldFooter(0, 'unknown')).toBeNull();
    expect(philStepsFoldFooter(0, 'none')).toBe('Nothing changed in your records');
  });

  it('never claims nothing changed when any write channel or action step ran', () => {
    expect(philStepsRecordsFact(quiet)).toBe('none');
    expect(philStepsRecordsFact({ ...quiet, hasStagedCommit: true })).toBe('staged');
    expect(philStepsRecordsFact({ ...quiet, hasOtherWriteChannel: true })).toBe('unknown');
    expect(philStepsRecordsFact({ ...quiet, ranActionStep: true })).toBe('unknown');
  });

  it('counts each cited source once', () => {
    expect(
      philStepsFoldFooterFromFacts({ ...quiet, citationKeys: ['a', 'b', 'a', 'c', 'b'] }),
    ).toBe('3 sources · Nothing changed in your records');
  });
});
