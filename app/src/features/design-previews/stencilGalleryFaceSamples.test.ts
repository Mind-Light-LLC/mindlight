import { describe, expect, it } from 'vitest';
import type { ChecklistState, StencilKind } from '@features/widgets';
import {
  CHECKLIST_SAMPLE,
  FIGURE_SAMPLE,
  GOAL_SAMPLE,
  PIPELINE_SAMPLE,
  SETUP_SAMPLE,
} from './stencilGalleryFaceSamples';
import type { StencilSample } from './stencilGalleryFaceSamples';

function assertSampleMeta<K extends StencilKind>(sample: StencilSample<K>): void {
  expect(sample.title.length).toBeGreaterThan(0);
  expect(sample.purpose.length).toBeGreaterThan(0);
  expect(sample.page.length).toBeGreaterThan(0);
  expect(sample.icon).toBeTruthy();
}

describe('stencilGalleryFaceSamples', () => {
  it('provides complete gallery metadata on all five face samples', () => {
    assertSampleMeta(FIGURE_SAMPLE);
    assertSampleMeta(GOAL_SAMPLE);
    assertSampleMeta(SETUP_SAMPLE);
    assertSampleMeta(CHECKLIST_SAMPLE);
    assertSampleMeta(PIPELINE_SAMPLE);
  });

  it('defines FIGURE_SAMPLE ready and zero states', () => {
    expect(FIGURE_SAMPLE.ready.value.zero).toBeFalsy();
    expect(FIGURE_SAMPLE.ready.status?.tone).toBe('ok');
    expect(FIGURE_SAMPLE.ready.line.length).toBeGreaterThan(0);
    expect(FIGURE_SAMPLE.ready.action?.label.length).toBeGreaterThan(0);

    expect(FIGURE_SAMPLE.zero.value).toEqual({ display: '$0', zero: true });
    expect(FIGURE_SAMPLE.zero.status?.tone).toBe('quiet');
    expect(FIGURE_SAMPLE.zero.line.length).toBeGreaterThan(0);
  });

  it('defines GOAL_SAMPLE ready progress and zero state without action', () => {
    expect(GOAL_SAMPLE.ready.pct).toBeGreaterThan(0);
    expect(GOAL_SAMPLE.ready.pct).toBeLessThanOrEqual(100);
    expect(GOAL_SAMPLE.ready.value.zero).toBeFalsy();
    expect(GOAL_SAMPLE.ready.target.length).toBeGreaterThan(0);
    expect(GOAL_SAMPLE.ready.line?.length ?? 0).toBeGreaterThan(0);
    expect(GOAL_SAMPLE.ready.action?.label.length).toBeGreaterThan(0);

    expect(GOAL_SAMPLE.zero.pct).toBe(0);
    expect(GOAL_SAMPLE.zero.value).toEqual({ display: '$0', zero: true });
    expect(GOAL_SAMPLE.zero.action).toBeUndefined();
  });

  it('defines SETUP_SAMPLE steps in ready, omits steps in zero, and exposes safe noop handlers', () => {
    const steps = SETUP_SAMPLE.ready.steps ?? [];
    expect(steps).toHaveLength(3);
    expect(steps.some((step) => step.done)).toBe(true);
    expect(steps.some((step) => !step.done)).toBe(true);
    expect(SETUP_SAMPLE.zero.steps).toBeUndefined();

    expect(() => SETUP_SAMPLE.ready.start.run()).not.toThrow();
    expect(SETUP_SAMPLE.ready.start.run()).toBeUndefined();
    expect(() => SETUP_SAMPLE.zero.start.run()).not.toThrow();
    expect(SETUP_SAMPLE.zero.start.run()).toBeUndefined();
  });

  it('defines CHECKLIST_SAMPLE with all four ChecklistState values and matching counts', () => {
    const { ready, zero } = CHECKLIST_SAMPLE;
    expect(ready.items).toHaveLength(ready.total);
    expect(ready.items.filter((item) => item.state === 'done')).toHaveLength(ready.done);
    expect(new Set(ready.items.map((item) => item.id)).size).toBe(ready.items.length);

    const states = new Set<ChecklistState>(ready.items.map((item) => item.state));
    expect(states).toEqual(new Set<ChecklistState>(['done', 'blocked', 'due', 'todo']));

    const blocked = ready.items.find((item) => item.state === 'blocked');
    const due = ready.items.find((item) => item.state === 'due');
    expect(blocked?.detail?.length ?? 0).toBeGreaterThan(0);
    expect(due?.due?.length ?? 0).toBeGreaterThan(0);
    expect(ready.zeroLine.length).toBeGreaterThan(0);
    expect(ready.action?.label.length).toBeGreaterThan(0);

    expect(zero.done).toBe(0);
    expect(zero.total).toBe(0);
    expect(zero.items).toEqual([]);
    expect(zero.zeroLine).toBe(ready.zeroLine);
    expect(zero.action).toBeUndefined();
  });

  it('defines PIPELINE_SAMPLE stages with amounts in ready and zeroed counts in zero', () => {
    const { ready, zero } = PIPELINE_SAMPLE;
    expect(ready.stages).toHaveLength(4);
    expect(new Set(ready.stages.map((s) => s.id)).size).toBe(4);
    const totalCount = ready.stages.reduce((acc, s) => acc + s.count, 0);
    expect(totalCount).toBe(18);
    expect(ready.line).toContain('18');
    for (const stage of ready.stages) {
      expect(stage.count).toBeGreaterThan(0);
      expect(stage.amount?.length ?? 0).toBeGreaterThan(0);
    }
    expect(ready.zeroLine.length).toBeGreaterThan(0);
    expect(ready.action?.label.length).toBeGreaterThan(0);

    expect(zero.stages).toHaveLength(ready.stages.length);
    expect(zero.stages.map((s) => [s.id, s.label])).toEqual(
      ready.stages.map((s) => [s.id, s.label]),
    );
    for (const stage of zero.stages) {
      expect(stage.count).toBe(0);
      expect(stage.amount).toBeUndefined();
    }
    expect(zero.zeroLine).toBe(ready.zeroLine);
  });
});
