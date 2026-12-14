import { describe, expect, it } from 'vitest';
import {
  buildPhilThinkingStepsFromAssistantRunRow,
  philAssistantRunProgressFingerprint,
} from './philAssistantRunProgressShape';

describe('philAssistantRunProgressShape', () => {
  it('builds done + active steps from metadata', () => {
    const steps = buildPhilThinkingStepsFromAssistantRunRow({
      run_status: 'running',
      metadata: {
        currentPhase: 'plan',
        phaseLog: ['Routed request', 'Loaded partners'],
        updatedAt: '2026-01-01T00:00:00Z',
      },
    });
    expect(steps).toEqual([
      { key: 'log-0', label: 'Routed request', status: 'done' },
      { key: 'log-1', label: 'Loaded partners', status: 'done' },
      { key: 'current', label: 'Planning the response', status: 'active' },
    ]);
  });

  it('returns null for terminal runs', () => {
    expect(
      buildPhilThinkingStepsFromAssistantRunRow({ run_status: 'completed', metadata: {} }),
    ).toBeNull();
  });

  it('fingerprints change when phase or log grows', () => {
    const a = philAssistantRunProgressFingerprint({
      run_status: 'running',
      metadata: { currentPhase: 'routing', phaseLog: [], updatedAt: 't1' },
    });
    const b = philAssistantRunProgressFingerprint({
      run_status: 'running',
      metadata: { currentPhase: 'understand', phaseLog: [], updatedAt: 't2' },
    });
    expect(a).not.toBe(b);
  });

  it('fingerprints change when liveActivity updates', () => {
    const base = {
      run_status: 'running',
      metadata: {
        currentPhase: 'materialize',
        phaseLog: [],
        updatedAt: 't1',
      },
    };
    const a = philAssistantRunProgressFingerprint(base as Record<string, unknown>);
    const b = philAssistantRunProgressFingerprint({
      ...base,
      metadata: {
        ...base.metadata,
        liveActivity: { line: 'Partner API: Candid…', at: 't2' },
      },
    } as Record<string, unknown>);
    expect(a).not.toBe(b);
  });
});
