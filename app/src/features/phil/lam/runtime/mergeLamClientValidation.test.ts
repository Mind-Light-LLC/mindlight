import { afterEach, describe, expect, it, vi } from 'vitest';
import { mergeLamClientValidation } from './mergeLamClientValidation';

const validStep = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Open programs',
  actionKind: 'navigate',
  target: 'programs',
  args: {},
  risk: 'read_only',
};

describe('mergeLamClientValidation', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is a no-op when VITE_PHIL_LAM_VALIDATE is not 1', () => {
    vi.stubEnv('VITE_PHIL_LAM_VALIDATE', '0');
    const envelope = {
      artifacts: { taskActions: [validStep] },
      runtime: { a: 1 },
    };
    const out = mergeLamClientValidation(envelope);
    expect(out).toBe(envelope);
    expect((out.runtime as Record<string, unknown>)?.lamClientValidation).toBeUndefined();
  });

  it('does not attach client LAM telemetry when taskActions is null', () => {
    vi.stubEnv('VITE_PHIL_LAM_VALIDATE', '1');
    const envelope = {
      artifacts: { taskActions: null },
      runtime: { existing: true },
    };
    const out = mergeLamClientValidation(envelope);
    const rt = out.runtime as Record<string, unknown>;
    expect(rt.existing).toBe(true);
    expect(rt.lamClientValidation).toBeUndefined();
  });

  it('validates batch and replaces taskActions with typed actions when ok', () => {
    vi.stubEnv('VITE_PHIL_LAM_VALIDATE', '1');
    const envelope = {
      artifacts: { taskActions: [validStep] },
      runtime: null,
    };
    const out = mergeLamClientValidation(envelope);
    expect((out.runtime as Record<string, unknown>).lamClientValidation).toMatchObject({
      outcome: 'ok',
      stepCount: 1,
    });
    expect(Array.isArray(out.artifacts.taskActions)).toBe(true);
  });

  it('strips invalid batch when strict mode', () => {
    vi.stubEnv('VITE_PHIL_LAM_VALIDATE', '1');
    vi.stubEnv('VITE_PHIL_LAM_STRICT', '1');
    const envelope = {
      artifacts: { taskActions: [{ ...validStep, target: 'invalid-mode-xyz' }] },
      runtime: null,
    };
    const out = mergeLamClientValidation(envelope);
    expect(out.artifacts.taskActions).toBeNull();
    expect((out.runtime as Record<string, unknown>).lamClientValidation).toMatchObject({
      outcome: 'invalid',
      strict: true,
    });
  });
});
