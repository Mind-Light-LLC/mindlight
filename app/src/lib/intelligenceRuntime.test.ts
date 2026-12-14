import { describe, expect, it } from 'vitest';
import {
  buildMemoryBundle,
  buildReasoningSummary,
  buildOrgMemoryEntries,
  buildOperationalOrgSnapshot,
  buildOrgInsights,
  resolveCapabilityRoute,
} from './intelligenceRuntime';

describe('intelligenceRuntime', () => {
  it('builds operational org snapshot from canvas nodes', () => {
    const snapshot = buildOperationalOrgSnapshot({
      nonprofitId: 'np-1',
      team: [
        {
          id: 'team-1',
          profile_id: 'profile-1',
          role: 'executive_director',
          profiles: { full_name: 'Brandy Muniz' },
        },
      ],
      nodes: [
        {
          id: 'node-1',
          memberId: 'team-1',
          title: 'Executive Director',
          functionKey: 'leadership',
          capabilityKeys: ['org.strategy'],
        },
      ],
      connections: [],
    });

    expect(snapshot.positions[0].id).toBe('np-1:node-1');
    expect(snapshot.assignments[0].team_member_id).toBe('team-1');
    expect(snapshot.capabilityRoutes[0].capability_key).toBe('org.strategy');
  });

  it('derives org insights from positions and routes', () => {
    const insights = buildOrgInsights({
      positions: [
        {
          id: 'np-1:node-1',
          title: 'Executive Director',
          seat_status: 'filled',
          capability_keys: ['org.strategy'],
          backup_position_id: null,
        },
      ],
      assignments: [{ position_id: 'np-1:node-1', status: 'active' }],
      capabilityRoutes: [{ owner_position_id: 'np-1:node-1', status: 'active' }],
      reportingLines: [],
    });

    expect(insights.singlePointsOfFailure).toHaveLength(1);
    expect(insights.missingBackups).toHaveLength(1);
  });

  it('resolves approval routes against positions and assignments', () => {
    const route = resolveCapabilityRoute({
      capabilityKey: 'grants.submission',
      capabilityRoutes: [
        {
          capability_key: 'grants.submission',
          owner_position_id: 'np-1:owner',
          approver_position_id: 'np-1:approver',
          escalation_position_id: null,
          status: 'active',
        },
      ],
      positions: [
        { id: 'np-1:owner', title: 'Grant Manager' },
        { id: 'np-1:approver', title: 'Executive Director' },
      ],
      assignments: [{ position_id: 'np-1:approver', profile_id: 'profile-2', status: 'active' }],
    });

    expect(route.owner.position.title).toBe('Grant Manager');
    expect(route.approver.assignment.profile_id).toBe('profile-2');
  });

  it('builds memory bundles in retrieval order', () => {
    const bundle = buildMemoryBundle({
      assistantKey: 'team',
      entries: [
        {
          id: '1',
          memory_type: 'episodic',
          status: 'approved',
          assistant_key: 'team',
          content: 'old',
        },
        {
          id: '2',
          memory_type: 'procedural',
          status: 'approved',
          assistant_key: null,
          content: 'rule',
        },
        {
          id: '3',
          memory_type: 'working',
          status: 'active',
          assistant_key: 'team',
          content: 'task',
        },
      ],
    });

    expect(bundle.entries.map((entry) => entry.id)).toEqual(['2', '3', '1']);
    expect(bundle.trace[0].memoryType).toBe('procedural');
  });

  it('excludes expired short-term memory from retrieval bundles', () => {
    const bundle = buildMemoryBundle({
      assistantKey: 'team',
      entries: [
        {
          id: 'expired',
          memory_type: 'short_term',
          status: 'active',
          assistant_key: 'team',
          content: 'stale',
          expires_at: '2020-03-01T00:00:00.000Z',
        },
        {
          id: 'fresh',
          memory_type: 'short_term',
          status: 'active',
          assistant_key: 'team',
          content: 'fresh',
          expires_at: '2099-04-01T00:00:00.000Z',
        },
      ],
    });

    expect(bundle.entries.map((entry) => entry.id)).toEqual(['fresh']);
  });

  it('builds org-derived memory entries from the operational graph', () => {
    const entries = buildOrgMemoryEntries({
      nonprofitId: 'np-1',
      positions: [
        {
          id: 'np-1:node-1',
          title: 'Executive Director',
          seat_status: 'filled',
          capability_keys: ['org.strategy'],
          backup_position_id: null,
        },
      ],
      assignments: [{ position_id: 'np-1:node-1', profile_id: 'profile-1', status: 'active' }],
      capabilityRoutes: [
        {
          capability_key: 'org.strategy',
          owner_position_id: 'np-1:node-1',
          status: 'active',
        },
      ],
      reportingLines: [],
    });

    expect(entries).toHaveLength(3);
    expect(entries[0].memory_type).toBe('org');
    expect(entries[0].content).toContain('org.strategy');
    expect(entries[1].content).toContain('missing backups');
  });

  it('builds structured reasoning sections for workflow responses', () => {
    const summary = buildReasoningSummary({
      assistantKey: 'events',
      capabilityKey: 'events.execution',
      memoryBundle: {
        entries: [
          { memory_type: 'org', structured_payload: { kind: 'org' } },
          { structured_payload: { kind: 'user_profile' } },
        ],
      },
      approvalRoute: {
        approver: {
          position: { title: 'Executive Director' },
        },
      },
      workflowTrace: [
        { stage: 'deterministic_calculations', detail: 'Computed 3 verified metrics.' },
      ],
      calculationResults: [
        {
          verified: true,
          label: 'Ticket revenue',
          value: 2400,
          unit: 'usd',
        },
      ],
      memoryPromotions: [{ content: 'Initiative underway: planning a spring gala.' }],
      missingData: [{ message: 'Event ROI needs cost data before I can calculate it.' }],
      draftAction: { title: 'events draft' },
    });

    expect(summary.title).toBe('How I worked through this');
    expect(summary.sections).toHaveLength(5);
    expect(summary.sections[1].items[0]).toContain('Ticket revenue');
    expect(summary.sections[2].items[0]).toContain('Initiative underway');
    expect(summary.sections[4].items[0]).toContain('cost data');
  });
});
