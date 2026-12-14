/**
 * The runtime version string: the newest timestamp across the loaded rows plus their counts.
 * Consequential phil-ops actions must echo it back (see
 * `../philGovernanceActionHandlers/runtimeFreshness.ts`). Split out of `../philEnterprise.ts`
 * to hold it under the Edge modularity cap.
 */

const safeArray = (value: any): any[] => (Array.isArray(value) ? value.filter(Boolean) : []);

export const buildRuntimeVersion = ({
  memoryEntries = [],
  org,
  conversation,
  taskState,
  userProfile,
  memberContext,
  contextAssets = [],
}: {
  memoryEntries?: any[];
  org?: any;
  conversation?: any;
  taskState?: any;
  userProfile?: any;
  memberContext?: any;
  contextAssets?: any[];
}) => {
  const timestamps = [
    ...safeArray(memoryEntries).map((entry) => entry?.updated_at || entry?.created_at),
    ...safeArray(org?.positions).map((entry) => entry?.updated_at || entry?.created_at),
    ...safeArray(org?.capabilityRoutes).map((entry) => entry?.updated_at || entry?.created_at),
    ...safeArray(org?.teamMembers).map((entry: any) => entry?.updated_at || entry?.joined_at),
    ...safeArray(org?.teamPeerLinks).map((entry: any) => entry?.updated_at || entry?.created_at),
    conversation?.updated_at || conversation?.created_at,
    taskState?.updated_at || taskState?.created_at,
    userProfile?.updated_at,
    memberContext?.updated_at,
    ...safeArray(contextAssets).map((asset) => asset?.updated_at || asset?.created_at),
  ]
    .filter(Boolean)
    .map((value) => new Date(value).toISOString());

  const latestTimestamp = timestamps.sort().at(-1) || '0';
  return [
    latestTimestamp,
    safeArray(memoryEntries).length,
    safeArray(org?.positions).length,
    safeArray(org?.capabilityRoutes).length,
    safeArray(org?.teamMembers).length,
    safeArray(org?.teamPeerLinks).length,
    safeArray(contextAssets).length,
    conversation?.id || 'no-conversation',
    taskState?.id || 'no-task',
  ].join(':');
};
