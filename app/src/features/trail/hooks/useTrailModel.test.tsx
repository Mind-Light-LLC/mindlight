import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { DonationsSummary, StructuredGrant, StructuredProgram } from '@api';
import { useTrailModel, type TrailModel, type TrailReader } from './useTrailModel';
import { buildLineage, buildTrailGraph, lineageNodeIds } from '../utils/trailGraph';
import type { TrailFilters } from '../types';

/**
 * The Trail hook is verified two ways under the node environment (jsdom is
 * blocked by the symlinked node_modules in this worktree, see tests.md):
 *  1. Its synchronous contract (loading, reduced-motion gating, setter presence)
 *     by capturing the hook return via a server render.
 *  2. Its data-dependent behavior (filtering, selection, lineage, empty/error
 *     shaping) by exercising the pure collaborators the hook delegates to.
 */

const NO_FILTERS: TrailFilters = { lane: null, programId: null, fromDate: null, toDate: null };

const program: StructuredProgram = {
  id: 'p1',
  nonprofitId: 'org',
  name: 'Tutoring',
  status: 'active',
  budget: 12000,
  focusArea: 'Education',
  startDate: '2024-01-15',
  beneficiariesServed: 40,
};
const grant: StructuredGrant = {
  id: 'g1',
  nonprofitId: 'org',
  title: 'Capacity',
  grantName: 'Capacity',
  funderName: 'Acme',
  status: 'submitted',
  amountRequested: 50000,
  deadline: '2024-03-01',
  focusArea: 'Education',
};
const donationsSummary: DonationsSummary = {
  totalCount: 2,
  completedCount: 2,
  completedSum: 600,
  last90dCount: 0,
  last90dSum: 0,
  mixedCurrency: false,
  currencies: ['USD'],
  byProgram: [{ programId: 'p1', completedCount: 2, completedSum: 600 }],
};

const emptyReader: TrailReader = {
  queryPrograms: async () => ({ data: [], error: null }),
  queryWorkspaceGrants: async () => ({ data: [], error: null }),
  queryDonationsSummary: async () => ({ data: null, error: null }),
};

const errorReader: TrailReader = {
  queryPrograms: async () => ({ data: null, error: new Error('rls denied') }),
  queryWorkspaceGrants: async () => ({ data: [], error: null }),
  queryDonationsSummary: async () => ({ data: null, error: null }),
};

/** Capture the hook return value during a node-safe server render. */
function capture(options: Parameters<typeof useTrailModel>[1]): TrailModel {
  let captured: TrailModel | null = null;
  function Probe() {
    captured = useTrailModel('org', options);
    return null;
  }
  renderToStaticMarkup(<Probe />);
  if (!captured) throw new Error('hook did not run');
  return captured;
}

describe('useTrailModel synchronous contract', () => {
  it('starts in a loading state with the interaction setters present', () => {
    const model = capture({ reader: emptyReader });
    expect(model.loading).toBe(true);
    expect(typeof model.setLaneFilter).toBe('function');
    expect(typeof model.setProgramFilter).toBe('function');
    expect(typeof model.selectNode).toBe('function');
    expect(typeof model.toggleFollow).toBe('function');
  });

  it('gates follow animation off when reduced motion is requested', () => {
    const model = capture({ reader: emptyReader, reducedMotion: true });
    // followActive defaults false, and reduced motion forces followAnimates false.
    expect(model.followActive).toBe(false);
    expect(model.followAnimates).toBe(false);
  });

  it('exposes the three empty lanes and no selection before data resolves', () => {
    // Server render does not run effects, so this is the pre-load synchronous
    // contract: the graph is always built (three empty lanes) and nothing is
    // selected yet. The error -> empty-graph substitution is an effect-time path.
    const model = capture({ reader: errorReader });
    expect(model.selectedNodeId).toBeNull();
    expect(model.selectedLineage).toBeNull();
    expect(model.graph.lanes.map((lane) => lane.id)).toEqual([
      'development',
      'finances',
      'programs',
    ]);
    expect(model.graph.lanes.every((lane) => lane.nodes.length === 0)).toBe(true);
  });
});

describe('useTrailModel delegated data behavior (pure collaborators)', () => {
  it('shapes lanes and the single real thread from the aggregates', () => {
    const graph = buildTrailGraph({
      programs: [program],
      grants: [grant],
      donations: donationsSummary,
      filters: NO_FILTERS,
    });
    expect(graph.lanes.map((l) => l.id)).toEqual(['development', 'finances', 'programs']);
    expect(graph.threads).toHaveLength(1);
  });

  it('detects an empty record (the hook isEmpty rule)', () => {
    const graph = buildTrailGraph({
      programs: [],
      grants: [],
      donations: null,
      filters: NO_FILTERS,
    });
    const isEmpty = graph.lanes.every((lane) => lane.totalAvailable === 0);
    expect(isEmpty).toBe(true);
  });

  it('lifts a lineage for a selected node (hover/selection precedence rule)', () => {
    const graph = buildTrailGraph({
      programs: [program],
      grants: [],
      donations: donationsSummary,
      filters: NO_FILTERS,
    });
    const lifted = lineageNodeIds(graph, 'program:p1');
    expect(lifted.has('money_in:p1')).toBe(true);
    const lineage = buildLineage(graph, 'program:p1');
    expect(lineage?.upstream.map((n) => n.id)).toContain('money_in:p1');
  });

  it('applies the lane filter the setter would set', () => {
    const graph = buildTrailGraph({
      programs: [program],
      grants: [grant],
      donations: donationsSummary,
      filters: { ...NO_FILTERS, lane: 'finances' },
    });
    expect(graph.lanes.find((l) => l.id === 'finances')?.nodes).toHaveLength(1);
    expect(graph.lanes.find((l) => l.id === 'development')?.nodes).toHaveLength(0);
  });
});
