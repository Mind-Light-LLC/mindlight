import { describe, expect, it } from 'vitest';
import { validateTaskActionBatch } from './validateTaskActionBatch';

const baseNavigate = {
  taskActionVersion: 1,
  intent: 'Go',
  actionKind: 'navigate',
  target: 'programs',
  args: {},
  risk: 'read_only',
} as const;

describe('validateTaskActionBatch', () => {
  it('accepts contiguous steps 0..n-1 in any array order', () => {
    const out = validateTaskActionBatch([
      { ...baseNavigate, stepIndex: 1, target: 'grants' },
      { ...baseNavigate, stepIndex: 0 },
    ]);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.actions.map((a) => a.stepIndex)).toEqual([0, 1]);
      expect(out.actions[1].target).toBe('grants');
    }
  });

  it('rejects duplicate stepIndex', () => {
    const out = validateTaskActionBatch([
      { ...baseNavigate, stepIndex: 0 },
      { ...baseNavigate, stepIndex: 0, target: 'grants' },
    ]);
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.errors.some((e) => e.includes('duplicate'))).toBe(true);
    }
  });

  it('rejects non-contiguous step indices', () => {
    const out = validateTaskActionBatch([
      { ...baseNavigate, stepIndex: 0 },
      { ...baseNavigate, stepIndex: 2, target: 'grants' },
    ]);
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.errors.some((e) => e.includes('contiguous'))).toBe(true);
    }
  });

  it('rejects empty batch', () => {
    expect(validateTaskActionBatch([]).ok).toBe(false);
  });
});
