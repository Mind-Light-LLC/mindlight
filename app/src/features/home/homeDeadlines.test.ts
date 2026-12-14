import { describe, expect, it } from 'vitest';
import { deriveHomeDeadlines } from './homeDeadlines';
import type { TrailGraph, TrailNodeModel, TrailLaneId } from '@features/trail';

/**
 * deriveHomeDeadlines pulls upcoming deadlines from the already-loaded Trail
 * graph (no fetch). Today a grant node's `anchorDate` is its deadline; start
 * dates (programs, money-in) are not deadlines and are not surfaced.
 */

function node(
  partial: Partial<TrailNodeModel> & { id: string; kind: TrailNodeModel['kind'] },
): TrailNodeModel {
  return {
    sourceId: partial.id,
    lane: 'development',
    title: 'Node',
    status: null,
    figureLabel: null,
    approximate: false,
    anchorDate: null,
    axisFraction: null,
    unlinked: false,
    ...partial,
  };
}

function graphWith(lane: TrailLaneId, nodes: TrailNodeModel[]): TrailGraph {
  return {
    lanes: [{ id: lane, label: lane, accentColor: '#000', nodes, totalAvailable: nodes.length }],
    threads: [],
    axisStart: null,
    axisEnd: null,
    mixedCurrency: false,
  };
}

const NOW = new Date('2026-06-16T12:00:00Z');

describe('deriveHomeDeadlines', () => {
  it('surfaces an upcoming grant deadline from the graph', () => {
    const graph = graphWith('development', [
      node({ id: 'grant:1', kind: 'grant', title: 'Big Funder', anchorDate: '2026-07-01' }),
    ]);
    const deadlines = deriveHomeDeadlines({ graph, now: NOW });
    expect(deadlines).toHaveLength(1);
    expect(deadlines[0]).toMatchObject({
      id: 'grant:1',
      title: 'Big Funder',
      dueAt: '2026-07-01',
      targetTab: 'grants',
    });
  });

  it('excludes past-due grant deadlines (left to the Trail, not nagged)', () => {
    const graph = graphWith('development', [
      node({ id: 'grant:1', kind: 'grant', anchorDate: '2020-01-01' }),
    ]);
    expect(deriveHomeDeadlines({ graph, now: NOW })).toHaveLength(0);
  });

  it('keeps a deadline due later today', () => {
    const graph = graphWith('development', [
      node({ id: 'grant:1', kind: 'grant', anchorDate: '2026-06-16T23:00:00Z' }),
    ]);
    expect(deriveHomeDeadlines({ graph, now: NOW })).toHaveLength(1);
  });

  it('ignores program and money-in nodes (start dates are not deadlines)', () => {
    const graph: TrailGraph = {
      lanes: [
        {
          id: 'programs',
          label: 'Programs',
          accentColor: '#000',
          nodes: [
            node({ id: 'program:1', kind: 'program', lane: 'programs', anchorDate: '2999-01-01' }),
          ],
          totalAvailable: 1,
        },
        {
          id: 'finances',
          label: 'Finances',
          accentColor: '#000',
          nodes: [
            node({
              id: 'money_in:1',
              kind: 'money_in',
              lane: 'finances',
              anchorDate: '2999-01-01',
            }),
          ],
          totalAvailable: 1,
        },
      ],
      threads: [],
      axisStart: null,
      axisEnd: null,
      mixedCurrency: false,
    };
    expect(deriveHomeDeadlines({ graph, now: NOW })).toHaveLength(0);
  });

  it('skips grant nodes with no usable date', () => {
    const graph = graphWith('development', [
      node({ id: 'grant:1', kind: 'grant', anchorDate: null }),
    ]);
    expect(deriveHomeDeadlines({ graph, now: NOW })).toHaveLength(0);
  });

  it('empty graph yields no deadlines', () => {
    expect(deriveHomeDeadlines({ graph: graphWith('development', []), now: NOW })).toEqual([]);
  });
});
