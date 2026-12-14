/**
 * Resolves a capability key to its owner, approver, escalation and backup seats. Split out of
 * `../philEnterprise.ts` to hold it under the Edge modularity cap.
 */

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
