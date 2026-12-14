import { describe, expect, it } from 'vitest';
import { executeTaskActions } from './executeTaskActions';

describe('executeTaskActions', () => {
  it('dryRun builds receipt and marks auto-safe navigate', () => {
    const receipt = executeTaskActions(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'Go',
          actionKind: 'navigate',
          target: 'programs',
          args: {},
          risk: 'read_only',
        },
      ],
      { dryRun: true },
    );
    expect(receipt.v).toBe(1);
    expect(receipt.steps[0]?.wouldExecute).toBe(true);
  });

  it('dryRun marks assistant_action as non-auto-safe', () => {
    const receipt = executeTaskActions(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'Create',
          actionKind: 'assistant_action',
          target: 'program-create',
          args: {},
          /** Model must declare writes accurately */
          risk: 'commits_on_approve',
        },
      ],
      { dryRun: true },
    );
    expect(receipt.steps[0]?.wouldExecute).toBe(false);
  });

  it('throws on live execution', () => {
    expect(() =>
      executeTaskActions(
        [
          {
            taskActionVersion: 1,
            stepIndex: 0,
            intent: 'Go',
            actionKind: 'navigate',
            target: 'programs',
            args: {},
            risk: 'read_only',
          },
        ],
        { dryRun: false },
      ),
    ).toThrow(/dryRun: true/);
  });
});
