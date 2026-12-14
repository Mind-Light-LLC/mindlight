/**
 * Memory entries for the current user: their Phil profile, their member context and the
 * context assets available to the turn. Split out of `../philEnterprise.ts` to hold it under
 * the Edge modularity cap.
 */

const normalizeArray = (value: any) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (!value) return [];
  return [value].filter(Boolean);
};

const buildContextAssetMemoryEntries = ({
  nonprofitId,
  assistantKey,
  contextAssets = [],
}: {
  nonprofitId: string;
  assistantKey?: string | null;
  contextAssets?: any[];
}) =>
  (contextAssets || [])
    .filter(
      (asset) =>
        asset.status === 'indexed' || asset.status === 'processing' || asset.status === 'uploaded',
    )
    .map((asset) => ({
      id: `context-asset:${asset.id}`,
      nonprofit_id: nonprofitId,
      assistant_key: assistantKey || null,
      memory_type: 'semantic',
      scope: 'task',
      status: 'approved',
      visibility: 'team',
      confidence: asset.status === 'indexed' ? 0.82 : 0.65,
      pinned: false,
      content:
        asset.summary ||
        `Context asset available: ${asset.file_name || 'Uploaded file'} (${asset.file_kind || 'document'}).`,
      domain_tags: asset.domain_tags || [],
      source_asset_id: asset.id,
      structured_payload: {
        kind: 'context_asset',
        file_name: asset.file_name,
        file_kind: asset.file_kind,
        mime_type: asset.mime_type,
        public_url: asset.public_url || null,
        domain_tags: asset.domain_tags || [],
        structured_context: asset.structured_context || {},
      },
      source_refs: [
        {
          source: 'phil_context_assets',
          assetId: asset.id,
        },
      ],
    }));

export const buildPersonalMemoryEntries = ({
  nonprofitId,
  assistantKey,
  userProfile,
  memberContext,
  contextAssets = [],
}: {
  nonprofitId: string;
  assistantKey?: string | null;
  userProfile?: any;
  memberContext?: any;
  contextAssets?: any[];
}) => {
  const entries = [];

  if (userProfile) {
    const displayName = userProfile.display_name || userProfile.full_name || 'This user';
    const responseShape = normalizeArray(userProfile.response_shape?.preferences);
    const communicationPreferences = normalizeArray(
      userProfile.communication_preferences?.preferences,
    );

    entries.push({
      id: `user-profile:${userProfile.profile_id || userProfile.id}`,
      nonprofit_id: nonprofitId,
      assistant_key: assistantKey || null,
      profile_id: userProfile.profile_id || userProfile.id || null,
      memory_type: 'semantic',
      scope: 'user',
      status: 'approved',
      visibility: 'private',
      confidence: 0.92,
      pinned: true,
      content: [
        `${displayName} is the current user.`,
        communicationPreferences.length > 0
          ? `Communication preferences: ${communicationPreferences.join(', ')}.`
          : null,
        responseShape.length > 0 ? `Preferred response shape: ${responseShape.join(', ')}.` : null,
        userProfile.interaction_summary
          ? `Interaction summary: ${userProfile.interaction_summary}`
          : null,
      ]
        .filter(Boolean)
        .join(' '),
      structured_payload: {
        kind: 'user_profile',
        displayName,
        communication_preferences: userProfile.communication_preferences || {},
        tone_profile: userProfile.tone_profile || {},
        response_shape: userProfile.response_shape || {},
        accessibility_prefs: userProfile.accessibility_prefs || {},
      },
      source_refs: [{ source: 'phil_user_profiles' }],
    });
  }

  if (memberContext) {
    const responsibilities = normalizeArray(memberContext.responsibilities);
    const typicalTasks = normalizeArray(memberContext.typical_tasks);
    entries.push({
      id: `member-context:${memberContext.id || `${nonprofitId}:${memberContext.profile_id}`}`,
      nonprofit_id: nonprofitId,
      assistant_key: assistantKey || null,
      profile_id: memberContext.profile_id || null,
      team_member_id: memberContext.team_member_id || null,
      memory_type: 'semantic',
      scope: 'user',
      status: 'approved',
      visibility: 'admins',
      confidence: 0.88,
      pinned: true,
      content: [
        memberContext.role_summary ? `Role summary: ${memberContext.role_summary}.` : null,
        responsibilities.length > 0
          ? `Key responsibilities: ${responsibilities.join(', ')}.`
          : null,
        typicalTasks.length > 0 ? `Typical tasks: ${typicalTasks.join(', ')}.` : null,
        memberContext.interaction_summary
          ? `Support context: ${memberContext.interaction_summary}`
          : null,
      ]
        .filter(Boolean)
        .join(' '),
      structured_payload: {
        kind: 'member_context',
        role_summary: memberContext.role_summary || null,
        responsibilities,
        typical_tasks: typicalTasks,
        support_preferences: memberContext.support_preferences || {},
      },
      source_refs: [{ source: 'phil_member_contexts' }],
    });
  }

  return [
    ...entries,
    ...buildContextAssetMemoryEntries({
      nonprofitId,
      assistantKey,
      contextAssets,
    }),
  ];
};
