import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearCreateAccountResumeState,
  readCreateAccountResumeState,
  writeCreateAccountResumeState,
} from './createAccountResumeState';

const state = {
  email: 'operator@example.org',
  fullName: 'Alex Morgan',
  positionTitle: 'Executive Director',
  createdAt: '2026-09-06T20:00:00.000Z',
  organizationName: 'Example Foundation',
  entryMode: 'ein_not_listed' as const,
  ein: '12-3456789',
  country: 'US',
  stage: 'provisioning' as const,
};

describe('createAccountResumeState', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useRealTimers();
  });

  it('round-trips non-secret recovery state for a browser refresh', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-06T20:05:00.000Z'));
    writeCreateAccountResumeState(state);
    expect(readCreateAccountResumeState()).toEqual(state);
  });

  it('keeps recovery state for 30 days and expires it afterward', () => {
    vi.useFakeTimers();
    writeCreateAccountResumeState(state);
    vi.setSystemTime(new Date('2026-10-07T20:00:00.000Z'));
    expect(readCreateAccountResumeState()).toBeNull();
  });

  it('clears state after the workspace handoff', () => {
    writeCreateAccountResumeState(state);
    clearCreateAccountResumeState();
    expect(readCreateAccountResumeState()).toBeNull();
  });
});
