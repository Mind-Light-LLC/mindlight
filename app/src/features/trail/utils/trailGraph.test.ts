import { describe, expect, it } from 'vitest';
import type { DonationsSummary, StructuredGrant, StructuredProgram } from '@api';
import { axisSpanDays, buildLineage, buildTrailGraph, lineageNodeIds } from './trailGraph';
import type { TrailFilters } from '../types';

const NO_FILTERS: TrailFilters = { lane: null, programId: null, fromDate: null, toDate: null };

const program = (over: Partial<StructuredProgram> = {}): StructuredProgram => ({
  id: 'p1',
  nonprofitId: 'org',
  name: 'Tutoring',
  status: 'active',
  budget: 12000,
  focusArea: 'Education',
  startDate: '2024-01-15',
  beneficiariesServed: 40,
  ...over,
});

const grant = (over: Partial<StructuredGrant> = {}): StructuredGrant => ({
  id: 'g1',
  nonprofitId: 'org',
  title: 'Capacity grant',
  grantName: 'Capacity',
  funderName: 'Acme Foundation',
  status: 'submitted',
  amountRequested: 50000,
  deadline: '2024-03-01',
  focusArea: 'Education',
  ...over,
});

const donations = (over: Partial<DonationsSummary> = {}): DonationsSummary => ({
  totalCount: 3,
  completedCount: 3,
  completedSum: 900,
  last90dCount: 1,
  last90dSum: 300,
  mixedCurrency: false,
  currencies: ['USD'],
  byProgram: [{ programId: 'p1', completedCount: 3, completedSum: 900 }],
  ...over,
});

describe('buildTrailGraph', () => {
  it('places programs, grants, and money-in into their lanes', () => {
    const graph = buildTrailGraph({
      programs: [program()],
      grants: [grant()],
      donations: donations(),
      filters: NO_FILTERS,
    });
    const lanes = Object.fromEntries(graph.lanes.map((lane) => [lane.id, lane]));
    expect(lanes.programs.nodes).toHaveLength(1);
    expect(lanes.development.nodes).toHaveLength(1);
    expect(lanes.finances.nodes).toHaveLength(1);
  });

  it('draws ONLY the real money-in to program thread, none for grants', () => {
    const graph = buildTrailGraph({
      programs: [program()],
      grants: [grant()],
      donations: donations(),
      filters: NO_FILTERS,
    });
    expect(graph.threads).toHaveLength(1);
    expect(graph.threads[0].fromNodeId).toBe('money_in:p1');
    expect(graph.threads[0].toNodeId).toBe('program:p1');
  });

  it('marks grant nodes as unlinked (no fabricated linkage)', () => {
    const graph = buildTrailGraph({
      programs: [program()],
      grants: [grant()],
      donations: donations(),
      filters: NO_FILTERS,
    });
    const development = graph.lanes.find((lane) => lane.id === 'development');
    expect(development?.nodes[0].unlinked).toBe(true);
    // No thread should ever start or end on a grant node.
    expect(graph.threads.some((t) => t.fromNodeId.startsWith('grant:'))).toBe(false);
    expect(graph.threads.some((t) => t.toNodeId.startsWith('grant:'))).toBe(false);
  });

  it('caps nodes per lane and reports the pre-cap total', () => {
    const programs = Array.from({ length: 5 }, (_, i) =>
      program({ id: `p${i}`, name: `Program ${i}`, startDate: `2024-0${(i % 9) + 1}-01` }),
    );
    const graph = buildTrailGraph({
      programs,
      grants: [],
      donations: null,
      filters: NO_FILTERS,
      cap: 2,
    });
    const programsLane = graph.lanes.find((lane) => lane.id === 'programs');
    expect(programsLane?.nodes).toHaveLength(2);
    expect(programsLane?.totalAvailable).toBe(5);
  });

  it('flags approximate figures when currencies are mixed', () => {
    const graph = buildTrailGraph({
      programs: [program()],
      grants: [],
      donations: donations({ mixedCurrency: true, currencies: ['USD', 'EUR'] }),
      filters: NO_FILTERS,
    });
    expect(graph.mixedCurrency).toBe(true);
    const finances = graph.lanes.find((lane) => lane.id === 'finances');
    expect(finances?.nodes[0].approximate).toBe(true);
    expect(finances?.nodes[0].figureLabel?.startsWith('~')).toBe(true);
  });

  it('buckets undated nodes with a null axisFraction', () => {
    const graph = buildTrailGraph({
      programs: [program({ startDate: null })],
      grants: [],
      donations: null,
      filters: NO_FILTERS,
    });
    const programsLane = graph.lanes.find((lane) => lane.id === 'programs');
    expect(programsLane?.nodes[0].axisFraction).toBeNull();
  });

  it('filters by lane', () => {
    const graph = buildTrailGraph({
      programs: [program()],
      grants: [grant()],
      donations: donations(),
      filters: { ...NO_FILTERS, lane: 'programs' },
    });
    expect(graph.lanes.find((l) => l.id === 'programs')?.nodes).toHaveLength(1);
    expect(graph.lanes.find((l) => l.id === 'development')?.nodes).toHaveLength(0);
  });

  it('hides grants under a program filter (no FK linkage to imply)', () => {
    const graph = buildTrailGraph({
      programs: [program()],
      grants: [grant()],
      donations: donations(),
      filters: { ...NO_FILTERS, programId: 'p1' },
    });
    expect(graph.lanes.find((l) => l.id === 'development')?.nodes).toHaveLength(0);
    expect(graph.lanes.find((l) => l.id === 'finances')?.nodes).toHaveLength(1);
  });

  it('filters by date window, keeping undated nodes', () => {
    const graph = buildTrailGraph({
      programs: [
        program({ id: 'p1', startDate: '2024-01-15' }),
        program({ id: 'p2', startDate: null, name: 'Undated' }),
      ],
      grants: [],
      donations: null,
      filters: { ...NO_FILTERS, fromDate: '2024-06-01', toDate: null },
    });
    const programsLane = graph.lanes.find((lane) => lane.id === 'programs');
    // The Jan program is out of window; the undated one is retained.
    expect(programsLane?.nodes.map((n) => n.sourceId)).toEqual(['p2']);
  });
});

describe('lineage helpers', () => {
  it('builds upstream and downstream for a connected program node', () => {
    const graph = buildTrailGraph({
      programs: [program()],
      grants: [],
      donations: donations(),
      filters: NO_FILTERS,
    });
    const lineage = buildLineage(graph, 'program:p1');
    expect(lineage?.upstream.map((n) => n.id)).toContain('money_in:p1');
    expect(lineage?.downstream).toHaveLength(0);
  });

  it('returns the connected node ids for a lifted lineage', () => {
    const graph = buildTrailGraph({
      programs: [program()],
      grants: [],
      donations: donations(),
      filters: NO_FILTERS,
    });
    const ids = lineageNodeIds(graph, 'money_in:p1');
    expect(ids.has('money_in:p1')).toBe(true);
    expect(ids.has('program:p1')).toBe(true);
  });

  it('returns an empty lifted set for a null selection', () => {
    const graph = buildTrailGraph({
      programs: [program()],
      grants: [],
      donations: donations(),
      filters: NO_FILTERS,
    });
    expect(lineageNodeIds(graph, null).size).toBe(0);
  });

  it('computes axis span in days', () => {
    const graph = buildTrailGraph({
      programs: [
        program({ id: 'a', startDate: '2024-01-01' }),
        program({ id: 'b', startDate: '2024-01-31' }),
      ],
      grants: [],
      donations: null,
      filters: NO_FILTERS,
    });
    expect(axisSpanDays(graph)).toBe(30);
  });
});
