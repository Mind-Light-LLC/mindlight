import { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

const RELATED_ASSISTANT_GROUPS: Record<string, string[]> = {
  events: ['events', 'campaigns', 'grants'],
  campaigns: ['campaigns', 'events', 'grants'],
  grants: ['grants', 'campaigns', 'events'],
};

const getRelatedAssistantKeys = (assistantKey?: string | null) => {
  if (!assistantKey) return [];
  return RELATED_ASSISTANT_GROUPS[assistantKey] || [assistantKey];
};

export const loadConversationForRuntime = async (
  supabase: SupabaseClient,
  {
    nonprofitId,
    profileId,
    assistantKey,
    conversationId,
  }: {
    nonprofitId: string;
    profileId: string;
    assistantKey?: string | null;
    conversationId?: string | null;
  },
) => {
  if (conversationId) {
    const { data, error } = await supabase
      .from('phil_conversations')
      .select(
        'id, nonprofit_id, user_id, assistant_key, mode_key, session_title, messages, status, working_summary, current_task_id, last_job_status, branch_label, branched_from_conversation_id, branched_from_message_index, archived_at, pinned_at, updated_at, created_at',
      )
      .eq('id', conversationId)
      .eq('user_id', profileId)
      .maybeSingle();
    return { data, error };
  }

  if (!assistantKey) return { data: null, error: null };

  const { data, error } = await supabase
    .from('phil_conversations')
    .select(
      'id, nonprofit_id, user_id, assistant_key, mode_key, session_title, messages, status, working_summary, current_task_id, last_job_status, branch_label, branched_from_conversation_id, branched_from_message_index, archived_at, pinned_at, updated_at, created_at',
    )
    .eq('nonprofit_id', nonprofitId)
    .eq('user_id', profileId)
    .eq('assistant_key', assistantKey)
    .is('archived_at', null)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return { data, error };
};

export const loadPhilUserProfile = async (supabase: SupabaseClient, profileId: string) => {
  const primary = await supabase
    .from('phil_user_profiles')
    .select(
      'profile_id, display_name, communication_preferences, tone_profile, response_shape, accessibility_prefs, interaction_summary, updated_at',
    )
    .eq('profile_id', profileId)
    .maybeSingle();

  if (!primary.error && primary.data) {
    return { data: primary.data, error: null };
  }

  const fallback = await supabase
    .from('profiles')
    .select('id, full_name, email')
    .eq('id', profileId)
    .maybeSingle();

  if (fallback.error || !fallback.data) {
    return { data: null, error: fallback.error || primary.error };
  }

  return {
    data: {
      profile_id: fallback.data.id,
      display_name: fallback.data.full_name || fallback.data.email || 'User',
      communication_preferences: {},
      tone_profile: {},
      response_shape: {},
      accessibility_prefs: {},
      interaction_summary: null,
    },
    error: null,
  };
};

export const loadPhilMemberContext = async (
  supabase: SupabaseClient,
  nonprofitId: string,
  profileId: string,
) => {
  const primary = await supabase
    .from('phil_member_contexts')
    .select(
      'id, nonprofit_id, profile_id, team_member_id, role_summary, responsibilities, typical_tasks, support_preferences, interaction_summary, last_daily_greeting_on, last_greeting_variant_key, updated_at',
    )
    .eq('nonprofit_id', nonprofitId)
    .eq('profile_id', profileId)
    .maybeSingle();

  if (!primary.error && primary.data) {
    return { data: primary.data, error: null };
  }

  const fallback = await supabase
    .from('nonprofit_team')
    .select('id, nonprofit_id, profile_id, role')
    .eq('nonprofit_id', nonprofitId)
    .eq('profile_id', profileId)
    .maybeSingle();

  if (fallback.error || !fallback.data) {
    return { data: null, error: fallback.error || primary.error };
  }

  return {
    data: {
      nonprofit_id: nonprofitId,
      profile_id: profileId,
      team_member_id: fallback.data.id,
      role_summary: fallback.data.role ? fallback.data.role.replace(/_/g, ' ') : null,
      responsibilities: [],
      typical_tasks: [],
      support_preferences: {},
      interaction_summary: null,
      last_daily_greeting_on: null,
      last_greeting_variant_key: null,
    },
    error: null,
  };
};

export const listContextAssets = async (
  supabase: SupabaseClient,
  nonprofitId: string,
  assistantKey?: string | null,
  taskId?: string | null,
) => {
  let query = supabase
    .from('phil_context_assets')
    .select(
      'id, nonprofit_id, assistant_key, task_id, uploaded_by, file_name, file_kind, mime_type, public_url, status, domain_tags, summary, structured_context, created_at, updated_at',
    )
    .eq('nonprofit_id', nonprofitId)
    .order('created_at', { ascending: false })
    .limit(40);

  if (taskId) {
    query = query.or(`task_id.eq.${taskId},task_id.is.null`);
  }

  const { data, error } = await query;
  if (error) return { data: [], error };

  const relatedAssistantKeys = getRelatedAssistantKeys(assistantKey);
  const filtered = (data || []).filter((asset) => {
    if (taskId && asset.task_id === taskId) return true;
    if (!asset.task_id && !assistantKey) return true;
    return !asset.task_id || relatedAssistantKeys.includes(asset.assistant_key);
  });

  return { data: filtered, error: null };
};
