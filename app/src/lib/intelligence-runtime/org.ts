const DEFAULT_CAPABILITIES_BY_FUNCTION: Record<string, string[]> = {
  leadership: ['org.strategy', 'org.approvals'],
  board: ['board.governance'],
  operations: ['operations.routing', 'operations.approvals'],
  programs: ['programs.delivery', 'programs.outcomes'],
  grants: ['grants.submission', 'grants.reporting'],
  campaigns: ['campaigns.publish', 'campaigns.launch'],
  finance: ['finance.expense_approval', 'finance.reporting'],
  donors: ['donors.record', 'donors.outreach'],
  volunteers: ['volunteers.intake', 'volunteers.approvals'],
  communications: ['communications.publish'],
  data: ['data.integrity', 'data.exports'],
  people: ['team.members.manage'],
  technology: ['technology.systems'],
};

export const buildPositionId = (nonprofitId: string, nodeId: string) => `${nonprofitId}:${nodeId}`;

export const normalizeCapabilityKeys = (
  rawKeys: string[] | string | null | undefined,
  functionKey?: string | null,
) => {
  const source = Array.isArray(rawKeys)
    ? rawKeys
    : typeof rawKeys === 'string'
      ? rawKeys
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

  if (source.length > 0) {
    return [...new Set(source.map((item) => item.trim()).filter(Boolean))];
  }

  return DEFAULT_CAPABILITIES_BY_FUNCTION[functionKey || ''] || [];
};

export const buildOperationalOrgSnapshot = ({
  nonprofitId,
  nodes = [],
  connections = [],
  team = [],
}: {
  nonprofitId: string;
  nodes?: any[];
  connections?: any[];
  team?: any[];
}) => {
  const teamById = new Map(team.map((member) => [member.id, member]));

  const positions = nodes.map((node) => {
    const member = node.member || teamById.get(node.memberId) || null;
    const positionId = buildPositionId(nonprofitId, node.id);
    const capabilityKeys = normalizeCapabilityKeys(node.capabilityKeys, node.functionKey);

    return {
      id: positionId,
      nonprofit_id: nonprofitId,
      canvas_node_id: node.id,
      title: node.title || node.label || 'New Position',
      function_key: node.functionKey || null,
      seniority_level: node.seniorityLevel || (node.roleSlot || 'staff').toLowerCase(),
      seat_status: node.seatStatus || (member ? 'filled' : 'vacant'),
      decision_scope: Array.isArray(node.decisionScope) ? node.decisionScope : [],
      capability_keys: capabilityKeys,
      backup_position_id: node.backupNodeId
        ? buildPositionId(nonprofitId, node.backupNodeId)
        : null,
      approver_position_id: node.approverNodeId
        ? buildPositionId(nonprofitId, node.approverNodeId)
        : null,
      visual_metadata: {
        label: node.label || node.title || 'New Position',
        roleSlot: node.roleSlot || null,
        isAdmin: !!node.isAdmin,
      },
      source: {
        source: 'org_builder',
      },
    };
  });

  const assignments = nodes
    .map((node) => {
      const member = node.member || teamById.get(node.memberId) || null;
      if (!member) return null;

      return {
        nonprofit_id: nonprofitId,
        position_id: buildPositionId(nonprofitId, node.id),
        team_member_id: member.id,
        profile_id: member.profile_id || null,
        is_primary: true,
        status: 'active',
        metadata: {
          source: 'org_builder',
        },
      };
    })
    .filter(Boolean);

  const reportingLines = connections.map((connection) => ({
    nonprofit_id: nonprofitId,
    parent_position_id: buildPositionId(nonprofitId, connection.from),
    child_position_id: buildPositionId(nonprofitId, connection.to),
    line_type: 'reports_to',
    metadata: {
      source: 'org_builder',
    },
  }));

  const parentByNodeId = new Map<string, string>();
  connections.forEach((connection) => {
    parentByNodeId.set(connection.to, connection.from);
  });

  const capabilityRoutes = positions.flatMap((position) => {
    const nodeId = position.canvas_node_id;
    const node = nodes.find((item) => item.id === nodeId);
    const capabilityKeys = position.capability_keys || [];
    const approverNodeId = node?.approverNodeId || parentByNodeId.get(nodeId) || null;
    const escalationNodeId = approverNodeId ? parentByNodeId.get(approverNodeId) || null : null;
    const backupNodeId = node?.backupNodeId || null;

    return capabilityKeys.map((capabilityKey) => ({
      nonprofit_id: nonprofitId,
      capability_key: capabilityKey,
      owner_position_id: position.id,
      approver_position_id: approverNodeId ? buildPositionId(nonprofitId, approverNodeId) : null,
      escalation_position_id: escalationNodeId
        ? buildPositionId(nonprofitId, escalationNodeId)
        : null,
      backup_position_id: backupNodeId ? buildPositionId(nonprofitId, backupNodeId) : null,
      status: 'active',
      metadata: {
        source: 'org_builder',
        function_key: position.function_key,
      },
    }));
  });

  return { positions, assignments, reportingLines, capabilityRoutes };
};

export const buildOrgInsights = ({
  positions = [],
  assignments = [],
  capabilityRoutes = [],
  reportingLines = [],
}: {
  positions?: any[];
  assignments?: any[];
  capabilityRoutes?: any[];
  reportingLines?: any[];
}) => {
  const activeAssignments = assignments.filter(
    (assignment) => assignment.status !== 'inactive' && !assignment.ended_at,
  );

  const activePositionIds = new Set(activeAssignments.map((assignment) => assignment.position_id));
  const activeRouteOwnerIds = new Set(
    capabilityRoutes
      .filter((route) => route.status !== 'inactive')
      .map((route) => route.owner_position_id),
  );
  const outgoingCounts = reportingLines.reduce<Record<string, number>>((acc, line) => {
    acc[line.parent_position_id] = (acc[line.parent_position_id] || 0) + 1;
    return acc;
  }, {});

  const uncoveredCapabilities = capabilityRoutes.filter((route) => !route.owner_position_id);
  const missingBackups = positions.filter(
    (position) => position.seat_status !== 'inactive' && !position.backup_position_id,
  );
  const vacantCriticalSeats = positions.filter(
    (position) => position.seat_status !== 'inactive' && !activePositionIds.has(position.id),
  );
  const singlePointsOfFailure = positions.filter(
    (position) =>
      activePositionIds.has(position.id) &&
      activeRouteOwnerIds.has(position.id) &&
      !position.backup_position_id,
  );
  const overloadedLeaders = positions.filter(
    (position) =>
      (outgoingCounts[position.id] || 0) >= 4 || (position.capability_keys || []).length >= 5,
  );

  return {
    uncoveredCapabilities,
    missingBackups,
    vacantCriticalSeats,
    singlePointsOfFailure,
    overloadedLeaders,
  };
};

export const buildOrgMemoryEntries = ({
  nonprofitId,
  positions = [],
  assignments = [],
  capabilityRoutes = [],
  reportingLines = [],
}: {
  nonprofitId: string;
  positions?: any[];
  assignments?: any[];
  capabilityRoutes?: any[];
  reportingLines?: any[];
}) => {
  const activeAssignments = assignments.filter(
    (assignment) => assignment.status !== 'inactive' && !assignment.ended_at,
  );
  const positionById = new Map(positions.map((position) => [position.id, position]));
  const assignmentByPositionId = new Map(
    activeAssignments.map((assignment) => [assignment.position_id, assignment]),
  );
  const directReportsByParent = reportingLines.reduce<Record<string, number>>((acc, line) => {
    acc[line.parent_position_id] = (acc[line.parent_position_id] || 0) + 1;
    return acc;
  }, {});
  const insights = buildOrgInsights({
    positions,
    assignments: activeAssignments,
    capabilityRoutes,
    reportingLines,
  });

  const ownedCapabilitySummary = capabilityRoutes
    .filter((route) => route.status !== 'inactive' && route.owner_position_id)
    .slice(0, 8)
    .map((route) => {
      const position = positionById.get(route.owner_position_id);
      const ownerName =
        assignmentByPositionId.get(route.owner_position_id)?.profile_id ||
        position?.title ||
        'Unassigned owner';
      return `${route.capability_key} -> ${ownerName}`;
    });

  const leadershipSummary = positions
    .filter((position) => directReportsByParent[position.id] > 0)
    .sort((a, b) => (directReportsByParent[b.id] || 0) - (directReportsByParent[a.id] || 0))
    .slice(0, 5)
    .map((position) => `${position.title}: ${directReportsByParent[position.id]} direct reports`);

  const entries = [
    {
      id: `org:${nonprofitId}:ownership`,
      nonprofit_id: nonprofitId,
      assistant_key: null,
      memory_type: 'org',
      scope: 'nonprofit',
      status: 'active',
      confidence: 0.93,
      pinned: true,
      content:
        ownedCapabilitySummary.length > 0
          ? `Operational ownership map: ${ownedCapabilitySummary.join('; ')}.`
          : 'Operational ownership map is still incomplete. Capability routes need owners.',
      structured_payload: {
        kind: 'ownership_map',
        ownedCapabilities: capabilityRoutes
          .filter((route) => route.status !== 'inactive')
          .map((route) => ({
            capabilityKey: route.capability_key,
            ownerPositionId: route.owner_position_id || null,
            approverPositionId: route.approver_position_id || null,
            escalationPositionId: route.escalation_position_id || null,
          })),
      },
      source_refs: [
        { source: 'org_runtime.positions' },
        { source: 'org_runtime.capability_routes' },
      ],
    },
    {
      id: `org:${nonprofitId}:risks`,
      nonprofit_id: nonprofitId,
      assistant_key: null,
      memory_type: 'org',
      scope: 'nonprofit',
      status: 'active',
      confidence: 0.9,
      pinned: false,
      content:
        [
          insights.uncoveredCapabilities.length > 0
            ? `${insights.uncoveredCapabilities.length} capabilities are uncovered`
            : 'No uncovered capabilities detected',
          insights.missingBackups.length > 0
            ? `${insights.missingBackups.length} positions are missing backups`
            : 'backup coverage is in place for active positions',
          insights.vacantCriticalSeats.length > 0
            ? `${insights.vacantCriticalSeats.length} critical seats are vacant`
            : 'no critical seats are vacant',
        ].join('; ') + '.',
      structured_payload: {
        kind: 'org_risks',
        insights,
      },
      source_refs: [{ source: 'org_runtime.insights' }],
    },
    {
      id: `org:${nonprofitId}:leadership`,
      nonprofit_id: nonprofitId,
      assistant_key: null,
      memory_type: 'org',
      scope: 'nonprofit',
      status: 'active',
      confidence: 0.86,
      pinned: false,
      content:
        leadershipSummary.length > 0
          ? `Leadership span snapshot: ${leadershipSummary.join('; ')}.`
          : 'Leadership span snapshot is not available yet because reporting lines have not been mapped.',
      structured_payload: {
        kind: 'leadership_span',
        spans: leadershipSummary,
      },
      source_refs: [{ source: 'org_runtime.reporting_lines' }],
    },
  ];

  return entries;
};

export const resolveCapabilityRoute = ({
  capabilityKey,
  capabilityRoutes = [],
  assignments = [],
  positions = [],
}: {
  capabilityKey?: string | null;
  capabilityRoutes?: any[];
  assignments?: any[];
  positions?: any[];
}) => {
  if (!capabilityKey) return null;

  const route = capabilityRoutes.find(
    (candidate) => candidate.capability_key === capabilityKey && candidate.status !== 'inactive',
  );
  if (!route) return null;

  const activeAssignments = assignments.filter(
    (assignment) => assignment.status !== 'inactive' && !assignment.ended_at,
  );
  const positionById = new Map(positions.map((position) => [position.id, position]));
  const activeByPositionId = new Map(
    activeAssignments.map((assignment) => [assignment.position_id, assignment]),
  );

  const decorate = (positionId?: string | null) => {
    if (!positionId) return null;
    return {
      position: positionById.get(positionId) || null,
      assignment: activeByPositionId.get(positionId) || null,
    };
  };

  return {
    capabilityKey,
    owner: decorate(route.owner_position_id),
    approver: decorate(route.approver_position_id),
    escalation: decorate(route.escalation_position_id),
    backup: decorate(route.backup_position_id),
  };
};
