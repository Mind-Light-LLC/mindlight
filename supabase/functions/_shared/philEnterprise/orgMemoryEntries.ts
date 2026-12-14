/**
 * Org-runtime insights (uncovered capabilities, missing backups, vacant seats, single points of
 * failure, overloaded leaders) and the three org memory entries built from them. Split out of
 * `../philEnterprise.ts` to hold it under the Edge modularity cap.
 */

const buildOrgInsights = ({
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

  return {
    uncoveredCapabilities: capabilityRoutes.filter((route) => !route.owner_position_id),
    missingBackups: positions.filter(
      (position) => position.seat_status !== 'inactive' && !position.backup_position_id,
    ),
    vacantCriticalSeats: positions.filter(
      (position) => position.seat_status !== 'inactive' && !activePositionIds.has(position.id),
    ),
    singlePointsOfFailure: positions.filter(
      (position) =>
        activePositionIds.has(position.id) &&
        activeRouteOwnerIds.has(position.id) &&
        !position.backup_position_id,
    ),
    overloadedLeaders: positions.filter(
      (position) =>
        (outgoingCounts[position.id] || 0) >= 4 || (position.capability_keys || []).length >= 5,
    ),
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

  return [
    {
      id: `org:${nonprofitId}:ownership`,
      nonprofit_id: nonprofitId,
      assistant_key: null,
      memory_type: 'org',
      scope: 'nonprofit',
      status: 'active',
      confidence: 0.93,
      pinned: true,
      visibility: 'team',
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
      visibility: 'admins',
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
      visibility: 'team',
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
};
